import { useEffect, useState } from "react";
import type { AppLocale } from "@/lib/locale/app-locale";
import { calculateTax } from "./api";
import type { SelectedYear, TaxRequest, TaxResult } from "./contracts";
import { hasMoney, validMoney } from "./facts";
import { bdt, Input, translator } from "./fields";
import { subtractMoney, sumMoney, usableBase } from "./planner-template";
import css from "./planner.module.css";

const pictures: Record<string, string> = { savings_certificate: "sanchayapatra", dps: "dps", listed_security: "stock" };
const names: Record<string, readonly [string, string]> = { savings_certificate: ["Savings certificate", "সঞ্চয়পত্র"], dps: ["DPS", "DPS"], listed_security: ["Shares", "শেয়ার"] };

/** The three everyday Investment types that count under the active rules. */
export function checkableTypes(selected: SelectedYear) {
  return Object.keys(pictures).flatMap((category) => {
    const policy = selected.investment_policies.find((item) => item.category === category);
    if (!policy || policy.policy === "excluded" || policy.policy === "needs_review") return [];
    return [{ category, name: names[category], picture: "/wealth/money/" + pictures[category] + ".webp",
      cap: policy.cap_group === "dps" ? selected.rules.dps_cap : policy.cap_group === "government_securities" ? selected.rules.government_securities_cap : null }];
  });
}

/** Asks the calculator how much of one type counts, and what that does to the Tax. It never changes the entries. */
export function InvestmentCheck({ selected, locale, request, date, category, amount, used, invested, onCategory, onUse }: {
  selected: SelectedYear; locale: AppLocale; request: TaxRequest; date: string; category: string; amount: string;
  used: (category: string) => string; invested: boolean; onCategory: (category: string) => void; onUse: (amount: string) => void;
}) {
  const t = translator(locale), types = checkableTypes(selected), type = types.find((item) => item.category === category)!;
  const [wanted, setWanted] = useState(amount), [already, setAlready] = useState(() => used(category));
  const [answer, setAnswer] = useState<{ key: string; counted: string; result: TaxResult }>(), [failed, setFailed] = useState(false);
  const askAlready = invested && type.cap !== null, before = askAlready && already ? already : "0";
  const valid = validMoney(wanted) && validMoney(before), key = [category, wanted, before].join("|");
  useEffect(() => {
    setFailed(false);
    if (!valid || !hasMoney(wanted)) return;
    const abort = new AbortController();
    const timer = window.setTimeout(async () => {
      try {
        const types = await calculateTax({ ...request, scenario: null, investments: { mode: "planning_category_totals", entries: [{ category, amount: sumMoney([wanted, before]) }] } }, abort.signal);
        // What the year already used comes off the counted total; the cap itself is the calculator's.
        const eligible = subtractMoney(types.base.eligible_investment, before), counted = eligible.startsWith("-") ? "0" : eligible;
        const result = await calculateTax({ ...request, scenario: { mode: "confirmed_eligible_total", amount: counted, confirmed_for_year: true, contributed_on: date } }, abort.signal);
        if (!abort.signal.aborted) setAnswer({ key, counted, result });
      } catch { if (!abort.signal.aborted) setFailed(true); }
    }, 250);
    return () => { window.clearTimeout(timer); abort.abort(); };
  }, [key, valid, request, date]);
  const current = answer?.key === key, scenario = answer?.result.scenario, m = (value?: string | null) => value == null ? "—" : bdt(value, locale);
  const shown = answer && valid && hasMoney(wanted) && !failed && usableBase(scenario?.breakdown) ? answer : undefined;
  return <div className={css.check}>
    <div className={css.segments} role="group" aria-label={t("Investment type", "Investment-এর ধরন")}>{types.map((item) => <button type="button" key={item.category} aria-pressed={item.category === category} onClick={() => { onCategory(item.category); setAlready(used(item.category)); }}>{t(...item.name)}</button>)}</div>
    <Input money moneyLocale={locale} placeholder="0" label={t("How much more will you invest?", "আর কত Invest করবেন?")} value={wanted} onChange={setWanted} />
    {askAlready && <Input money moneyLocale={locale} placeholder="0" label={t("Already in this type this year", "এই বছরে এই ধরনে আগেই আছে")} value={already} onChange={setAlready} />}
    <div className={css.receipt} role="status" aria-busy={!!shown && !current}>
      <div className={css.row}><span>{t("Counts for rebate", "রেয়াতে ধরা হবে")}</span><b>{m(shown?.counted)}</b></div>
      <div className={css.row}><span>Tax</span><b>{shown ? m(shown.result.base.annual_liability) + " → " + m(scenario!.breakdown.annual_liability) : "—"}</b></div>
      <div className={css.row + " " + css.end}><span>{t("You keep", "আপনার বাঁচবে")}</span><b className={css.good}>{m(shown && scenario!.annual_saving)}</b></div>
    </div>
    <p className={css.example}>{failed ? t("Could not check this right now. Try again.", "এখন যাচাই করা যাচ্ছে না। আবার চেষ্টা করুন।")
      : type.cap ? t(`Counts up to ${bdt(type.cap, locale)} a year, July to June.`, `বছরে সর্বোচ্চ ${bdt(type.cap, locale)} ধরা হয়, জুলাই–জুন।`)
      : t("Count new purchases only, July to June.", "শুধু নতুন কেনা শেয়ার ধরুন, জুলাই–জুন।")}</p>
    <button type="button" className={css.button} disabled={!shown || !current || !hasMoney(shown.counted)} onClick={() => onUse(shown!.counted)}>{t("See it in the jars", "জারে দেখুন")}</button>
  </div>;
}
