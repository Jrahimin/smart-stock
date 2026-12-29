import type { AppLocale } from "@/lib/locale/app-locale";
import { getWealthToolsLanguage } from "@/features/wealth/wealth-tools-language";
import type { RulePack, TaxBreakdown, TaxResult, YearSummary } from "./contracts";
import { bdt, dateLabel, translator } from "./fields";
import { hasMoney, onTimeFilingDate } from "./facts";
import { guidanceText } from "./guidance";
import css from "./planner.module.css";
import dialogCss from "./tax.module.css";

/** Annual Tax as a share of income before the personal threshold. */
export function effectiveRate(base: TaxBreakdown, locale: AppLocale) {
  const total = Number(sumMoney([base.ordinary_income, base.special_rate_income]));
  return usableBase(base) && total > 0
    ? new Intl.NumberFormat(locale === "bn" ? "bn-BD" : "en-IN", { maximumFractionDigits: 2 }).format(Number(base.annual_liability) / total * 100) + "%" : "—";
}

/** Display aggregation of amounts already calculated by the backend. */
export function sumMoney(values: string[]) {
  const cents = values.reduce((total, value) => {
    const [whole, fraction = ""] = value.split(".");
    return total + BigInt(whole) * BigInt(100) + BigInt(fraction.padEnd(2, "0").slice(0, 2));
  }, BigInt(0));
  return (cents / BigInt(100)).toString() + "." + (cents % BigInt(100)).toString().padStart(2, "0");
}

export function usableBase(base?: TaxBreakdown) {
  return !!base && base.annual_status === "complete" && base.annual_liability !== null;
}

export function rebateComplete(base?: TaxBreakdown) {
  return usableBase(base) && base?.rebate.potential_additional_tax_saving !== null
    && base?.rebate.potential_additional_tax_saving !== undefined
    && !hasMoney(base.rebate.potential_additional_tax_saving);
}

export function requiredInvestment(base?: TaxBreakdown) {
  const additional = base?.rebate.additional_eligible_investment_for_lowest_usable_liability;
  if (rebateComplete(base)) return base!.eligible_investment;
  return usableBase(base) && additional !== null && additional !== undefined
    ? sumMoney([base!.eligible_investment, additional]) : null;
}

/** Exact difference between two amounts the backend returned; it can be negative. */
export function subtractMoney(from: string, amount: string) {
  const cents = (value: string) => {
    const [whole, fraction = ""] = value.split(".");
    return BigInt(whole) * BigInt(100) + BigInt(fraction.padEnd(2, "0").slice(0, 2));
  };
  const difference = cents(from) - cents(amount), size = difference < BigInt(0) ? -difference : difference;
  return (difference < BigInt(0) ? "-" : "") + (size / BigInt(100)).toString() + "." + (size % BigInt(100)).toString().padStart(2, "0");
}

export type EstimatePresentation = {
  provenance?: "example" | "personal" | "restored";
  freshness?: "current" | "updating" | "last";
  defaults?: string[];
  asOf?: string;
};

export function EstimateState({ locale, provenance = "personal", freshness = "current" }: EstimatePresentation & { locale: AppLocale }) {
  const t = translator(locale);
  return <p className={dialogCss.estimateState}>
    {provenance === "example" ? t("Example · based on ৳10,00,000 yearly salary and ৳1,00,000 Investment", "নমুনা · বছরে ১০ লাখ টাকা বেতন আর ১ লাখ টাকা Investment ধরে") : provenance === "restored" ? t("Restored estimate", "ফিরিয়ে আনা হিসাব") : t("Your current facts", "আপনার বর্তমান তথ্য")}
    {freshness === "updating" ? t(" · Previous estimate · updating", " · আগের হিসাব · হালনাগাদ হচ্ছে") : freshness === "last" ? t(" · Last calculated", " · শেষ হিসাব করা ফল") : ""}
  </p>;
}

/** What the estimate answered for the person's own income and filing entries. */
export function entryAssumptions(locale: AppLocale, defaults: string[] = [], rules?: RulePack, asOf = "") {
  const t = translator(locale), onTime = rules && defaults.includes("filing.filing_date") ? onTimeFilingDate(rules) : "";
  return [
    ...(onTime && asOf > onTime ? [t("The on-time date, " + dateLabel(onTime, locale) + ", has passed, so left to pay assumes you file today and includes the late charge.", "সময়মতো রিটার্ন দেওয়ার শেষ দিন " + dateLabel(onTime, locale) + " পার হয়েছে। তাই আজ রিটার্ন দেবেন ধরে দেরির বাড়তি Tax-সহ দেখানো হয়েছে।")] : onTime ? [t("Left to pay assumes you file on time, by " + dateLabel(onTime, locale) + ".", dateLabel(onTime, locale) + "-এর মধ্যে রিটার্ন দেবেন ধরে বাকি Tax দেখানো হয়েছে।")] : []),
    ...(defaults.some((path) => path.startsWith("income.") && !path.endsWith("benefits_valuation_complete")) ? [t("Income you have not confirmed is taxed the usual way.", "যাচাই না করা আয়ে সাধারণ Tax-এর নিয়ম ধরা হয়েছে।")] : []),
    ...(defaults.some((path) => path === "profile.first_return" || path === "credits_completeness" || path.startsWith("filing.") || path.startsWith("credits.")) ? [t("For what is left to pay, no first-return or other exception applies, and only the tax payments you entered count.", "বাকি Tax-এর হিসাবে প্রথম রিটার্ন বা অন্য ব্যতিক্রম নেই, আর শুধু আপনার দেওয়া Tax পরিশোধ ধরা হয়েছে।")] : []),
  ];
}

export function AssumptionNotes({ result, locale, defaults = [], rules, asOf }: { result: TaxResult; locale: AppLocale; defaults?: string[]; rules?: RulePack; asOf?: string }) {
  const t = translator(locale);
  const notes = [
    ...(defaults.some((path) => path.startsWith("coverage.")) ? [t("Unanswered special cases are assumed not to apply.", "উত্তর না দেওয়া বিশেষ পরিস্থিতি প্রযোজ্য নয় ধরা হয়েছে।")] : []),
    ...(defaults.includes("profile.new_taxpayer_floor") ? [t("The regular taxpayer minimum is assumed.", "সাধারণ Taxpayer-এর ন্যূনতম Tax ধরা হয়েছে।")] : []),
    ...(defaults.some((path) => path.endsWith("benefits_valuation_complete")) ? [t("Unconfirmed salary benefits are assumed included in gross pay.", "অনিশ্চিত বেতন সুবিধা মোট বেতনে অন্তর্ভুক্ত ধরা হয়েছে।")] : []),
    ...entryAssumptions(locale, defaults, rules, asOf),
    ...result.base.assumptions.map((note) => guidanceText(note, locale)),
  ];
  return notes.length ? <div className={dialogCss.assumptionNote}><strong>{t("Assumptions used in this estimate", "এই হিসাবে ব্যবহৃত ধারণা")}</strong><ul>{[...new Set(notes)].map((note) => <li key={note}>{note}</li>)}</ul></div> : null;
}


export function TaxHero({ locale, identity }: { locale: AppLocale; identity?: YearSummary }) {
  const t = translator(locale), [from, to] = identity?.assessment_year.split("-") ?? [];
  const digits = (value: string) => locale === "bn" ? value.replace(/\d/g, (digit) => "০১২৩৪৫৬৭৮৯"[Number(digit)]) : value;
  return <header className={css.hero} data-guide="tax-planner-year">
    <div><span className={css.badge}>{t("Bangladesh", "বাংলাদেশ")}{from && " · " + t("Tax year ", "Tax বছর ") + digits(from + "–" + to)}</span>
      <h1 id="tax-planner-title">{getWealthToolsLanguage(locale).tax.title}</h1>
      <p>{t("Know your Tax. Keep more of it.", "Tax কত জানুন, কতটা বাঁচবে দেখুন।")}</p>
      <ul className={css.perks}><li>{t("No Tax forms", "Tax form লাগবে না")}</li><li>{t("No uploads", "কোনো upload নেই")}</li><li>{t("Plain language", "সহজ ভাষায়")}</li></ul></div>
    <img src="/wealth/tax-hero/tax-investment-folio.webp" alt="" width="600" height="440" />
  </header>;
}

export { TaxDock, TaxSnapshot } from "./snapshot-strip";
export { TaxJourney } from "./tax-journey";
