/** @vitest-environment jsdom */

import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { TaxRequest } from "./contracts";
import { buildTaxRequest, initialFacts } from "./facts";
import { InvestmentCheck } from "./investment-check";
import { config, result } from "./test-fixtures";

const calculate = vi.hoisted(() => vi.fn());
vi.mock("./api", async (importOriginal) => ({ ...await importOriginal<typeof import("./api")>(), calculateTax: calculate }));

const selected = config("2026-27").selected!, request = buildTaxRequest(initialFacts(), selected, "forward_planning", true).request!;
const show = (props: Partial<Parameters<typeof InvestmentCheck>[0]> = {}) => {
  const onUse = vi.fn();
  render(<InvestmentCheck selected={selected} locale="en" request={request} date="2026-06-01" category="dps" amount="150000" used={() => ""} invested={false} onCategory={vi.fn()} onUse={onUse} {...props} />);
  return onUse;
};

beforeEach(() => {
  calculate.mockReset();
  // Stands in for the server: it counts at most 1,20,000 of DPS.
  calculate.mockImplementation(async (req: TaxRequest) => {
    const amount = req.investments.mode === "planning_category_totals" ? Number(req.investments.entries[0].amount) : 0;
    const response = result(req, { eligible_investment: String(Math.min(120000, amount)) });
    if (req.scenario?.mode === "confirmed_eligible_total") response.scenario = { breakdown: { ...response.base, annual_liability: "8000" }, eligible_increment: req.scenario.amount, annual_saving: "12000", settlement_saving: null, limiting_reason: null, is_historical: false };
    return response;
  });
});
afterEach(cleanup);

it("shows what the calculator counts and sends that amount to the jars", async () => {
  const onUse = show();
  await waitFor(() => expect(screen.getByText("Counts for rebate").parentElement).toHaveTextContent("৳1,20,000"));
  expect(screen.getByText("You keep").parentElement).toHaveTextContent("৳12,000");
  fireEvent.click(screen.getByRole("button", { name: "See it in the jars" }));
  expect(Number(onUse.mock.lastCall![0])).toBe(120000);
});

it("takes off what the year already used", async () => {
  show({ invested: true, used: () => "50000" });
  await waitFor(() => expect(screen.getByText("Counts for rebate").parentElement).toHaveTextContent("৳70,000"));
  expect(Number(calculate.mock.calls[0][0].investments.entries[0].amount)).toBe(200000);
});

it("keeps the button off when the check fails", async () => {
  calculate.mockRejectedValue(new Error("offline"));
  show();
  await waitFor(() => expect(screen.getByText(/Could not check this/)).toBeVisible());
  expect(screen.getByRole("button", { name: "See it in the jars" })).toBeDisabled();
});
