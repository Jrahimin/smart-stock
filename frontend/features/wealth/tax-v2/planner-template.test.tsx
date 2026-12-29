/** @vitest-environment jsdom */

import "@testing-library/jest-dom/vitest";
import * as React from "react";
import { useState } from "react";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { TaxBreakdown, TaxResult } from "./contracts";
import { buildTaxRequest, initialFacts, incomeEntry } from "./facts";
import { ScenarioForm } from "./scenario-form";
import { FilingTime, ProfileStep, InvestmentsStep, CreditsStep, IncomeStep, QuickTaxCut } from "./planner-form";
import { nearestStop, nextStop, sliderMarks } from "./investment-slider";
import { PlannerResults } from "./planner-results";
import { subtractMoney, TaxHero, TaxJourney, TaxSnapshot } from "./planner-template";
import { RebateDetails } from "./rebate-details";
import { focusField } from "./focus-field";
import { config, result } from "./test-fixtures";

const selected = config("2027-28").selected!;
const request = buildTaxRequest(initialFacts(), selected, "forward_planning", true).request!;
const baseline = result(request);

describe("QA repair guardrails", () => {
  it.each(["en", "bn"] as const)("explains excluded donation dates and unavailable settlement in %s", (locale) => {
    const facts = initialFacts(), change = vi.fn();
    facts.deductions = [{ id: "outside", kind: "czm_donation", amount: "10000", paid_on: "2026-06-30", qualified_bank_transfer: "yes" }];
    const view = render(<InvestmentsStep facts={facts} change={change} selected={selected} locale={locale} />);
    expect(screen.getByText(/Excluded from this estimate|এই হিসাব থেকে বাদ/)).toHaveTextContent(selected.identity.income_period_start);
    view.unmount();
    render(<CreditsStep facts={facts} change={change} selected={selected} locale={locale} />);
    expect(screen.getByRole("button", { name: locale === "en" ? "Add tax payment" : "Tax পরিশোধ যোগ করুন" })).toBeDisabled();
    expect(screen.getByText(/Annual planning only|শুধু বার্ষিক Tax পরিকল্পনা/)).toBeVisible();
  });

  it("warns before adding a review-only source and preserves expense qualification on amount edits", () => {
    const facts = initialFacts(), change = vi.fn();
    const bank = incomeEntry("bank_interest", "bank", "100000");
    if (bank.kind !== "bank_interest") throw new Error("Expected financial income");
    bank.expenses = [{ id: "expense", kind: "bank_or_finance_charge", amount: "1000", qualification: "yes" }];
    facts.income = [bank];
    render(<IncomeStep facts={facts} change={change} selected={selected} locale="en" />);
    fireEvent.click(screen.getByRole("button", { name: "Source details" }));
    fireEvent.change(screen.getByRole("combobox", { name: "Source to add" }), { target: { value: "foreign" } });
    expect(screen.getByText(/Separate review required:/)).toBeVisible();
    fireEvent.change(screen.getByRole("textbox", { name: "Expense amount" }), { target: { value: "2000" } });
    expect(change.mock.lastCall![0].income[0].expenses[0]).toMatchObject({ amount: "2000", qualification: "yes" });
    fireEvent.change(screen.getByRole("combobox", { name: "Expense type" }), { target: { value: "borrowing_interest" } });
    expect(change.mock.lastCall![0].income[0].expenses[0]).toMatchObject({ kind: "borrowing_interest", qualification: "unknown" });
  });

  it.each(["en", "bn"] as const)("discloses all eight review-only sources before entry in %s", (locale) => {
    render(<IncomeStep facts={initialFacts()} change={vi.fn()} selected={selected} locale={locale} />);
    const source = screen.getByRole("combobox", { name: locale === "en" ? "Source to add" : "যোগ করার উৎস" });
    for (const kind of ["foreign", "conditional_exemption", "property_gain", "precious_metal_gain", "partnership_or_aop", "final_tax", "restricted_tax", "unclassified"]) {
      fireEvent.change(source, { target: { value: kind } });
      expect(screen.getByText(/Separate review required:|আলাদা পর্যালোচনা প্রয়োজন:/)).toBeVisible();
    }
    fireEvent.change(source, { target: { value: "private_employment" } });
    expect(screen.queryByText(/Separate review required:|আলাদা পর্যালোচনা প্রয়োজন:/)).not.toBeInTheDocument();
  });

  it.each(["2026-07-01", "2027-06-30", "2027-07-01"])("explains only CZM dates outside the inclusive period: %s", (date) => {
    const facts = initialFacts();
    facts.deductions = [{ id: "donation", kind: "czm_donation", amount: "10000", paid_on: date, qualified_bank_transfer: "yes" }];
    render(<InvestmentsStep facts={facts} change={vi.fn()} selected={selected} locale="en" />);
    expect(!!screen.queryByText(/Excluded from this estimate:/)).toBe(date === "2027-07-01");
  });

  it("retains existing payments without settlement and enables entry when settlement is supported", () => {
    const facts = initialFacts(), change = vi.fn();
    facts.credits = [{ id: "saved", kind: "ordinary_advance", amount: "5000", paid_on: "2026-11-01", assessment_year: "2027-28", qualifying_claim_confirmed: "yes" }];
    const view = render(<CreditsStep facts={facts} change={change} selected={selected} locale="en" />);
    expect(screen.getByRole("textbox", { name: "Tax paid" })).toHaveValue("5,000");
    expect(screen.getByRole("button", { name: "Add tax payment" })).toBeDisabled();
    expect(change).not.toHaveBeenCalled();
    view.rerender(<CreditsStep facts={facts} change={change} selected={config("2026-27").selected!} locale="en" />);
    expect(screen.getByRole("button", { name: "Add tax payment" })).toBeEnabled();
    fireEvent.click(screen.getByRole("button", { name: "Add tax payment" }));
    expect(change.mock.lastCall![0].credits).toHaveLength(2);
    expect(change.mock.lastCall![0].credits[0]).toEqual(facts.credits[0]);
  });
});

// Checkpoints for 900,000 gross salary, 600,000 taxable income and a 5,000 minimum.
const cases = [
  { eligible: "50000", entitlement: "5000", post: "15000", topUp: "0", liability: "15000", remaining: "100000", saving: "10000", progress: 33 },
  { eligible: "149999", entitlement: "14999.90", post: "5000.10", topUp: "0", liability: "5000.10", remaining: "1", saving: "0.10", progress: 99 },
  { eligible: "150000", entitlement: "15000", post: "5000", topUp: "0", liability: "5000", remaining: null, saving: "0", progress: 100 },
  { eligible: "150001", entitlement: "15000.10", post: "4999.90", topUp: "0.10", liability: "5000", remaining: null, saving: "0", progress: 100 },
  { eligible: "180000", entitlement: "18000", post: "2000", topUp: "3000", liability: "5000", remaining: null, saving: "0", progress: 100 },
] as const;

function checkpoint(item: typeof cases[number]): TaxBreakdown {
  return {
    ...baseline.base, eligible_investment: item.eligible, post_rebate_tax: item.post,
    minimum_tax_binding: item.topUp !== "0", minimum_tax_top_up: item.topUp, annual_liability: item.liability,
    rebate: {
      ...baseline.base.rebate, entitlement: item.entitlement, investment_limit: item.entitlement, effective_tax_reduction: item.liability === "15000" ? "5000" : item.liability === "5000.10" ? "14999.90" : "15000",
      additional_eligible_investment_for_lowest_usable_liability: item.remaining,
      potential_additional_tax_saving: item.saving,
    },
  };
}

function showProgress(base: TaxBreakdown, scenario = false) {
  const response: TaxResult = scenario ? {
    ...baseline, scenario: {
      breakdown: base, eligible_increment: base.eligible_investment, annual_saving: String(20000 - Number(base.annual_liability)),
      settlement_saving: null, limiting_reason: null, is_historical: false,
    },
  } : { ...baseline, base };
  return render(<>
    <TaxSnapshot result={response} locale="en" />
    <ScenarioForm facts={initialFacts()} change={vi.fn()} selected={selected} locale="en"
      asOf="2026-11-05" calculate={vi.fn()} disabled={false}
      base={scenario ? baseline.base : base} result={response} />
  </>);
}

afterEach(cleanup);

describe("restored tax presentation", () => {
  it("names the year and leaves the numbers to the Snapshot", () => {
    const { container, rerender } = render(<TaxHero locale="en" identity={selected.identity} />);
    expect(screen.getByText("Bangladesh · Tax year 2027–28")).toBeVisible();
    expect(container).not.toHaveTextContent("৳");
    expect(container.querySelector('img[src="/wealth/tax-hero/tax-investment-folio.webp"]')).toHaveAttribute("alt", "");
    rerender(<TaxHero locale="bn" identity={selected.identity} />);
    expect(screen.getByText("বাংলাদেশ · Tax বছর ২০২৭–২৮")).toBeVisible();
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Tax Planner");
  });
  it.each(cases)("reconciles the journey at eligible investment $eligible", (item) => {
    render(<TaxJourney result={{ ...baseline, base: checkpoint(item) }} locale="en" />);
    const amount = (label: string) => Number(screen.getByText(label).parentElement!.querySelector("b")!.textContent!.replace(/[^\d.]/g, ""));
    expect(amount("Before rebate")).toBe(20000);
    expect(Math.abs(amount("Before rebate") - amount("Rebate for investing") - Number(item.liability))).toBeLessThan(1);
    expect(amount("Annual Tax")).toBe(Math.round(Number(item.liability)));
  });

  it("explains statutory versus usable rebate", () => {
    render(<RebateDetails base={baseline.base} locale="en" />);
    fireEvent.click(screen.getByRole("button", { name: "How your rebate is calculated" }));
    expect(screen.getByRole("tooltip")).toHaveTextContent("Statutory entitlement");
    expect(screen.getByRole("tooltip")).toHaveTextContent("Usable tax reduction");
  });

  it("shows an ordinary salary in three open cards and explains a deduction beside it", () => {
    const base = { ...baseline.base, income: [
      { id: "salary", kind: "private_employment", classification: "ordinary", entered_amount: "900000", excluded_amount: "0", deductible_amount: "300000", taxable_amount: "600000", special_tax: "0", reason_codes: [] },
      { id: "other", kind: "ordinary_other", classification: "ordinary", entered_amount: "0", excluded_amount: "0", deductible_amount: "0", taxable_amount: "0", special_tax: "0", reason_codes: [] },
    ] };
    render(<TaxJourney result={{ ...baseline, base }} locale="en" rules={selected.rules} />);
    const cards = within(screen.getByRole("region", { name: "Tax journey steps" })).getAllByRole("article");
    expect(cards).toHaveLength(3);
    expect(cards[0]).toHaveTextContent("৳9,00,000");
    expect(cards[0]).not.toHaveTextContent("One third of salary");
    fireEvent.click(within(cards[0]).getByRole("button", { name: "About deductions" }));
    expect(screen.getByRole("tooltip")).toHaveTextContent("One third of salary");
    expect(screen.getByRole("tooltip")).not.toHaveTextContent("home rent");
  });

  it("uses the compact senior card without an extra age action", () => {
    const change = vi.fn(), facts = initialFacts();
    render(<ProfileStep facts={facts} change={change} selected={selected} locale="en" base={baseline.base} />);
    expect(screen.queryByRole("combobox", { name: "Qualifies for age 65+ threshold this year?" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Not sure about age qualification" })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /^Senior Citizen/ }));
    expect(change).toHaveBeenCalledWith({ profile: { ...facts.profile, senior_qualified_for_year: "yes" }, answeredPaths: ["profile.senior_qualified_for_year"] });
  });

  it.each(cases)("matches the Snapshot and the slider at $eligible", (item) => {
    showProgress(checkpoint(item));
    const need = within(screen.getByText("Investment needed").parentElement!);
    if (item.remaining) {
      expect(need.getByText("৳" + Number(item.remaining).toLocaleString("en-IN"))).toBeVisible();
      expect(screen.getByRole("slider")).toBeEnabled();
      expect(screen.getByRole("slider")).toHaveAttribute("max", item.remaining);
    } else {
      expect(need.getByText("৳0")).toBeVisible();
      expect(screen.getByText("full saving reached")).toBeVisible();
      expect(screen.getByRole("slider")).toBeDisabled();
      expect(screen.getByText("You already get the full saving")).toBeVisible();
    }
  });

  it("presents a complete zero-tax case as needing no additional saving", () => {
    const base: TaxBreakdown = {
      ...baseline.base, gross_tax: "0", ordinary_tax: "0", ordinary_income: "0",
      annual_liability: "0", post_rebate_tax: "0", minimum_tax_triggered: false,
      income: [{ id: "salary", kind: "private_employment", classification: "ordinary", entered_amount: "350000", excluded_amount: "0", deductible_amount: "116666.67", taxable_amount: "233333.33", special_tax: "0", reason_codes: [] }],
      rebate: {
        ...baseline.base.rebate, income_limit: "0", potential_additional_tax_saving: "0",
        additional_eligible_investment_for_lowest_usable_liability: null,
      },
    };
    showProgress(base);
    expect(screen.getByText("No Tax, so nothing to save")).toBeVisible();
    expect(screen.getByRole("slider")).toBeDisabled();
    expect(screen.getByText("Nothing to pay").parentElement).toHaveTextContent("৳0");
  });

  it.each(["needs_review", "unsupported"] as const)("keeps %s distinct from a completed target", (status) => {
    showProgress({
      ...baseline.base, annual_status: status, annual_liability: null,
      rebate: { ...baseline.base.rebate, potential_additional_tax_saving: null, additional_eligible_investment_for_lowest_usable_liability: null },
    });
    expect(screen.getByRole("slider")).toBeDisabled();
    expect(screen.getByText("Check the facts above to compare.")).toBeVisible();
    expect(screen.getByRole("status", { name: "Investment comparison" })).toHaveTextContent("—");
    expect(screen.queryByText("full saving reached")).not.toBeInTheDocument();
  });

  it("keeps unavailable planning targets distinct even when the annual result is complete", () => {
    showProgress({
      ...baseline.base,
      rebate: { ...baseline.base.rebate, potential_additional_tax_saving: null, additional_eligible_investment_for_lowest_usable_liability: null },
    });
    expect(screen.getByText("The saving limit is not available for these facts.")).toBeVisible();
    expect(screen.queryByText("full saving reached")).not.toBeInTheDocument();
  });

  it("adds the tried Investment to the last card and leaves today's figures alone", () => {
    const today = { ...baseline, base: { ...baseline.base, income: [{ id: "salary", kind: "private_employment", classification: "ordinary", entered_amount: "900000", excluded_amount: "0", deductible_amount: "300000", taxable_amount: "600000", special_tax: "0", reason_codes: [] }] } };
    const view = render(<TaxJourney result={today} locale="en" />);
    expect(screen.getByText("Annual Tax").parentElement).toHaveTextContent("৳20,000");
    expect(screen.queryByText("Tax after investing")).not.toBeInTheDocument();
    view.rerender(<TaxJourney result={today} locale="en" plan={checkpoint(cases[2])} extra="150000" />);
    expect(screen.getByText("Tax now").parentElement).toHaveTextContent("৳20,000");
    expect(screen.getByText("If you invest ৳1,50,000 more").parentElement).toHaveTextContent("− ৳15,000");
    expect(screen.getByText("Tax after investing").parentElement).toHaveTextContent("৳5,000");
    expect(screen.getByText(/^Tax rate/).textContent).toMatch(/%\s*→\s*[\d.]+%/);
    expect(screen.getByRole("region", { name: "Tax journey steps" }).querySelectorAll("[aria-pressed]")).toHaveLength(0);
  });

  it.each(["en", "bn"] as const)("keeps missing facts actionable while collapsing evidence in %s", (locale) => {
    const rules = {
      ...selected.rules,
      sources: [{ id: "official", edition: "Long evidence edition metadata", public_url: "https://nbr.gov.bd/source.pdf", sha256: "x".repeat(64) }],
      rule_references: [{
        id: "scope.individual", effective_basis: "assessment_year" as const, policy_id: "scope.individual",
        supported_facts: ["scope"], golden_cases: [], references: [{ document_id: "official", pdf_pages: [61], provision: "Relevant provision" }],
      }],
    };
    const edit = vi.fn();
    render(<PlannerResults locale={locale} rules={rules} onEdit={edit} result={{
      ...baseline, base: { ...baseline.base, annual_status: "needs_review", annual_liability: null,
        missing_facts: [{ message_id: "resident_individual_scope_needed", rule_id: "scope.individual", field_path: "profile.residence", values: [] }] },
    }} />);
    fireEvent.click(screen.getByRole("button", { name: locale === "en" ? "Edit facts" : "তথ্য বদলান" }));
    expect(edit).toHaveBeenCalledWith("profile.residence");
    const summary = screen.getByText(locale === "en" ? "Official source" : "সরকারি উৎস", { selector: "summary" });
    const source = within(summary.parentElement!).getByText("Relevant provision");
    expect(source).not.toBeVisible();
    fireEvent.click(summary);
    expect(source).toBeVisible();
    expect(source).toHaveAttribute("href", "https://nbr.gov.bd/source.pdf");
  });
});

it("says when Tax is already at the minimum", () => {
  const base = { ...checkpoint(cases[3]), minimum_tax_binding: true };
  base.rebate = { ...base.rebate, effective_tax_reduction: "0" };
  showProgress(base);
  expect(screen.getByText("Tax is already at the minimum")).toBeVisible();
  expect(screen.getByRole("slider")).toBeDisabled();
});

it("keeps the current Tax visible inside fine-tune when a proposal is invalid",()=>{
 const facts={...initialFacts(),scenario:{mode:"confirmed_eligible_total" as const,amount:"invalid",contributed_on:"2026-11-05",confirmed_for_year:true as const},scenarioConfirmed:true};
 render(<ScenarioForm facts={facts} change={vi.fn()} selected={selected} locale="en" asOf="2026-11-05" calculate={vi.fn()} disabled={false} base={baseline.base} invalid />);
 fireEvent.click(screen.getByRole("button",{name:"Date and type checks"}));
 expect(screen.getByText("Tax: ৳20,000 → — · You keep: —")).toBeVisible();
});

describe("approved step disclosures", () => {
  it("keeps explicit uncertainty visible without rewriting profile facts", () => {
    const facts = initialFacts(), change = vi.fn();
    facts.coverage.foreign_or_treaty_income = "unknown";
    facts.answeredPaths = ["coverage.foreign_or_treaty_income"];
    render(<ProfileStep facts={facts} change={change} selected={selected} locale="en" base={baseline.base}/>);
    expect(screen.getByLabelText("Is there foreign or treaty income?")).toBeVisible();
    expect(screen.getByLabelText("Is there foreign or treaty income?")).toHaveValue("unknown");
    expect(screen.queryByText(/allowance confirmed/)).not.toBeInTheDocument();
    expect(change).not.toHaveBeenCalled();
  });
  it("opens a collapsed source and its conditions when navigating to an invalid field", () => {
    const facts = initialFacts();
    facts.income = [incomeEntry("private_employment", "entered", "900000")];
    const { container } = render(<IncomeStep facts={facts} change={vi.fn()} selected={selected} locale="en"/>);
    const source = container.querySelector("[data-path='income.0'] details") as HTMLDetailsElement;
    source.open = false;
    expect(focusField(container, "income.0.excluded_group_insurance_benefit")).toBe(true);
    expect(source.open).toBe(true);
    expect(document.activeElement?.closest("[data-path]")?.getAttribute("data-path")).toBe("income.0.excluded_group_insurance_benefit");
  });
  it("retains category and contribution values when selecting the eligible-total method", () => {
    const facts = initialFacts(), change = vi.fn();
    facts.investmentMode = "categories"; facts.categoryAmounts = {dps:"120000"}; facts.aggregate="50000";
    render(<InvestmentsStep facts={facts} change={change} selected={selected} locale="en"/>);
    fireEvent.click(screen.getByRole("button", {name:"One total"}));
    expect(change).toHaveBeenCalledWith({investmentMode:"aggregate"});
    expect(facts.categoryAmounts.dps).toBe("120000");
  });
});

it("shows the backend counted amount and cap reason without recomputing eligibility", () => {
  const base = {...baseline.base, investments:[{id:"dps-line",category:"dps",entered_amount:"200000",eligible_amount:"120000",excluded_amount:"80000",cap_group:"dps",reason_codes:["investment_shared_cap"]}]};
  render(<InvestmentsStep facts={initialFacts()} change={vi.fn()} selected={selected} locale="en" base={base}/>);
  expect(screen.getByText(/৳2,00,000 → ৳1,20,000/)).toHaveTextContent("৳80,000");
  expect(screen.getByText(/A shared category limit reduced the eligible amount/)).toBeVisible();
});

it("keeps every everyday source open in its own place, and fills or empties it without a leftover entry", () => {
  let facts = initialFacts();
  facts.income = [incomeEntry("ordinary_business", "shop", "100000"), incomeEntry("private_employment", "job", "900000"), incomeEntry("private_employment", "second", "50000")];
  function Form() { const [value, setValue] = useState(facts); facts = value; return <IncomeStep facts={value} change={(patch) => setValue({...value,...patch})} selected={selected} locale="bn"/>; }
  render(<Form/>);
  const names = () => screen.getAllByRole("article").map((card) => card.getAttribute("aria-label"));
  const order = ["বেসরকারি চাকরি", "ভাড়া থেকে আয়", "ব্যবসা বা পেশার আয়", "ব্যাংক সুদ", "সরকারি চাকরি", "বেসরকারি চাকরি"];
  expect(names()).toEqual(order);
  // A source that expects an already taxable figure says so, so a gross amount is not typed by mistake.
  expect(within(screen.getByRole("article",{name:"ব্যবসা বা পেশার আয়"})).getByRole("textbox",{name:"বছরের Taxable অঙ্ক"})).toHaveValue("১,০০,০০০");
  const rent = screen.getByRole("textbox",{name:"বছরের মোট ভাড়া"});
  rent.focus();
  fireEvent.change(rent,{target:{value:"2"}});
  expect(rent).toHaveFocus();
  expect(facts.income[3]).toMatchObject({kind:"ordinary_rent",basis:"gross",amount:"2"});
  fireEvent.change(rent,{target:{value:""}});
  expect(rent).toHaveFocus();
  expect(facts.income).toHaveLength(3);
  expect(names()).toEqual(order);
});
it("explains why a source with linked tax cannot be removed, only when asked", () => {
  const facts = initialFacts(), change = vi.fn();
  facts.income = [incomeEntry("private_employment", "job", "900000")];
  facts.credits = [{ id: "cut", kind: "withholding", income_id: "job", amount: "12000", paid_on: "", assessment_year: "2027-28", qualifying_claim_confirmed: "unknown" }];
  render(<IncomeStep facts={facts} change={change} selected={selected} locale="en"/>);
  expect(screen.queryByText(/remove its tax payment first/)).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button",{name:"Remove source"}));
  expect(screen.getByText(/remove its tax payment first/)).toBeVisible();
  expect(change).not.toHaveBeenCalled();
});
it("puts the cursor in the amount of a newly added source", () => {
  function Form() { const [facts, setFacts] = useState(initialFacts); return <IncomeStep facts={facts} change={(patch) => setFacts({...facts,...patch})} selected={selected} locale="en"/>; }
  render(<Form/>);
  fireEvent.click(screen.getByRole("button",{name:"Add income"}));
  expect(within(screen.getByRole("article",{name:"FDR profit"})).getByRole("textbox",{name:"Total annual income"})).toHaveFocus();
});
it("shows all eligible category inputs when entering by type", () => {
  const facts=initialFacts();facts.investmentMode="categories";
  render(<InvestmentsStep facts={facts} change={vi.fn()} selected={selected} locale="en"/>);
  expect(screen.getByRole("button",{name:"By type"})).toHaveAttribute("aria-pressed","true");
  expect(screen.getByRole("textbox",{name:/DPS · Annual eligible amount/})).toBeVisible();
});
it("opens on the types until a total was typed, without touching the facts", () => {
  const facts=initialFacts(),change=vi.fn();facts.aggregate="0";
  const view=render(<InvestmentsStep facts={facts} change={change} selected={selected} locale="en"/>);
  expect(screen.getByRole("textbox",{name:/DPS · Annual eligible amount/})).toBeVisible();
  expect(change).not.toHaveBeenCalled();
  view.unmount();
  render(<InvestmentsStep facts={{...facts,aggregate:"50000"}} change={change} selected={selected} locale="en"/>);
  expect(screen.getByLabelText("Total eligible Investment")).toHaveValue("50,000");
  fireEvent.click(screen.getByRole("button",{name:"By type"}));
  expect(change).toHaveBeenCalledWith({investmentMode:"categories"});
});

it("opens and closes the optional details of a source", () => {
  const facts = initialFacts(); facts.income = [incomeEntry("private_employment", "job", "900000")];
  render(<IncomeStep facts={facts} change={vi.fn()} selected={selected} locale="en"/>);
  const card=screen.getByRole("article",{name:"Private employment"});
  const details=within(card).getByRole("button",{name:"Source details"});
  fireEvent.click(details);
  expect(details).toHaveAttribute("aria-expanded","true");
  expect(within(card).getByLabelText("Income date (optional for annual totals)")).toBeVisible();
  fireEvent.click(details);
  expect(details).toHaveAttribute("aria-expanded","false");
});

describe("Investment simulator comparison", () => {
  const scenarioResult: TaxResult = {...baseline, scenario:{breakdown:{...baseline.base,annual_liability:"17000"},eligible_increment:"30000",annual_saving:"3000",settlement_saving:null,limiting_reason:null,is_historical:false}};
  const proposal = {...initialFacts(),scenario:{mode:"confirmed_eligible_total" as const,amount:"30000",contributed_on:"2026-11-05",confirmed_for_year:true as const},scenarioConfirmed:true};
  it("keeps selected saving separate from maximum saving and preserves modal feedback", () => {
    render(<ScenarioForm facts={proposal} change={vi.fn()} selected={selected} locale="en" asOf="2026-11-05" calculate={vi.fn()} disabled={false} base={baseline.base} result={scenarioResult} checksOpen/>);
    expect(screen.getByText("You keep").nextElementSibling).toHaveTextContent("৳3,000");
    expect(screen.getByText("Tax after investing").nextElementSibling).toHaveTextContent("৳17,000");
    expect(screen.getByText("of ৳15,000 possible")).toBeVisible();
    expect(screen.queryByRole("button",{name:"Date and type checks"})).not.toBeInTheDocument();
    expect(screen.getByText("Tax: ৳20,000 → ৳17,000 · You keep: ৳3,000")).toBeVisible();
  });
  it("uses the same dated proposal for editable amounts and resets only the comparison", () => {
    const change=vi.fn();
    render(<ScenarioForm facts={proposal} change={change} selected={selected} locale="en" asOf="2026-11-05" calculate={vi.fn()} disabled={false} base={baseline.base}/>);
    fireEvent.change(screen.getByRole("textbox",{name:"Extra Investment"}),{target:{value:"40000"}});
    expect(change).toHaveBeenCalledWith({scenario:{...proposal.scenario,amount:"40000"},scenarioConfirmed:true});
    fireEvent.click(screen.getByRole("button",{name:"Reset"}));
    expect(change).toHaveBeenLastCalledWith({scenario:null,scenarioConfirmed:false});
  });
  it("marks the last answer as old while the next one is on its way", () => {
    render(<ScenarioForm facts={proposal} change={vi.fn()} selected={selected} locale="en" asOf="2026-11-05" calculate={vi.fn()} disabled={false} base={baseline.base} result={scenarioResult} pending/>);
    expect(screen.getByRole("status",{name:"Investment comparison"})).toHaveAttribute("aria-busy","true");
    expect(screen.getByText("You keep").nextElementSibling).toHaveAttribute("data-stale","true");
    expect(screen.getByText("Tax after investing").nextElementSibling).toHaveAttribute("data-stale","true");
  });
  it("drops the last answer when the proposal is invalid", () => {
    render(<ScenarioForm facts={proposal} change={vi.fn()} selected={selected} locale="en" asOf="2026-11-05" calculate={vi.fn()} disabled={false} base={baseline.base} result={scenarioResult} invalid/>);
    const comparison=screen.getByRole("status",{name:"Investment comparison"});
    expect(comparison).toHaveTextContent("was ৳20,000");
    expect(comparison).not.toHaveTextContent("17,000");
    expect(comparison).not.toHaveTextContent("3,000");
  });
});

describe("approved savings-first simulator", () => {
  const proposal = (amount:string) => ({...initialFacts(),scenario:{mode:"confirmed_eligible_total" as const,amount,contributed_on:"2026-11-05",confirmed_for_year:true as const},scenarioConfirmed:true});
  it.each([
    {amount:"0",tax:"20000",saving:"0",remaining:"150000",potential:"15000"},
    {amount:"50000",tax:"15000",saving:"5000",remaining:"100000",potential:"10000"},
    {amount:"150000",tax:"5000",saving:"15000",remaining:null,potential:"0"},
    {amount:"180000",tax:"5000",saving:"15000",remaining:null,potential:"0"},
  ])("keeps the backend outcome and maximum distinct at $amount", c => {
    const projected={...baseline.base,annual_liability:c.tax,eligible_investment:c.amount,minimum_tax_binding:c.amount==="180000",rebate:{...baseline.base.rebate,potential_additional_tax_saving:c.potential,additional_eligible_investment_for_lowest_usable_liability:c.remaining}};
    render(<ScenarioForm facts={proposal(c.amount)} change={vi.fn()} selected={selected} locale="en" asOf="2026-11-08" calculate={vi.fn()} disabled={false} base={baseline.base} result={{...baseline,scenario:{breakdown:projected,eligible_increment:c.amount,annual_saving:c.saving,settlement_saving:null,limiting_reason:null,is_historical:false}}}/>);
    expect(screen.getAllByRole("slider")).toHaveLength(1);
    expect(screen.getByText("You keep").nextElementSibling).toHaveTextContent("৳" + Number(c.saving).toLocaleString("en-IN"));
    expect(screen.getByText("of ৳15,000 possible")).toBeVisible();
    if(c.amount==="0") expect(screen.queryByText("Tax after investing")).not.toBeInTheDocument();
    if(c.amount==="150000") expect(screen.getByText("Jar full!")).toBeVisible();
    if(c.amount==="180000") expect(screen.getByText(/won’t lower Tax further/)).toHaveTextContent("The last ৳30,000");
  });
  it("uses the returned additional limit with existing Investments and retains the chosen date", () => {
    const base=checkpoint(cases[0]), change=vi.fn();
    render(<ScenarioForm facts={proposal("30000")} change={change} selected={selected} locale="en" asOf="2026-11-08" calculate={vi.fn()} disabled={false} base={base}/>);
    fireEvent.click(screen.getByRole("button",{name:"Get full saving"}));
    expect(change).toHaveBeenCalledWith({scenario:{...proposal("30000").scenario,amount:"100000"},scenarioConfirmed:true});
    expect(screen.getByRole("button",{name:"৳1,00,000"})).toHaveAttribute("aria-pressed","false");
  });
  it("does not invent a useful limit from the statutory maximum", () => {
    render(<ScenarioForm facts={initialFacts()} change={vi.fn()} selected={selected} locale="en" asOf="2026-11-08" calculate={vi.fn()} disabled={false} base={{...baseline.base,rebate:{...baseline.base.rebate,additional_eligible_investment_for_lowest_usable_liability:null}}}/>);
    expect(screen.getByRole("button",{name:"Get full saving"})).toBeDisabled();
    expect(screen.getByText(/saving limit is not available/)).toBeVisible();
  });
  it.each(["en","bn"] as const)("preserves amount replacement, pasted grouping and decimals in %s", locale => {
    function Harness(){const [facts,setFacts]=useState(proposal("50000"));return <ScenarioForm facts={facts} change={patch=>setFacts({...facts,...patch} as typeof facts)} selected={selected} locale={locale} asOf="2026-11-08" calculate={vi.fn()} disabled={false} base={baseline.base}/>;}
    render(<Harness/>);
    const input=screen.getByRole("textbox",{name:locale==="en"?"Extra Investment":"আরও Investment"});
    fireEvent.focus(input);fireEvent.change(input,{target:{value:locale==="en"?"1,50,000.25":"১,৫০,০০০.২৫"}});
    expect(input).toHaveValue(locale==="en"?"1,50,000.25":"১,৫০,০০০.২৫");
    fireEvent.blur(input);expect(input).toHaveValue(locale==="en"?"1,50,000.25":"১,৫০,০০০.২৫");
    fireEvent.click(screen.getByRole("button",{name:locale==="en"?"Get full saving":"পুরো সাশ্রয় দেখুন"}));
    expect(input).toHaveValue(locale==="en"?"1,50,000":"১,৫০,০০০");
  });
});

it("moves in steps of 5,000, jumps to a mark and never passes the useful limit", () => {
  const change=vi.fn(),facts={...initialFacts(),scenario:{mode:"confirmed_eligible_total" as const,amount:"142300",contributed_on:"2026-11-05",confirmed_for_year:true as const},scenarioConfirmed:true};
  render(<ScenarioForm facts={facts} change={change} selected={selected} locale="en" asOf="2026-11-08" calculate={vi.fn()} disabled={false} base={baseline.base}/>);
  const amount=()=>change.mock.lastCall![0].scenario.amount, slider=screen.getByRole("slider");
  fireEvent.change(slider,{target:{value:"74100"}}); expect(amount()).toBe("75000");
  fireEvent.change(slider,{target:{value:"20130"}}); expect(amount()).toBe("20000");
  fireEvent.keyDown(slider,{key:"ArrowRight"}); expect(amount()).toBe("145000");
  fireEvent.keyDown(slider,{key:"ArrowLeft"}); expect(amount()).toBe("140000");
  fireEvent.keyDown(slider,{key:"ArrowRight",shiftKey:true}); expect(amount()).toBe("150000");
  fireEvent.click(screen.getByRole("button",{name:"5,000 more"})); expect(amount()).toBe("145000");
  fireEvent.click(screen.getByRole("button",{name:"5,000 less"})); expect(amount()).toBe("140000");
  fireEvent.click(screen.getByRole("button",{name:"৳50,000"})); expect(amount()).toBe("50000");
});
it("marks every 50,000, ends on the exact need and thins out labels that would collide", () => {
  expect(sliderMarks(156667,900)).toEqual({ticks:[{at:50000,big:true},{at:100000,big:true},{at:150000,big:true}],labels:[0,50000,100000]});
  const phone=sliderMarks(1000000,320);
  expect(phone.ticks).toHaveLength(19);
  expect(phone.labels.length).toBeLessThanOrEqual(4);
  expect(sliderMarks(10000000,900).ticks.length).toBeLessThan(60);
  expect(nearestStop(155900,156667)).toBe(156667);
  expect(nearestStop(151000,156667)).toBe(150000);
  expect(nearestStop(900,3000)).toBe(0);
  expect(nextStop(155000,156667,1)).toBe(156667);
  expect(nextStop(156667,156667,-1)).toBe(155000);
  expect(nextStop(0,156667,-1)).toBe(0);
  expect(nextStop(400000,156667,-1)).toBe(156667);
});

it("shows the full saving as already kept once there is nothing left to add", () => {
  render(<ScenarioForm facts={initialFacts()} change={vi.fn()} selected={selected} locale="en" asOf="2026-11-08" calculate={vi.fn()} disabled={false} base={checkpoint(cases[2])}/>);
  expect(screen.getByText("Already saved").nextElementSibling).toHaveTextContent("৳15,000");
});

it("folds away the jars when there is no Tax, and says why", () => {
  const base: TaxBreakdown = { ...baseline.base, annual_liability: "0", ordinary_income: "233333.33", special_rate_income: "0", allowance: "375000", minimum_tax_triggered: false,
    income: [{ id: "salary", kind: "private_employment", classification: "ordinary", entered_amount: "350000", excluded_amount: "0", deductible_amount: "116666.67", taxable_amount: "233333.33", special_tax: "0", reason_codes: [] }] };
  render(<ScenarioForm facts={initialFacts()} change={vi.fn()} selected={selected} locale="en" asOf="2026-11-08" calculate={vi.fn()} disabled={false} base={base} shown={base}/>);
  expect(screen.getByText("No Tax, so nothing to save")).toBeVisible();
  expect(screen.getByText(/is within your tax-free limit of/)).toHaveTextContent("৳3,75,000");
  expect(screen.queryByRole("slider")).not.toBeInTheDocument();
});

it("names the saving already earned while there is still more to earn", () => {
  const base: TaxBreakdown = { ...baseline.base, rebate: { ...baseline.base.rebate, effective_tax_reduction: "10000" } };
  render(<ScenarioForm facts={initialFacts()} change={vi.fn()} selected={selected} locale="en" asOf="2026-11-08" calculate={vi.fn()} disabled={false} base={base}/>);
  const reading = screen.getByText("Saved so far").parentElement;
  expect(reading).toHaveTextContent("Saved so far৳10,000of ৳25,000 possible");
  expect(document.querySelector('[data-jar="saved"]')).toHaveTextContent("40%");
});

it("subtracts amounts exactly, also below zero", () => {
  expect(subtractMoney("20000", "14999.90")).toBe("5000.10");
  expect(subtractMoney("0", "0.05")).toBe("-0.05");
});

it("shows Tax raised to the minimum as an addition, not a rebate", () => {
 const base={...baseline.base,gross_tax:"2000",annual_liability:"5000",minimum_tax_binding:true,minimum_tax_top_up:"3000",rebate:{...baseline.base.rebate,effective_tax_reduction:"0"}};
 render(<TaxJourney result={{...baseline,base}} locale="en"/>);
 expect(screen.getByText("Raised to minimum Tax").parentElement).toHaveTextContent("+ ৳3,000");
 expect(screen.queryByText("Rebate for investing")).not.toBeInTheDocument();
 expect(screen.getByText("Annual Tax").parentElement).toHaveTextContent("৳5,000");
});
it("keeps the Journey artwork decorative", () => {
 const {container}=render(<TaxJourney result={baseline} locale="en"/>);
 expect(container.querySelectorAll('article header img[alt=""]')).toHaveLength(3);
});
it.each([["updating","Updating…"],["last","Last calculation"]] as const)("labels a %s estimate",(freshness,label)=>{
 render(<TaxJourney result={baseline} locale="en" presentation={{freshness}}/>);
 expect(screen.getByRole("heading",{name:/From income to Tax/})).toHaveTextContent(label);
});
it("keeps unknown results as dashes and separates special-rate income",()=>{
 const base={...baseline.base,annual_status:"needs_review" as const,annual_liability:null,special_rate_income:"100000",special_tax:"15000"};
 render(<TaxJourney result={{...baseline,base}} locale="en"/>);
 expect(screen.getByText("Annual Tax").parentElement).toHaveTextContent("—");
 expect(screen.getByText("Taxed at its own rate").parentElement).toHaveTextContent("৳1,00,000");
 expect(screen.getByText("Of this, at its own rate").parentElement).toHaveTextContent("৳15,000");
});

it("shows whole taka, without a line for rounding below one taka",()=>{
 const base={...checkpoint(cases[4]),annual_liability:"5000",rebate:{...checkpoint(cases[4]).rebate,liability_rounding_adjustment:"0.25"}};
 render(<TaxJourney result={{...baseline,base}} locale="en"/>);
 expect(screen.queryByText("Rounding")).not.toBeInTheDocument();
 expect(screen.getByText("Rebate for investing").parentElement).toHaveTextContent(/৳15,000$/);
});
it("keeps exemptions and source deductions separate when both exist",()=>{
 const base={...baseline.base,income:[{...baseline.base.income[0],entered_amount:"900000",excluded_amount:"50000",deductible_amount:"250000"}]};
 render(<TaxJourney result={{...baseline,base}} locale="en"/>);
 expect(screen.getByText("Exempt income").parentElement).toHaveTextContent("50,000");
 expect(screen.getByText("Allowed deductions").parentElement).toHaveTextContent("৳2,50,000");
});

describe("entries that used to stall the estimate", () => {
  const year = config("2026-27").selected!;

  it("says tax already paid covers the bill instead of asking for a review", () => {
    render(<PlannerResults locale="en" rules={year.rules} onEdit={vi.fn()} presentation={{ defaults: ["credits_completeness"] }} result={{ ...baseline, base: {
      ...baseline.base, annual_status: "complete", annual_liability: "20000", settlement_status: "needs_review", estimated_payable: null,
      allowed_credits: "30000", section_173_balance: "0", excess_credits: "10000", filing_adjustment_code: "additional_tax",
      missing_facts: [{ message_id: "nonpositive_balance_window_review", rule_id: "filing.windows", field_path: "filing.filing_date", values: [] }],
    } }} />);
    expect(screen.getByText("Your Tax is covered").parentElement).toHaveTextContent("extra cut ৳10,000");
    expect(screen.getByText(/Filing late can still add a charge/)).toBeVisible();
    expect(screen.queryByText("What to review")).not.toBeInTheDocument();
    expect(screen.getAllByText(/only the tax payments you entered count/).length).toBeGreaterThan(0);
  });

  it("marks an unanswered income confirmation as assumed and remembers an explicit unsure", () => {
    const facts = initialFacts(), change = vi.fn();
    facts.income = [incomeEntry("bank_interest", "bank", "100000")];
    render(<IncomeStep facts={facts} change={change} selected={year} locale="en" />);
    const card = screen.getByRole("article", { name: "Bank interest" });
    expect(card).not.toHaveTextContent("Conditions to review");
    fireEvent.click(within(card).getByRole("button", { name: "Source details" }));
    const confirmation = within(card).getByRole("combobox", { name: "Gross income and tax treatment confirmed?" });
    expect(confirmation).toHaveValue("");
    fireEvent.change(confirmation, { target: { value: "unknown" } });
    expect(change.mock.lastCall![0].answeredPaths).toEqual(["income.bank.eligible_treatment_confirmed"]);
  });
});

describe("left to pay", () => {
  const year = config("2026-27").selected!;
  const show = (base: Partial<TaxBreakdown>, defaults: string[] = [], locale: "en" | "bn" = "en") => render(<PlannerResults locale={locale} rules={{ ...year.rules, filing_windows: [
    { start: "2026-10-01", end: "2026-12-31", policy: "neutral", rate: "0", limit: "0" }] }} onEdit={vi.fn()} presentation={{ defaults }}
    result={{ ...baseline, base: { ...baseline.base, annual_status: "complete", annual_liability: "18000", missing_facts: [], ...base } }} />);

  it("stays hidden until there is a payment or a filing plan", () => {
    show({ settlement_status: "not_requested", estimated_payable: null });
    expect(screen.queryByText("Left to pay")).not.toBeInTheDocument();
  });

  it("shows the late charge as its own line, so the sum adds up", () => {
    show({ settlement_status: "complete", allowed_credits: "12000", section_173_balance: "6000", filing_adjustment: "3000", filing_adjustment_code: "additional_tax", estimated_payable: "9000", excess_credits: "0" });
    const block = screen.getByText("Left to pay").parentElement!;
    expect(block).toHaveTextContent("৳9,000");
    expect(block).toHaveTextContent("Annual ৳18,000 · cut − ৳12,000 · late charge + ৳3,000");
  });

  it("says a late charge is included once the on-time date has passed", () => {
    render(<PlannerResults locale="en" rules={{ ...year.rules, filing_windows: [{ start: "2026-10-01", end: "2026-12-31", policy: "neutral", rate: "0", limit: "0" }] }} onEdit={vi.fn()}
      presentation={{ defaults: ["filing.filing_date"], asOf: "2027-01-05" }} result={{ ...baseline, base: { ...baseline.base, annual_status: "complete", annual_liability: "20000", missing_facts: [], settlement_status: "complete",
        allowed_credits: "12000", section_173_balance: "8000", filing_adjustment: "3000", filing_adjustment_code: "additional_tax", estimated_payable: "11000", excess_credits: "0" } }} />);
    expect(screen.getByText("The on-time date, 31 Dec 2026, has passed.")).toBeVisible();
  });

  const windows = [{ start: "2026-10-01", end: "2026-12-31", policy: "neutral" as const, rate: "0", limit: "0" }, { start: "2027-01-01", end: "2027-03-31", policy: "additional_tax" as const, rate: "2", limit: "3000" }];
  const choices = (late: boolean) => windows.map(({ start, end, policy }) => ({ start, end, late: policy === "additional_tax", date: end, selected: late === (policy === "additional_tax") }));
  const answer = (base: Partial<TaxBreakdown>, locale: "en" | "bn" = "en") => render(<TaxSnapshot locale={locale} rules={{ ...year.rules, filing_windows: windows }}
    presentation={{ asOf: "2026-11-05" }} result={{ ...baseline, base: { ...baseline.base, annual_status: "complete", annual_liability: "20000", missing_facts: [], ...base } }} />);

  it("says which date the amount is for, and what filing on time would cost", () => {
    const view = answer({ settlement_status: "complete", allowed_credits: "12000", section_173_balance: "8000", filing_adjustment: "0", filing_adjustment_code: "neutral", estimated_payable: "8000", excess_credits: "0" });
    expect(screen.queryByText(/late charge/)).not.toBeInTheDocument();
    view.unmount();
    answer({ settlement_status: "complete", allowed_credits: "12000", section_173_balance: "8000", filing_adjustment: "3000", filing_adjustment_code: "additional_tax", estimated_payable: "11000", excess_credits: "0" });
    expect(screen.getByText("File by 31 Dec 2026 and it is ৳8,000.")).toBeVisible();
  });

  it("keeps the savings period to one short line and holds no controls", () => {
    answer({ settlement_status: "not_requested", estimated_payable: null }, "bn");
    expect(screen.getByText("বার্ষিক Tax").parentElement).toHaveTextContent("৳২০,০০০");
    expect(screen.getByText("জুলাই–জুন")).toBeVisible();
    expect(screen.queryByRole("group")).not.toBeInTheDocument();
  });

  it("asks when you will file only beside Tax already cut", () => {
    const onFiling = vi.fn(), facts = initialFacts();
    const view = render(<FilingTime facts={facts} filing={choices(false)} onFiling={onFiling} locale="bn" />);
    expect(view.container).toBeEmptyDOMElement();
    // A late date that was already picked can still be taken back.
    view.rerender(<FilingTime facts={facts} filing={choices(true)} onFiling={onFiling} locale="bn" />);
    expect(screen.getByRole("button", { name: "জানু–মার্চ" })).toHaveAttribute("aria-pressed", "true");
    view.unmount();
    facts.credits = [{ id: "quick-tax-cut", kind: "withholding", income_id: "quick-salary", amount: "12000", paid_on: "", assessment_year: "2026-27", qualifying_claim_confirmed: "unknown" }];
    render(<QuickTaxCut detailed facts={facts} change={vi.fn()} selected={year} locale="bn" filing={choices(false)} onFiling={onFiling} openPayments={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: "৩১ ডিসেম্বরের মধ্যে" }));
    expect(onFiling).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "জানু–মার্চ" }));
    expect(onFiling).toHaveBeenCalledWith(expect.objectContaining({ start: "2027-01-01" }));
  });

  const salary = (amount: string) => [{ ...baseline.base.income[0], entered_amount: amount }];

  it("says no tax is due and how much extra was cut, on time and late", () => {
    const nothing = { annual_liability: "0", income: salary("350000"), allowed_credits: "12000", excess_credits: "12000", section_173_balance: "0", estimated_payable: null };
    const view = answer({ ...nothing, settlement_status: "complete", estimated_payable: "0", filing_adjustment: "0", filing_adjustment_code: "neutral" });
    expect(screen.getByText("No Tax to pay").parentElement).toHaveTextContent("extra cut ৳12,000");
    view.unmount();
    answer({ ...nothing, settlement_status: "needs_review", filing_adjustment_code: "additional_tax",
      missing_facts: [{ message_id: "nonpositive_balance_window_review", rule_id: "filing.windows", field_path: "filing.filing_date", values: [] }] });
    expect(screen.getByText("No Tax to pay").parentElement).toHaveTextContent("extra cut ৳12,000");
    expect(screen.queryByText(/facts below are reviewed/)).not.toBeInTheDocument();
  });

  it("asks for income instead of showing a zero before any is entered", () => {
    answer({ annual_liability: "0", income: salary("0"), allowed_credits: "0", settlement_status: "not_requested", estimated_payable: null });
    expect(screen.getByText("Annual Tax").parentElement).toHaveTextContent("—Enter your income");
    expect(screen.queryByText("৳0")).not.toBeInTheDocument();
  });
});

it("fills in the salary for a new tax payment and asks only for the amount", () => {
  const facts = initialFacts(), change = vi.fn();
  facts.income = [incomeEntry("bank_interest", "bank", "100000"), incomeEntry("private_employment", "job", "900000")];
  render(<CreditsStep facts={facts} change={change} selected={config("2026-27").selected!} locale="en" />);
  fireEvent.click(screen.getByRole("button", { name: "Add tax payment" }));
  expect(change.mock.lastCall![0].credits[0]).toMatchObject({ kind: "withholding", income_id: "job", amount: "", paid_on: "" });
});

it("does not count assumed questions as unfinished homework", () => {
  const facts = initialFacts();
  const view = render(<ProfileStep facts={facts} change={vi.fn()} selected={selected} locale="bn" />);
  expect(view.container).not.toHaveTextContent("যাচাই বাকি");
  view.rerender(<ProfileStep facts={{ ...facts, answeredPaths: ["coverage.wealth_surcharge"] }} change={vi.fn()} selected={selected} locale="bn" />);
  expect(view.container).toHaveTextContent("১টি প্রশ্ন যাচাই বাকি");
});
