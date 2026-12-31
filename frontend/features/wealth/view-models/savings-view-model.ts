import {
  monthlyDepositValue,
  netDpsValue,
  netFdrPayout,
  netFdrValue,
  requiredMonthlyForTarget,
  todaysPrice,
  wholeMonths,
} from "@/features/wealth/lib/net-savings-math";
import { dayParts, dhakaDay } from "@/features/wealth/money/money-format";
import type { AppLocale } from "@/lib/locale/app-locale";

export type PayoutType = "maturity" | "monthly" | "quarterly" | "yearly";
export const PAYOUT_MONTHS: Record<Exclude<PayoutType, "maturity">, 1 | 3 | 12> = { monthly: 1, quarterly: 3, yearly: 12 };

type DpsInputs = { monthly: number; annualRate: number; years: number; taxRate: number };

export function buildDpsDelayStory({ monthly, annualRate, years, taxRate, delayYears }: DpsInputs & { delayYears: number }) {
  const delay = Math.min(Math.max(delayYears, 0), years);
  const today = netDpsValue(monthly, annualRate, years, taxRate);
  const later = netDpsValue(monthly, annualRate, years - delay, taxRate);
  const gap = Math.round(Math.max(today - later, 0));
  const notDeposited = Math.round(monthly * 12 * delay);
  const deposited = Math.round(monthly * 12 * years);
  const catchUpMonthly = delay < years ? requiredMonthlyForTarget(today, annualRate, years - delay, taxRate) : null;
  return {
    delay,
    today: Math.round(today),
    later: Math.round(later),
    gap,
    notDeposited,
    lostGrowth: Math.max(gap - notDeposited, 0),
    deposits: { today: deposited, later: deposited - notDeposited },
    payments: { all: years * 12, missed: delay * 12, left: (years - delay) * 12 },
    catchUpMonthly,
    /** Starting late but still ending with the same amount. */
    catchUp: catchUpMonthly === null ? null : { deposited: Math.round(catchUpMonthly * 12 * (years - delay)), more: Math.round(catchUpMonthly) - Math.round(monthly), extra: Math.round(catchUpMonthly * 12 * (years - delay)) - deposited },
    valueAt: (year: number) => netDpsValue(monthly, annualRate, year, taxRate),
  };
}

export function buildDpsTotals({ monthly, annualRate, years, taxRate }: DpsInputs) {
  const total = Math.round(netDpsValue(monthly, annualRate, years, taxRate));
  const deposited = Math.round(monthly * wholeMonths(years));
  return { total, deposited, growth: total - deposited, tax: Math.round(monthlyDepositValue(monthly, annualRate, years)) - total };
}

export function monthsToReach(target: number, { monthly, annualRate, taxRate }: Omit<DpsInputs, "years">, maxYears = 50) {
  for (let month = 1; month <= maxYears * 12; month += 1) {
    if (netDpsValue(monthly, annualRate, month / 12, taxRate) >= target) return month;
  }
  return null;
}

/** The month a milestone is reached, counted on Bangladesh's calendar so the server and the browser name the same one. */
export function milestoneMonth(months: number | null, locale: AppLocale, now = new Date()) {
  if (months === null) return null;
  const [year, month] = dayParts(dhakaDay(now.toISOString()));
  const date = new Date(Date.UTC(year, month - 1 + months, 1));
  return new Intl.DateTimeFormat(locale === "bn" ? "bn-BD" : "en-GB", { month: "long", year: "numeric", timeZone: "UTC" }).format(date);
}

export function buildFdrStory({
  principal,
  annualRate,
  months,
  taxRate,
  inflationRate,
  payout,
}: {
  principal: number;
  annualRate: number;
  months: number;
  taxRate: number;
  inflationRate: number;
  payout: PayoutType;
}) {
  const years = months / 12;
  const periodic = payout === "maturity" ? null : netFdrPayout(principal, annualRate, PAYOUT_MONTHS[payout], taxRate);
  const totalAt = (year: number) =>
    periodic === null
      ? netFdrValue(principal, annualRate, year, taxRate)
      : principal + (periodic * year * 12) / PAYOUT_MONTHS[payout as Exclude<PayoutType, "maturity">];
  const total = Math.round(totalAt(years));
  const returned = periodic === null ? total : principal;
  const profit = total - Math.round(principal);
  const inTodaysPrice = Math.round(todaysPrice(returned, inflationRate, years));
  const keptShare = 1 - taxRate / 100;
  const grossProfit = keptShare > 0 ? Math.round(profit / keptShare) : null;
  return {
    years,
    headline: Math.round(periodic ?? total),
    total,
    returned,
    profit,
    grossProfit,
    tax: grossProfit === null ? null : grossProfit - profit,
    inTodaysPrice,
    realGain: inTodaysPrice - Math.round(principal),
    totalAt,
  };
}

export function buildDpsVsFdrStory({
  monthly,
  dpsRate,
  fdrRate,
  years,
  taxRate,
  fdrPrincipal,
}: {
  monthly: number;
  dpsRate: number;
  fdrRate: number;
  years: number;
  taxRate: number;
  /** null follows the DPS total. */
  fdrPrincipal: number | null;
}) {
  const deposited = monthly * 12 * years;
  const principal = fdrPrincipal ?? deposited;
  const exactDps = netDpsValue(monthly, dpsRate, years, taxRate);
  const dps = Math.round(exactDps);
  const fdr = Math.round(netFdrValue(principal, fdrRate, years, taxRate));
  return {
    deposited,
    principal,
    sameTotal: principal === deposited,
    dps,
    fdr,
    gap: Math.abs(fdr - dps),
    leader: fdr === dps ? ("tie" as const) : fdr > dps ? ("fdr" as const) : ("dps" as const),
    /** What to put in FDR today to end level with the DPS. */
    matchingPrincipal: Math.round(exactDps / netFdrValue(1, fdrRate, years, taxRate)),
    dpsAt: (year: number) => netDpsValue(monthly, dpsRate, year, taxRate),
    fdrAt: (year: number) => netFdrValue(principal, fdrRate, year, taxRate),
  };
}
