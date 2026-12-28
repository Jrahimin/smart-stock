import type { Coverage, Credit, Deduction, Filing, FinancialExpense, Income, Investment, Profile, Purpose, Scenario, RulePack, SelectedYear, TaxRequest, Year } from "./contracts";

export type Facts = {
  answeredPaths?: string[];
  inactiveCategories?: string[];
  profile: Profile;
  coverage: Coverage;
  income: Income[];
  investmentMode: "aggregate" | "categories" | "itemized";
  categoryAmounts?: Record<string, string>;
  aggregate: string;
  aggregateConfirmed: boolean;
  investments: Investment[];
  deductions: Deduction[];
  credits: Credit[];
  creditStatus: TaxRequest["credits_completeness"];
  filing: Filing | null;
  scenario: Scenario | null;
  scenarioConfirmed: boolean;
};
export type Issue = { path: string; message?: string; code?: string };
export const quickSalary = "quick-salary";
export const quickOther = "quick-other";
export const quickTaxCut = "quick-tax-cut";
const draftSchema = 5;

function isQuickSalary(entry: Income): entry is Extract<Income, { kind: "private_employment" }> {
  return entry.kind === "private_employment" && entry.id === quickSalary;
}

export function initialFacts(): Facts {
  return {
    profile: {
      residence: "resident", entity: "individual", woman: false, senior_qualified_for_year: "no",
      disability: false, third_gender: false, gazetted_war_wounded_freedom_fighter: false,
      gazetted_injured_july_2024_warrior: false, eligible_disabled_dependents: 0,
      no_duplicate_dependent_claim: "unknown", new_taxpayer_floor: "unknown", first_return: "unknown",
    },
    coverage: {
      wealth_surcharge: "unknown", environmental_surcharge: "unknown", personal_vehicle_advance_tax: "unknown",
      commercial_vehicle_or_vessel: "unknown", foreign_or_treaty_income: "unknown", unresolved_special_income: "unknown",
      losses_or_setoff: "unknown", turnover_or_special_sector: "unknown", prior_rebate_recovery: "unknown",
      other_part2_donation_claims: "unknown",
    },
    income: [], investmentMode: "aggregate", aggregate: "", aggregateConfirmed: false, categoryAmounts: {}, investments: [],
    deductions: [], credits: [], creditStatus: "unknown", filing: null, scenario: null, scenarioConfirmed: false,
  };
}

export function incomeEntry(kind: Income["kind"], id: string, amount = ""): Income {
  const base = { id, amount };
  switch (kind) {
    case "private_employment": return { ...base, kind, basis: "gross", excluded_group_insurance_benefit: "0", benefits_valuation_complete: "unknown" };
    case "ordinary_rent": return { ...base, kind, basis: "gross", ordinary_treatment_confirmed: "unknown" };
    case "government_employment":
    case "ordinary_other": return { ...base, kind, basis: "precomputed_taxable", ordinary_treatment_confirmed: "unknown" };
    case "ordinary_business": return { ...base, kind, basis: "precomputed_taxable", gross_receipts: null, business_type: "unknown", ordinary_treatment_confirmed: "unknown" };
    case "bank_interest":
    case "fdr_profit":
    case "dps_profit":
    case "savings_certificate_profit":
    case "domestic_dividend": return { ...base, kind, basis: "gross", eligible_treatment_confirmed: "unknown" };
    case "listed_gain": return { ...base, kind, basis: "gross", instrument: "unknown", realized: "unknown", qualifying_disposal_confirmed: "unknown", sponsor_director_or_placement_holder: "unknown", fund_excess_special_rate_confirmed: "unknown" };
    default: return { ...base, kind, basis: "gross" };
  }
}
export function investmentEntry(category: string, id: string, amount = "", contributed_on = ""): Investment {
  return { category, id, amount, contributed_on, qualification: "unknown" };
}
export { normalizeMoneyInput } from "../lib/normalize-money-input";
export function validMoney(value: string) {
  return /^\d{1,15}(?:\.\d{1,2})?$/.test(value);
}
export function hasMoney(value: string) {
  return /[1-9]/.test(value);
}
function validDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(value + "T00:00:00Z");
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value && !value.startsWith("0000");
}

// The usual case for each source, so an ordinary entry never stalls the estimate.
function usualIncomeAnswers(entry: Income): Record<string, string> {
  switch (entry.kind) {
    case "private_employment": return entry.basis === "gross" ? { benefits_valuation_complete: "yes" } : {};
    case "government_employment":
    case "ordinary_rent":
    case "ordinary_other": return { ordinary_treatment_confirmed: "yes" };
    case "ordinary_business": return { ordinary_treatment_confirmed: "yes", business_type: "ordinary", gross_receipts: entry.amount };
    case "bank_interest":
    case "fdr_profit":
    case "dps_profit":
    case "savings_certificate_profit":
    case "domestic_dividend": return { eligible_treatment_confirmed: "yes" };
    case "listed_gain": return { instrument: "listed_share", realized: "yes", qualifying_disposal_confirmed: "yes", sponsor_director_or_placement_holder: "no" };
    default: return {};
  }
}
/** Fields of this source that the estimate answers itself: still blank, and never chosen by the person. */
export function assumedIncomeFields(entry: Income, answeredPaths?: string[]): string[] {
  const values = entry as unknown as Record<string, unknown>;
  return Object.keys(usualIncomeAnswers(entry)).filter((field) => (values[field] === "unknown" || values[field] === null)
    && !answeredPaths?.includes("income." + entry.id + "." + field));
}

type Rows = "income" | "credits" | "income_deductions" | "investments.entries";
type Counted = { rows: Record<Rows, number[]>; skipped: string[] };
/** The rows ready to count, by form position. An unfinished row waits outside the estimate, listed by the field it needs. A mistyped amount stays in, so it is still flagged. */
function countedRows(facts: Facts, supportsSettlement: boolean): Counted {
  const skipped: string[] = [];
  const keep = <T,>(name: Rows, rows: T[], missing: (row: T) => string | null | false) => rows.flatMap((row, i) => {
    const field = missing(row);
    if (!field || field !== "amount" && !validMoney((row as { amount: string }).amount)) return [i];
    skipped.push(name + "." + i + "." + field);
    return [];
  });
  const income = keep("income", facts.income, (row) => !row.amount && "amount");
  for (const i of income) {
    const entry = facts.income[i];
    if ("expenses" in entry) (entry.expenses ?? []).forEach((expense, j) => skipped.push(
      ...(countsExpense(expense) ? [] : ["income." + i + ".expenses." + j + (expense.amount ? ".qualification" : ".amount")])));
  }
  const sources = new Set(income.map((i) => facts.income[i].id));
  return { skipped, rows: {
    income,
    credits: supportsSettlement ? keep("credits", facts.credits, (row) => !row.amount ? "amount" : row.kind === "withholding" && !sources.has(row.income_id ?? "") && "income_id") : [],
    income_deductions: keep("income_deductions", facts.deductions, (row) => !row.amount ? "amount" : !row.paid_on ? "paid_on" : row.qualified_bank_transfer === "unknown" && "qualified_bank_transfer"),
    "investments.entries": facts.investmentMode === "itemized" ? keep("investments.entries", facts.investments, (row) => !row.amount ? "amount" : !row.contributed_on && "contributed_on") : [],
  } };
}
// An expense lowers tax, so it counts only once the person says it qualifies.
const countsExpense = (expense: FinancialExpense) => !!expense.amount && expense.qualification !== "unknown";

/** The last day to file with no late charge. */
export function onTimeFilingDate(rules: Pick<RulePack, "filing_windows">) {
  return rules.filing_windows.filter((window) => window.policy === "neutral").map((window) => window.end).sort().at(-1) ?? "";
}
/** With no date chosen, filing on time is assumed, or today once that day has passed. */
export function assumedFilingDate(rules: Pick<RulePack, "filing_windows">, asOf = "") {
  const onTime = onTimeFilingDate(rules);
  return onTime && asOf > onTime ? asOf : onTime;
}
/** A payment or a filing plan is enough to ask what is left to pay. */
function plannedFiling(facts: Facts, selected: SelectedYear | undefined, credits: number[], asOf?: string): Filing | null {
  if (selected?.identity.supports_settlement === false || !facts.filing && !credits.length) return null;
  const filing = facts.filing ?? { filing_date: "", return_from_abroad_exception: "unknown", extension_or_other_exception: "unknown" };
  const date = filing.filing_date || (selected ? assumedFilingDate(selected.rules, asOf) : "");
  return date || facts.filing ? { ...filing, filing_date: date } : null;
}

/** Most tax is cut from salary. The person can pick another source. */
export function usualCreditSource(facts: Facts) {
  return facts.income.find((entry) => entry.kind === "private_employment" && entry.amount) ?? facts.income.find((entry) => entry.amount);
}
/** Adding a payment withdraws an earlier "no payments" answer. */
export function withCredit(facts: Facts, credit: Credit): Partial<Facts> {
  return { credits: [...facts.credits, credit], ...(facts.creditStatus === "confirmed_none" ? {
    creditStatus: "unknown", answeredPaths: (facts.answeredPaths ?? []).filter((path) => path !== "credits_completeness"),
  } : {}) };
}
/** The single salary deduction typed in Quick. Any other set of payments is edited in the payments window. */
export function quickTaxCutEntry(facts: Facts) {
  const [credit] = facts.credits;
  return facts.credits.length === 1 && credit.id === quickTaxCut && credit.kind === "withholding" ? credit : undefined;
}
export function withQuickTaxCut(facts: Facts, assessment_year: Year, amount: string): Partial<Facts> {
  const current = quickTaxCutEntry(facts);
  if (!amount) return { credits: facts.credits.filter((credit) => credit !== current) };
  return current ? { credits: [{ ...current, amount }] } : withCredit(facts, {
    id: quickTaxCut, kind: "withholding", income_id: usualCreditSource(facts)?.id ?? quickSalary, amount, paid_on: "", assessment_year, qualifying_claim_confirmed: "unknown",
  });
}

export type FilingChoice = { start: string; end: string; late: boolean; date: string; selected: boolean };
/** The filing periods still open, plus the one the person already picked. */
export function filingChoices(facts: Facts, selected: SelectedYear, asOf: string): FilingChoice[] {
  if (!selected.identity.supports_settlement) return [];
  const planned = facts.filing?.filing_date || assumedFilingDate(selected.rules, asOf);
  const asked = !!facts.filing || facts.credits.some((credit) => credit.amount);
  return [...selected.rules.filing_windows].sort((a, b) => a.start.localeCompare(b.start)).flatMap(({ start, end, policy }) => {
    const late = policy === "additional_tax", holds = start <= planned && planned <= end;
    return end >= asOf || holds ? [{ start, end, late, date: !late ? end : asOf > start && asOf <= end ? asOf : start, selected: holds && (!late || asked) }] : [];
  });
}
export function withFilingChoice(facts: Facts, selected: SelectedYear, choice: FilingChoice): Partial<Facts> {
  const filing = facts.filing ?? { filing_date: "", return_from_abroad_exception: "unknown", extension_or_other_exception: "unknown" };
  const plain = filing.return_from_abroad_exception === "unknown" && filing.extension_or_other_exception === "unknown"
    && !facts.answeredPaths?.some((path) => path.startsWith("filing."));
  // On time is already assumed, so going back to it leaves nothing to remember.
  return { filing: plain && choice.date === onTimeFilingDate(selected.rules) ? null : { ...filing, filing_date: choice.date } };
}

export function planningDefaults(facts: Facts, selected?: SelectedYear): string[] {
  const untouched = (path: string) => !facts.answeredPaths?.includes(path);
  const open = (path: string, answer: string) => answer === "unknown" && untouched(path) ? [path] : [];
  const { rows } = countedRows(facts, selected?.identity.supports_settlement !== false);
  const filing = plannedFiling(facts, selected, rows.credits);
  return [
    ...(filing ? [
      ...(facts.filing?.filing_date ? [] : ["filing.filing_date"]),
      ...open("profile.first_return", facts.profile.first_return),
      ...open("filing.return_from_abroad_exception", filing.return_from_abroad_exception),
      ...open("filing.extension_or_other_exception", filing.extension_or_other_exception),
      ...open("credits_completeness", facts.creditStatus),
    ] : []),
    ...rows.credits.flatMap((i) => [
      ...(facts.credits[i].paid_on ? [] : ["credits." + i + ".paid_on"]),
      ...(facts.credits[i].qualifying_claim_confirmed === "unknown" && untouched("credits." + facts.credits[i].id + ".qualifying_claim_confirmed") ? ["credits." + i + ".qualifying_claim_confirmed"] : []),
    ]),
    ...(facts.profile.new_taxpayer_floor === "unknown" && untouched("profile.new_taxpayer_floor") ? ["profile.new_taxpayer_floor"] : []),
    ...Object.entries(facts.coverage).filter(([key, answer]) => key !== "other_part2_donation_claims" && answer === "unknown" && untouched("coverage." + key)).map(([key]) => "coverage." + key),
    ...rows.income.flatMap((i) => assumedIncomeFields(facts.income[i], facts.answeredPaths).map((field) => "income." + i + "." + field)),
  ];
}
export function hasPlanningAssumptions(facts: Facts, selected?: SelectedYear) {
  return planningDefaults(facts, selected).length > 0 || facts.investmentMode === "categories" && Object.entries(facts.categoryAmounts ?? {}).some(([key, amount]) => !facts.inactiveCategories?.includes(key) && hasMoney(amount));
}

export function buildTaxRequest(facts: Facts, selected: SelectedYear, purpose: Purpose, planningAssumptions = false, asOf?: string): { request: TaxRequest | null; issue?: Issue; issues: Issue[]; skipped: string[]; formPath: (path: string) => string } {
  const { identity } = selected;
  const defaults = planningAssumptions ? planningDefaults(facts, selected) : [];
  const issues: Issue[] = [];
  const add = (path: string, code?: string) => { issues.push({ path, ...(code ? { code } : {}) }); };
  const every = (list: unknown[]) => list.map((_, i) => i);
  const { rows, skipped }: Counted = planningAssumptions ? countedRows(facts, identity.supports_settlement) : { skipped: [], rows: {
    income: every(facts.income), credits: every(facts.credits), income_deductions: every(facts.deductions), "investments.entries": every(facts.investments),
  } };
  // The server numbers the rows it was sent. Point its answers back at the form's rows.
  const formPath = (path: string) => {
    const name = (Object.keys(rows) as Rows[]).find((key) => path.startsWith(key + "."));
    if (!name) return path;
    const [sent, ...rest] = path.slice(name.length + 1).split(".");
    return [name, rows[name][Number(sent)] ?? sent, ...rest].join(".");
  };
  const filing = planningAssumptions ? plannedFiling(facts, selected, rows.credits, asOf) : identity.supports_settlement ? facts.filing : null;
  for (const i of rows.income) {
    const entry = facts.income[i];
    if (!validMoney(entry.amount)) add("income." + i + ".amount");
    if (entry.kind === "private_employment" && !validMoney(entry.excluded_group_insurance_benefit)) add("income." + i + ".excluded_group_insurance_benefit");
    if (entry.kind === "ordinary_business" && entry.gross_receipts !== null && !validMoney(entry.gross_receipts)) add("income." + i + ".gross_receipts");
    if ("expenses" in entry) {
      for (const [j, expense] of (entry.expenses ?? []).entries()) if (!validMoney(expense.amount) && !(planningAssumptions && !countsExpense(expense))) add("income." + i + ".expenses." + j + ".amount");
    }
  }
  function investmentIssues(entry: Investment, path: string) {
    if (!validMoney(entry.amount)) add(path + ".amount");
    if (!validDate(entry.contributed_on)) add(path + ".contributed_on");
    if (entry.actual_sum_assured_excluding_bonus != null && !validMoney(entry.actual_sum_assured_excluding_bonus)) add(path + ".actual_sum_assured_excluding_bonus");
    if (entry.certified_eligible_amount != null && !validMoney(entry.certified_eligible_amount)) add(path + ".certified_eligible_amount");
    for (const field of ["employee_annual", "employer_annual"] as const) if (entry.recognized_pf_contributions && !validMoney(entry.recognized_pf_contributions[field])) add(path + ".recognized_pf_contributions." + field);
  }
  if (facts.investmentMode === "aggregate" && facts.aggregate && !validMoney(facts.aggregate)) add("investments.amount");
  if (facts.investmentMode === "categories") for (const [category, amount] of Object.entries(facts.categoryAmounts ?? {})) {
    if (facts.inactiveCategories?.includes(category)) continue;
    if (amount && !validMoney(amount)) add("planning-investments." + category);
    if (!selected.investment_policies.some((policy) => policy.category === category)) add("planning-investments." + category, "retired_category");
  }
  if (facts.investmentMode === "itemized") for (const i of rows["investments.entries"]) investmentIssues(facts.investments[i], "investments.entries." + i);
  for (const i of rows.income_deductions) {
    const entry = facts.deductions[i];
    if (!validMoney(entry.amount)) add("income_deductions." + i + ".amount");
    if (!validDate(entry.paid_on)) add("income_deductions." + i + ".paid_on");
  }
  if (identity.supports_settlement) {
    for (const i of rows.credits) {
      const entry = facts.credits[i];
      if (!validMoney(entry.amount)) add("credits." + i + ".amount");
      if (!validDate(entry.paid_on) && !defaults.includes("credits." + i + ".paid_on")) add("credits." + i + ".paid_on");
      if (entry.kind === "withholding" && !facts.income.some(({ id }) => id === entry.income_id)) add("credits." + i + ".income_id");
    }
    if (facts.creditStatus === "confirmed_none" && facts.credits.length) add("credits_completeness");
    if (filing && !validDate(filing.filing_date)) add("filing.filing_date");
  }
  if (facts.scenario?.mode === "confirmed_eligible_total") {
    if (!validMoney(facts.scenario.amount)) add("scenario.amount");
    if (!validDate(facts.scenario.contributed_on)) add("scenario.contributed_on");
    if (!facts.scenarioConfirmed) add("scenario.confirmed_for_year");
  }
  if (facts.scenario?.mode === "itemized") {
    investmentIssues(facts.scenario.entry, "scenario.entry");
    if (facts.investmentMode === "aggregate" && hasMoney(facts.aggregate)) add("scenario", "scenario_method_conflict");
    if (facts.investmentMode === "categories" && Object.entries(facts.categoryAmounts ?? {}).some(([key, amount]) => !facts.inactiveCategories?.includes(key) && hasMoney(amount))) add("scenario", "scenario_method_conflict");
  }
  if (issues.length) return { request: null, issue: issues[0], issues, skipped, formPath };
  const assumed = (path: string) => defaults.includes(path);
  return {
    issues, skipped, formPath,
    request: {
      schema_version: 2, assessment_year: identity.assessment_year, expected_ruleset_revision: identity.revision_id, purpose,
      profile: { ...facts.profile, ...(assumed("profile.new_taxpayer_floor") ? { new_taxpayer_floor: "no" as const } : {}), ...(assumed("profile.first_return") ? { first_return: "no" as const } : {}), ...(!identity.supports_settlement ? { first_return: "unknown" as const } : {}) },
      coverage: Object.fromEntries(Object.entries(facts.coverage).map(([key, answer]) => [key, defaults.includes("coverage." + key) ? "no" : answer])) as Coverage,
      income: rows.income.map((i) => ({ i, entry: facts.income[i] })).map(({ i, entry }) => ({
        ...entry, ...(planningAssumptions && "expenses" in entry && entry.expenses ? { expenses: entry.expenses.filter(countsExpense) } : {}), ...Object.fromEntries(Object.entries(usualIncomeAnswers(entry)).filter(([field]) => assumed("income." + i + "." + field))),
      }) as Income),
      investments: facts.investmentMode === "categories"
        ? { mode: "planning_category_totals", entries: Object.entries(facts.categoryAmounts ?? {}).filter(([key, amount]) => !facts.inactiveCategories?.includes(key) && amount && hasMoney(amount)).map(([category, amount]) => ({ category, amount })) }
        : facts.investmentMode === "aggregate" && hasMoney(facts.aggregate)
        ? { mode: "confirmed_eligible_total", amount: facts.aggregate, confirmed_for_year: true }
        : { mode: "itemized", entries: facts.investmentMode === "itemized" ? rows["investments.entries"].map((i) => facts.investments[i]) : [] },
      income_deductions: rows.income_deductions.map((i) => facts.deductions[i]),
      credits: identity.supports_settlement ? rows.credits.map((i) => ({
        ...facts.credits[i],
        ...(assumed("credits." + i + ".paid_on") ? { paid_on: identity.income_period_end } : {}),
        ...(assumed("credits." + i + ".qualifying_claim_confirmed") ? { qualifying_claim_confirmed: "yes" as const } : {}),
      })) : [],
      credits_completeness: !identity.supports_settlement ? "unknown" : assumed("credits_completeness") ? rows.credits.length ? "complete" : "confirmed_none" : facts.creditStatus,
      filing: !identity.supports_settlement || !filing ? null : {
        ...filing,
        ...(assumed("filing.return_from_abroad_exception") ? { return_from_abroad_exception: "no" as const } : {}),
        ...(assumed("filing.extension_or_other_exception") ? { extension_or_other_exception: "no" as const } : {}),
      },
      scenario: facts.scenario,
    },
  };
}

export function draftKey(owner: string, year: Year, purpose: Purpose) {
  return "wealth.taxPlanner.v2:" + encodeURIComponent(owner) + ":" + year + ":" + purpose;
}
export function readDraft(storage: Pick<Storage, "getItem">, owner: string, year: Year, purpose: Purpose) {
  try {
    const raw = storage.getItem(draftKey(owner, year, purpose));
    if (!raw) return null;
    const data = JSON.parse(raw) as { schema?: number; owner?: string; year?: Year; purpose?: Purpose; revision?: string; facts?: Facts };
    if ((data.schema !== 2 && data.schema !== 3 && data.schema !== 4 && data.schema !== draftSchema) ||
      data.owner !== owner || data.year !== year || data.purpose !== purpose ||
      typeof data.revision !== "string" || !data.facts?.profile || !data.facts.coverage ||
      ![data.facts.income, data.facts.investments, data.facts.credits, data.facts.deductions].every(Array.isArray)) return null;
    const facts = data.facts;
    if (data.schema === 2) {
      // Older drafts did not distinguish a default "no" from a verified answer.
      facts.coverage = Object.fromEntries(Object.entries(initialFacts().coverage).map(([key, fallback]) => [
        key, facts.coverage[key as keyof Coverage] === "yes" ? "yes" : fallback,
      ])) as Coverage;
      if (facts.profile.new_taxpayer_floor === "no") facts.profile.new_taxpayer_floor = "unknown";
    }
    if (data.schema === 2 || data.schema === 3) {
      // Older Quick salary entries had no way to distinguish assumed and confirmed "yes".
      facts.income = facts.income.map((entry) => (
        isQuickSalary(entry) && entry.benefits_valuation_complete === "yes"
          ? { ...entry, benefits_valuation_complete: "unknown" } : entry
      ));
    }
    return { facts, revision: data.revision };
  } catch { return null; }
}
export function writeDraft(storage: Pick<Storage, "setItem">, owner: string, year: Year, purpose: Purpose, revision: string, facts: Facts) {
  storage.setItem(draftKey(owner, year, purpose), JSON.stringify({ schema: draftSchema, owner, year, purpose, revision, facts }));
}

export function purposeFor(period: SelectedYear["identity"]["income_period_status"], supportsSettlement: boolean): Purpose {
  return period !== "closed" ? "forward_planning" : supportsSettlement ? "filing" : "historical_comparison";
}

