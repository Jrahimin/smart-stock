import { useEffect, useId, useRef, useState } from "react";
import type { AppLocale } from "@/lib/locale/app-locale";
import type { TaxBreakdown, TaxRequest, TaxResult } from "./contracts";
import { hasMoney, investmentEntry, normalizeMoneyInput, validMoney } from "./facts";
import { bdt, Button, Input, Select, taka, translator } from "./fields";
import { InfoDialog } from "./info-dialog";
import { checkableTypes, InvestmentCheck } from "./investment-check";
import { InvestmentSlider, nextStop } from "./investment-slider";
import { investmentIcon, PlannerIcon } from "./planner-icons";
import { categoryOptions, InvestmentFields, newId, type FormProps } from "./planner-form";
import { rebateComplete, subtractMoney, sumMoney, usableBase } from "./planner-template";
import { SavingsJars } from "./savings-jars";
import css from "./planner.module.css";
import fieldCss from "./tax.module.css";

function ExtraAmount({ value, locale, disabled, fixed, invalid, onChange, onStep }: { value: string; locale: AppLocale; disabled: boolean; fixed: boolean; invalid: boolean; onChange: (value: string) => void; onStep: (direction: number) => void }) {
  const id = useId(), t = translator(locale);
  const formatted = (v: string) => validMoney(v) ? bdt(v, locale).replace("৳", "") : v;
  const [editing, setEditing] = useState(false), [draft, setDraft] = useState(() => formatted(value));
  useEffect(() => {
    // Keep typing and pasting intact; follow changes that come from the slider, a share or Reset.
    if (!editing || (normalizeMoneyInput(draft) || "0") !== value) setDraft(formatted(value));
  }, [value, locale, editing]);
  return <><label htmlFor={id}>{t("Extra Investment", "আরও Investment")}</label>
    <div className={css.stepper}><button type="button" disabled={fixed} aria-label={t("5,000 less", "৫ হাজার কম")} onClick={() => onStep(-1)}>−</button>
    <span className={css.amount} data-path="scenario.amount"><span aria-hidden="true">৳</span><input id={id} type="text" inputMode="decimal" autoComplete="off" maxLength={40} disabled={disabled} aria-invalid={invalid || undefined} value={editing ? draft : formatted(value)}
      onFocus={() => { setDraft(value === "0" ? "" : formatted(value)); setEditing(true); }} onChange={(event) => { setDraft(event.target.value); onChange(normalizeMoneyInput(event.target.value) || "0"); }} onBlur={() => setEditing(false)} /></span>
    <button type="button" disabled={fixed} aria-label={t("5,000 more", "৫ হাজার বেশি")} onClick={() => onStep(1)}>+</button></div></>;
}

/** Every Tax amount comes from the response. Only the slider's own position is worked out here. */
export function ScenarioForm({ facts, change, selected, locale, asOf, calculate, disabled, base, shown, result, request, pending = false, invalid = false, checksOpen, onChecksOpen }: FormProps & {
  asOf: string; calculate: () => void; disabled: boolean; base?: TaxBreakdown; shown?: TaxBreakdown; result?: TaxResult; request?: TaxRequest | null; pending?: boolean; invalid?: boolean; checksOpen?: boolean; onChecksOpen?: (open: boolean) => void;
}) {
  const t = translator(locale), scenario = facts.scenario;
  const { income_period_start: start, income_period_end: end } = selected.identity;
  const date = asOf < start ? start : asOf > end ? end : asOf;
  const categories = categoryOptions(selected, locale, undefined, true), types = checkableTypes(selected);
  const canCheckCategory = facts.investmentMode === "itemized" || (facts.investmentMode === "aggregate" ? !hasMoney(facts.aggregate) : !Object.values(facts.categoryAmounts ?? {}).some(hasMoney));
  const conditional = () => ({ mode: "confirmed_eligible_total", amount: "0", contributed_on: date, confirmed_for_year: true } as const);
  const [checking, setChecking] = useState<string>();
  const [position, setPosition] = useState<number>(), gliding = useRef(0);
  useEffect(() => () => cancelAnimationFrame(gliding.current), []);

  const display = (value?: string | null) => value == null ? "—" : taka(value, locale);
  const available = usableBase(base), complete = rebateComplete(base), annual = available ? base!.annual_liability! : null;
  const limit = !available ? null : complete ? "0" : base!.rebate.additional_eligible_investment_for_lowest_usable_liability;
  const maximumSaving = available ? base!.rebate.potential_additional_tax_saving : null;
  const lowestTax = annual !== null && maximumSaving != null ? subtractMoney(annual, maximumSaving) : null;
  const savedSoFar = available ? base!.rebate.effective_tax_reduction : null;
  const need = Number(limit ?? 0), ready = !disabled && available && need > 0;
  const amount = scenario?.mode === "itemized" ? scenario.entry.amount || "0" : scenario?.amount ?? "0";
  const wanted = validMoney(amount) ? Number(amount) : 0, itemized = scenario?.mode === "itemized";
  // A comparison of nothing extra still reads as today.
  const planning = !!scenario && (itemized || !validMoney(amount) || hasMoney(amount));
  const ratio = need > 0 ? Math.min(1, wanted / need) : 0, slider = Math.min(need || 1, position ?? wanted);

  // The last answer stays, dimmed, while the next one is on its way.
  const returned = scenario && !invalid && usableBase(result?.scenario?.breakdown) ? result!.scenario! : undefined;
  const stale = !!scenario && pending && !invalid;
  const tax = returned ? returned.breakdown.annual_liability : !scenario || stale ? annual : null;
  const saving = returned ? returned.annual_saving : available && (!scenario || stale) ? "0" : null;
  const already = complete && savedSoFar != null && hasMoney(savedSoFar);
  // Money already invested has earned part of the saving. The jars start from there: one is part full, the other part empty.
  const earned = !already && savedSoFar != null && hasMoney(savedSoFar) ? savedSoFar : null, before = savedSoFar ?? "0";
  const kept = already ? savedSoFar : saving === null ? null : sumMoney([before, saving]);
  const fullSaving = maximumSaving == null ? null : sumMoney([before, maximumSaving]), fullTax = annual === null ? 0 : Number(sumMoney([annual, before]));
  const begin = Number(fullSaving) > 0 ? Number(before) / Number(fullSaving) : 0;
  const share = kept !== null && Number(fullSaving) > 0 ? Math.min(1, Number(kept) / Number(fullSaving)) : 0;
  const lowest = ready && fullTax && lowestTax ? Number(lowestTax) / fullTax : null;
  const follow = stale && !itemized && lowest !== null;
  const savedLevel = already ? 1 : follow ? begin + (1 - begin) * ratio : share;
  const taxLevel = !annual || !hasMoney(annual) ? 0 : follow ? Number(annual) / fullTax * (1 - ratio) + lowest * ratio : tax != null ? Number(tax) / fullTax : 1;
  const percent = new Intl.NumberFormat(locale === "bn" ? "bn-BD" : "en-IN", { maximumFractionDigits: 0 });

  const setAmount = (next: string) => change({ scenario: { ...(scenario?.mode === "confirmed_eligible_total" ? scenario : conditional()), amount: next }, scenarioConfirmed: true });
  const reset = () => { glide(0); change({ scenario: null, scenarioConfirmed: false }); };
  /** The last stop is the exact amount from the response. */
  const stop = (next: number) => setAmount(next >= need ? limit! : String(next));
  function glide(to: number) {
    cancelAnimationFrame(gliding.current);
    const from = slider, began = performance.now();
    if (document.hidden || typeof window.matchMedia !== "function" || window.matchMedia("(prefers-reduced-motion: reduce)").matches) { setPosition(undefined); return; }
    const move = (now: number) => {
      const part = Math.min(1, Math.max(0, (now - began) / 480));
      setPosition(part === 1 ? undefined : from + (to - from) * (1 - (1 - part) ** 3));
      if (part < 1) gliding.current = requestAnimationFrame(move);
    };
    setPosition(from);
    gliding.current = requestAnimationFrame(move);
  }
  function rest(next: number) {
    cancelAnimationFrame(gliding.current);
    setPosition(undefined);
    stop(next);
  }
  const noIncome = !!annual && !hasMoney(annual) && !base!.income.some((row) => hasMoney(row.entered_amount));
  const left = validMoney(amount) && limit !== null ? subtractMoney(limit, amount) : "0";
  const message = !available ? t("Check the facts above to compare.", "তুলনা করতে উপরের তথ্য যাচাই করুন।")
    : noIncome ? t("Enter your income first", "আগে আয় লিখুন")
    : !hasMoney(annual!) ? t("No Tax, so nothing to save", "কোনো Tax নেই, সাশ্রয়েরও দরকার নেই")
    : complete ? already ? t("You already get the full saving", "পুরো সাশ্রয় পাচ্ছেন") : t("Tax is already at the minimum", "Tax এখন সর্বনিম্ন")
    : scenario && (invalid || !stale && !returned) ? t("Check the amount, date or type to see this.", "ফল দেখতে অঙ্ক, তারিখ বা ধরন যাচাই করুন।")
    : limit === null ? t("The saving limit is not available for these facts.", "এই তথ্যে সাশ্রয়ের সীমা পাওয়া যাচ্ছে না।")
    : itemized ? <>{t("Counted: ", "ধরা হলো: ")}<b>{display(returned?.eligible_increment)}</b></>
    : left.startsWith("-") ? locale === "bn" ? <>বাড়তি <b>{display(left.slice(1))}</b>-তে Tax আর কমবে না</> : <>The last <b>{display(left.slice(1))}</b> won’t lower Tax further</>
    : !hasMoney(left) ? <><b>{t("Jar full!", "জার ভরে গেছে!")}</b> {t("You get the full saving", "পুরো সাশ্রয় পাবেন")}</>
    : hasMoney(amount) || earned ? locale === "bn" ? <>জার ভরতে আরও <b>{display(left)}</b></> : <><b>{display(left)}</b> more fills the jar</>
    : t("Drag the slider to fill the green jar", "স্লাইডার টানুন, সবুজ জার ভরুন");

  const section = { className: css.panel + " " + css.pad + " " + css.sim, "data-guide": "tax-planner-rebate", "data-path": "scenario", id: "tax-planner-play-explore", tabIndex: -1 };

  // With no Tax there is nothing for the jars to show. Follows the estimate on screen, so it does not flicker while that updates.
  if (usableBase(shown) && shown && !hasMoney(shown.annual_liability!) && shown.income.some((row) => hasMoney(row.entered_amount))) return <section {...section}>
    <h2>{t("What if I invest more?", "আরও Invest করলে কী হবে?")}</h2>
    <p className={css.noTax}><b>{t("No Tax, so nothing to save", "কোনো Tax নেই, সাশ্রয়েরও দরকার নেই")}</b>
      {shown.minimum_tax_triggered === false && <span>{locale === "bn"
        ? <>আপনার Taxable আয় {display(sumMoney([shown.ordinary_income, shown.special_rate_income]))}, যা Tax-free সীমা {display(shown.allowance)}-এর মধ্যে।</>
        : <>Your taxable income of {display(sumMoney([shown.ordinary_income, shown.special_rate_income]))} is within your tax-free limit of {display(shown.allowance)}.</>}</span>}</p>
    <div className="tax-guide-slot" data-tax-tour-example />
  </section>;

  return <section {...section}>
    <div className={css.between}><h2>{t("What if I invest more?", "আরও Invest করলে কী হবে?")}</h2><button type="button" className={css.quiet} disabled={disabled || !scenario} onClick={reset}><span aria-hidden="true">↺ </span>{t("Reset", "রিসেট")}</button></div>
    <div className={css.scene} role="status" aria-label={t("Investment comparison", "Investment-এর তুলনা")} aria-busy={stale}>
      <div className={css.reading}><span>{planning ? t("Tax after investing", "Invest করলে Tax") : t("Annual Tax", "বার্ষিক Tax")}</span><strong data-stale={stale || undefined}>{noIncome ? "—" : display(tax)}</strong>
        <small className={ready && !planning ? css.dashed : undefined}>{!available || noIncome ? "" : planning ? t("was ", "আগে ") + display(annual) : ready && lowestTax ? t("can drop to ", "কমে হতে পারে ") + display(lowestTax) : ""}</small></div>
      <SavingsJars tax={taxLevel} saved={savedLevel} lowest={lowest} savedLabel={percent.format(Math.floor(savedLevel * 100 + 1e-6)) + "%"} />
      <div className={css.reading}><span>{already ? t("Already saved", "আপনার বেঁচেছে") : earned && !planning ? t("Saved so far", "এখন পর্যন্ত বেঁচেছে") : t("You keep", "আপনার বাঁচবে")}</span><strong className={css.good} data-stale={stale || undefined}>{noIncome ? "—" : display(kept)}</strong>
        <small>{already ? t("full saving", "পুরো সাশ্রয়") : ready && fullSaving ? t(`of ${display(fullSaving)} possible`, `${display(fullSaving)} পর্যন্ত সম্ভব`) : ""}</small>
        {earned && planning && saving !== null && <small className={css.earned}><b>{display(earned)}</b> + {t("", "আরও ")}<b>{display(saving)}</b>{t(" more", "")}</small>}</div>
    </div>
    {scenario?.mode !== "itemized" ? <>
      <div className={css.controls}><ExtraAmount value={amount} locale={locale} disabled={!ready && !scenario} fixed={!ready} onStep={(direction) => rest(nextStop(wanted, need, direction))} invalid={invalid || !validMoney(amount)} onChange={(next) => { cancelAnimationFrame(gliding.current); setPosition(undefined); setAmount(next); }} />
        <p className={css.message} role="status">{message}</p>
        <button type="button" className={css.fullSaving} disabled={!ready} aria-pressed={ready && !!scenario && wanted === need} onClick={() => { glide(need); stop(need); }}>{t("Get full saving", "পুরো সাশ্রয় দেখুন")}</button></div>
      <InvestmentSlider need={need} limit={limit} position={slider} amount={validMoney(amount) ? amount : undefined} ready={ready} locale={locale} onStop={rest} onPick={(next) => { glide(next); stop(next); }} />
    </> : <div className={css.controls}><label>{t("Type check: ", "ধরন যাচাই: ")}{display(amount)}</label><p className={css.message} role="status">{message}</p></div>}
    <div className="tax-guide-slot" data-tax-tour-example />
    <div className={css.where}>{request && types.length > 0 && <><span>{t("How much of it counts?", "কোনটায় কতটা ধরা হয়?")}</span>
      {types.map((type) => <button type="button" key={type.category} className={css.chip} onClick={() => setChecking(type.category)}><PlannerIcon name={investmentIcon(type.category)} />{t(...type.name)}</button>)}</>}
      <div>
        <InfoDialog title={t("Date and type checks", "তারিখ ও ধরনের শর্ত")} icon="◈" link hideTrigger={!itemized && !invalid} open={checksOpen} onOpenChange={onChecksOpen}>
          <p className={fieldCss.dialogIntro}>{t("The slider assumes your extra Investment counts in full. Try another date or check one type here.", "স্লাইডারে ধরা হয় আপনার বাড়তি Investment পুরোটাই যোগ্য। অন্য তারিখ বা একটি ধরন এখানে যাচাই করুন।")}</p>
          {!scenario && <Button onClick={() => change({ scenario: conditional(), scenarioConfirmed: true })}>{t("Customize comparison", "তুলনা সাজান")}</Button>}
          {scenario && <>
            <Select label={t("Scenario basis", "তুলনার ভিত্তি")} value={scenario.mode} options={[["confirmed_eligible_total", t("Eligible extra amount", "যোগ্য অতিরিক্ত অঙ্ক")], ...(categories.length && canCheckCategory ? [["itemized", t("Check an investment category", "Investment-এর ধরন যাচাই করুন")] as const] : scenario.mode === "itemized" ? [["itemized", t("One investment category", "একটি Investment-এর ধরন")] as const] : [])]} onChange={(mode) => change({ scenario: mode === "itemized" && categories.length ? { mode, entry: investmentEntry(categories[0][0], newId("scenario"), "", date) } : conditional(), scenarioConfirmed: true })} />
            {scenario.mode === "confirmed_eligible_total" ? <div className={fieldCss.fields}><Input money moneyLocale={locale} label={t("Hypothetical eligible amount", "সম্ভাব্য যোগ্য জমা")} path="scenario.amount" value={scenario.amount} onChange={(next) => change({ scenario: { ...scenario, amount: next }, scenarioConfirmed: true })} /><Input type="date" label={t("Hypothetical contribution date", "সম্ভাব্য জমার তারিখ")} path="scenario.contributed_on" min={start} max={end} value={scenario.contributed_on} onChange={(contributed_on) => change({ scenario: { ...scenario, contributed_on }, scenarioConfirmed: true })} /></div>
              : <InvestmentFields entry={scenario.entry} scenario path="scenario.entry" selected={selected} locale={locale} update={(entry) => change({ scenario: { mode: "itemized", entry } })} />}
            <p role="status">Tax: {display(annual)} → {display(stale ? null : tax)} · {t("You keep", "আপনার বাঁচবে")}: {display(stale ? null : saving)}</p>
            <div><Button primary disabled={disabled} onClick={calculate}>{t("Calculate comparison", "তুলনা হিসাব করুন")}</Button></div>
          </>}
        </InfoDialog></div></div>
    {request && checking && <InfoDialog title={t("How much counts?", "কতটা ধরা হবে?")} open onOpenChange={(open) => { if (!open) setChecking(undefined); }} hideTrigger narrow>
      <InvestmentCheck selected={selected} locale={locale} request={request} date={date} category={checking} amount={hasMoney(validMoney(amount) ? amount : "") ? amount : limit && hasMoney(limit) ? limit : ""}
        used={(category) => facts.investmentMode === "categories" ? facts.categoryAmounts?.[category] ?? "" : ""} invested={hasMoney(base?.eligible_investment ?? "")} onCategory={setChecking}
        onUse={(counted) => { setChecking(undefined); glide(Math.min(need, Number(counted))); setAmount(counted); }} />
    </InfoDialog>}
  </section>;
}
