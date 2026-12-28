import { useState } from "react";
import type { AppLocale } from "@/lib/locale/app-locale";
import type { RulePack, TaxBreakdown, TaxResult } from "./contracts";
import { bdt, translator } from "./fields";
import { hasMoney } from "./facts";
import { subtractMoney, sumMoney, usableBase, type EstimatePresentation } from "./planner-template";
import css from "./planner.module.css";

const width = (part: string, whole: string) => (Number(whole) > 0 ? Math.min(100, Math.max(0, Number(part) / Number(whole) * 100)) : 0) + "%";

/** Income to Tax in three cards, for the facts as they stand or with the compared Investment. All amounts come from the response. */
export function TaxJourney({ result, locale, rules, presentation, plan }: { result: TaxResult; locale: AppLocale; rules?: RulePack; presentation?: EstimatePresentation; plan?: TaxBreakdown }) {
  const t = translator(locale), money = (value?: string | null) => value == null ? "—" : bdt(value, locale);
  const [open, setOpen] = useState<number>(), [chosen, setChosen] = useState<"now" | "plan">();
  const planned = !!plan && chosen !== "now", b = planned ? plan : result.base, available = usableBase(b);
  const total = sumMoney(b.income.map((row) => row.entered_amount)), exempt = sumMoney(b.income.map((row) => row.excluded_amount));
  const deductions = sumMoney([...b.income.map((row) => row.deductible_amount), ...b.income_deductions.map((row) => row.allowed_amount)]);
  const after = sumMoney([b.ordinary_income, b.special_rate_income]), special = hasMoney(b.special_rate_income);
  const taxFree = subtractMoney(b.ordinary_income, b.ordinary_income_above_allowance), taxed = sumMoney([b.ordinary_income_above_allowance, b.special_rate_income]);
  const rounding = b.rebate.liability_rounding_adjustment ?? "0";
  // Tax before rebate, less this, is the annual Tax. Negative means the minimum Tax raised it.
  const reduction = available ? subtractMoney(sumMoney([b.gross_tax, rounding.startsWith("-") ? "0" : rounding]), sumMoney([b.annual_liability!, rounding.startsWith("-") ? rounding.slice(1) : "0"])) : null;
  const number = (value: number) => new Intl.NumberFormat(locale === "bn" ? "bn-BD" : "en-IN", { maximumFractionDigits: 2 }).format(value);
  const reached = b.slabs.filter((slab) => hasMoney(slab.rate) && hasMoney(slab.taxable_amount));
  const steps = (rules?.taxable_bands.map((band) => band.rate) ?? reached.map((slab) => slab.rate)).filter(hasMoney);
  const topRate = reached.length ? Math.max(...reached.map((slab) => Number(slab.rate))) : 0;
  const salary = b.income.some((row) => row.kind === "private_employment" && hasMoney(row.deductible_amount)), rent = b.income.some((row) => row.kind === "ordinary_rent" && hasMoney(row.deductible_amount));
  const row = (label: string, value?: string | null, sign = "") => <div className={css.row + (sign ? " " + css.minus : "")}><span>{label}</span><b>{value == null ? "" : sign && sign + " "}{money(value)}</b></div>;
  const state = presentation?.freshness === "updating" ? t("Updating…", "হালনাগাদ হচ্ছে…") : presentation?.freshness === "last" ? t("Last calculation", "শেষ হিসাব") : !available ? t("Review the facts", "তথ্য যাচাই প্রয়োজন")
    : presentation?.provenance === "example" ? t("Example", "নমুনা হিসাব") : presentation?.provenance === "restored" ? t("Restored estimate", "ফিরিয়ে আনা হিসাব") : "";
  const stages = [
    { art: "wallet", title: t("What you earned", "কত আয় করেছেন"),
      visual: <><i className={css.kept} style={{ width: width(after, total) }} /><i className={css.takenOff} style={{ width: width(sumMoney([exempt, deductions]), total) }} /></>,
      lines: <>{row(t("Total income", "মোট আয়"), total)}{hasMoney(exempt) && hasMoney(deductions) ? <>{row(t("Exempt income", "করমুক্ত আয়"), exempt, "−")}{row(t("Allowed deductions", "অনুমোদিত ছাড়"), deductions, "−")}</> : row(t("Deductions", "আয়ের ছাড়"), sumMoney([exempt, deductions]), "−")}</>,
      end: [t("Left", "বাকি থাকে"), money(after)],
      why: [salary && t(`One third of salary, up to ${rules ? money(rules.employment_exemption_cap) : "a yearly cap"}, comes off first.`, `বেতনের তিন ভাগের এক ভাগ, সর্বোচ্চ ${rules ? money(rules.employment_exemption_cap) : "সীমা পর্যন্ত"}, আগে বাদ যায়।`), rent && t("25% of home rent comes off for upkeep.", "মেরামতের জন্য বাসা ভাড়ার ২৫% বাদ যায়।")].filter(Boolean).join(" ") || t("Allowed exemptions and costs come off first.", "অনুমোদিত ছাড় ও খরচ আগে বাদ যায়।") },
    { art: "shield", title: t("What stays protected", "কতটা করমুক্ত"),
      visual: <><i className={css.kept} style={{ width: width(taxed, total) }} /><i className={css.takenOff} style={{ width: width(taxFree, total) }} /></>,
      lines: <>{row(t("After deductions", "ছাড়ের পর আয়"), after)}{row(t("Tax-free part", "করমুক্ত অংশ"), taxFree, "−")}{special && row(t("Taxed at its own rate", "আলাদা হারের আয়"), b.special_rate_income)}</>,
      end: [t("Taxed amount", "Tax বসবে"), money(taxed)],
      why: t(`Your first ${money(b.allowance)} is Tax-free.`, `আপনার প্রথম ${money(b.allowance)} করমুক্ত।`) },
    { art: "document-calculator", title: t("Your Tax", "আপনার Tax"), stairs: true,
      visual: steps.map((rate, i) => <i key={i} className={reached.some((slab) => Number(slab.rate) === Number(rate)) ? css.lit : undefined} style={{ height: 14 + i * 3 }}>{number(Number(rate))}%</i>),
      lines: <>{row(t("Before rebate", "রেয়াতের আগে"), b.gross_tax)}{special && row(t("Of this, at its own rate", "এর মধ্যে আলাদা হারে"), b.special_tax)}{reduction?.startsWith("-") ? row(t("Raised to minimum Tax", "সর্বনিম্ন Tax মেলাতে"), reduction.slice(1), "+") : row(t("Rebate for investing", "Invest-এর রেয়াত"), reduction, "−")}{hasMoney(rounding) && row(t("Rounding", "পূর্ণ টাকায় মেলাতে"), rounding.replace("-", ""), rounding.startsWith("-") ? "−" : "+")}</>,
      end: [planned ? t("Tax with Investment", "Invest করলে Tax") : t("Annual Tax", "বার্ষিক Tax"), available && (hasMoney(total) || hasMoney(b.annual_liability ?? "")) ? money(b.annual_liability) : "—"],
      why: topRate ? t(`Your income reaches the ${number(topRate)}% step. Each rate applies only to the money inside its step.`, `আপনার আয় ${number(topRate)}% ধাপ পর্যন্ত গেছে। প্রতি ধাপের হার শুধু সেই ধাপের টাকায় বসে।`) : t("No Tax rate applies.", "কোনো Tax হার বসেনি।") },
  ];
  return <section id="tax-journey" tabIndex={-1} className={css.journey} aria-label="Tax Journey">
    <header className={css.between + " " + css.journeyHead}><h2>{t("From income to Tax", "আয় থেকে Tax")}{state && <small>{state}</small>}</h2>
      <div className={css.segments} role="group" aria-label={t("Journey view", "কোন হিসাব")}>
        <button type="button" aria-pressed={!planned} onClick={() => setChosen("now")}>{t("Now", "এখন")}</button>
        <button type="button" aria-pressed={planned} disabled={!plan} onClick={() => setChosen("plan")}>{t("With Investment", "Invest করলে")}</button></div></header>
    <div className={css.stages} role="region" aria-label={t("Tax journey steps", "করের হিসাবের ধাপ")}>{stages.map((stage, i) => <article key={stage.art} className={css.stage + (open === i ? " " + css.open : "")}>
      <button type="button" aria-expanded={open === i} onClick={() => setOpen(open === i ? undefined : i)}><img src={"/wealth/tax-journey/" + stage.art + ".png"} alt="" width="46" height="46" /><span><small>{t("Step ", "ধাপ ") + number(i + 1)}</small><h3>{stage.title}</h3></span></button>
      <div className={css.visual + (stage.stairs ? " " + css.stairs : "")} aria-hidden="true">{stage.visual}</div>
      <div className={css.lines}>{stage.lines}</div>
      <div className={css.row + " " + css.end}><span>{stage.end[0]}</span><b>{stage.end[1]}</b></div>
      {open === i && <p className={css.why}>{stage.why}</p>}
    </article>)}</div>
  </section>;
}
