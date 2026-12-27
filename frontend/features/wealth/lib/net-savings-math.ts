/**
 * Money maths for the DPS, FDR, DPS vs FDR, Invest, Retirement, Loan / EMI and CAGR pages.
 * The only frontend site for these figures. Backend twins are `_calculate_dps`, `_calculate_fdr`,
 * `_calculate_compound_growth`, `_calculate_investment_evaluation`, `calculate_emi`, `calculate_cagr` and `WealthComparisonService`; both sides are tested against the same check figures.
 * Values are unrounded; view models round once for display.
 */

export function wholeMonths(years: number) {
  return Math.max(0, Math.floor(years * 12 + 1e-6));
}

/** Monthly deposits, compounded monthly, before tax. */
export function monthlyDepositValue(monthly: number, annualRate: number, years: number) {
  const months = wholeMonths(years);
  const monthlyRate = annualRate / 1200;
  if (months === 0 || monthly <= 0) return 0;
  return monthlyRate === 0 ? monthly * months : monthly * (((1 + monthlyRate) ** months - 1) / monthlyRate);
}

export function netOfSourceTax(grossValue: number, deposited: number, taxRate: number) {
  return deposited + Math.max(grossValue - deposited, 0) * (1 - taxRate / 100);
}

export function netDpsValue(monthly: number, annualRate: number, years: number, taxRate: number) {
  return netOfSourceTax(monthlyDepositValue(monthly, annualRate, years), monthly * wholeMonths(years), taxRate);
}

/** The result scales with the deposit, so one unit gives the answer directly. */
export function requiredMonthlyForTarget(target: number, annualRate: number, years: number, taxRate: number) {
  const perUnit = netDpsValue(1, annualRate, years, taxRate);
  return perUnit > 0 ? target / perUnit : null;
}

/** Lump sum, compounded yearly, or plain interest when shorter than a year. Tax on profit only. */
export function netFdrValue(principal: number, annualRate: number, years: number, taxRate: number) {
  const rate = annualRate / 100;
  return netOfSourceTax(principal * (years < 1 ? 1 + rate * Math.max(years, 0) : (1 + rate) ** years), principal, taxRate);
}

/** Simple profit paid out every `payoutMonths`, after tax. */
export function netFdrPayout(principal: number, annualRate: number, payoutMonths: number, taxRate: number) {
  return ((principal * annualRate * payoutMonths) / 1200) * (1 - taxRate / 100);
}

export function todaysPrice(value: number, inflationRate: number, years: number) {
  return value / (1 + inflationRate / 100) ** Math.max(years, 0);
}

/** Starting amount plus monthly investment, compounded monthly, before tax. Works for negative rates. */
export function investedValue(principal: number, monthly: number, annualRate: number, years: number) {
  return principal * (1 + annualRate / 1200) ** wholeMonths(years) + monthlyDepositValue(monthly, annualRate, years);
}

/** Income after costs and tax over the months held. Income and costs step up once a year. */
export function heldIncome({ costsRise, incomeRise, monthlyCosts, monthlyIncome, months, taxRate }: {
  costsRise: number;
  incomeRise: number;
  monthlyCosts: number;
  monthlyIncome: number;
  months: number;
  taxRate: number;
}) {
  let total = 0;
  for (let month = 0; month < months; month += 1) {
    const year = Math.floor(month / 12);
    total += monthlyIncome * (1 + incomeRise / 100) ** year - monthlyCosts * (1 + costsRise / 100) ** year;
  }
  return total * (1 - taxRate / 100);
}

/**
 * The same income, but whatever is left each year goes back in and earns the same rate on top.
 * Returns the growth only, without the `principal` it started from.
 */
export function reinvestedIncome({ costsRise, incomeRise, monthlyCosts, monthlyIncome, principal, taxRate, years }: {
  costsRise: number;
  incomeRise: number;
  monthlyCosts: number;
  monthlyIncome: number;
  principal: number;
  taxRate: number;
  years: number;
}) {
  if (principal <= 0) return 0;
  let pot = principal;
  for (let year = 0; year < years; year += 1) {
    const income = pot * ((monthlyIncome * 12) / principal) * (1 + incomeRise / 100) ** year;
    const costs = monthlyCosts * 12 * (1 + costsRise / 100) ** year;
    pot = Math.max(pot + (income - costs) * (1 - taxRate / 100), 0);
  }
  return pot - principal;
}

/** Monthly amount that, with what is already saved, grows to `target`. Zero when the savings get there alone. */
export function requiredMonthlyInvestment(target: number, saved: number, annualRate: number, years: number) {
  const perUnit = monthlyDepositValue(1, annualRate, years);
  return perUnit > 0 ? Math.max(target - investedValue(saved, 0, annualRate, years), 0) / perUnit : 0;
}

/** Equal monthly instalment on a reducing balance. */
export function loanEmi(principal: number, annualRate: number, months: number) {
  const rate = annualRate / 1200;
  return rate === 0 ? principal / months : (principal * rate) / (1 - (1 + rate) ** -months);
}

/** What is still owed after `paidMonths` instalments. */
export function loanBalance(principal: number, annualRate: number, months: number, paidMonths: number) {
  const paid = Math.min(Math.max(paidMonths, 0), months);
  const grown = principal * (1 + annualRate / 1200) ** paid;
  return Math.max(grown - monthlyDepositValue(loanEmi(principal, annualRate, months), annualRate, paid / 12), 0);
}

/** CAGR in percent. */
export function averageYearlyGrowth(start: number, end: number, years: number) {
  return ((end / start) ** (1 / years) - 1) * 100;
}
