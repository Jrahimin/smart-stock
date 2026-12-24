import {
  averageYearlyGrowth,
  investedValue,
  loanBalance,
  loanEmi,
  netFdrValue,
  requiredMonthlyInvestment,
  todaysPrice,
  wholeMonths,
} from "@/features/wealth/lib/net-savings-math";

export type RetirementInputs = {
  mode: "need" | "have";
  /** Monthly spending in today's prices; used by "need". */
  spending: number;
  /** Monthly saving; used by "have". */
  monthly: number;
  saved: number;
  years: number;
  /** How long the fund has to last. */
  yearsAfter: number;
  annualRate: number;
  inflationRate: number;
};

/** After retiring, the fund is assumed to grow only as fast as prices, so it lasts simply fund / months. */
export function buildRetirementStory({ mode, spending, monthly, saved, years, yearsAfter, annualRate, inflationRate }: RetirementInputs) {
  const months = yearsAfter * 12;
  const laterSpending = spending / todaysPrice(1, inflationRate, years);
  const target = laterSpending * months;
  const saving = mode === "need" ? requiredMonthlyInvestment(target, saved, annualRate, years) : monthly;
  const fundAt = (year: number) => investedValue(saved, saving, annualRate, year);
  const ownAt = (year: number) => saved + saving * wholeMonths(year);
  const fund = fundAt(years);
  return {
    saving: Math.round(saving),
    laterSpending: Math.round(laterSpending),
    target: Math.round(target),
    fund: Math.round(fund),
    own: Math.round(ownAt(years)),
    growth: Math.round(fund) - Math.round(ownAt(years)),
    laterIncome: Math.round(fund / months),
    /** What the fund allows each month, in today's prices. */
    income: Math.round(todaysPrice(fund / months, inflationRate, years)),
    fundAt,
    ownAt,
  };
}

export function buildLoanStory({ principal, annualRate, months }: { principal: number; annualRate: number; months: number }) {
  const emi = loanEmi(principal, annualRate, months);
  const total = Math.round(emi * months);
  /** What one EMI is made of. The two parts always add up to the EMI shown. */
  const partsOf = (month: number) => {
    const own = Math.round(loanBalance(principal, annualRate, months, month - 1) - loanBalance(principal, annualRate, months, month));
    return { principal: own, interest: Math.max(Math.round(emi) - own, 0) };
  };
  const sooner = months > 12 ? loanEmi(principal, annualRate, months - 12) : null;
  return {
    emi: Math.round(emi),
    total,
    interest: total - Math.round(principal),
    /** Finishing a year sooner: interest saved and how much the EMI rises. */
    sooner: sooner === null ? null : { saved: total - Math.round(sooner * (months - 12)), more: Math.round(sooner) - Math.round(emi) },
    first: partsOf(1),
    last: partsOf(months),
  };
}

export function buildLoanProgress(total: number, repaid: number) {
  return {
    remaining: Math.max(total - Math.round(repaid), 0),
    percent: total > 0 ? Math.min(Math.round((repaid / total) * 100), 100) : 0,
  };
}

/** Same day `months` later, or the last day of a shorter month. */
export function addMonthsToDay(iso: string, months: number) {
  const [year, month, day] = iso.split("-").map(Number);
  const index = year * 12 + month - 1 + months;
  const nextYear = Math.floor(index / 12);
  const nextMonth = (index % 12) + 1;
  const last = new Date(Date.UTC(nextYear, nextMonth, 0)).getUTCDate();
  return `${nextYear}-${String(nextMonth).padStart(2, "0")}-${String(Math.min(day, last)).padStart(2, "0")}`;
}

export function buildGrowthStory({ start, end, years, fdrRate, fdrTaxRate, inflationRate }: {
  start: number;
  end: number;
  years: number;
  fdrRate: number;
  fdrTaxRate: number;
  inflationRate: number;
}) {
  const rate = averageYearlyGrowth(start, end, years);
  return {
    rate,
    change: Math.round(end) - Math.round(start),
    realRate: averageYearlyGrowth(start, todaysPrice(end, inflationRate, years), years),
    fdr: Math.round(netFdrValue(start, fdrRate, years, fdrTaxRate)),
    keepingUp: Math.round(start / todaysPrice(1, inflationRate, years)),
    /** Years to double at this pace, to the nearest half. */
    doubleYears: rate > 0 ? Math.max(Math.round((Math.log(2) / Math.log(1 + rate / 100)) * 2) / 2, 0.5) : null,
    /** Growth in percent that a loss needs to get back to the start. */
    recovery: end < start ? (start / end - 1) * 100 : null,
    valueAt: (year: number) => start * (1 + rate / 100) ** year,
  };
}
