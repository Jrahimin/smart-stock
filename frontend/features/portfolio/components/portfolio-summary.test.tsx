/** @vitest-environment jsdom */
import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";

import { portfolioLanguage } from "@/features/portfolio/portfolio-language";
import { accountWorkspace } from "@/test-fixtures/account-fixtures";
import { PortfolioSummary } from "./portfolio-summary";

afterEach(cleanup);

const exposure = (label: string, amount: number, weight: number) => ({
  label, current_value: String(amount), weight_percent: String(weight),
});
it("uses workspace weights, a common chart scale, and the full denominator for concentration", () => {
  const data = accountWorkspace();
  data.pulse.known_current_value = "1000";
  data.pulse.holding_count = 5;
  data.shape.sector_exposure = [exposure("Bank", 560, 56), exposure("Textile", 440, 44)];
  data.shape.position_exposure = [
    exposure("LAST", 100, 10), exposure("SECOND", 220, 22), exposure("FIRST", 340, 34),
    exposure("FOURTH", 150, 15), exposure("THIRD", 190, 19),
  ];
  render(<PortfolioSummary data={data} locale="bn" />);

  const positions = screen.getByRole("region", { name: "বড় হোল্ডিং" });
  expect(within(positions).getAllByRole("listitem").map(row => row.textContent))
    .toEqual(["FIRST34.00%", "SECOND22.00%", "THIRD19.00%", "FOURTH15.00%"]);
  expect(within(positions).getByText("শীর্ষ ৩ মিলিয়ে · 75.00%")).toBeTruthy();
  const bars = positions.querySelectorAll<HTMLElement>(".portfolio-allocation-track > span");
  expect(bars[0].style.width).toBe("100%");
  expect(Number.parseFloat(bars[1].style.width)).toBeCloseTo(22 / 34 * 100, 3);
  expect(within(screen.getByRole("region", { name: "শীর্ষ ৪ খাত" })).getByText("ব্যাংক")).toBeTruthy();
});

it("withholds concentration for incomplete marks", () => {
  const data = accountWorkspace();
  data.pulse.current_value_is_complete = false;
  data.shape.position_exposure = [exposure("FIRST", 500, 50), exposure("SECOND", 400, 40), exposure("THIRD", 100, 10)];
  render(<PortfolioSummary data={data} locale="en" />);
  expect(screen.queryByText(/Top 3 combined ·/)).toBeNull();
  expect(screen.getByText(/Based on known portfolio value/)).toBeTruthy();
});

it("distinguishes an empty portfolio from unavailable allocation", () => {
  const data = accountWorkspace();
  const t = portfolioLanguage.en.summary;
  const { rerender } = render(<PortfolioSummary data={data} locale="en" />);
  expect(screen.getAllByText(t.unavailableAllocation)).toHaveLength(2);
  const empty = { ...data, holdings: [], pulse: { ...data.pulse, holding_count: 0 } };
  rerender(<PortfolioSummary data={empty} locale="en" />);
  expect(screen.getAllByText(t.emptyAllocation)).toHaveLength(2);
});
