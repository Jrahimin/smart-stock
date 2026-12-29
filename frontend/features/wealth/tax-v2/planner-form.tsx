import { useEffect, useId, useRef, useState } from "react";
import type { AppLocale } from "@/lib/locale/app-locale";
import type { Coverage, Credit, FinancialExpense, Income, Investment, Profile, SelectedYear, TaxBreakdown, TaxResult } from "./contracts";
import { assumedIncomeFields, hasMoney, incomeEntry, investmentEntry, normalizeMoneyInput, quickOther, quickSalary, quickTaxCutEntry, usualCreditSource, validMoney, withCredit, withQuickTaxCut, type Facts, type FilingChoice } from "./facts";
import { focusField } from "./focus-field";
import { bdt, Button, Check, Input, Select, translator, Tri, type Text } from "./fields";
import { RuleSources } from "./rule-sources";
import { sumMoney } from "./planner-template";
import { TaxInfoTooltip } from "@/features/wealth/components/tax-info-tooltip";
import { InfoDialog } from "./info-dialog";
import { IconBox, investmentIcon, type PlannerIconName } from "./planner-icons";
import look from "./planner.module.css";
import css from "./tax.module.css";
import { guidanceText } from "./guidance";

export const incomeNames: Record<Income["kind"], [string, string]> = {
  private_employment: ["Private employment", "বেসরকারি চাকরি"], government_employment: ["Government employment", "সরকারি চাকরি"],
  ordinary_other: ["Other ordinary taxable income", "অন্যান্য সাধারণ Taxable আয়"], ordinary_rent: ["Rental income", "ভাড়া থেকে আয়"],
  ordinary_business: ["Business or professional income", "ব্যবসা বা পেশার আয়"], bank_interest: ["Bank interest", "ব্যাংক সুদ"],
  fdr_profit: ["FDR profit", "এফডিআরের মুনাফা"], dps_profit: ["DPS profit", "ডিপিএসের মুনাফা"],
  savings_certificate_profit: ["Savings certificate profit", "সঞ্চয়পত্রের মুনাফা"], domestic_dividend: ["Domestic dividend", "দেশীয় লভ্যাংশ"],
  listed_gain: ["Realized listed capital gains", "তালিকাভুক্ত সম্পদ বিক্রির লাভ"], foreign: ["Foreign or treaty income", "বিদেশি বা চুক্তিভুক্ত আয়"],
  conditional_exemption: ["Income with a conditional exemption", "শর্তসাপেক্ষ অব্যাহতির আয়"], property_gain: ["Property gain", "সম্পত্তি বিক্রির লাভ"],
  precious_metal_gain: ["Precious metal gain", "মূল্যবান ধাতু বিক্রির লাভ"], partnership_or_aop: ["Partnership or association income", "অংশীদারি বা সংঘের আয়"],
  final_tax: ["Income subject to final tax", "চূড়ান্ত Tax-এর আওতাধীন আয়"], restricted_tax: ["Income subject to restricted tax credit", "সীমিত Tax সমন্বয়ের আয়"],
  unclassified: ["Income that needs classification", "শ্রেণি নির্ধারণ প্রয়োজন এমন আয়"],
};
const incomeOptions = (t: Text) => (Object.keys(incomeNames) as Income["kind"][]).map((key) => [key, t(...incomeNames[key])] as const);
const reviewOnlyIncome = new Set<Income["kind"]>(["foreign", "conditional_exemption", "property_gain", "precious_metal_gain", "partnership_or_aop", "final_tax", "restricted_tax", "unclassified"]);
export const coverageNames: Record<keyof Coverage, [string, string]> = {
  wealth_surcharge: ["Could wealth surcharge apply?", "সম্পদের সারচার্জ প্রযোজ্য হতে পারে?"],
  environmental_surcharge: ["Could environmental surcharge apply?", "পরিবেশ সারচার্জ প্রযোজ্য হতে পারে?"],
  personal_vehicle_advance_tax: ["Is there personal vehicle advance tax?", "ব্যক্তিগত গাড়ির অগ্রিম Tax আছে?"],
  commercial_vehicle_or_vessel: ["Does commercial vehicle or vessel income apply?", "বাণিজ্যিক গাড়ি বা নৌযানের আয় আছে?"],
  foreign_or_treaty_income: ["Is there foreign or treaty income?", "বিদেশি বা করচুক্তির আয় আছে?"],
  unresolved_special_income: ["Is there another exemption or special income still to review?", "অন্য কোনো অব্যাহতি বা বিশেষ আয় যাচাই করা বাকি?"],
  losses_or_setoff: ["Are losses or loss offsets claimed?", "ক্ষতি বা ক্ষতির সমন্বয় দাবি করা হচ্ছে?"],
  turnover_or_special_sector: ["Could turnover or special sector tax apply?", "টার্নওভার বা বিশেষ খাতের Tax প্রযোজ্য হতে পারে?"],
  prior_rebate_recovery: ["Could an earlier rebate be recovered?", "আগের রেয়াত ফেরত দিতে হতে পারে?"],
  other_part2_donation_claims: ["Are there other Part 2 donation claims?", "দ্বিতীয় অংশের অন্য কোনো অনুদান দাবি আছে?"],
};
const qualifications = {
  woman: ["Woman", "নারী"], disability: ["Person with disability", "প্রতিবন্ধী ব্যক্তি"], third_gender: ["Third gender", "তৃতীয় লিঙ্গ"],
  gazetted_war_wounded_freedom_fighter: ["Gazetted war-wounded freedom fighter", "গেজেটভুক্ত যুদ্ধাহত মুক্তিযোদ্ধা"],
  gazetted_injured_july_2024_warrior: ["Gazetted injured July 2024 warrior", "গেজেটভুক্ত আহত জুলাই ২০২৪ যোদ্ধা"],
} as const;
const coverageHelp: Partial<Record<keyof Coverage, [string, string]>> = {
  wealth_surcharge: ["Check statutory net assets, ownership of multiple qualifying cars, or a large house property under the rules for this year.", "এই Tax বছরের নিয়ম অনুযায়ী ঘোষণাযোগ্য নিট সম্পদ, একাধিক যোগ্য গাড়ির মালিকানা বা বড় গৃহসম্পত্তি আছে কি না যাচাই করুন।"],
  environmental_surcharge: ["Review this if you own multiple qualifying vehicles. Check exclusions and vehicle classes in the official schedule.", "একাধিক যোগ্য গাড়ি থাকলে এটি যাচাই করুন। সরকারি তফসিলে গাড়ির শ্রেণি ও বাদ দেওয়ার নিয়ম দেখুন।"],
  personal_vehicle_advance_tax: ["Review any advance tax paid when registering or renewing a personal vehicle. Its treatment is separate from environmental surcharge.", "ব্যক্তিগত গাড়ির নিবন্ধন বা নবায়নের সময় দেওয়া অগ্রিম Tax যাচাই করুন। এর নিয়ম পরিবেশ সারচার্জ থেকে আলাদা।"],
  commercial_vehicle_or_vessel: ["Review tax and credit treatment for income from a commercial vehicle or vessel.", "বাণিজ্যিক গাড়ি বা নৌযানের আয়ে Tax ও Tax সমন্বয়ের নিয়ম যাচাই করুন।"],
};
const notAnswered = ["Not answered · usual case", "উত্তর নেই · সাধারণ নিয়ম"] as const;
/** The untouched annual assumption is a separate choice from explicit uncertainty. */
function PlanningAnswer({ t, defaulted, ...props }: Parameters<typeof Tri>[0] & { defaulted: boolean }) {
  return defaulted && props.value === "unknown" ? <Select {...props} value="" options={[
    ["", t(...notAnswered)],
    ["unknown", t("Not sure", "নিশ্চিত নই")], ["no", t("No", "না")], ["yes", t("Yes", "হ্যাঁ")],
  ]} onChange={(answer) => { if (answer === "unknown" || answer === "no" || answer === "yes") props.onChange(answer); }} /> : <Tri t={t} {...props} />;
}


function Description({ children, label = "More information / বিস্তারিত" }: { children: import("react").ReactNode; label?: string }) {
  return <span className={css.description}><TaxInfoTooltip ariaLabel={label}>{children}</TaxInfoTooltip></span>;
}

export type FormProps = { facts: Facts; change: (patch: Partial<Facts>) => void; selected: SelectedYear; locale: AppLocale; focusPath?: string; base?: TaxBreakdown; onEditStep?: (step: number) => void; filing?: FilingChoice[]; onFiling?: (choice: FilingChoice) => void };
export const newId = (prefix: string) => prefix + "-" + crypto.randomUUID();
const replaceAt = <T,>(values: T[], i: number, value: T) => values.map((item, index) => index === i ? value : item);
const removeAt = <T,>(values: T[], i: number) => values.filter((_, index) => index !== i);
const isQuickEntry = (item: Income) => (item.id === quickSalary && item.kind === "private_employment" && item.basis === "gross") || (item.id === quickOther && item.kind === "ordinary_other");
export function hasDetailedFacts(facts: Facts) {
  const p = facts.profile;
  return facts.income.some((row) => !isQuickEntry(row) || row.earned_on || (
    row.kind === "private_employment" && (
      hasMoney(row.excluded_group_insurance_benefit) || row.benefits_valuation_complete === "no"
    )
  )) ||
    facts.credits.length > 0 && !quickTaxCutEntry(facts) || facts.creditStatus !== "unknown" ||
    !!facts.filing && (facts.filing.return_from_abroad_exception !== "unknown" || facts.filing.extension_or_other_exception !== "unknown") ||
    facts.deductions.length > 0 || facts.investmentMode === "itemized" || facts.investmentMode === "categories" || facts.investments.length > 0 ||
    p.residence !== "resident" || p.entity !== "individual" || p.senior_qualified_for_year !== "no" ||
    p.eligible_disabled_dependents > 0 || p.new_taxpayer_floor === "yes" || p.first_return !== "unknown" ||
    Object.keys(qualifications).some((key) => p[key as keyof typeof qualifications]) ||
    Object.values(facts.coverage).some((answer) => answer === "yes");
}

const shortDate = (value: string, locale: AppLocale, options: Intl.DateTimeFormatOptions) =>
  new Date(value + "T00:00:00Z").toLocaleDateString(locale === "bn" ? "bn-BD" : "en-GB", { ...options, timeZone: "UTC" });
/** Asked only once Tax was cut, because that is when the filing date changes what is left. */
export function FilingTime({ facts, filing = [], onFiling, locale }: Pick<FormProps, "facts" | "filing" | "onFiling" | "locale">) {
  const t = translator(locale), id = useId();
  if (!onFiling || filing.length < 2 || !facts.credits.some((credit) => hasMoney(credit.amount)) && !filing.some((choice) => choice.selected && choice.late)) return null;
  return <div className={look.when}><span id={id}>{t("When will you file?", "কবে রিটার্ন দেবেন?")}</span>
    <div className={look.segments} role="group" aria-labelledby={id}>{filing.map((choice) => <button type="button" key={choice.start} aria-pressed={choice.selected} onClick={() => { if (!choice.selected) onFiling(choice); }}>
      {choice.late ? shortDate(choice.start, locale, { month: "short" }) + "–" + shortDate(choice.end, locale, { month: "short" })
        : t("By " + shortDate(choice.end, locale, { day: "numeric", month: "short" }), shortDate(choice.end, locale, { day: "numeric", month: "long" }) + "ের মধ্যে")}
    </button>)}</div></div>;
}

export function QuickForm({ facts, change, selected, locale, filing, onFiling, openDetailed, openInvestments, openPayments }: FormProps & { openDetailed: () => void; openInvestments?: () => void; openPayments?: () => void }) {
  const t = translator(locale);
  function setIncome(id: string, kind: "private_employment" | "ordinary_other", amount: string) {
    const current = facts.income.find((item) => item.id === id);
    if (current) {
      change({ income: !amount && !facts.credits.some((credit) => credit.income_id === id)
        ? facts.income.filter((item) => item.id !== id)
        : facts.income.map((item) => item.id === id ? { ...item, amount } : item) });
    } else if (amount) {
      const item = incomeEntry(kind, id, amount);
      change({ income: [...facts.income, item.kind === "ordinary_other"
        ? { ...item, ordinary_treatment_confirmed: "yes" } : item] });
    }
  }
  const existingSalary = facts.income.find(({ id }) => id === quickSalary);
  const existingOther = facts.income.find(({ id }) => id === quickOther);
  const richer = hasDetailedFacts(facts);
  return <div className="wealth-tax-quick">
    <h2 id="tax-v2-form-heading" className={look.srOnly} tabIndex={-1}>{t("Three yearly numbers, one quick picture", "তিনটি বার্ষিক তথ্য, এক নজরে হিসাব")}</h2>
    <div className={"wealth-form-grid " + look.fields}>
      {(!existingSalary || isQuickEntry(existingSalary)) && <Input money moneyLocale={locale} placeholder="0" label={t("Yearly private salary with bonus", "বোনাসসহ বছরের বেসরকারি বেতন")} help={t("Enter gross yearly pay including bonuses and taxable benefits, before deductions. We apply the employment exemption to work out taxable salary.", "বোনাস ও Taxable সুবিধাসহ Tax কাটার আগের মোট বার্ষিক বেতন দিন। চাকরির অব্যাহতি বাদ দিয়ে Taxable বেতন হিসাব হবে।")} path={existingSalary ? "income." + facts.income.indexOf(existingSalary) + ".amount" : "quick.salary"} value={existingSalary?.amount ?? ""} onChange={(v) => setIncome(quickSalary, "private_employment", v)} />}
      {(!existingOther || isQuickEntry(existingOther)) && <Input money moneyLocale={locale} placeholder="0" label={t("Other taxable income", "অন্য Taxable আয়")} help={t("Enter only confirmed ordinary taxable amounts after applicable exemptions and expenses. Use Detailed for special-rate, unsupported or unclassified income.", "প্রযোজ্য অব্যাহতি ও খরচ বাদ দিয়ে নিশ্চিত সাধারণ Taxable আয় দিন। বিশেষ হারের, অসমর্থিত বা শ্রেণি নির্ধারণ বাকি আয়ের জন্য বিস্তারিত হিসাব ব্যবহার করুন।")} path={existingOther ? "income." + facts.income.indexOf(existingOther) + ".amount" : "quick.other"} value={existingOther?.amount ?? "0"} onChange={(v) => setIncome(quickOther, "ordinary_other", v)} />}
      {facts.investmentMode === "aggregate" && <Aggregate facts={facts} change={change} t={t} locale={locale} />}
      {facts.investmentMode !== "aggregate" && <div className={css.quickInvestmentSummary}><span>{t("Investments from Detailed", "বিস্তারিত অংশের বিনিয়োগ")}</span><strong>{facts.investmentMode === "categories" ? bdt(sumMoney(Object.values(facts.categoryAmounts ?? {}).filter(validMoney)), locale) : facts.investments.every((item) => validMoney(item.amount)) ? bdt(sumMoney(facts.investments.map((item) => item.amount)), locale) : "—"}</strong><button type="button" className={css.optionalAction} onClick={openInvestments ?? openDetailed}>{t("Review category amounts", "শ্রেণির অঙ্ক দেখুন")} ↗</button></div>}
    </div>
    {selected.identity.supports_settlement && <QuickTaxCut facts={facts} change={change} selected={selected} locale={locale} filing={filing} onFiling={onFiling} openPayments={openPayments ?? openDetailed} />}
    {richer && <button type="button" className={look.link} onClick={openDetailed}>{t("Your Detailed entries count here too", "বিস্তারিত অংশের তথ্যও এখানে ধরা আছে")} →</button>}
  </div>;
}
/** Optional: in Quick it stays one line until the person needs it. In Detailed it is a row of its own. */
export function QuickTaxCut({ facts, change, selected, locale, filing, onFiling, openPayments, detailed = false }: Pick<FormProps, "facts" | "change" | "selected" | "locale" | "filing" | "onFiling"> & { openPayments: () => void; detailed?: boolean }) {
  const t = translator(locale), entry = quickTaxCutEntry(facts), root = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(!!entry);
  const toggle = (next: boolean) => {
    setOpen(next);
    requestAnimationFrame(() => root.current?.querySelector<HTMLElement>(next ? "input" : "button")?.focus());
  };
  const time = <FilingTime facts={facts} filing={filing} onFiling={onFiling} locale={locale} />;
  const field = <Input money moneyLocale={locale} placeholder="0" label={t("Tax already cut", "আগে কাটা Tax")} tooltipLabel={t("Where to find it", "কোথায় পাবেন")} tooltip={t("It is on your salary certificate.", "বেতনের সনদে লেখা থাকে।")} path="credits.0.amount" value={entry?.amount ?? ""} onChange={(amount) => change(withQuickTaxCut(facts, selected.identity.assessment_year, amount))} />;
  const several = facts.credits.length > 0 && !entry && <div className={css.quickInvestmentSummary}><span>{t("Tax already paid", "আগে দেওয়া Tax")}</span>
    <strong>{facts.credits.every((credit) => validMoney(credit.amount)) ? bdt(sumMoney(facts.credits.map((credit) => credit.amount)), locale) : "—"}</strong>
    <button type="button" className={css.optionalAction} onClick={openPayments}>{t("Review payments", "পরিশোধ দেখুন")} ↗</button></div>;
  if (detailed) return <section className={look.source + " " + look.taxCut + (facts.credits.some((credit) => hasMoney(credit.amount)) ? " " + look.sourceOn : "")} aria-label={t("Tax already paid", "আগে দেওয়া Tax")}>
    <header><IconBox name="tax" /><div><h3>{t("Has Tax been cut already?", "আগে Tax কাটা হয়েছে?")}</h3><small>{t("Then see only what is left to pay", "তাহলে বাকি কত, সেটাই দেখবেন")}</small></div></header>
    {several || field}{time}
    <button type="button" className={look.link} onClick={openPayments}>{t("Other Tax payments and filing date", "অন্য Tax পরিশোধ ও রিটার্নের তারিখ")} →</button>
  </section>;
  if (several) return <>{several}{time}</>;
  return <div ref={root}>{open || entry ? <>
    <div className={look.fields}>{field}</div>{time}
    <button type="button" className={look.link} aria-label={t("Remove tax already cut", "আগে কাটা Tax সরান")} onClick={() => { if (entry) change(withQuickTaxCut(facts, selected.identity.assessment_year, "")); toggle(false); }}>− {t("Remove Tax already cut", "কাটা Tax সরান")}</button>
  </> : <><button type="button" className={look.link} onClick={() => toggle(true)}>+ {t("Tax already cut from salary?", "বেতন থেকে Tax কাটা হয়েছে?")}</button>{time}</>}</div>;
}
function Aggregate({ facts, change, t, locale, detailed = false }: Pick<FormProps, "facts" | "change"> & { t: Text; locale?: AppLocale; detailed?: boolean }) {
  return <Input money moneyLocale={locale} placeholder="0" label={detailed ? t("Total eligible Investment", "মোট যোগ্য Investment") : t("Eligible Investment so far", "এ পর্যন্ত যোগ্য Investment")} tooltipLabel={t("More about eligible investments", "যোগ্য বিনিয়োগ সম্পর্কে আরও জানুন")} tooltip={t("Enter only the part that counts after each type's limit. Detailed applies the DPS, insurance and savings-certificate limits for you.", "প্রতিটি ধরনের সীমার পর যতটুকু ধরা হয় শুধু সেটুকু দিন। বিস্তারিত হিসাবে DPS, বীমা ও সঞ্চয়পত্রের সীমা নিজে থেকেই ধরা হয়।")} path="investments.amount" value={facts.aggregate} onChange={(aggregate) => change({ aggregate, aggregateConfirmed: true })} />;
}
export function ProfileStep({ facts, change, selected, locale }: FormProps) {
  const t = translator(locale), p = facts.profile;
  const update = (patch: Partial<Profile>) => change({ profile: { ...p, ...patch }, answeredPaths: [...new Set([...(facts.answeredPaths ?? []), ...Object.keys(patch).map(key=>"profile."+key)])] });
  // Only what the person marked needs review. Unanswered questions already take the usual case.
  const special = Object.entries(facts.coverage).filter(([key]) => key !== "other_part2_donation_claims");
  const toReview = special.filter(([key, value]) => value === "yes" || value === "unknown" && facts.answeredPaths?.includes("coverage." + key)).length;
  const scopeStatus = toReview ? toReview.toLocaleString(locale === "bn" ? "bn-BD" : "en-US") + (toReview === 1 ? t(" question to review", "টি প্রশ্ন যাচাই বাকি") : t(" questions to review", "টি প্রশ্ন যাচাই বাকি"))
    : special.every(([, value]) => value === "no") ? t("No special situation", "বিশেষ পরিস্থিতি নেই") : t("No special situation assumed", "বিশেষ পরিস্থিতি নেই ধরা হয়েছে");
  return <div className={css.stack}>
    <div className={look.hint}><h2 id="tax-v2-form-heading" tabIndex={-1}>{t("Tap what applies to you, or go on", "যা প্রযোজ্য তাতে চাপুন, নাহলে এগিয়ে যান")}</h2><Description>{t("Select only applicable qualifications. Senior means qualified for the age 65+ threshold for this income period. The highest applicable threshold is used; category thresholds are not added together. Amounts come from the active rules.", "শুধু প্রযোজ্য যোগ্যতা বেছে নিন। প্রবীণ বলতে এই আয়কালে ৬৫+ বয়সের Tax-free সীমার যোগ্য বোঝায়। প্রযোজ্য সর্বোচ্চ সীমাটি নেওয়া হয়; শ্রেণির সীমা যোগ করা হয় না। অঙ্ক সক্রিয় নিয়ম থেকে আসে।")}</Description></div>
    <div className="wealth-tax-about-stack"><div className="wealth-tax-about-card-grid" role="group" aria-label={t("Special taxpayer categories", "বিশেষ শ্রেণির Taxpayer")}>
      {(["woman", "senior", "disability", "gazetted_war_wounded_freedom_fighter", "third_gender", "gazetted_injured_july_2024_warrior"] as const).map((key) => {
        if (key === "senior") return <div key={key} className={css.seniorCard} data-path="profile.senior_qualified_for_year"><button type="button" aria-label={t("Senior Citizen · 65+", "প্রবীণ · ৬৫+") + " · " + bdt(selected.rules.thresholds.woman_or_senior, locale)} aria-pressed={p.senior_qualified_for_year === "yes"} className={`wealth-tax-taxpayer-card ${p.senior_qualified_for_year === "yes" ? "wealth-tax-taxpayer-card-active" : ""}`} onClick={() => update({ senior_qualified_for_year: p.senior_qualified_for_year === "yes" ? "no" : "yes" })}>
        <span className="wealth-tax-taxpayer-card-icon-box" aria-hidden="true"><img className="wealth-tax-taxpayer-card-icon" src="/images/wealth/taxpayer-categories/senior.png" alt="" /></span>
        <span className="wealth-tax-taxpayer-card-copy"><span className="wealth-tax-taxpayer-card-title">{t("Senior Citizen · 65+", "প্রবীণ · ৬৫+")}</span><span className="wealth-tax-taxpayer-card-subtitle">{bdt(selected.rules.thresholds.woman_or_senior, locale)}</span></span>
        <span className="wealth-tax-taxpayer-card-check" aria-hidden="true">{p.senior_qualified_for_year === "yes" ? "✓" : ""}</span>
      </button></div>;
        const image = key === "woman" ? "woman" : key === "disability" ? "disability" : key === "third_gender" ? null : "freedom-fighter";
        return <button type="button" key={key} aria-label={t(qualifications[key][0], qualifications[key][1])} aria-pressed={p[key]} className={`wealth-tax-taxpayer-card ${p[key] ? "wealth-tax-taxpayer-card-active" : ""}`} data-path={"profile." + key} onClick={() => update({ [key]: !p[key] })}>
          <span className="wealth-tax-taxpayer-card-icon-box" aria-hidden="true">{image ? <img className="wealth-tax-taxpayer-card-icon" src={`/images/wealth/taxpayer-categories/${image}.png`} alt="" /> : "⚧"}</span>
          <span className="wealth-tax-taxpayer-card-copy"><span className="wealth-tax-taxpayer-card-title">{t(qualifications[key][0], qualifications[key][1])}</span><span className="wealth-tax-taxpayer-card-subtitle">{bdt(key === "woman" ? selected.rules.thresholds.woman_or_senior : key === "disability" || key === "third_gender" ? selected.rules.thresholds.disability_or_third_gender : selected.rules.thresholds.gazetted_war_wounded_or_injured_july_warrior, locale)}</span></span>
          <span className="wealth-tax-taxpayer-card-check" aria-hidden="true">{p[key] ? "✓" : ""}</span>
        </button>;
      })}

    </div></div>
    <details className={css.scopedDisclosure} open={p.residence !== "resident" || p.entity !== "individual" || Object.entries(facts.coverage).some(([key,value]) => key !== "other_part2_donation_claims" && (value === "yes" || value === "unknown" && facts.answeredPaths?.includes("coverage."+key)))}>
      <summary>{t("Special circumstances", "বিশেষ পরিস্থিতি")}{p.new_taxpayer_floor !== "unknown" ? t(" · New-taxpayer minimum: ", " · নতুন Taxpayer-এর ন্যূনতম Tax: ") + (p.new_taxpayer_floor === "yes" ? t("Yes", "হ্যাঁ") : t("No", "না")) : facts.answeredPaths?.includes("profile.new_taxpayer_floor") ? t(" · Minimum Tax eligibility unresolved", " · ন্যূনতম Tax-এর যোগ্যতা অনিশ্চিত") : ""}{p.eligible_disabled_dependents > 0 ? " · " + p.eligible_disabled_dependents + t(" dependent claims", " নির্ভরশীলের দাবি") : ""} <small>{[...(p.residence === "resident" ? [] : [p.residence === "non_resident" ? t("Non-resident", "অনিবাসী") : t("Residence unresolved", "নিবাস অনিশ্চিত")]), ...(p.entity === "individual" ? [] : [p.entity]), scopeStatus].join(" · ")}</small></summary>
      <h3>{t("Minimum Tax and dependents", "ন্যূনতম Tax ও নির্ভরশীল")}</h3>    <div className={css.fields}>
      <PlanningAnswer defaulted={!facts.answeredPaths?.includes("profile.new_taxpayer_floor")} t={t} label={t("Eligible for the new taxpayer minimum?", "নতুন Taxpayer-এর ন্যূনতম Tax-এর যোগ্য?")} path="profile.new_taxpayer_floor" help={t(
        "Above your applicable tax-free threshold, the new taxpayer minimum is " + bdt(selected.rules.minimum_tax.eligible_new_taxpayer, locale) + " if you meet the statutory conditions; otherwise the ordinary minimum is " + bdt(selected.rules.minimum_tax.ordinary, locale) + ". A new TIN or first use of this planner does not confirm eligibility. Choose Not sure if unverified.",
        "প্রযোজ্য Tax-free সীমার ওপরে আইনি শর্ত পূরণ হলে নতুন Taxpayer-এর ন্যূনতম Tax " + bdt(selected.rules.minimum_tax.eligible_new_taxpayer, locale) + "; অন্যথায় সাধারণ ন্যূনতম Tax " + bdt(selected.rules.minimum_tax.ordinary, locale) + "। নতুন টিআইএন বা প্রথমবার এই হিসাব ব্যবহার যোগ্যতা নিশ্চিত করে না। যাচাই না হলে ‘নিশ্চিত নই’ বেছে নিন।"
      )} value={p.new_taxpayer_floor} onChange={(new_taxpayer_floor) => update({ new_taxpayer_floor })} />
      <Input type="number" min="0" max="100" label={t("Eligible disabled dependents", "যোগ্য প্রতিবন্ধী নির্ভরশীলের সংখ্যা")} path="profile.eligible_disabled_dependents" value={String(p.eligible_disabled_dependents)} onChange={(v) => { if (/^\d{0,3}$/.test(v) && Number(v) <= 100) update({ eligible_disabled_dependents: Number(v) }); }} />
      {p.eligible_disabled_dependents > 0 && <Tri t={t} label={t("Confirmed no duplicate dependent claim?", "একই নির্ভরশীলের জন্য দ্বৈত দাবি নেই?")} path="profile.no_duplicate_dependent_claim" value={p.no_duplicate_dependent_claim} onChange={(no_duplicate_dependent_claim) => update({ no_duplicate_dependent_claim })} />}
    </div>
      <h3>{t("Residence and taxpayer type", "নিবাস ও Taxpayer-এর ধরন")}</h3><div className={css.fields}>      <Select label={t("Tax residence", "Tax নিবাস")} path="profile.residence" value={p.residence} onChange={(residence) => update({ residence })} options={[["resident", t("Resident", "নিবাসী")], ["non_resident", t("Non-resident", "অনিবাসী")], ["unknown", t("Not sure", "নিশ্চিত নই")]]} />
      <Select label={t("Taxpayer type", "Taxpayer-এর ধরন")} path="profile.entity" value={p.entity} onChange={(entity) => update({ entity })} options={[["individual", t("Individual", "ব্যক্তি")], ["huf", t("Hindu undivided family", "হিন্দু অবিভক্ত পরিবার")], ["company", t("Company", "কোম্পানি")], ["other", t("Other", "অন্যান্য")]]} />
</div>
      <p className={css.scopeNote}>{t("These checks protect the estimate. Unanswered items remain assumptions; Yes or Not sure may require separate review.", "হিসাবের প্রযোজ্যতা যাচাইয়ের প্রশ্ন। উত্তর না দেওয়া তথ্য ধারণা হিসেবে থাকে; হ্যাঁ বা নিশ্চিত নই হলে আলাদা যাচাই লাগতে পারে।")}</p>
      {([
        [t("Assets and vehicles", "সম্পদ ও গাড়ি"), ["wealth_surcharge", "environmental_surcharge", "personal_vehicle_advance_tax", "commercial_vehicle_or_vessel"]],
        [t("Income and business scope", "আয় ও ব্যবসার প্রযোজ্যতা"), ["foreign_or_treaty_income", "unresolved_special_income", "losses_or_setoff", "turnover_or_special_sector"]],
        [t("Earlier rebate", "আগের রেয়াত"), ["prior_rebate_recovery"]],
      ] as [string, (keyof Coverage)[]][]).map(([title,keys]) => <fieldset className={css.screenGroup} key={title}><legend>{title}</legend><div className={css.coverageFields}>{keys.map(key => <PlanningAnswer key={key} t={t} defaulted={!facts.answeredPaths?.includes("coverage."+key)} label={t(...coverageNames[key])} help={coverageHelp[key] && t(...coverageHelp[key]!)} path={"coverage."+key} value={facts.coverage[key]} onChange={answer => change({coverage:{...facts.coverage,[key]:answer},answeredPaths:[...new Set([...(facts.answeredPaths ?? []),"coverage."+key])]})}/>)}</div></fieldset>)}
      <InfoDialog title={t("Official minimum tax, surcharge and vehicle sources", "ন্যূনতম Tax, সারচার্জ ও গাড়ির সরকারি উৎস")} icon="§"><RuleSources rules={selected.rules} ruleId="tax.minimum" t={t}/><RuleSources rules={selected.rules} ruleId="scope.wealth_and_vehicle" t={t}/></InfoDialog>
    </details>
  </div>;
}

const expenseNames: Record<FinancialExpense["kind"], [string, string]> = {
  bank_or_finance_charge: ["Bank or finance company charge against interest or profit", "সুদ বা মুনাফার বিপরীতে ব্যাংক বা আর্থিক প্রতিষ্ঠানের চার্জ"],
  borrowing_interest: ["Interest paid on money borrowed solely to earn this income", "শুধু এই আয় অর্জনের জন্য নেওয়া ঋণে পরিশোধিত সুদ"],
  direct_expense: ["Other expense incurred solely and directly to earn this income", "শুধু ও সরাসরি এই আয় অর্জনের জন্য অন্যান্য ব্যয়"],
};

function FinancialExpenses({ locale, entry, update, path, t, selected }: {
  entry: Extract<Income, { eligible_treatment_confirmed: unknown }>; update: (entry: Income) => void;
  path: string; t: Text; selected: SelectedYear; locale: AppLocale;
}) {
  const expenses = entry.expenses ?? [];
  const options = (Object.keys(expenseNames) as FinancialExpense["kind"][])
    .filter((kind) => kind !== "bank_or_finance_charge" || entry.kind !== "domestic_dividend")
    .map((kind) => [kind, t(...expenseNames[kind])] as const);
  const change = (next: FinancialExpense[]) => update({ ...entry, expenses: next });
  return <div className={css.stack} data-path={path + ".expenses"}>
    <Description>{t(
      "Enter only allowable expenses for this income under sections 64–65, once each. Exclude income tax, personal or capital expenses, and other disallowed costs. Enter withholding separately under Credits.",
      "ধারা ৬৪–৬৫ অনুযায়ী এই আয়ের জন্য অনুমোদিত ব্যয় একবার করে দিন। Income Tax, ব্যক্তিগত বা মূলধনি ব্যয় এবং অন্যান্য অননুমোদিত খরচ বাদ দিন। উৎসে কাটা Tax আলাদাভাবে Tax সমন্বয় অংশে দিন।"
    )}</Description>
    <InfoDialog title={t("Official guidance on financial expenses", "আর্থিক পরিসম্পদের ব্যয়ের সরকারি নির্দেশনা")} icon="§">
      <RuleSources rules={selected.rules} ruleId={entry.kind === "domestic_dividend" ? "income.dividend" : "income.ordinary"} t={t} provision="sections 64 and 65" />
    </InfoDialog>
    {expenses.map((expense, i) => <div className={css.detail + " " + css.stack} key={expense.id}>
      <Select label={t("Expense type", "ব্যয়ের ধরন")} path={path + ".expenses." + i + ".kind"} options={options} value={expense.kind} onChange={(kind) => change(replaceAt(expenses, i, { ...expense, kind, qualification: "unknown" }))} />
      <Input money moneyLocale={locale} label={t("Expense amount", "ব্যয়ের অঙ্ক")} path={path + ".expenses." + i + ".amount"} value={expense.amount} onChange={(amount) => change(replaceAt(expenses, i, { ...expense, amount }))} />
      {expense.qualification === "unknown" && <p className={css.creditNote}>{t("Not deducted until you say this expense qualifies.", "যোগ্য বলে নিশ্চিত না করা পর্যন্ত এই ব্যয় বাদ যাবে না।")}</p>}
      <Tri t={t} label={t("Deductible for this source under sections 64–65?", "ধারা ৬৪–৬৫ অনুযায়ী এই উৎস থেকে বিয়োজনযোগ্য?")} path={path + ".expenses." + i + ".qualification"} value={expense.qualification} onChange={(qualification) => change(replaceAt(expenses, i, { ...expense, qualification }))} />
      <Button onClick={() => change(removeAt(expenses, i))}>{t("Remove expense", "ব্যয় সরান")}</Button>
    </div>)}
    <Button disabled={expenses.length >= 12} onClick={() => change([...expenses, { id: newId("expense"), kind: options[0][0], amount: "", qualification: "unknown" }])}>{t("Add financial expense", "আর্থিক ব্যয় যোগ করুন")}</Button>
  </div>;
}

function IncomeFields({ entry, update, path, t, selected, locale, assumed, blank = false }: { blank?: boolean; entry: Income; update: (entry: Income, answered?: string) => void; path: string; t: Text; selected: SelectedYear; locale: AppLocale; assumed: string[] }) {
  const common = (field: string) => ({ t, defaulted: assumed.includes(field) });
  const unanswered = (field: string): [string, string][] => assumed.includes(field) ? [["", t(...notAnswered)]] : [];
  const [showDetails, setShowDetails] = useState<boolean | null>(null);
  const fullRent = entry.kind === "ordinary_rent" && entry.basis === "gross";
  const savedDetails = !!entry.earned_on || entry.basis === "precomputed_taxable" && (entry.kind === "private_employment" || entry.kind === "ordinary_rent")
    || entry.kind === "private_employment" && hasMoney(entry.excluded_group_insurance_benefit)
    || "expenses" in entry && !!entry.expenses?.length
    || entry.kind === "ordinary_business" && entry.gross_receipts !== null
    || Object.values(entry).some(value => value === "yes" || value === "no");
  return <div className={css.fields + " " + look.entry}>
    <Input money moneyLocale={locale} placeholder="0" label={fullRent ? t("Full yearly rent", "বছরের মোট ভাড়া") : entry.basis === "gross" ? t("Total annual income", "মোট বার্ষিক আয়") : t("Taxable amount for the year", "বছরের Taxable অঙ্ক")} tooltip={fullRent ? t("All rent for the year, before any repair, tax or other cost. For a shop or office, open Source details.", "মেরামত, Tax বা অন্য খরচ বাদ দেওয়ার আগের পুরো বছরের ভাড়া। দোকান বা অফিস হলে উৎসের বিস্তারিত দেখুন।") : entry.basis === "gross" ? t("Before tax deductions, including bonuses and taxable benefits. The planner applies supported exemptions.", "Tax কাটার আগের মোট, বোনাস ও Taxable সুবিধাসহ। প্রযোজ্য অব্যাহতি হিসাব হবে।") : t("Enter the taxable amount after allowable expenses and exemptions, before withholding. Special or unclassified income needs separate review.", "অনুমোদিত খরচ ও অব্যাহতি বাদ দেওয়ার পর Taxable অঙ্ক দিন। বিশেষ বা অশ্রেণিবদ্ধ আয় আলাদা যাচাই প্রয়োজন।")} path={path + ".amount"} value={entry.amount} onChange={(amount) => update({ ...entry, amount })} />
    {!blank && <>{fullRent && <p className={css.incomeNote}>{t("25% comes off for upkeep of a home.", "বাসা হলে মেরামতের ২৫% বাদ যাবে।")}</p>}
    <button type="button" className={look.link} aria-expanded={showDetails ?? savedDetails} onClick={() => setShowDetails(!(showDetails ?? savedDetails))}>{t("Source details", "উৎসের বিস্তারিত")}</button>
    <details className={css.sourceDetails} open={showDetails ?? savedDetails} onToggle={event => { if (event.currentTarget.open) setShowDetails(true); }}><summary>{t("Source details", "উৎসের বিস্তারিত")}</summary><Input type="date" label={t("Income date (optional for annual totals)", "আয়ের তারিখ (বার্ষিক মোটে ঐচ্ছিক)")} path={path + ".earned_on"} min={selected.identity.income_period_start} max={selected.identity.income_period_end} value={entry.earned_on ?? ""} onChange={(v) => update({ ...entry, earned_on: v || null })} />
    {entry.kind === "private_employment" && <>
      <Select label={t("Salary basis", "বেতনের ভিত্তি")} path={path + ".basis"} value={entry.basis} options={[["gross", t("Gross, including bonuses", "বোনাসসহ মোট")], ["precomputed_taxable", t("Already taxable", "আগে হিসাব করা Taxable অঙ্ক")]]} onChange={(basis) => update({ ...entry, basis, excluded_group_insurance_benefit: basis === "gross" ? entry.excluded_group_insurance_benefit : "0" })} />
      {entry.basis === "gross" && <>
        <Input money moneyLocale={locale} label={t("Verified exempt group insurance included above", "উপরের মোটে থাকা যাচাইকৃত Tax-free গ্রুপ বীমা")} path={path + ".excluded_group_insurance_benefit"} value={entry.excluded_group_insurance_benefit} onChange={(excluded_group_insurance_benefit) => update({ ...entry, excluded_group_insurance_benefit: excluded_group_insurance_benefit || "0" })} />
        <PlanningAnswer {...common("benefits_valuation_complete")} label={t("All noncash employment benefits valued?", "চাকরির নগদবহির্ভূত সুবিধার মূল্য নির্ধারণ হয়েছে?")} path={path + ".benefits_valuation_complete"} value={entry.benefits_valuation_complete} onChange={(benefits_valuation_complete) => update({ ...entry, benefits_valuation_complete }, "benefits_valuation_complete")} />
      </>}
    </>}
    {entry.kind === "ordinary_rent" && <Select label={t("Rent basis", "ভাড়ার ভিত্তি")} path={path + ".basis"} value={entry.basis} options={[["gross", t("Full rent of a home", "বাসার মোট ভাড়া")], ["precomputed_taxable", t("Already taxable", "আগে হিসাব করা Taxable অঙ্ক")]]} onChange={(basis) => update({ ...entry, basis })} />}
    {"ordinary_treatment_confirmed" in entry && <PlanningAnswer {...common("ordinary_treatment_confirmed")} label={fullRent ? t("Ordinary rent, with no special terms?", "সাধারণ ভাড়া, বিশেষ কোনো শর্ত নেই?") : t("Ordinary treatment and taxable amount confirmed?", "সাধারণ Tax-এর নিয়ম ও Taxable অঙ্ক নিশ্চিত?")} path={path + ".ordinary_treatment_confirmed"} value={entry.ordinary_treatment_confirmed} onChange={(ordinary_treatment_confirmed) => update({ ...entry, ordinary_treatment_confirmed }, "ordinary_treatment_confirmed")} />}
    {entry.kind === "ordinary_business" && <>
      <Input money moneyLocale={locale} label={t("Gross receipts before business deductions", "ব্যবসার খরচ বাদ দেওয়ার আগের মোট প্রাপ্তি")} path={path + ".gross_receipts"} value={entry.gross_receipts ?? ""} onChange={(v) => update({ ...entry, gross_receipts: v || null })} />
      <Select label={t("Business regime", "ব্যবসার Tax-এর ধরন")} path={path + ".business_type"} value={assumed.includes("business_type") ? "" : entry.business_type} onChange={(business_type) => { if (business_type) update({ ...entry, business_type: business_type as typeof entry.business_type }, "business_type"); }} options={[...unanswered("business_type"), ["unknown", t("Not sure", "নিশ্চিত নই")], ["ordinary", t("Ordinary", "সাধারণ")], ["special_sector", t("Special sector", "বিশেষ খাত")]]} />
    </>}
    {"eligible_treatment_confirmed" in entry && <>
      <PlanningAnswer {...common("eligible_treatment_confirmed")} label={t("Gross income and tax treatment confirmed?", "মোট আয় ও Tax-এর নিয়ম নিশ্চিত?")} path={path + ".eligible_treatment_confirmed"} value={entry.eligible_treatment_confirmed} onChange={(eligible_treatment_confirmed) => update({ ...entry, eligible_treatment_confirmed }, "eligible_treatment_confirmed")} />
      <FinancialExpenses locale={locale} entry={entry} update={update} path={path} t={t} selected={selected} />
    </>}
    {entry.kind === "listed_gain" && <>
      <Select label={t("Instrument sold", "বিক্রি করা সম্পদ")} path={path + ".instrument"} value={assumed.includes("instrument") ? "" : entry.instrument} options={[...unanswered("instrument"), ["unknown", t("Not sure", "নিশ্চিত নই")], ["listed_share", t("Listed share", "তালিকাভুক্ত শেয়ার")], ["eligible_listed_fund", t("Eligible listed fund", "যোগ্য তালিকাভুক্ত ফান্ড")], ["other", t("Other", "অন্যান্য")]]} onChange={(instrument) => { if (instrument) update({ ...entry, instrument: instrument as typeof entry.instrument }, "instrument"); }} />
      <PlanningAnswer {...common("realized")} label={t("Gain realized through a sale?", "বিক্রির মাধ্যমে লাভ হয়েছে?")} path={path + ".realized"} value={entry.realized} onChange={(realized) => update({ ...entry, realized }, "realized")} />
      <PlanningAnswer {...common("qualifying_disposal_confirmed")} label={t("Qualifying disposal confirmed?", "বিক্রির যোগ্যতা নিশ্চিত?")} path={path + ".qualifying_disposal_confirmed"} value={entry.qualifying_disposal_confirmed} onChange={(qualifying_disposal_confirmed) => update({ ...entry, qualifying_disposal_confirmed }, "qualifying_disposal_confirmed")} />
      <PlanningAnswer {...common("sponsor_director_or_placement_holder")} label={t("Sponsor, director or placement holder?", "স্পনসর, পরিচালক বা প্লেসমেন্টধারী?")} path={path + ".sponsor_director_or_placement_holder"} value={entry.sponsor_director_or_placement_holder} onChange={(sponsor_director_or_placement_holder) => update({ ...entry, sponsor_director_or_placement_holder }, "sponsor_director_or_placement_holder")} />
      {entry.instrument === "eligible_listed_fund" && <PlanningAnswer {...common("fund_excess_special_rate_confirmed")} label={t("Special rate on gains above the exemption verified?", "Tax-free সীমার বেশি লাভের বিশেষ হার যাচাই করা হয়েছে?")} path={path + ".fund_excess_special_rate_confirmed"} value={entry.fund_excess_special_rate_confirmed} onChange={(fund_excess_special_rate_confirmed) => update({ ...entry, fund_excess_special_rate_confirmed }, "fund_excess_special_rate_confirmed")} />}
    </>}
    </details></>}
  </div>;
}
const incomeIcons: Partial<Record<Income["kind"], PlannerIconName>> = { private_employment: "job", government_employment: "bank", ordinary_rent: "home", ordinary_business: "shop", bank_interest: "percent", fdr_profit: "percent", dps_profit: "calendar", savings_certificate_profit: "certificate", domestic_dividend: "shares", listed_gain: "shares" };
/** The everyday sources are always on screen, ready to fill in. */
const everydaySources: Income["kind"][] = ["private_employment", "ordinary_rent", "ordinary_business", "bank_interest", "government_employment"];
export function IncomeStep({ facts, change, selected, locale, focusPath }: FormProps) {
  const t = translator(locale);
  const [kind, setKind] = useState<Income["kind"]>("fdr_profit");
  const [added, setAdded] = useState<string>();
  const [blocked, setBlocked] = useState<string>();
  const list = useRef<HTMLDivElement>(null);
  const present = facts.income.some((entry) => entry.id === added);
  useEffect(() => {
    if (!added || !present) return;
    focusField(list.current, "income." + facts.income.findIndex((entry) => entry.id === added) + ".amount");
    setAdded(undefined);
    // Only a newly added source takes the cursor.
  }, [added, present]);
  const newEntryId = (next: Income["kind"]) => {
    const usual = next === "private_employment" ? quickSalary : next === "ordinary_other" ? quickOther : undefined;
    return usual && !facts.income.some((entry) => entry.id === usual) ? usual : newId("income");
  };
  function add(next: Income["kind"]) {
    const id = newEntryId(next);
    change({ income: [...facts.income, incomeEntry(next, id)] });
    setAdded(id);
  }
  // Each everyday card shows the first entry of its kind, or stands empty. It keeps its place and the cursor either way.
  const everyday = everydaySources.map((source) => ({ key: source as string, i: facts.income.findIndex((entry) => entry.kind === source), blank: incomeEntry(source, "new-" + source) }));
  const rows = [...everyday, ...facts.income.flatMap((entry, i) => everyday.some((row) => row.i === i) ? [] : [{ key: entry.id, i, blank: undefined }])];
  return <div className={css.stack}>
    <div className={look.hint}><h2 id="tax-v2-form-heading" tabIndex={-1}>{t("Enter yearly totals", "সারা বছরের মোট লিখুন")}</h2>
    <Description>{t("Use the full income period. Include bonuses with salary and enter withholding separately. For a business, enter the taxable profit you have already calculated. For a home you rent out, enter the full rent.", "পুরো আয়কালের তথ্য দিন। বেতনের সঙ্গে বোনাস দিন এবং উৎসে কাটা Tax আলাদা রাখুন। ব্যবসার ক্ষেত্রে আগে হিসাব করা Taxable মুনাফা দিন। বাসা ভাড়া দিলে মোট ভাড়া দিন।")}</Description></div>
    <div className={look.cards + " " + look.trio} ref={list}>
    {rows.map(({ key, i, blank }) => {
      const empty = i < 0, entry = empty ? blank! : facts.income[i];
      const path = empty ? "new-income." + entry.kind : "income." + i;
      const assumed = assumedIncomeFields(entry, facts.answeredPaths);
      const open = Object.entries(entry).some(([field, value]) => value === "unknown" && !assumed.includes(field) && !(field === "fund_excess_special_rate_confirmed" && "instrument" in entry && entry.instrument !== "eligible_listed_fund"));
      const linked = facts.credits.some((credit) => credit.income_id === entry.id);
      const status = focusPath?.startsWith(path + ".") ? t("Needs attention", "যাচাই প্রয়োজন") : reviewOnlyIncome.has(entry.kind) || open ? t("Conditions to review", "শর্ত যাচাই বাকি") : "";
      const update = (row: Income, answered?: string) => {
        if (empty) { if (row.amount) change({ income: [...facts.income, { ...row, id: newEntryId(row.kind) }] }); return; }
        // Clearing an everyday card empties it, instead of leaving an unfinished entry behind.
        const cleared = blank && !linked && JSON.stringify(row) === JSON.stringify(incomeEntry(row.kind, row.id));
        change({ income: cleared ? removeAt(facts.income, i) : replaceAt(facts.income, i, row),
          ...(answered ? { answeredPaths: [...new Set([...(facts.answeredPaths ?? []), "income." + row.id + "." + answered])] } : {}) });
      };
      return <article key={key} aria-label={t(...incomeNames[entry.kind])} className={look.source + (hasMoney(entry.amount) ? " " + look.sourceOn : "")} data-path={path}>
        <header><IconBox name={incomeIcons[entry.kind] ?? "wallet"} /><div><h3>{t(...incomeNames[entry.kind])}</h3>{status && <small>{status}</small>}</div></header>
        <IncomeFields entry={entry} blank={empty} locale={locale} selected={selected} t={t} path={path} assumed={assumed} update={update} />
        {!empty && <button type="button" className={look.remove} aria-label={t("Remove source", "উৎস সরান")} onClick={() => linked ? setBlocked(entry.id) : change({ income: removeAt(facts.income, i) })}>×</button>}
        {linked && blocked === entry.id && <p role="status" className={css.incomeNote}>{t("To remove this source, remove its tax payment first.", "এই উৎস সরাতে আগে এর কাটা Tax সরান।")}</p>}
        {reviewOnlyIncome.has(entry.kind) && <p className={css.notice}>{t("This source needs separate tax review. Entering an amount will pause the annual estimate; this planner cannot calculate this source yet.", "এই উৎসের জন্য আলাদা Tax পর্যালোচনা প্রয়োজন। অঙ্ক দিলে বার্ষিক হিসাব থামবে; পরিকল্পক এখনো এই উৎসের Tax হিসাব করতে পারে না।")}</p>}
      </article>;
    })}
      <section className={look.source + " " + look.another} aria-label={t("Another source", "অন্য উৎস")}>
        <header><IconBox name="add" /><div><h3>{t("Another source", "অন্য উৎস")}</h3></div></header>
        <div className={look.pick}><Select label={t("Source to add", "যোগ করার উৎস")} value={kind} options={incomeOptions(t)} onChange={setKind} />
          <button type="button" className={look.addButton} aria-label={t("Add income", "আয় যোগ করুন")} disabled={facts.income.length >= 100} onClick={() => add(kind)}>+ {t("Add", "যোগ")}</button></div>
        {reviewOnlyIncome.has(kind) && <p role="status" className={css.notice}>{t("Separate review required: this source is not calculated by the planner. Adding it will pause your estimate until it is reviewed or removed.", "আলাদা পর্যালোচনা প্রয়োজন: পরিকল্পক এই উৎসের Tax হিসাব করে না। এটি যোগ করলে পর্যালোচনা বা সরানো পর্যন্ত হিসাব থামবে।")}</p>}
      </section>
    </div>
  </div>;
}

export function categoryOptions(selected: SelectedYear, locale: AppLocale, current?: string, scenario = false) {
  const t = translator(locale);
  return [...selected.rules.investment_presentation]
    .filter((item) => item.category === current || (item.visible && (!scenario || selected.investment_policies.some((p) => p.category === item.category && p.policy !== "excluded" && p.policy !== "needs_review"))))
    .sort((a, b) => a.order - b.order)
    .map((item) => [item.category, (locale === "bn" ? item.label_bn : item.label_en) + (item.visible ? "" : t(" (retained entry)", " (আগের তথ্য)"))] as const);
}
export function InvestmentFields({ entry, path, selected, locale, update, scenario = false }: {
  entry: Investment; path: string; selected: SelectedYear; locale: AppLocale; update: (value: Investment) => void; scenario?: boolean;
}) {
  const t = translator(locale);
  const policy = selected.investment_policies.find((item) => item.category === entry.category);
  const cap = policy?.cap_group === "dps" ? selected.rules.dps_cap : policy?.cap_group === "government_securities" ? selected.rules.government_securities_cap : null;
  const insurance = entry.category === "life_insurance" || entry.category === "deferred_annuity";
  const split = entry.recognized_pf_contributions;
  return <div className={css.fields}>
    <Select label={t("Investment category", "বিনিয়োগের ধরন")} path={path + ".category"} value={entry.category} options={categoryOptions(selected, locale, entry.category, scenario)} onChange={(key) => update(investmentEntry(key, entry.id, entry.amount, entry.contributed_on))} />
    <Input money label={t("Contribution amount", "জমার পরিমাণ")} path={path + ".amount"} value={entry.amount} onChange={(amount) => update({ ...entry, amount })} help={cap ? t("Shared annual cap: ", "সম্মিলিত বার্ষিক সীমা: ") + bdt(cap, locale) : undefined} />
    <Input type="date" label={t("Contribution date", "জমার তারিখ")} path={path + ".contributed_on"} min={selected.identity.income_period_start} max={selected.identity.income_period_end} value={entry.contributed_on} onChange={(contributed_on) => update({ ...entry, contributed_on })} />
    <Tri t={t} label={t("Meets the rules for this category?", "এই শ্রেণির নিয়ম পূরণ করে?")} path={path + ".qualification"} value={entry.qualification} onChange={(qualification) => update({ ...entry, qualification })} />
    {(entry.category === "fund_unit_etf" || entry.category === "listed_security") && <Tri t={t} label={t("New contribution in this income period?", "এই আয়কালে নতুন বিনিয়োগ?")} path={path + ".new_investment"} value={entry.new_investment ?? "unknown"} onChange={(new_investment) => update({ ...entry, new_investment })} />}
    {!scenario && <Tri t={t} label={t("Encashed before the required maturity?", "নির্ধারিত মেয়াদের আগে ভাঙানো হয়েছে?")} path={path + ".premature_encashment"} value={entry.premature_encashment ?? "no"} onChange={(premature_encashment) => update({ ...entry, premature_encashment })} />}
    {insurance && <>
      <Select label={t("Insured person", "বীমাকৃত ব্যক্তি")} path={path + ".insured_relationship"} value={entry.insured_relationship ?? "unknown"} options={[["unknown", t("Not sure", "নিশ্চিত নই")], ["self", t("Self", "নিজে")], ["spouse", t("Spouse", "স্বামী বা স্ত্রী")], ["minor_child", t("Minor child", "অপ্রাপ্তবয়স্ক সন্তান")], ["other", t("Other", "অন্যান্য")]]} onChange={(insured_relationship) => update({ ...entry, insured_relationship })} />
      <Tri t={t} label={t("Paid and payable in Bangladesh?", "বাংলাদেশে দেওয়া ও প্রদেয়?")} path={path + ".paid_and_payable_in_bangladesh"} value={entry.paid_and_payable_in_bangladesh ?? "unknown"} onChange={(paid_and_payable_in_bangladesh) => update({ ...entry, paid_and_payable_in_bangladesh })} />
    </>}
    {entry.category === "life_insurance" && <>
      <Input money label={t("Actual sum assured, excluding bonus", "বোনাস ছাড়া প্রকৃত বীমাকৃত অঙ্ক")} path={path + ".actual_sum_assured_excluding_bonus"} value={entry.actual_sum_assured_excluding_bonus ?? ""} onChange={(v) => update({ ...entry, actual_sum_assured_excluding_bonus: v || null })} />
      <Input label={t("Policy nickname (e.g. policy-a)", "পলিসির ছোট নাম (যেমন policy-a)")} help={t("Use the same nickname for premiums on one policy. Avoid the real policy number.", "এক পলিসির সব প্রিমিয়ামে একই নাম দিন। আসল নম্বর দেবেন না।")} path={path + ".insurance_policy_id"} maxLength={80} value={entry.insurance_policy_id ?? ""} onChange={(v) => update({ ...entry, insurance_policy_id: v || null })} />
    </>}
    {entry.category === "recognized_pf" && <>
      <Check label={t("Enter annual employee and employer amounts", "কর্মী ও নিয়োগকর্তার বার্ষিক জমা আলাদা দিন")} checked={!!split} onChange={(checked) => update({ ...entry, certified_eligible_amount: null, recognized_pf_contributions: checked ? { fund_id: "", employee_annual: "", employer_annual: "" } : null })} />
      {split ? <>
        <Input label={t("Fund nickname", "তহবিলের ছোট নাম")} path={path + ".recognized_pf_contributions.fund_id"} value={split.fund_id} onChange={(fund_id) => update({ ...entry, recognized_pf_contributions: { ...split, fund_id } })} />
        <Input money label={t("Employee annual amount", "কর্মীর বার্ষিক জমা")} path={path + ".recognized_pf_contributions.employee_annual"} value={split.employee_annual} onChange={(employee_annual) => update({ ...entry, recognized_pf_contributions: { ...split, employee_annual } })} />
        <Input money label={t("Employer annual amount", "নিয়োগকর্তার বার্ষিক জমা")} path={path + ".recognized_pf_contributions.employer_annual"} value={split.employer_annual} onChange={(employer_annual) => update({ ...entry, recognized_pf_contributions: { ...split, employer_annual } })} />
      </> : <Input money label={t("Certified eligible amount", "সনদে উল্লেখিত যোগ্য অঙ্ক")} path={path + ".certified_eligible_amount"} value={entry.certified_eligible_amount ?? ""} onChange={(v) => update({ ...entry, certified_eligible_amount: v || null })} />}
    </>}
    {(entry.category === "approved_donation" || entry.category === "zakat") && <Select label={t("Approved recipient", "অনুমোদিত প্রাপক")} path={path + ".approval_id"} value={entry.approval_id ?? ""} onChange={(v) => update({ ...entry, approval_id: v || null })} options={[["", t("Choose a recipient", "প্রাপক বেছে নিন")], ...selected.rules.donation_approvals.filter((a) => a.category === entry.category).map((a) => [a.id, locale === "bn" ? a.label_bn : a.label_en] as const)]} />}
  </div>;
}
export function InvestmentsStep({ facts, change, selected, locale, base, focusPath, onEditStep, filing, onFiling }: FormProps) {
  const t = translator(locale), categories = categoryOptions(selected, locale);
  const openPayments = () => onEditStep?.(3), capped = base?.investments.filter((line) => hasMoney(line.excluded_amount)) ?? [];
  // The types stand open unless a total was typed. An untouched total counts as nothing yet.
  const [asTotal, setAsTotal] = useState(() => /[^0.,\s]/.test(facts.aggregate) || Object.values(facts.categoryAmounts ?? {}).some(hasMoney));
  const totalSelected = facts.investmentMode === "aggregate" && asTotal;
  const verified = facts.investmentMode === "itemized";
  const amounts = facts.categoryAmounts ?? {};
  const editorRoot = useRef<HTMLDivElement>(null);
  const previousIds = useRef(new Set(facts.investments.map((entry) => entry.id)));
  const previousDonationIds = useRef(new Set(facts.deductions.map((entry) => entry.id)));
  useEffect(() => {
    const added = facts.deductions.find((entry) => !previousDonationIds.current.has(entry.id));
    previousDonationIds.current = new Set(facts.deductions.map((entry) => entry.id));
    if (!added) return;
    const index = facts.deductions.findIndex((entry) => entry.id === added.id);
    const frame = requestAnimationFrame(() => editorRoot.current?.querySelector<HTMLInputElement>(`[data-path="income_deductions.${index}.amount"] input`)?.focus());
    return () => cancelAnimationFrame(frame);
  }, [facts.deductions]);
  useEffect(() => {
    const added = facts.investments.find((entry) => !previousIds.current.has(entry.id));
    previousIds.current = new Set(facts.investments.map((entry) => entry.id));
    if (!added) return;
    const index = facts.investments.findIndex((entry) => entry.id === added.id);
    const frame = requestAnimationFrame(() => {
      editorRoot.current?.querySelector<HTMLInputElement>(`[data-path="investments.entries.${index}.amount"] input`)?.focus();
    });
    return () => cancelAnimationFrame(frame);
  }, [facts.investments]);
  const eligible = categories.filter(([category]) => selected.investment_policies.some((policy) => policy.category === category && policy.policy !== "excluded" && policy.policy !== "needs_review"));
  const common = new Set(["dps", "life_insurance", "savings_certificate", "government_security", "recognized_pf", "government_pf", "listed_security", "fund_unit_etf"]);
  const lead = eligible.filter(([category]) => common.has(category));
  const more = lead.length ? eligible.filter(([category]) => !common.has(category)) : [];
  const shown = lead.length ? lead : eligible;
  const filledMoreIds = more.filter(([category]) => hasMoney(amounts[category] ?? "")).map(([category]) => category).join("|");
  const [moreOpen, setMoreOpen] = useState(filledMoreIds.length > 0);
  const moreKey = more.map(([category]) => category).join("|");
  useEffect(() => { if (filledMoreIds) setMoreOpen(true); }, [filledMoreIds]);
  useEffect(() => {
    if (focusPath && moreKey.split("|").some((category) => category && focusPath.includes(category))) setMoreOpen(true);
  }, [focusPath, moreKey]);
  const categoryTile = ([category, label]: readonly [string, string]) => {
    const policy = selected.investment_policies.find((item) => item.category === category)!;
    const cap = policy.cap_group === "dps" ? selected.rules.dps_cap : policy.cap_group === "government_securities" ? selected.rules.government_securities_cap : null;
    return <article key={category} aria-label={label} className={look.source + " " + look.tile + (hasMoney(amounts[category] ?? "") ? " " + look.sourceOn : "")}>
      <header><IconBox name={investmentIcon(category)} /><div><h3>{label}</h3>{cap && <small>{t("Shared cap ", "সম্মিলিত সীমা ")}{bdt(cap, locale)}</small>}</div></header>
      <Input money moneyLocale={locale} placeholder="0" label={t("Annual eligible amount", "বার্ষিক যোগ্য অঙ্ক")} ariaLabel={label + " · " + t("Annual eligible amount", "বার্ষিক যোগ্য অঙ্ক")} path={"planning-investments." + category} value={amounts[category] ?? ""} onChange={(amount) => { change({ investmentMode: "categories", categoryAmounts: { ...amounts, [category]: amount } }); }} tooltipLabel={label + t(" eligibility", " যোগ্যতা")} tooltip={cap ? (category === "dps" ? t("Your entered DPS amount counts up to the shared yearly cap: ", "আপনার দেওয়া DPS-এর অঙ্ক সম্মিলিত বার্ষিক সীমা পর্যন্ত ধরা হয়: ") : t("Shared yearly cap: ", "সম্মিলিত বার্ষিক সীমা: ")) + bdt(cap, locale) : t("Enter the eligible portion after the category's legal conditions, for the active income period. This is a planning assumption, not a verified filing claim.", "সক্রিয় আয়কালের জন্য শ্রেণির আইনি শর্তের পর যোগ্য অংশ দিন। এটি পরিকল্পনার ধারণা, যাচাইকৃত রিটার্ন দাবি নয়।")} />
    </article>;
  };
  return <div className={css.investmentLayout} ref={editorRoot}>
    <div className={look.between}><div className={look.hint}><h2 id="tax-v2-form-heading" tabIndex={-1}>{t("What you invested from July to June", "জুলাই থেকে জুনে যা Invest করেছেন")}</h2><Description>{t("For annual planning, enter eligible yearly amounts directly. DPS and government-security shared caps are applied automatically. For insurance, PF and approved donations, use the eligible portion after their conditions. Individual details can check eligibility for this annual estimate.", "বার্ষিক পরিকল্পনায় সরাসরি যোগ্য বার্ষিক অঙ্ক দিন। ডিপিএস ও সরকারি সিকিউরিটিজের সম্মিলিত সীমা স্বয়ংক্রিয়ভাবে প্রযোজ্য হবে। বীমা, পিএফ ও অনুমোদিত অনুদানে শর্তের পর যোগ্য অংশ দিন। এই বার্ষিক হিসাবের যোগ্যতা যাচাই করতে পৃথক জমার বিবরণ দেওয়া যায়।")}</Description></div>
      <div className={look.segments} role="group" aria-label={t("How to enter it", "কীভাবে লিখবেন")}>
        <button type="button" aria-pressed={!totalSelected && !verified} onClick={() => { setAsTotal(false); if (totalSelected || verified) change({ investmentMode: "categories" }); }}>{t("By type", "ধরন ধরে")}</button>
        <button type="button" aria-pressed={totalSelected} onClick={() => { setAsTotal(true); if (facts.investmentMode !== "aggregate") change({ investmentMode: "aggregate" }); }}>{t("One total", "এক অঙ্কে")}</button>
        {categories.length > 0 && <button type="button" aria-pressed={verified} onClick={() => { if (!verified) change({ investmentMode: "itemized" }); }}>{t("Each payment", "প্রতিটি জমা")}</button>}
      </div></div>
    {verified && <p className={css.investmentCaption}>{t("These individual payment details are used for this estimate. Your simple category amounts remain saved separately.", "এই হিসাবে পৃথক পরিশোধের বিবরণ ব্যবহার হচ্ছে। সহজ শ্রেণিভিত্তিক অঙ্ক আলাদাভাবে রাখা আছে।")}</p>}
    {totalSelected ? <div className={look.fields + " " + look.pair}><Aggregate facts={facts} change={change} t={t} locale={locale} detailed /></div> : !verified ? <>
      <div className={look.cards} aria-label={t("Investment categories", "বিনিয়োগের শ্রেণি")}>{shown.map(categoryTile)}</div>
      {more.length > 0 && <details className={css.scopedDisclosure} open={moreOpen} onToggle={(event) => setMoreOpen(event.currentTarget.open)}>
        <summary>{t("More investment categories", "আরও Investment-এর ধরন")}{filledMoreIds ? t(" · amount entered", " · অঙ্ক দেওয়া আছে") : ""}</summary>
        <div className={look.cards}>{more.map(categoryTile)}</div>
      </details>}
    </> : null}
    {(facts.investments.length > 0 || verified) && <details className={css.scopedDisclosure} open={verified || focusPath?.startsWith("investments.entries")}><summary>{t("Saved payment details", "আগের পরিশোধের তথ্য")}{facts.investments.length ? " · " + facts.investments.length : ""}</summary><p className={css.scopeNote}>{t("Check dates, insurance, PF and recipient conditions for the annual estimate. Only these payment details count while this saved method is active.", "বার্ষিক হিসাবের জন্য তারিখ, বীমা, PF ও প্রাপকের শর্ত যাচাই করুন। আগের এই পদ্ধতি সক্রিয় থাকলে শুধু এই পরিশোধের তথ্য ধরা হয়।")}</p>

      <div className="wealth-tax-investment-list">
      {facts.investments.map((entry, i) => <article className={"wealth-tax-investment-tile wealth-tax-investment-tile-active " + css.stack} key={entry.id} data-path={"investments.entries." + i}>
        <InvestmentFields entry={entry} path={"investments.entries." + i} selected={selected} locale={locale} update={(value) => change({ investmentMode: "itemized", investments: replaceAt(facts.investments, i, value) })} />
        <div><Button onClick={() => change({ investments: removeAt(facts.investments, i) })}>{t("Remove contribution", "জমা সরান")}</Button></div>
      </article>)}
      </div>
      <div><Button disabled={!categories.length || facts.investments.length >= 100} onClick={() => change({ investmentMode: "itemized", investments: [...facts.investments, investmentEntry(categories[0][0], newId("investment"))] })}>{t("Add contribution", "জমা যোগ করুন")}</Button></div>
    </details>}
    {capped.length > 0 && <div className={css.stack} aria-label={t("Counted investment amounts", "হিসাবে ধরা বিনিয়োগ")}><h3>{t("Entered → Counted", "দেওয়া অঙ্ক → হিসাবে ধরা অঙ্ক")}</h3>{capped.map(line => <p className={css.scopeNote} key={line.id}>{categories.find(([key])=>key===line.category)?.[1] ?? line.category}: {bdt(line.entered_amount,locale)} → {bdt(line.eligible_amount,locale)}{hasMoney(line.excluded_amount) && <> · {t("Excluded ", "বাদ ")}{bdt(line.excluded_amount,locale)} · {line.reason_codes.map(code=>guidanceText({message_id:code,field_path:null},locale)).join(" · ")}</>}</p>)}</div>}
    {selected.identity.supports_settlement && <QuickTaxCut detailed facts={facts} change={change} selected={selected} locale={locale} filing={filing} onFiling={onFiling} openPayments={openPayments} />}
    <details className={css.scopedDisclosure} open={facts.deductions.length > 0}><summary>{t("CZM donation deduction", "CZM অনুদান: আয় থেকে বাদ")}</summary><Description>{t("Enter eligible bank transfers here. Do not also include them in investments.", "যোগ্য ব্যাংক ট্রান্সফার এখানে দিন। একই অঙ্ক বিনিয়োগেও দেবেন না।")}</Description>
    {facts.deductions.length > 0 && <Tri t={t} label={t(...coverageNames.other_part2_donation_claims)} path="coverage.other_part2_donation_claims" value={facts.coverage.other_part2_donation_claims} onChange={(other_part2_donation_claims) => change({ coverage: { ...facts.coverage, other_part2_donation_claims } })} />}
    {facts.deductions.map((entry, i) => {
      const path = "income_deductions." + i;
      const update = (patch: Partial<typeof entry>) => change({ deductions: replaceAt(facts.deductions, i, { ...entry, ...patch }) });
      return <article key={entry.id} className={css.card + " " + css.stack} data-path={path}>
        {entry.paid_on && (entry.paid_on < selected.identity.income_period_start || entry.paid_on > selected.identity.income_period_end) && <p role="status" className={css.notice}>{t("Excluded from this estimate: the payment date must be within ", "এই হিসাব থেকে বাদ: পরিশোধের তারিখ হতে হবে ")}{selected.identity.income_period_start} — {selected.identity.income_period_end}{t(". Change the date only if your payment record supports it.", " এর মধ্যে। পরিশোধের নথি অনুযায়ী সঠিক তারিখ দিন।")}</p>}
        {(!entry.amount || !entry.paid_on || entry.qualified_bank_transfer === "unknown") && <p className={css.creditNote}>{t("Not deducted until you add the amount, the date and whether it was a bank transfer.", "অঙ্ক, তারিখ ও ব্যাংক ট্রান্সফার কি না না জানানো পর্যন্ত এই অনুদান বাদ যাবে না।")}</p>}
        <div className={css.fields}>
          <Input money moneyLocale={locale} label={t("Donation amount", "অনুদানের অঙ্ক")} path={path + ".amount"} value={entry.amount} onChange={(amount) => update({ amount })} />
          <Input type="date" label={t("Paid on", "পরিশোধের তারিখ")} path={path + ".paid_on"} value={entry.paid_on} onChange={(paid_on) => update({ paid_on })} />
          <Tri t={t} label={t("Qualifying bank transfer?", "যোগ্য ব্যাংক ট্রান্সফার?")} path={path + ".qualified_bank_transfer"} value={entry.qualified_bank_transfer} onChange={(qualified_bank_transfer) => update({ qualified_bank_transfer })} />
        </div><div><Button onClick={() => change({ deductions: removeAt(facts.deductions, i) })}>{t("Remove donation", "অনুদান সরান")}</Button></div>
      </article>;
    })}
    <div><Button disabled={facts.deductions.some((entry) => !validMoney(entry.amount) || !entry.paid_on) || facts.deductions.length >= 100} onClick={() => change({ deductions: [...facts.deductions, { id: newId("deduction"), kind: "czm_donation", amount: "", paid_on: "", qualified_bank_transfer: "unknown" }] })}>{t("Add CZM donation", "সিজেডএম অনুদান যোগ করুন")}</Button></div>
    </details>
  </div>;
}
export function CreditsStep({ facts, change, selected, locale, onEditStep, entryLocked = false }: FormProps & { entryLocked?: boolean }) {
  const t = translator(locale), filing = facts.filing;
  const answered = (path: string) => [...new Set([...(facts.answeredPaths ?? []), path])];
  const usualSource = usualCreditSource(facts);
  const unansweredCredits = facts.creditStatus === "unknown" && !facts.answeredPaths?.includes("credits_completeness");
  const profileLabels = [
    facts.profile.residence === "resident" ? t("Resident", "নিবাসী") : facts.profile.residence === "non_resident" ? t("Non-resident", "অনিবাসী") : t("Residence unconfirmed", "নিবাস নিশ্চিত নয়"),
    facts.profile.entity === "individual" ? t("Individual", "ব্যক্তি") : facts.profile.entity.toUpperCase(),
    ...(Object.keys(qualifications) as (keyof typeof qualifications)[]).filter((key) => facts.profile[key]).map((key) => t(qualifications[key][0], qualifications[key][1])),
    ...(facts.profile.senior_qualified_for_year === "yes" ? [t("Senior Citizen", "প্রবীণ")] : facts.profile.senior_qualified_for_year === "unknown" ? [t("Age qualification unconfirmed", "বয়সের যোগ্যতা নিশ্চিত নয়")] : []),
    ...(facts.profile.eligible_disabled_dependents > 0 ? [facts.profile.eligible_disabled_dependents + t(" dependent claims", " নির্ভরশীলের দাবি")] : []),
  ];
  return <div className={css.stack + " " + css.reviewLayout}>
    {!selected.identity.supports_settlement && <p role="status" className={css.notice}>{t("Annual planning only: the active rules do not support a filing balance or refund estimate. Tax payments do not reduce annual liability; new payment entry is unavailable here. Any previously entered records are preserved.", "শুধু বার্ষিক Tax পরিকল্পনা: সক্রিয় নিয়মে দাখিলের বাকি Tax বা ফেরতযোগ্য Tax-এর হিসাব নেই। Tax পরিশোধ বার্ষিক Tax কমায় না; এখানে নতুন পরিশোধ যোগ করা যাবে না। আগে দেওয়া তথ্য সংরক্ষিত আছে।")}</p>}
    {!entryLocked && <><div className={css.headingRow}><h2 id="tax-v2-form-heading" tabIndex={-1}>{t("Credits and filing review", "Tax সমন্বয় ও রিটার্ন পর্যালোচনা")}</h2><Description>{t("Enter actual withholding or advance payments from your records. Credits reduce a supported filing balance, not annual tax. Unknown credits are not treated as zero.", "নথি থেকে প্রকৃত উৎসে কাটা Tax বা অগ্রিম Tax দিন। Tax সমন্বয় প্রযোজ্য দাখিলের বাকি Tax কমায়, বার্ষিক Tax নয়। অজানা Tax সমন্বয়কে শূন্য ধরা হয় না।")}</Description></div>
    <div className="wealth-tax-review-grid">
      {[
        [0, t("Tax Profile", "Taxpayer-এর পরিচয়"), profileLabels.join(" · ")],
        [1, t("Income Sources", "আয়ের উৎস"), facts.income.every((entry) => validMoney(entry.amount)) ? bdt(sumMoney(facts.income.map((entry) => entry.amount)), locale) : t("Incomplete amounts", "অঙ্ক অসম্পূর্ণ")],
        [2, t("Tax Saving Investments", "করসাশ্রয়ী বিনিয়োগ"), facts.investmentMode === "categories" ? Object.values(facts.categoryAmounts ?? {}).every((amount) => !amount || validMoney(amount)) ? bdt(sumMoney(Object.values(facts.categoryAmounts ?? {}).filter(validMoney)), locale) : t("Incomplete amounts", "অঙ্ক অসম্পূর্ণ") : facts.investmentMode === "aggregate" ? validMoney(facts.aggregate || "0") ? bdt(facts.aggregate || "0", locale) : "—" : facts.investments.every((entry) => validMoney(entry.amount)) ? bdt(sumMoney(facts.investments.map((entry) => entry.amount)), locale) : t("Incomplete amounts", "অঙ্ক অসম্পূর্ণ")],
      ].map(([step, title, value]) => <article className="wealth-tax-review-card" key={step}><span>{title}</span><strong>{value}</strong><button type="button" className="wealth-inline-link wealth-tax-link-button" aria-label={t("Edit ", "সম্পাদনা ") + title} onClick={() => onEditStep?.(Number(step))}>{t("Edit", "সম্পাদনা")}</button></article>)}
    </div>
    <div className={css.creditToolbar}>
    <Select label={t("Credit information", "Tax সমন্বয়ের তথ্য")} path="credits_completeness" value={unansweredCredits ? "" : facts.creditStatus} onChange={(creditStatus) => { if (creditStatus) change({ creditStatus: creditStatus as Facts["creditStatus"], answeredPaths: answered("credits_completeness") }); }} options={[...(unansweredCredits ? [["", t("Uses the payments entered", "দেওয়া পরিশোধ ধরে")] as const] : []), ["unknown", t("Incomplete or unknown", "অসম্পূর্ণ বা অজানা")], ["confirmed_none", t("Confirmed no credits", "Tax সমন্বয় নেই বলে নিশ্চিত")], ["complete", t("All credits entered", "সব Tax সমন্বয় দেওয়া হয়েছে")]]} />
    <Button disabled={!selected.identity.supports_settlement || facts.credits.length >= 100} onClick={() => change(withCredit(facts, { id: newId("credit"), kind: "withholding", income_id: usualSource?.id ?? null, amount: "", paid_on: "", assessment_year: selected.identity.assessment_year, qualifying_claim_confirmed: "unknown" }))}>{t("Add tax payment", "Tax পরিশোধ যোগ করুন")}</Button>
    </div></>}
    {facts.credits.map((credit, i) => {
      const path = "credits." + i;
      const update = (patch: Partial<Credit>) => change({ credits: replaceAt(facts.credits, i, { ...credit, ...patch }) });
      return <article key={credit.id} className={css.card + " " + css.stack} data-path={path}>
        <div className={css.fields}>
          <Select label={t("Payment type", "Tax পরিশোধের ধরন")} path={path + ".kind"} value={credit.kind} options={[["withholding", t("Withholding", "উৎসে কাটা Tax")], ["ordinary_advance", t("Ordinary advance tax", "সাধারণ অগ্রিম Tax")], ["final_or_restricted", t("Final or restricted", "চূড়ান্ত বা সীমিত")], ["unclassified", t("Not sure", "নিশ্চিত নই")]]} onChange={(kind) => update({ kind, income_id: kind === "withholding" ? credit.income_id : null })} />
          {credit.kind === "withholding" && <Select label={t("Linked income source", "সংশ্লিষ্ট আয়ের উৎস")} path={path + ".income_id"} value={credit.income_id ?? ""} options={[["", t("Choose a source", "উৎস বেছে নিন")], ...facts.income.map((entry, index) => [entry.id, (index + 1).toLocaleString(locale === "bn" ? "bn-BD" : "en-US") + ". " + t(...incomeNames[entry.kind])] as const)]} onChange={(v) => update({ income_id: v || null })} />}
          <Input money moneyLocale={locale} label={t("Tax paid", "পরিশোধিত Tax")} path={path + ".amount"} value={credit.amount} onChange={(amount) => update({ amount })} />
          <Input type="date" label={t("Payment date (optional)", "পরিশোধের তারিখ (ঐচ্ছিক)")} path={path + ".paid_on"} value={credit.paid_on} onChange={(paid_on) => update({ paid_on })} />
          <PlanningAnswer t={t} defaulted={!facts.answeredPaths?.includes("credits." + credit.id + ".qualifying_claim_confirmed")} label={t("Claim for this assessment year confirmed?", "এই Tax বছরের দাবি নিশ্চিত?")} path={path + ".qualifying_claim_confirmed"} value={credit.qualifying_claim_confirmed} onChange={(qualifying_claim_confirmed) => change({ credits: facts.credits.map((row) => row.id === credit.id ? { ...row, qualifying_claim_confirmed } : row), answeredPaths: answered("credits." + credit.id + ".qualifying_claim_confirmed") })} />
        </div><div><Button onClick={() => change({ credits: removeAt(facts.credits, i) })}>{t("Remove payment", "পরিশোধ সরান")}</Button></div>
      </article>;
    })}
    {selected.identity.supports_settlement ? <>
      <Check label={t("Choose when you will file", "কবে রিটার্ন দেবেন বেছে নিন")} checked={!!filing} onChange={(checked) => change({ filing: checked ? { filing_date: "", return_from_abroad_exception: "unknown", extension_or_other_exception: "unknown" } : null })} />
      {filing && <div className={css.fields}>
        <Input type="date" label={t("Planned filing date", "সম্ভাব্য রিটার্ন দাখিলের তারিখ")} path="filing.filing_date" value={filing.filing_date} onChange={(filing_date) => change({ filing: { ...filing, filing_date } })} />
        <PlanningAnswer t={t} defaulted={!facts.answeredPaths?.includes("profile.first_return")} label={t("Is this your first return?", "এটি কি আপনার প্রথম রিটার্ন?")} path="profile.first_return" value={facts.profile.first_return} onChange={(first_return) => change({ profile: { ...facts.profile, first_return }, answeredPaths: answered("profile.first_return") })} />
        <PlanningAnswer t={t} defaulted={!facts.answeredPaths?.includes("filing.return_from_abroad_exception")} label={t("Return from abroad exception applies?", "বিদেশ থেকে ফেরার ব্যতিক্রম প্রযোজ্য?")} path="filing.return_from_abroad_exception" value={filing.return_from_abroad_exception} onChange={(return_from_abroad_exception) => change({ filing: { ...filing, return_from_abroad_exception }, answeredPaths: answered("filing.return_from_abroad_exception") })} />
        <PlanningAnswer t={t} defaulted={!facts.answeredPaths?.includes("filing.extension_or_other_exception")} label={t("Extension or another filing exception applies?", "সময় বাড়ানো বা অন্য ব্যতিক্রম প্রযোজ্য?")} path="filing.extension_or_other_exception" value={filing.extension_or_other_exception} onChange={(extension_or_other_exception) => change({ filing: { ...filing, extension_or_other_exception }, answeredPaths: answered("filing.extension_or_other_exception") })} />
      </div>}
    </> : <p className={css.creditNote}>{t("Annual tax planning · filing balance is unavailable under the active rules.", "বার্ষিক Tax পরিকল্পনা · সক্রিয় নিয়মে দাখিলের বাকি Tax পাওয়া যাচ্ছে না।")}</p>}
  </div>;
}

/** Simulator display helpers never calculate Tax; all Tax outcomes come from the response. */
