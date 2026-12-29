import { useEffect, useState, type RefObject } from "react";
import { createPortal } from "react-dom";
import type { AppLocale } from "@/lib/locale/app-locale";
import { TaxInfoTooltip } from "@/features/wealth/components/tax-info-tooltip";
import type { RulePack, TaxBreakdown, TaxResult } from "./contracts";
import { hasMoney, onTimeFilingDate } from "./facts";
import { dateLabel, taka, translator } from "./fields";
import { AssumptionNotes, rebateComplete, requiredInvestment, usableBase, type EstimatePresentation } from "./planner-template";
import { PlannerIcon } from "./planner-icons";
import css from "./planner.module.css";

/** This year's Tax, or what is left once Tax was cut or a late filing is picked. Every amount comes from the response. */
export function taxAnswer(base: TaxBreakdown | undefined, locale: AppLocale) {
  const t = translator(locale), available = usableBase(base), annual = available ? base!.annual_liability! : null;
  const requested = available && !["not_requested", "not_available_for_year"].includes(base!.settlement_status);
  const settled = requested && base!.settlement_status === "complete" && base!.estimated_payable !== null;
  const credits = base?.allowed_credits ?? "0", adjustment = (base?.filing_adjustment ?? "0").replace("-", "");
  const noTax = available && !hasMoney(annual!);
  // Tax already paid meets this year's Tax: an answer, not a missing fact.
  const covered = available && base!.missing_facts.some((item) => item.message_id === "nonpositive_balance_window_review")
    || settled && !hasMoney(base!.estimated_payable!) && (!noTax || hasMoney(credits));
  // Nothing typed yet is not a ৳0 answer.
  const noIncome = noTax && !hasMoney(credits) && !base!.income.some((item) => hasMoney(item.entered_amount));
  const leftToPay = settled && !covered && (hasMoney(credits) || hasMoney(adjustment));
  return {
    available, annual, credits, adjustment, noTax, covered, noIncome, leftToPay, unresolved: requested && !settled && !covered,
    label: covered ? noTax ? t("No Tax to pay", "কোনো Tax দিতে হবে না") : t("Your Tax is covered", "আপনার পুরো Tax মিটে গেছে")
      : leftToPay ? t("Left to pay", "আর দিতে হবে") : t("Annual Tax", "বার্ষিক Tax"),
    amount: annual === null || noIncome ? "—" : taka(covered ? "0" : leftToPay ? base!.estimated_payable! : annual, locale),
    saving: available && !noIncome ? base!.rebate.potential_additional_tax_saving : null,
  };
}

export function TaxSnapshot({ result, locale, conditional: hasDefaults = false, rules, presentation }: {
  result?: TaxResult; locale: AppLocale; conditional?: boolean; rules?: RulePack; presentation?: EstimatePresentation;
}) {
  const t = translator(locale), m = (value: string) => taka(value, locale), base = result?.base;
  const answer = taxAnswer(base, locale), { available, annual, credits, adjustment, noTax, covered, noIncome, leftToPay, saving } = answer;
  const late = base?.filing_adjustment_code === "additional_tax", onTime = rules ? onTimeFilingDate(rules) : "", asOf = presentation?.asOf ?? "";
  const parts: [string, string][] = !available || !leftToPay && !(covered && hasMoney(credits)) ? [] : [
    [t("Annual", "বার্ষিক"), m(annual!)],
    ...(hasMoney(credits) ? [[t("cut", "কাটা"), "− " + m(credits)] as [string, string]] : []),
    ...(leftToPay && hasMoney(adjustment) ? [late ? [t("late charge", "দেরির Tax"), "+ " + m(adjustment)] as [string, string] : [t("early filing", "আগে দেওয়ার ছাড়"), "− " + m(adjustment)] as [string, string]] : []),
    ...(covered && base!.excess_credits && hasMoney(base!.excess_credits) ? [[t("extra cut", "বেশি কাটা"), m(base!.excess_credits)] as [string, string]] : []),
  ];
  const note = answer.unresolved ? t("What is left cannot be worked out until the facts below are reviewed.", "নিচের তথ্য যাচাই না করা পর্যন্ত বাকি Tax হিসাব করা যাবে না।")
    : covered ? [
      base!.excess_credits && hasMoney(base!.excess_credits) ? t("The extra is not a refund approval.", "বেশি কাটা মানেই ফেরতের অনুমোদন নয়।") : "",
      late ? t("Filing late can still add a charge, so check with NBR.", "দেরিতে রিটার্ন দিলে বাড়তি Tax লাগতে পারে, NBR থেকে জেনে নিন।") : "",
    ].filter(Boolean).join(" ")
    : leftToPay && late ? asOf <= onTime && base!.section_173_balance
      ? t("File by " + dateLabel(onTime, locale) + " and it is " + m(base!.section_173_balance) + ".", dateLabel(onTime, locale) + "-এর মধ্যে দিলে " + m(base!.section_173_balance) + "।")
      : t("The on-time date, " + dateLabel(onTime, locale) + ", has passed.", "সময়মতো রিটার্নের শেষ দিন ছিল " + dateLabel(onTime, locale) + "।")
    : "";
  const extra = base?.rebate.additional_eligible_investment_for_lowest_usable_liability;
  const invested = hasMoney(base?.eligible_investment ?? ""), complete = rebateComplete(base);
  const canSave = !!saving && !!extra && hasMoney(saving) && hasMoney(extra);
  return <div>
    <header className={css.snapHead}>
      <h2>Tax Snapshot{result && (hasDefaults || base!.assumptions.length > 0) && <TaxInfoTooltip ariaLabel={t("Assumptions behind this estimate", "এই হিসাবের ধারণা")}>
        <AssumptionNotes result={result} locale={locale} defaults={presentation?.defaults} rules={rules} asOf={asOf} />
      </TaxInfoTooltip>}</h2></header>
    <div className={css.stats}>
      <div className={css.stat + " " + css.statTax}><i><PlannerIcon name="tax" /></i><span>{answer.label}</span><strong>{answer.amount}</strong><small>{noIncome ? t("Enter your income", "আয় লিখুন")
        : parts.length ? parts.map(([label, value], index) => <span key={label}>{index > 0 && " · "}{label} <b>{value}</b></span>)
        : !available ? "" : noTax ? t("Nothing to pay", "কিছু দিতে হবে না") : t("for the whole year", "পুরো বছরের")}</small></div>
      <div className={css.stat + " " + css.statSave}><i><PlannerIcon name="save" /></i><span>{t("Can still save", "আরও বাঁচতে পারে")}</span><strong>{saving === null ? "—" : m(saving)}</strong>
        <small>{canSave ? t("July to June", "জুলাই–জুন") : complete && invested && !noTax ? t("full saving reached", "পুরো সাশ্রয় পাচ্ছেন") : ""}</small></div>
      <div className={css.stat}><i><PlannerIcon name="need" /></i><span>{t("Investment needed", "আরও Invest লাগবে")}</span><strong>{noIncome || !available ? "—" : canSave ? m(extra!) : complete ? m("0") : "—"}</strong>
        <small>{!canSave ? "" : invested ? t("more, to reach ", "আরও, লক্ষ্য ") + m(requiredInvestment(base)!) : t("for the full saving", "পুরো সাশ্রয়ের জন্য")}</small></div>
    </div>
    <p className={css.stripNote}>{note}</p>
  </div>;
}

/** Phones only: keeps the answer in reach while the Snapshot is still further down the page. */
export function TaxDock({ base, locale, target }: { base?: TaxBreakdown; locale: AppLocale; target: RefObject<HTMLDivElement | null> }) {
  const t = translator(locale), [shown, setShown] = useState(false);
  useEffect(() => {
    if (!target.current || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(([entry]) => setShown(entry.intersectionRatio < .5 && entry.boundingClientRect.top > 0), { threshold: .5 });
    observer.observe(target.current);
    return () => observer.disconnect();
  }, [target]);
  const answer = taxAnswer(base, locale);
  if (!shown || !answer.annual || answer.noIncome) return null;
  // Rendered in the body: the app shell's will-change would otherwise pin it to the shell, not the screen.
  return createPortal(<div className={css.look}><button type="button" className={css.dock} onClick={() => target.current?.scrollIntoView({ block: "center", behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" })}>
    <span>{answer.label}<b>{answer.amount}</b></span>{answer.saving && hasMoney(answer.saving) && <em>{t("Can save ", "বাঁচতে পারে ")}{taka(answer.saving, locale)}</em>}
  </button></div>, document.body);
}
