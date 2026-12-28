import { afterEach, describe, expect, it, vi } from "vitest";
import { BackendApiError } from "@/lib/api/backend-api-client";
import { calculateWithRevisionRefresh, issueFromError, issuesFromError, publishTaxDraft } from "./api";
import { buildTaxRequest, draftKey, incomeEntry, initialFacts, investmentEntry, normalizeMoneyInput, planningDefaults, quickSalary, readDraft, filingChoices, withFilingChoice, writeDraft } from "./facts";
import { config, previewFixture } from "./test-fixtures";
import { sourceHref } from "./rule-sources";

const year = config().selected!;
const request = () => buildTaxRequest(initialFacts(), year, "filing").request!;
const json = (status: number, body: object) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

afterEach(() => vi.unstubAllGlobals());
describe("tax facts", () => {
  it("sends category amounts without fabricated payment dates and uses only the selected method", () => {
    const facts = initialFacts();
    facts.investmentMode = "categories";
    facts.categoryAmounts = { dps: "240000", government_security: "300000", savings_certificate: "300000", life_insurance: "40000" };
    facts.aggregate = "999999";
    const planningYear = config().selected!;
    planningYear.investment_policies.push(
      { category: "government_security", policy: "annual_capped", cap_group: "government_securities", rule_id: "investment.gov_securities" },
      { category: "savings_certificate", policy: "annual_capped", cap_group: "government_securities", rule_id: "investment.gov_securities" },
      { category: "life_insurance", policy: "insurance", cap_group: null, rule_id: "investment.life_insurance" },
    );
    const built = buildTaxRequest(facts, planningYear, "forward_planning", true);
    expect(built.issue).toBeUndefined();
    expect(built.request!.investments).toEqual({ mode: "planning_category_totals", entries: Object.entries(facts.categoryAmounts).map(([category, amount]) => ({ category, amount })) });
    expect(JSON.stringify(built.request!.investments)).not.toContain("contributed_on");
    facts.investmentMode = "aggregate";
    expect(buildTaxRequest(facts, year, "forward_planning", true).request!.investments).toEqual({ mode: "confirmed_eligible_total", amount: "999999", confirmed_for_year: true });
    expect(facts.categoryAmounts.dps).toBe("240000");
  });
  it("preserves decimal precision and accepts Bangla numerals", () => {
    expect(normalizeMoneyInput("৯৯৯,৯৯৯,৯৯৯,৯৯৯,৯৯৯.৯৯")).toBe("999999999999999.99");
    const facts = initialFacts();
    facts.income.push(incomeEntry("domestic_dividend", "dividend", "999999999999999.99"));
    expect(buildTaxRequest(facts, year, "filing").request?.income[0]).toMatchObject({
      kind: "domestic_dividend", amount: "999999999999999.99", basis: "gross",
    });
  });
  it("uses only the selected investment representation and keeps what-if separate", () => {
    const facts = initialFacts();
    facts.aggregate = "40000";
    facts.investments = [investmentEntry("government_security", "hidden-valid", "25000", "2026-05-05")];
    expect(buildTaxRequest(facts, year, "filing").issue).toBeUndefined();
    facts.aggregateConfirmed = true;
    expect(buildTaxRequest(facts, year, "filing").request?.investments).toEqual({ mode: "confirmed_eligible_total", amount: "40000", confirmed_for_year: true });
    facts.investmentMode = "itemized";
    facts.scenario = { mode: "itemized", entry: investmentEntry("dps", "scenario", "5000", "2026-05-05") };
    const built = buildTaxRequest(facts, year, "filing").request!;
    expect(built.investments).toEqual({ mode: "itemized", entries: facts.investments });
    expect(built.scenario).toEqual(facts.scenario);
    expect(facts.investments[0].id).toBe("hidden-valid");
  });
  it("leaves unowned drafts untouched and scopes opted-in drafts to owner, year and purpose", () => {
    const data = new Map([["wealth.taxPlanner.v1", '{"dividends":"50000"}']]);
    const storage = { getItem: (key: string) => data.get(key) ?? null, setItem: (key: string, value: string) => { data.set(key, value); } };
    expect(readDraft(storage, "owner", "2026-27", "filing")).toBeNull();
    const facts = initialFacts();
    facts.income.push(incomeEntry("domestic_dividend", "dividend", "50000"));
    writeDraft(storage, "owner", "2026-27", "filing", "old-revision", facts);
    expect(readDraft(storage, "owner", "2026-27", "filing")?.facts.income[0].kind).toBe("domestic_dividend");
    expect(readDraft(storage, "owner", "2026-27", "historical_comparison")).toBeNull();
    expect(readDraft(storage, "owner", "2027-28", "forward_planning")).toBeNull();
    expect(readDraft(storage, "other", "2026-27", "filing")).toBeNull();
    expect(data.get("wealth.taxPlanner.v1")).toBe('{"dividends":"50000"}');
    expect(data.get(draftKey("owner", "2026-27", "filing"))).not.toContain("annual_liability");
  });
  it("does not persist Quick assumptions or trust unverified no answers in schema 2", () => {
    const facts = initialFacts();
    const quick = buildTaxRequest(facts, year, "filing", true).request!;
    const detailed = buildTaxRequest(facts, year, "filing").request!;
    expect(quick.coverage.wealth_surcharge).toBe("no");
    expect(quick.profile.new_taxpayer_floor).toBe("no");
    expect(detailed.coverage.wealth_surcharge).toBe("unknown");
    expect(detailed.profile.new_taxpayer_floor).toBe("unknown");
    expect(facts.coverage).toEqual(detailed.coverage);
    const filing = { filing_date: "2026-08-10", return_from_abroad_exception: "no", extension_or_other_exception: "no" } as const;
    expect(buildTaxRequest({ ...facts, filing }, year, "filing", true).request?.coverage).toEqual(quick.coverage);
    facts.coverage.wealth_surcharge = "no";
    facts.coverage.personal_vehicle_advance_tax = "yes";
    facts.profile.new_taxpayer_floor = "no";
    facts.income.push(incomeEntry("bank_interest", "interest", "20000"));
    const data = { schema: 2, owner: "owner", year: "2026-27", purpose: "filing", revision: "old", facts };
    const previous = readDraft({ getItem: () => JSON.stringify(data) }, "owner", "2026-27", "filing");
    expect(previous?.facts.coverage.wealth_surcharge).toBe("unknown");
    expect(previous?.facts.coverage.personal_vehicle_advance_tax).toBe("yes");
    expect(previous?.facts.profile.new_taxpayer_floor).toBe("unknown");
    expect(previous?.facts.income).toEqual(facts.income);
    const current = readDraft({ getItem: () => JSON.stringify({ ...data, schema: 3 }) }, "owner", "2026-27", "filing");
    expect(current?.facts.coverage).toEqual(facts.coverage);
  });
  it("links to verified public PDF pages only", () => {
    const doc = { id: "guide", edition: "audit PDF", public_edition: "public PDF", public_url: "https://nbr.gov.bd/test.pdf#page=9", sha256: "unused" };
    const ref = { document_id: doc.id, pdf_pages: [53], provision: "Financial expenses" };
    expect(sourceHref(doc, ref)).toBe("https://nbr.gov.bd/test.pdf");
    expect(sourceHref(doc, { ...ref, public_pdf_pages: [61] })).toBe("https://nbr.gov.bd/test.pdf#page=61");
  });
  it.each([2, 3])("reconfirms only ambiguous Quick salary valuations in draft schema %i", (schema) => {
    const facts = initialFacts();
    facts.income = [[quickSalary, "900000"], ["detailed-salary", "20000"]].map(([id, amount]) => ({
      id, amount, kind: "private_employment", basis: "gross",
      excluded_group_insurance_benefit: "0", benefits_valuation_complete: "yes",
    }));
    const data = { schema, owner: "owner", year: "2026-27", purpose: "filing", revision: "old", facts };
    const restore = () => readDraft({ getItem: () => JSON.stringify(data) }, "owner", "2026-27", "filing")?.facts;
    const restored = restore()!;
    expect(restored.income).toMatchObject([
      { id: quickSalary, amount: "900000", benefits_valuation_complete: "unknown" },
      { id: "detailed-salary", benefits_valuation_complete: "yes" },
    ]);
    expect(buildTaxRequest(restored, year, "filing", true).request?.income[0]).toMatchObject({ benefits_valuation_complete: "yes" });
    expect(buildTaxRequest(restored, year, "filing").request?.income[0]).toMatchObject({ benefits_valuation_complete: "unknown" });
    const [first] = facts.income;
    if (first.kind === "private_employment") first.benefits_valuation_complete = "no";
    expect(restore()?.income[0]).toMatchObject({ benefits_valuation_complete: "no" });
  });
});
describe("revision API", () => {
  it("refetches once and retries identical facts with the new revision", async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(json(409, { message: "Rules changed", error_code: "RULESET_CHANGED" }))
      .mockResolvedValueOnce(json(200, { success: true, data: config("2026-27", "published-2") }))
      .mockResolvedValueOnce(json(200, { success: true, data: { revision_id: "published-2" } }));
    vi.stubGlobal("fetch", fetchMock);
    const refresh = vi.fn();
    const original = request();
    await expect(calculateWithRevisionRefresh(original, new AbortController().signal, refresh)).resolves.toMatchObject({ revision_id: "published-2" });
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(fetchMock.mock.calls[1][0]).not.toContain("assessment_year=");
    const { assessment_year, purpose, ...facts } = original;
    expect(JSON.parse(fetchMock.mock.calls[2][1].body)).toEqual({ ...facts, expected_ruleset_revision: "published-2" });
    expect(fetchMock.mock.calls.every(([, init]) => init.cache === "no-store")).toBe(true);
    expect(refresh).toHaveBeenCalledOnce();
  });
  it("does not loop after a second conflict", async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(json(409, { message: "Rules changed", error_code: "RULESET_CHANGED" }))
      .mockResolvedValueOnce(json(200, { success: true, data: config("2026-27", "published-2") }))
      .mockResolvedValueOnce(json(409, { message: "Rules changed again", error_code: "RULESET_CHANGED" }));
    vi.stubGlobal("fetch", fetchMock);
    await expect(calculateWithRevisionRefresh(request(), new AbortController().signal, vi.fn())).rejects.toMatchObject({ code: "RULESET_CHANGED" });
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });
  it("publishes only the exact preview version with the acknowledgment", async () => {
    const fetchMock = vi.fn().mockResolvedValue(json(200, { success: true, data: {} }));
    vi.stubGlobal("fetch", fetchMock);
    await publishTaxDraft("draft-1", previewFixture.preview, "  reviewed fixture outputs  ", true);
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({
      edit_version: 3, content_hash: "draft-hash", expected_published_revision_id: null,
      change_reason: "reviewed fixture outputs", acknowledge_fixture_deltas: true,
    });
    expect(issueFromError(new BackendApiError("Invalid", 422, "VALIDATION_ERROR", {
      errors: [{ loc: ["body", "income", 0, "private_employment", "amount"], msg: "Invalid amount" }],
    }))).toEqual({ path: "income.0.amount", message: "Invalid amount" });
    expect(issueFromError(new BackendApiError("Invalid", 422, "VALIDATION_ERROR", {
      errors: [{ loc: ["body", "income", 0, "expenses", 0], type: "tax_payment_duplicate", msg: "A payment cannot be entered more than once" }],
    }))).toEqual({ path: "income.0.expenses.0", code: "tax_payment_duplicate", message: "A payment cannot be entered more than once" });
  });
});



describe("public planning lifecycle regressions", () => {
  it("round trips explicit uncertainty without replacing it with an annual default", () => {
    const facts = initialFacts();
    facts.income = [incomeEntry("private_employment", quickSalary, "900000")];
    expect(buildTaxRequest(facts, year, "forward_planning", true).request!.coverage.foreign_or_treaty_income).toBe("no");
    facts.coverage.foreign_or_treaty_income = "no";
    facts.answeredPaths = ["coverage.foreign_or_treaty_income", "profile.new_taxpayer_floor", "income." + quickSalary + ".benefits_valuation_complete"];
    facts.coverage.foreign_or_treaty_income = "unknown";
    const data = new Map<string, string>();
    const storage = { getItem: (key: string) => data.get(key) ?? null, setItem: (key: string, value: string) => { data.set(key, value); } };
    writeDraft(storage, "owner", "2026-27", "forward_planning", "revision", facts);
    const restored = readDraft(storage, "owner", "2026-27", "forward_planning")!.facts;
    const built = buildTaxRequest(restored, year, "forward_planning", true).request!;
    expect(built.coverage.foreign_or_treaty_income).toBe("unknown");
    expect(built.coverage.wealth_surcharge).toBe("no");
    expect(built.profile.new_taxpayer_floor).toBe("unknown");
    expect(built.income[0]).toMatchObject({ benefits_valuation_complete: "unknown" });
    expect(restored.answeredPaths).toEqual(facts.answeredPaths);
  });
  it("compares normalized base facts independently of an invalid hypothetical and inactive raw edits", () => {
    const facts = initialFacts();
    facts.investmentMode = "categories"; facts.categoryAmounts = { dps: "40000" };
    const buildBase = () => buildTaxRequest({ ...facts, scenario: null, scenarioConfirmed: false }, year, "forward_planning", true).request;
    const original = buildBase();
    facts.coverage.foreign_or_treaty_income = "no";
    facts.answeredPaths = ["coverage.foreign_or_treaty_income"];
    facts.categoryAmounts.empty_retained = ""; facts.inactiveCategories = ["empty_retained"];
    facts.aggregate = "invalid inactive total";
    facts.scenario = { mode: "confirmed_eligible_total", amount: "invalid", contributed_on: "", confirmed_for_year: true };
    expect(buildTaxRequest(facts, year, "forward_planning", true).request).toBeNull();
    expect(buildBase()).toEqual(original);
  });
  it.each(["", "2026-11-01"])("omits inactive settlement records but preserves their draft values (%s)", (date) => {
    const facts = initialFacts();
    facts.filing = { filing_date: date, return_from_abroad_exception: "unknown", extension_or_other_exception: "yes" };
    facts.credits = [{ id: "record", kind: "withholding", amount: "bad", paid_on: "", assessment_year: "2026-27", qualifying_claim_confirmed: "unknown" }];
    facts.creditStatus = "confirmed_none"; facts.profile.first_return = "yes";
    const planning = buildTaxRequest(facts, config("2027-28").selected!, "forward_planning", true);
    expect(planning.issues).toEqual([]);
    expect(planning.request).toMatchObject({ filing: null, credits: [], credits_completeness: "unknown", profile: { first_return: "unknown" } });
    expect(facts.filing.filing_date).toBe(date); expect(facts.credits[0].amount).toBe("bad");
    expect(buildTaxRequest(facts, year, "forward_planning", true).issues.map((issue) => issue.path)).toContain("credits.0.amount");
    expect(buildTaxRequest(facts, year, "forward_planning", true).issues.some((issue) => issue.path === "filing.filing_date")).toBe(!date);
  });
  it("collects simultaneous field issues and explicitly inactivates a retired category without losing amounts", () => {
    const facts = initialFacts(); facts.income = [incomeEntry("private_employment", "a", "bad"), incomeEntry("ordinary_other", "b", "-2")];
    facts.investmentMode = "categories"; facts.categoryAmounts = { dps: "30000", retired: "12000" };
    expect(buildTaxRequest(facts, year, "forward_planning", true).issues).toEqual([
      { path: "income.0.amount" }, { path: "income.1.amount" }, { path: "planning-investments.retired", code: "retired_category" },
    ]);
    facts.income = []; facts.inactiveCategories = ["retired"];
    expect(buildTaxRequest(facts, year, "forward_planning", true).request!.investments).toEqual({ mode: "planning_category_totals", entries: [{ category: "dps", amount: "30000" }] });
    expect(facts.categoryAmounts.retired).toBe("12000");
  });
  it("returns every schema error with a normalized actionable path", () => {
    expect(issuesFromError(new BackendApiError("Invalid", 422, "VALIDATION_ERROR", { errors: [
      { loc: ["body", "income", 0, "private_employment", "amount"], msg: "Bad income" },
      { loc: ["body", "scenario", "itemized", "entry", "contributed_on"], msg: "Bad date" },
    ] })).map((issue) => issue.path)).toEqual(["income.0.amount", "scenario.entry.contributed_on"]);
    expect(issuesFromError(new BackendApiError("Invalid", 422, "VALIDATION_ERROR", { field: "scenario.amount" }))[0].path).toBe("scenario.amount");
  });
  it.each(["TAX_CALCULATIONS_SUSPENDED", "TAX_RULES_UNAVAILABLE"])("invalidates a retained estimate immediately on %s", async (code) => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(json(503, { message: "Unavailable", error_code: code })));
    const invalidate = vi.fn();
    await expect(calculateWithRevisionRefresh(request(), new AbortController().signal, vi.fn(), invalidate)).rejects.toMatchObject({ code });
    expect(invalidate).toHaveBeenCalledOnce();
  });
  it.each(["suspended", "unselected", "retry-failed", "refresh-failed"])("invalidates before refresh and installs authoritative configuration on %s", async (mode) => {
    const next = config("2026-27", "published-2");
    if (mode === "suspended") next.calculations_suspended = true;
    if (mode === "unselected") next.selected = null;
    const invalidated = vi.fn(), refreshed = vi.fn();
    const fetchMock = vi.fn().mockResolvedValueOnce(json(409, { message: "Changed", error_code: "RULESET_CHANGED" }));
    fetchMock.mockImplementationOnce(async () => { expect(invalidated).toHaveBeenCalledOnce(); return mode === "refresh-failed" ? json(503, { message: "offline" }) : json(200, { success: true, data: next }); });
    fetchMock.mockResolvedValueOnce(json(503, { message: "retry failed" }));
    vi.stubGlobal("fetch", fetchMock);
    await expect(calculateWithRevisionRefresh(request(), new AbortController().signal, refreshed, invalidated)).rejects.toBeInstanceOf(Error);
    expect(invalidated).toHaveBeenCalledOnce();
    if (mode === "refresh-failed") expect(refreshed).not.toHaveBeenCalled(); else expect(refreshed).toHaveBeenCalledWith(next);
    expect(fetchMock).toHaveBeenCalledTimes(mode === "retry-failed" ? 3 : 2);
  });
});

describe("ordinary entries never stall the estimate", () => {
  const build = (facts: ReturnType<typeof initialFacts>) => buildTaxRequest(facts, year, "forward_planning", true);

  it.each([
    ["bank_interest", { eligible_treatment_confirmed: "yes" }],
    ["fdr_profit", { eligible_treatment_confirmed: "yes" }],
    ["dps_profit", { eligible_treatment_confirmed: "yes" }],
    ["savings_certificate_profit", { eligible_treatment_confirmed: "yes" }],
    ["domestic_dividend", { eligible_treatment_confirmed: "yes" }],
    ["government_employment", { ordinary_treatment_confirmed: "yes" }],
    ["ordinary_rent", { ordinary_treatment_confirmed: "yes" }],
    ["ordinary_other", { ordinary_treatment_confirmed: "yes" }],
    ["ordinary_business", { ordinary_treatment_confirmed: "yes", business_type: "ordinary", gross_receipts: "100000" }],
    ["private_employment", { benefits_valuation_complete: "yes" }],
    ["listed_gain", { instrument: "listed_share", realized: "yes", qualifying_disposal_confirmed: "yes", sponsor_director_or_placement_holder: "no" }],
  ] as const)("assumes the usual case for an unanswered %s source without saving it", (kind, expected) => {
    const facts = initialFacts();
    facts.income = [incomeEntry(kind, "source", "100000")];
    const saved = structuredClone(facts.income);
    expect(build(facts).request!.income[0]).toMatchObject(expected);
    expect(facts.income).toEqual(saved);
  });

  it("keeps an explicit unsure or no answer", () => {
    const facts = initialFacts();
    facts.income = [{ ...incomeEntry("bank_interest", "interest", "100000") }, { ...incomeEntry("ordinary_rent", "rent", "100000"), ordinary_treatment_confirmed: "no" } as never];
    facts.answeredPaths = ["income.interest.eligible_treatment_confirmed"];
    const income = build(facts).request!.income;
    expect(income[0]).toMatchObject({ eligible_treatment_confirmed: "unknown" });
    expect(income[1]).toMatchObject({ ordinary_treatment_confirmed: "no" });
  });

  it("leaves out a just-added source that has no amount yet", () => {
    const facts = initialFacts();
    facts.income = [incomeEntry("private_employment", quickSalary, "900000"), incomeEntry("precious_metal_gain", "gold")];
    const built = build(facts);
    expect(built.issues).toEqual([]);
    expect(built.request!.income.map((entry) => entry.id)).toEqual([quickSalary]);
  });

  it("keeps assumptions and assumes a plain filing when a filing date is added", () => {
    const facts = initialFacts();
    facts.income = [incomeEntry("private_employment", quickSalary, "900000")];
    facts.filing = { filing_date: "2026-11-01", return_from_abroad_exception: "unknown", extension_or_other_exception: "unknown" };
    facts.credits = [{ id: "record", kind: "withholding", income_id: quickSalary, amount: "12000", paid_on: "2026-06-30", assessment_year: "2026-27", qualifying_claim_confirmed: "unknown" }];
    const request = build(facts).request!;
    expect(request.coverage.wealth_surcharge).toBe("no");
    expect(request.profile.first_return).toBe("no");
    expect(request.filing).toMatchObject({ return_from_abroad_exception: "no", extension_or_other_exception: "no" });
    expect(request.credits[0].qualifying_claim_confirmed).toBe("yes");
    expect(request.credits_completeness).toBe("complete");
    facts.credits = [];
    expect(build(facts).request!.credits_completeness).toBe("confirmed_none");
    facts.answeredPaths = ["profile.first_return", "credits_completeness"];
    expect(build(facts).request!.profile.first_return).toBe("unknown");
    expect(build(facts).request!.credits_completeness).toBe("unknown");
  });
});

describe("payments and unfinished entries", () => {
  const windows = [
    { start: "2026-07-01", end: "2026-09-30", policy: "incentive", rate: "5", limit: "25000" },
    { start: "2026-10-01", end: "2026-12-31", policy: "neutral", rate: "0", limit: "0" },
    { start: "2027-01-01", end: "2027-03-31", policy: "additional_tax", rate: "2", limit: "3000" },
  ] as typeof year.rules.filing_windows;
  const selected = { ...year, rules: { ...year.rules, filing_windows: windows } };
  const build = (facts: ReturnType<typeof initialFacts>) => buildTaxRequest(facts, selected, "forward_planning", true);
  const salaried = () => ({ ...initialFacts(), income: [incomeEntry("private_employment", quickSalary, "900000")] });
  const payment = (patch = {}) => ({ id: "cut", kind: "withholding" as const, income_id: quickSalary, amount: "12000", paid_on: "", assessment_year: "2026-27" as const, qualifying_claim_confirmed: "unknown" as const, ...patch });

  it("needs only the amount of a tax payment to ask for what is left, filed on time", () => {
    const facts = { ...salaried(), credits: [payment()] };
    const { request, issues, skipped } = build(facts);
    expect(issues).toEqual([]);
    expect(skipped).toEqual([]);
    expect(request!.filing).toEqual({ filing_date: "2026-12-31", return_from_abroad_exception: "no", extension_or_other_exception: "no" });
    expect(request!.credits[0]).toMatchObject({ amount: "12000", paid_on: selected.identity.income_period_end, qualifying_claim_confirmed: "yes" });
    expect(request!.credits_completeness).toBe("complete");
    expect(planningDefaults(facts, selected)).toEqual(expect.arrayContaining(["filing.filing_date", "credits.0.paid_on"]));
    expect(facts.filing).toBeNull();
  });

  it.each([
    ["2026-12-31", "2026-12-31"], ["2027-01-01", "2027-01-01"], ["2027-02-10", "2027-02-10"],
  ])("on %s, assumes filing on %s so a late charge is never left out", (asOf, filed) => {
    const facts = { ...salaried(), credits: [payment()] };
    expect(buildTaxRequest(facts, selected, "forward_planning", true, asOf).request!.filing!.filing_date).toBe(filed);
  });

  it("offers only open filing periods and remembers nothing when filing on time", () => {
    const facts = salaried(), labels = (asOf: string, of = facts) => filingChoices(of, selected, asOf).map((choice) => [choice.start, choice.date, choice.selected]);
    const [onTime, late] = filingChoices(facts, selected, "2026-12-28");
    expect([onTime.selected, onTime.date, late.selected]).toEqual([true, "2026-12-31", false]);
    const planned = { ...facts, ...withFilingChoice(facts, selected, late) };
    expect(planned.filing).toMatchObject({ filing_date: late.start });
    expect(filingChoices(planned, selected, "2026-12-28").find((choice) => choice.selected)!.start).toBe(late.start);
    expect(withFilingChoice(planned, selected, onTime)).toEqual({ filing: null });
    // After the deadline nothing is marked until a late period is really counted.
    expect(labels("2027-01-05").every(([start, , chosen]) => start >= "2027" && !chosen)).toBe(true);
    expect(labels("2027-01-05")[0][1]).toBe("2027-01-05");
    expect(labels("2027-01-05", { ...facts, credits: [payment()] })[0][2]).toBe(true);
  });

  it("does not ask for a balance when there is no payment or filing plan", () => {
    expect(build(salaried()).request!.filing).toBeNull();
  });

  it("uses the on-time date while a chosen filing date is still empty", () => {
    const facts = { ...salaried(), filing: { filing_date: "", return_from_abroad_exception: "unknown" as const, extension_or_other_exception: "unknown" as const } };
    expect(build(facts).request!.filing!.filing_date).toBe("2026-12-31");
    facts.filing.filing_date = "2027-01-15";
    expect(build(facts).request!.filing!.filing_date).toBe("2027-01-15");
  });

  it("leaves out unfinished entries anywhere in the list and maps results back to the form", () => {
    const facts = salaried();
    facts.income = [incomeEntry("fdr_profit", "empty"), ...facts.income, { ...incomeEntry("bank_interest", "bank", "100000"), expenses: [
      { id: "unsure", kind: "bank_or_finance_charge", amount: "500", qualification: "unknown" }, { id: "sure", kind: "bank_or_finance_charge", amount: "1000", qualification: "yes" },
    ] } as never];
    facts.credits = [payment({ amount: "" }), payment({ id: "orphan", income_id: undefined }), payment({ id: "ok" })];
    facts.deductions = [{ id: "czm", kind: "czm_donation", amount: "10000", paid_on: "2026-01-10", qualified_bank_transfer: "unknown" }];
    const { request, issues, skipped, formPath } = build(facts);
    expect(issues).toEqual([]);
    expect(request!.income.map((row) => row.id)).toEqual([quickSalary, "bank"]);
    expect(request!.income[0]).toMatchObject({ benefits_valuation_complete: "yes" });
    expect(request!.income[1]).toMatchObject({ eligible_treatment_confirmed: "yes", expenses: [{ id: "sure" }] });
    expect(request!.credits.map((row) => row.id)).toEqual(["ok"]);
    expect(request!.income_deductions).toEqual([]);
    expect(skipped).toEqual(["income.0.amount", "income.2.expenses.0.qualification", "credits.0.amount", "credits.1.income_id", "income_deductions.0.qualified_bank_transfer"]);
    expect(formPath("income.1.eligible_treatment_confirmed")).toBe("income.2.eligible_treatment_confirmed");
    expect(formPath("credits.0")).toBe("credits.2");
    expect(formPath("filing.filing_date")).toBe("filing.filing_date");
  });

  it("leaves out an investment payment without a date, but still flags a mistyped amount", () => {
    const facts = salaried();
    facts.investmentMode = "itemized";
    facts.investments = [investmentEntry("dps", "undated", "60000"), investmentEntry("dps", "dated", "50000", "2026-01-10")];
    expect(build(facts).request!.investments).toMatchObject({ mode: "itemized", entries: [{ id: "dated" }] });
    facts.credits = [payment({ amount: "12 lakh" })];
    expect(build(facts).issues).toEqual([{ path: "credits.0.amount" }]);
  });

  it("takes new rent as the full amount and keeps an older taxable entry as it was", () => {
    expect(incomeEntry("ordinary_rent", "rent", "420000")).toMatchObject({ basis: "gross" });
    const facts = salaried();
    facts.income.push({ ...incomeEntry("ordinary_rent", "old", "315000"), basis: "precomputed_taxable" } as never);
    expect(build(facts).request!.income[1]).toMatchObject({ basis: "precomputed_taxable", amount: "315000" });
  });
});
