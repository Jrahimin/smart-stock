"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/features/auth/context/auth-context";
import { TaxPlannerGuide, useTaxPlannerGuide } from "@/features/guide/components/tax-planner-guide";
import { WealthSubNav } from "@/features/wealth/components/wealth-sub-nav";
import type { AppLocale } from "@/lib/locale/app-locale";
import { calculateWithRevisionRefresh, getTaxConfig, invalidatesTaxRules, issueFromError, issuesFromError } from "./api";
import type { PublicConfig, SelectedYear, TaxResult } from "./contracts";
import { buildTaxRequest, draftKey, filingChoices, hasMoney, hasPlanningAssumptions, initialFacts, incomeEntry, quickSalary, planningDefaults, readDraft, validMoney, withFilingChoice, writeDraft, type Facts, type FilingChoice } from "./facts";
import { Button, taka, translator } from "./fields";
import { focusField } from "./focus-field";
import { CompactFieldHelp } from "./fields";
import { CreditsStep, IncomeStep, InvestmentsStep, ProfileStep, QuickForm } from "./planner-form";
import { PlannerGuide } from "./planner-guide";
import { CalculationDetails, PlannerResults } from "./planner-results";
import { sumMoney, TaxDock, TaxHero, TaxJourney, TaxSnapshot, usableBase, type EstimatePresentation } from "./planner-template";
import { InfoDialog } from "./info-dialog";
import { EligibleInvestments } from "./eligible-investments";
import { Art } from "./planner-icons";
import { ScenarioForm } from "./scenario-form";
import look from "./planner.module.css";
import css from "./tax.module.css";
import { fieldIssueText, fieldName } from "./validation";

const configKey = ["tax-planner-v2", "config", "current"] as const;
const steps = [ProfileStep, IncomeStep, InvestmentsStep];
const blank = initialFacts();
blank.income = [incomeEntry("private_employment", quickSalary, "1000000")];
blank.aggregate = "100000";
export function usePublicTaxConfig() {
  return useQuery({
    queryKey: configKey,
    queryFn: ({ signal }) => getTaxConfig(signal),
    staleTime: 0, refetchOnWindowFocus: "always", refetchOnReconnect: "always", retry: false,
  });
}

export function TaxPlannerV2Workspace({ locale }: { locale: AppLocale }) {
  const { user, isLoading, isAuthenticated } = useAuth();
  const owner = isAuthenticated ? user?.id ?? null : null;
  return <section className="wealth-tool-workspace wealth-tax-planner-workspace">
    <WealthSubNav locale={locale} />
    {isLoading ? <p role="status">{translator(locale)("Preparing Tax Planner…", "Tax Planner তৈরি হচ্ছে…")}</p> :
      <PlannerSession key={owner ?? "guest"} owner={owner} locale={locale} />}
  </section>;
}

function PlannerSession({ owner, locale }: { owner: string | null; locale: AppLocale }) {
  const t = translator(locale);
  const [session, setSession] = useState<Record<string, Facts>>({});
  const guide = useTaxPlannerGuide();
  const query = usePublicTaxConfig();
  const data = query.data, selected = data?.selected;
  const draft = selected ? "current" : undefined;
  const current = draft ? session[draft] ?? blank : blank;
  return <CompactFieldHelp.Provider value={true}><div className={css.template + " " + look.look + " " + look.page}>
    <div className={look.backdrop} aria-hidden="true" />
    {!selected && <TaxHero locale={locale} />}
    {query.isPending && <p role="status" className={css.notice}>{t("Loading published tax rules…", "প্রকাশিত Tax-এর নিয়ম লোড হচ্ছে…")}</p>}
    {query.isError && (selected || !guide.run) && <div role="alert" className={css.notice + " " + css.stack}>
      <p>{t("The published tax rules are unavailable. Try again before calculating.", "প্রকাশিত Tax-এর নিয়ম পাওয়া যাচ্ছে না। হিসাব করার আগে আবার চেষ্টা করুন।")}</p>
      <div className={css.row}><Button onClick={() => { void query.refetch(); }}>{t("Retry", "আবার চেষ্টা করুন")}</Button>
        </div>
    </div>}
    {data && !selected && !query.isError && <p className={css.notice}>{t("No active tax rules are available.", "সক্রিয় Tax-এর নিয়ম পাওয়া যাচ্ছে না।")}</p>}
    {!selected && <TaxPlannerGuide locale={locale} controller={guide} retrying={query.isFetching} retryRules={() => void query.refetch()} unavailable />}
    {data && selected && draft && <CurrentPlanner guide={guide} key={draft} owner={owner} locale={locale} config={data} selected={selected}
      configError={query.isError} facts={current}
      update={(f) => setSession((prev) => ({ ...prev, [draft]: f }))} />}
  </div></CompactFieldHelp.Provider>;
}

export function stepForPath(path: string) {
  if (path.startsWith("income.")) return 1;
  if (path.startsWith("investments") || path.startsWith("planning-investments") || path.startsWith("income_deductions") || path === "coverage.other_part2_donation_claims") return 2;
  if (path.startsWith("credits") || path.startsWith("filing") || path === "profile.first_return") return 3;
  return 0;
}

function CurrentPlanner({ guide, owner, locale, config, selected, configError, facts, update }: {
  guide: ReturnType<typeof useTaxPlannerGuide>; owner: string | null; locale: AppLocale; config: PublicConfig; selected: SelectedYear;
  configError: boolean; facts: Facts; update: (facts: Facts) => void;
}) {
  const t = translator(locale), queryClient = useQueryClient();
  const purpose = "forward_planning";
  const [provenance, setProvenance] = useState<EstimatePresentation["provenance"]>("example");
  const [mode, setMode] = useState<"quick" | "detailed">("quick");
  const [step, setStep] = useState(0);
  const [adjustmentsOpen, setAdjustmentsOpen] = useState(false);
  const [submitted, setSubmitted] = useState(true);
  const [restoredNeedsReview, setRestoredNeedsReview] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [outcome, setOutcome] = useState<{ key: string; baseKey: string; defaults: string[]; result?: TaxResult; error?: unknown }>();
  const [successful, setSuccessful] = useState<{ baseKey: string; defaults: string[]; result: TaxResult }>();
  const [methodNotice, setMethodNotice] = useState(false);
  const [draftNotice, setDraftNotice] = useState("");
  const [focusPath, setFocusPath] = useState<string>();
  const [savedRevision, setSavedRevision] = useState<string>();
  const root = useRef<HTMLDivElement>(null), snapshot = useRef<HTMLDivElement>(null);
  const [undo, setUndo] = useState<{ facts: Facts; provenance: EstimatePresentation["provenance"]; review: boolean }>();
  const [helpOpen, setHelpOpen] = useState(false), [checksOpen, setChecksOpen] = useState(false);

  const completed = useRef<string | undefined>(undefined);
  const immediateCalculation = useRef<string | undefined>(undefined);
  // Layout changes must not change the calculation or silently confirm saved facts.
  const conditional = hasPlanningAssumptions(facts, selected);
  const { request, issue, issues, skipped, formPath } = useMemo(() => buildTaxRequest(facts, selected, purpose, true, config.as_of), [facts, selected, purpose, config.as_of]);
  const disabled = config.calculations_suspended || configError;
  const inputKey = request ? String(attempt) + ":" + JSON.stringify(request) : "";
  const normalizedBase = useMemo(() => buildTaxRequest({ ...facts, scenario: null, scenarioConfirmed: false }, selected, purpose, true, config.as_of).request, [facts, selected, purpose, config.as_of]);
  const baseKey = normalizedBase ? JSON.stringify(normalizedBase) : "invalid-base";
  const defaults = planningDefaults(facts, selected);
  const current = outcome?.key === inputKey && !disabled ? outcome : undefined;
  const result = outcome?.result ?? successful?.result, identity = selected.identity;
  const matchesSelectedRules = result?.assessment_year === identity.assessment_year
    && result.revision_id === identity.revision_id && result.content_hash === identity.content_hash
    && result.schema_version === selected.rules.schema_version && result.engine_policy_version === identity.engine_policy_version
    && result.income_period_start === identity.income_period_start && result.income_period_end === identity.income_period_end;
  const resultBaseKey = outcome?.result ? outcome.baseKey : successful?.baseKey;
  const comparable = resultBaseKey === baseKey && matchesSelectedRules && !disabled ? result : undefined;
  const updating = submitted && !!request && !current && !disabled;
  const retained = submitted && !restoredNeedsReview && !current && matchesSelectedRules && !disabled ? result : undefined;
  const visibleResult = current?.result && matchesSelectedRules ? current.result : (comparable || retained ? { ...(comparable ?? retained)!, scenario: null } : undefined);
  const scenarioOnly = !!comparable && !!facts.scenario;
  const presentation: EstimatePresentation = { provenance, asOf: config.as_of, defaults: outcome?.result ? outcome.defaults : successful?.defaults, freshness: comparable && (facts.scenario || !issue && !current?.error) ? "current" : issue || current?.error ? "last" : updating ? "updating" : "current" };
  const formProps = { facts, selected, locale, focusPath, base: comparable?.base, filing: filingChoices(facts, selected, config.as_of), onFiling: (choice: FilingChoice) => formProps.change(withFilingChoice(facts, selected, choice)), onEditStep: (next: number) => {
    setAdjustmentsOpen(false); setMode("detailed"); if (next === 3) setAdjustmentsOpen(true); else setStep(next);
    requestAnimationFrame(() => root.current?.querySelector<HTMLElement>("#tax-v2-form-heading")?.focus());
  }, change: (patch: Partial<Facts>) => {
    const financialEdit = patch.aggregate !== undefined && patch.aggregate !== facts.aggregate
      || patch.categoryAmounts && Object.entries(patch.categoryAmounts).some(([key, amount]) => amount !== (facts.categoryAmounts?.[key] ?? "") && amount !== "")
      || patch.income && (patch.income.length < facts.income.length || patch.income.some((row) => row.amount !== "" && JSON.stringify(row) !== JSON.stringify(facts.income.find((previous) => previous.id === row.id))))
      || ["investments", "deductions", "credits"].some((key) => key in patch);
    if (financialEdit) setProvenance("personal");
    setUndo(undefined);
    const resetCategoryScenario = patch.investmentMode && patch.investmentMode !== "itemized" && facts.scenario?.mode === "itemized";
    if (resetCategoryScenario) setMethodNotice(true);
    // An extra amount tried against one income says nothing about another.
    const entered = (rows: Facts["income"]) => JSON.stringify(rows.filter((row) => row.amount !== ""));
    const resetScenario = resetCategoryScenario || !!patch.income && entered(patch.income) !== entered(facts.income);
    update({ ...facts, ...patch, ...(resetScenario ? { scenario: null, scenarioConfirmed: false } : {}) });
    if (!restoredNeedsReview) setSubmitted(true);
  } };

  useEffect(() => {
    if (!submitted || !request || disabled || completed.current === inputKey) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      let refreshed: PublicConfig | undefined;
      try {
        const invalidate = () => { if (!controller.signal.aborted) { setSuccessful(undefined); setOutcome(undefined); } };
        const result = await calculateWithRevisionRefresh(request, controller.signal, (next) => {
          refreshed = next;
        }, invalidate);
        if (controller.signal.aborted) return;
        const key = String(attempt) + ":" + JSON.stringify({ ...request, assessment_year: result.assessment_year, purpose: "forward_planning", expected_ruleset_revision: result.revision_id });
        completed.current = key;
        const responseSelected = refreshed?.selected ?? selected;
        const responseBase = buildTaxRequest({ ...facts, scenario: null, scenarioConfirmed: false }, responseSelected, purpose, true, refreshed?.as_of ?? config.as_of).request;
        const responseBaseKey = responseBase ? JSON.stringify(responseBase) : "invalid-base";
        const responseDefaults = planningDefaults(facts, responseSelected);
        setOutcome({ key, baseKey: responseBaseKey, defaults: responseDefaults, result });
        setSuccessful({ baseKey: responseBaseKey, defaults: responseDefaults, result });
      } catch (error) {
        if (!controller.signal.aborted) {
          completed.current = inputKey;
          if (invalidatesTaxRules(error)) setSuccessful(undefined);
          setOutcome({ key: inputKey, baseKey, defaults, error });
        }
      } finally {
        // Invalidate the old amount immediately, then install any authoritative
        // refresh even if its retry fails. Committing here lets the single
        // revision retry finish without a config-driven effect aborting it.
        if (refreshed && !controller.signal.aborted) queryClient.setQueryData(configKey, refreshed);
      }
    }, immediateCalculation.current === inputKey ? 0 : facts.scenario && successful?.baseKey === baseKey ? 150 : 500);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [submitted, request, disabled, inputKey, baseKey, attempt, queryClient]);

  const edit = useCallback((path: string) => {
    if (!path.startsWith("scenario")) {
      setMode("detailed");
      const adjustment = stepForPath(path) === 3;
      setAdjustmentsOpen(adjustment);
      if (!adjustment) setStep(stepForPath(path));
    } else setAdjustmentsOpen(false);
    setFocusPath(path);
  }, []);
  const apiIssue = issueFromError(current?.error);
  const validations = submitted ? issues.length ? issues : issuesFromError(current?.error).map((item) => ({ ...item, path: formPath(item.path) })) : [];
  const validation = validations[0];
  const invalidPaths = JSON.stringify(validations.map((item) => item.path));
  useEffect(() => {
    const issue = issueFromError(current?.error);
    if (issue) edit(formPath(issue.path));
    // Positions belong to the request that failed, not to later edits.
  }, [current?.error, edit]);
  useEffect(() => {
    if (focusPath === undefined) return;
    const frame = requestAnimationFrame(() => {
      if (!focusField(adjustmentsOpen ? document.querySelector<HTMLElement>("dialog") : root.current, focusPath)) root.current?.querySelector<HTMLElement>("#tax-v2-form-heading")?.focus();
      setFocusPath(undefined);
    });
    return () => cancelAnimationFrame(frame);
  }, [focusPath, adjustmentsOpen]);
  useEffect(() => {
    const paths = JSON.parse(invalidPaths) as string[];
    const scope = adjustmentsOpen ? document.querySelector<HTMLElement>("dialog") : root.current;
    const labels = [...(scope?.querySelectorAll<HTMLElement>("[data-path]") ?? [])];
    const restore: (() => void)[] = [];
    for (const path of paths) {
      const input = labels.find((element) => element.dataset.path === path)?.querySelector<HTMLElement>("input,select,textarea");
      if (!input) continue;
      const previousDescription = input.getAttribute("aria-describedby"), previousInvalid = input.getAttribute("aria-invalid");
      input.setAttribute("aria-invalid", "true");
      input.setAttribute("aria-describedby", [previousDescription, "tax-v2-field-error"].filter(Boolean).join(" "));
      restore.push(() => {
        if (previousInvalid) input.setAttribute("aria-invalid", previousInvalid); else input.removeAttribute("aria-invalid");
        if (previousDescription) input.setAttribute("aria-describedby", previousDescription); else input.removeAttribute("aria-describedby");
      });
    }
    return () => restore.forEach((reset) => reset());
  }, [invalidPaths, step, mode, adjustmentsOpen]);

  const year = selected.identity.assessment_year, revision = selected.identity.revision_id;
  function saveBrowserDraft() {
    if (!owner) return;
    try {
      writeDraft(window.localStorage, owner, year, purpose, revision, facts);
      setSavedRevision(revision);
      setDraftNotice(t("Draft saved on this browser for your account and active rules.", "এই ব্রাউজারে আপনার অ্যাকাউন্ট ও সক্রিয় নিয়মের জন্য খসড়া রাখা হয়েছে।"));
    } catch { setDraftNotice(t("Browser storage is unavailable.", "ব্রাউজারে সংরক্ষণ সম্ভব নয়।")); }
  }
  function restoreBrowserDraft() {
    if (!owner) return;
    let value: ReturnType<typeof readDraft>;
    try { value = readDraft(window.localStorage, owner, year, purpose); }
    catch { setDraftNotice(t("Browser storage is unavailable.", "ব্রাউজারে সংরক্ষণ সম্ভব নয়।")); return; }
    if (!value) { setDraftNotice(t("No saved draft for the active rules.", "সক্রিয় নিয়মের জন্য সংরক্ষিত খসড়া নেই।")); return; }
    update(value.facts);
    setUndo(undefined);
    setProvenance("restored");
    setSavedRevision(value.revision);
    setMode("detailed");
    setStep(0);
    setSubmitted(false);
    setRestoredNeedsReview(true);
    setOutcome(undefined);
    setSuccessful(undefined);
    completed.current = undefined;
    setDraftNotice(t("Draft restored. Review the entries before calculating.", "খসড়া ফিরেছে। হিসাবের আগে তথ্য যাচাই করুন।"));
  }
  const Step = steps[step];
  function runEstimate(scroll = false) {
    setRestoredNeedsReview(false);
    setSubmitted(true);
    immediateCalculation.current = String(attempt + 1) + ":" + JSON.stringify(request);
    setAttempt((value) => value + 1);
    if (issue) edit(issue.path);
    else if (scroll) requestAnimationFrame(() => { const region = root.current?.querySelector<HTMLElement>(".wealth-tax-results-region"); region?.scrollIntoView?.({ behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" }); region?.focus({ preventScroll: true }); });
  }
  function chooseMode(next: "quick" | "detailed") {
    setMode(next); setStep(0);
  }
  function goToStep(next: number) {
    setStep(next);
    requestAnimationFrame(() => root.current?.querySelector<HTMLElement>("#tax-planner-steps")?.scrollIntoView?.({ block: "start" }));
  }
  /** Back to the example, keeping one step of Undo so nothing typed is lost by a tap. */
  function useExample() {
    setUndo({ facts, provenance, review: restoredNeedsReview });
    update(blank); setProvenance("example"); setRestoredNeedsReview(false); setSubmitted(true); setMethodNotice(false); setStep(0);
  }
  function undoExample() {
    if (!undo) return;
    update(undo.facts); setProvenance(undo.provenance); setRestoredNeedsReview(undo.review); setSubmitted(!undo.review); setUndo(undefined);
  }
  function exploreSavings() {
    const simulator = root.current?.querySelector<HTMLElement>("#tax-planner-play-explore");
    simulator?.scrollIntoView?.({ behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" });
    simulator?.focus({ preventScroll: true });
  }
  const scenarioInvalid = validations.some((item) => item.path.startsWith("scenario")) || !!current?.error;
  const comparison = facts.scenario && !scenarioInvalid && usableBase(comparable?.scenario?.breakdown) ? comparable!.scenario! : undefined;
  const plannedAmount = facts.scenario?.mode === "confirmed_eligible_total" ? validMoney(facts.scenario.amount) ? facts.scenario.amount : undefined : comparison?.eligible_increment;
  const shownBase = visibleResult?.base;
  const amountIn = (value?: string) => value && taka(value, locale);
  const tabs = [
    { label: t("Profile", "পরিচয়"), note: t("Tax-free", "Tax-free"), value: amountIn(shownBase?.allowance) },
    { label: t("Income", "আয়"), note: t("In a year", "বছরে"), value: amountIn(shownBase && sumMoney(shownBase.income.map((row) => row.entered_amount))) },
    { label: t("Investments", "Investment"), note: t("Counted", "ধরা হয়েছে"), value: amountIn(shownBase?.eligible_investment) },
  ];
  const validationNotice = validations.length > 0 && <div id="tax-v2-field-error" role="alert" className={css.notice}>{validations.map((item, i) => <div key={item.path + ":" + i}><p>{fieldIssueText(item, locale)}</p><Button onClick={() => edit(item.path)}>{t("Go to the affected field", "সংশ্লিষ্ট ঘরে যান")}</Button></div>)}</div>;
  return <div className={look.page} ref={root}>
    <TaxHero locale={locale} identity={selected.identity} />
    {disabled && <p role="alert" className={css.notice}>{t("Estimates are temporarily unavailable. Your entries are kept in this tab.", "হিসাব সাময়িকভাবে পাওয়া যাচ্ছে না। এই ট্যাবে আপনার তথ্য থাকছে।")}</p>}
    <div className={look.desk}>
    <div className={look.modes} data-guide="tax-planner-mode">
      <div role="tablist" aria-label={t("Estimate mode", "হিসাবের ধরন")} onKeyDown={(event) => {
        if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
        event.preventDefault();
        const next = event.key === "Home" ? "quick" : event.key === "End" ? "detailed" : mode === "quick" ? "detailed" : "quick";
        chooseMode(next);
        requestAnimationFrame(() => root.current?.querySelector<HTMLElement>("#tax-planner-tab-" + next)?.focus());
      }}>{([["quick", t("Quick estimate", "দ্রুত হিসাব"), t("Quick", "দ্রুত")], ["detailed", t("Detailed", "বিস্তারিত"), t("Detailed", "বিস্তারিত")]] as const).map(([key, label, name]) =>
        <button type="button" role="tab" key={key} className={look.mode} aria-controls="tax-planner-panel" id={"tax-planner-tab-" + key} aria-label={label} aria-selected={mode === key} tabIndex={mode === key ? 0 : -1} data-guide={"tax-planner-" + key} onClick={() => chooseMode(key)}>
          <Art name={key} />{name}</button>)}</div>
    </div>
    <div className={look.panel + " " + look.pad}>
    <div id="tax-guide-quick-preview" className="tax-guide-slot" />
    <form noValidate onSubmit={(event) => {
          event.preventDefault();
          runEstimate(true);
        }}>
          {mode === "quick" ? <div role="tabpanel" id="tax-planner-panel" aria-labelledby="tax-planner-tab-quick"><QuickForm {...formProps} openDetailed={() => chooseMode("detailed")} openInvestments={() => { chooseMode("detailed"); setStep(2); }} openPayments={() => edit("credits")} /></div> : <div role="tabpanel" id="tax-planner-panel" aria-labelledby="tax-planner-tab-detailed">
            <ol className={look.steps} id="tax-planner-steps" aria-label={t("Detailed planner steps", "বিস্তারিত হিসাবের ধাপ")}>{tabs.map(({ label, note, value }, i) => {
              const attention = validations.some((item) => stepForPath(item.path) === i);
              return <li key={label}><button type="button" aria-current={i === step ? "step" : undefined} aria-label={(i + 1) + ". " + label} aria-describedby={"tax-planner-step-" + i} onClick={() => setStep(i)}><small aria-hidden="true">{new Intl.NumberFormat(locale === "bn" ? "bn-BD" : "en-IN").format(i + 1)}</small><b>{label}</b>
                <em id={"tax-planner-step-" + i} data-attention={attention || undefined}>{attention ? t("Needs attention", "যাচাই প্রয়োজন") : value && <><span className={look.srOnly}>{note} </span><strong>{value}</strong></>}</em></button></li>;
            })}</ol>
            <Step {...formProps} />
            <div className={look.nav}>
              {step > 0 && <button type="button" className={look.quiet} onClick={() => goToStep(step - 1)}>{t("← Back", "← পেছনে")}</button>}
              <button type="button" className={look.button} onClick={step < 2 ? () => goToStep(step + 1) : exploreSavings}>{step === 2 ? t("Try saving more ↓", "সাশ্রয় দেখুন ↓") : t("Next: ", "পরের ধাপ: ") + tabs[step + 1].label + " →"}</button>
            </div>
          </div>}
          {restoredNeedsReview && <div className={look.nav}><span className={look.total}>{t("Check the restored entries first.", "ফিরিয়ে আনা তথ্য আগে দেখে নিন।")}</span><button type="submit" className={look.button} disabled={disabled}>{t("Calculate estimate", "আনুমানিক হিসাব করুন")}</button></div>}
          {!adjustmentsOpen && validationNotice}
    </form>
    {methodNotice && <p role="status" className={css.notice}>{t("Category comparison reset because the counted Investment method changed. Your entered contributions are kept.", "হিসাবে ধরা Investment-এর পদ্ধতি বদলানোয় শ্রেণিভিত্তিক তুলনা ফিরিয়ে নেওয়া হয়েছে। দেওয়া জমার তথ্য রাখা আছে।")}</p>}
    {(selected.identity.supports_settlement ? mode === "detailed" || adjustmentsOpen : facts.credits.length > 0) && <InfoDialog title={selected.identity.supports_settlement ? t("Tax already cut? See what is left to pay", "Tax আগে কাটা হয়েছে? কত বাকি দেখুন") : t("Previously entered payment records", "আগে দেওয়া পরিশোধের তথ্য")} open={adjustmentsOpen} hideTrigger={selected.identity.supports_settlement} onOpenChange={setAdjustmentsOpen}>
      <CreditsStep {...formProps} entryLocked={!selected.identity.supports_settlement} />{adjustmentsOpen && validationNotice}{selected.identity.supports_settlement && <Button primary onClick={() => { setAdjustmentsOpen(false); runEstimate(true); }}>{t("Show what is left", "বাকি Tax দেখান")}</Button>}
    </InfoDialog>}
    {skipped.length > 0 && <p role="status" className={css.pendingEntries}>{t("Not counted yet: ", "এখনও হিসাবে ধরা হয়নি: ")}{skipped.map((path) => fieldName(path, locale)).join(", ")} <button type="button" onClick={() => edit(skipped[0])}>{t("Finish it", "পূরণ করুন")}</button></p>}
    </div>
    </div>
    <div className={"wealth-tax-results-region " + look.strip} ref={snapshot} tabIndex={-1} role="region" aria-label={t("Current tax estimate", "বর্তমান Tax-এর হিসাব") + (visibleResult?.base.annual_liability != null ? ": " + taka(visibleResult.base.annual_liability, locale) : "")} data-guide="tax-planner-result" aria-busy={updating}>
      <div className={look.tools}>{undo ? <button type="button" className={look.quiet} onClick={undoExample}>{t("Undo", "আগের তথ্য ফেরান")}</button>
          : JSON.stringify({ ...facts, scenario: null, scenarioConfirmed: false }) !== JSON.stringify({ ...blank, scenario: null, scenarioConfirmed: false }) && <button type="button" className={look.quiet} onClick={useExample}><span aria-hidden="true">↺ </span>{t("Back to example", "নমুনায় ফিরুন")}</button>}</div>
        <p role="status" className={look.srOnly}>{visibleResult && (updating || issue || current?.error) ? scenarioOnly ? t("Current estimate kept. The proposed comparison is updating or needs attention.", "বর্তমান হিসাব রাখা আছে। প্রস্তাবিত তুলনা হালনাগাদ হচ্ছে বা যাচাই প্রয়োজন।") : issue || current?.error ? t("Last calculated estimate · check the affected entry to update it.", "শেষ হিসাব করা ফল · হালনাগাদ করতে সংশ্লিষ্ট তথ্য যাচাই করুন।") : t("Updating estimate… Previous estimate shown until you pause typing.", "হিসাব হালনাগাদ হচ্ছে… লেখা থামানো পর্যন্ত আগের ফল দেখাবে।") : ""}</p>
        {!!current?.error && !apiIssue && visibleResult && <div role="alert" className={css.notice}><p>{scenarioOnly ? t("The proposed comparison is unavailable. Your current estimate is preserved.", "প্রস্তাবিত তুলনা পাওয়া যাচ্ছে না। বর্তমান হিসাব রাখা আছে।") : t("The estimate could not update. Your entries are preserved.", "হিসাব হালনাগাদ হয়নি। আপনার তথ্য রাখা আছে।")}</p><Button onClick={() => runEstimate()}>{t("Try again", "আবার চেষ্টা করুন")}</Button></div>}
        {visibleResult ? <PlannerResults result={visibleResult} rules={selected.rules} locale={locale} onEdit={(path) => edit(formPath(path))} conditional={conditional} presentation={presentation} /> : <>
          <TaxSnapshot locale={locale} rules={selected.rules} presentation={{ provenance }} />
          <section className={look.stripBody} aria-label={t("Tax estimate", "Tax হিসাব")}>
            {submitted && request && !current && !disabled ? <p role="status">{t("Calculating using the active published rules…", "সক্রিয় প্রকাশিত নিয়মে হিসাব হচ্ছে…")}</p> :
              current?.error && !apiIssue ? <div role="alert" className={css.notice + " " + css.stack}>
                <p>{t("The estimate is unavailable. Your entries are preserved.", "হিসাব পাওয়া যাচ্ছে না। আপনার তথ্য থাকছে।")}</p>
                <div><Button onClick={() => setAttempt((value) => value + 1)}>{t("Try again", "আবার চেষ্টা করুন")}</Button></div>
              </div> : <p className={css.muted}>{t("Enter your facts to see the annual estimate and any available filing balance.", "বার্ষিক Tax ও উপলভ্য দাখিলের বাকি Tax দেখতে তথ্য দিন।")}</p>}
          </section></>}
    </div>
    <ScenarioForm {...formProps} asOf={config.as_of} calculate={() => runEstimate()} disabled={disabled || !comparable} base={comparable?.base} shown={visibleResult?.base} result={comparable} request={normalizedBase} pending={updating && !!facts.scenario} invalid={scenarioInvalid} checksOpen={checksOpen} onChecksOpen={setChecksOpen} />
    <div className={look.panel + " " + look.flow}>
      {visibleResult && <TaxJourney result={visibleResult} locale={locale} rules={selected.rules} plan={plannedAmount && hasMoney(plannedAmount) ? comparison?.breakdown : undefined} extra={plannedAmount} presentation={{ ...presentation, freshness: updating && !facts.scenario ? "updating" : presentation.freshness }} />}
      <div className={look.actions}>
        {visibleResult && <CalculationDetails result={visibleResult} rules={selected.rules} locale={locale} presentation={presentation} />}
        <EligibleInvestments rules={selected.rules} policies={selected.investment_policies} locale={locale} onCheck={() => setChecksOpen(true)} />
        <InfoDialog title={t("Official rules and help", "সরকারি নিয়ম ও সাহায্য")} label={t("Rules and sources", "নিয়ম ও উৎস")} tile={<Art name="rules" />} subtitle={t("Official rules, in plain words", "সরকারি নিয়ম, সহজ ভাষায়")} icon="✧" anchor="tax-planner-help" open={helpOpen} onOpenChange={setHelpOpen}>
          <PlannerGuide rules={selected.rules} identity={selected.identity} locale={locale} onStartTour={() => setHelpOpen(false)} />
        </InfoDialog></div></div>
    {owner && <details className={css.browserDraft} open>
          <summary>{t("Browser draft", "ব্রাউজারে খসড়া")}</summary>
          <div className={css.row}><Button onClick={saveBrowserDraft}>{t("Save on this browser", "এই ব্রাউজারে সংরক্ষণ করুন")}</Button>
            <Button onClick={restoreBrowserDraft}>{t("Restore saved draft", "সংরক্ষিত খসড়া ফিরিয়ে আনুন")}</Button>
            <Button onClick={() => {
              try {
                window.localStorage.removeItem(draftKey(owner, year, purpose));
                setSavedRevision(undefined);
                setDraftNotice(t("Saved draft cleared. Current entries remain in this tab.", "সংরক্ষিত খসড়া মুছেছে। বর্তমান তথ্য এই ট্যাবে আছে।"));
              } catch { setDraftNotice(t("Browser storage is unavailable.", "ব্রাউজারে সংরক্ষণ সম্ভব নয়।")); }
            }}>{t("Clear saved draft", "সংরক্ষিত খসড়া সরান")}</Button></div>
          <div aria-live="polite">{draftNotice}</div>
          {savedRevision && savedRevision !== revision && <p className={css.notice}>{t("The rules changed since this draft was saved. Review the entries and recalculate.", "খসড়া রাখার পর নিয়ম বদলেছে। তথ্য দেখে আবার হিসাব করুন।")}</p>}
        </details>}
    {!guide.run && <TaxDock base={shownBase} locale={locale} target={snapshot} />}
    <TaxPlannerGuide controller={guide} locale={locale} detailed={mode === "detailed"} example={provenance === "example"}
      base={current?.result && comparable ? comparable.base : undefined} request={normalizedBase} date={config.as_of < identity.income_period_start ? identity.income_period_start : config.as_of > identity.income_period_end ? identity.income_period_end : config.as_of}
      onEstimate={() => {
        if (mode !== "quick") chooseMode("quick");
        requestAnimationFrame(() => {
          const field = root.current?.querySelector<HTMLElement>(".wealth-tax-quick input");
          field?.scrollIntoView({ block: "center", behavior: "instant" });
          field?.focus({ preventScroll: true });
        });
      }} />
  </div>;
}

