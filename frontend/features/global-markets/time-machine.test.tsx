// @vitest-environment jsdom
import { fireEvent, render, screen, within } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { TimeMachine } from "./time-machine";

vi.mock("./queries", () => ({
  useMarketHistory: (asset: string) => ({
    data: {
      asset,
      points: [
        { date: "2025-12-04", value: 100 },
        { date: "2026-07-01", value: 95 },
        { date: "2026-07-21", value: 92 },
        { date: "2026-11-04", value: 90 },
        { date: "2026-12-04", value: 92 },
      ],
    },
  }),
}));

it("compares gold, silver and dollars over the selected lookback", () => {
  render(<TimeMachine locale="en" />);
  expect(screen.getByText("See how your money would have performed over time.")).toBeTruthy();
  const results = within(screen.getByRole("list"));
  expect(results.getAllByRole("listitem")).toHaveLength(3);
  for (const name of ["Spot gold", "Silver", "US dollar"]) {
    expect(results.getByText(name)).toBeTruthy();
  }
  expect(screen.queryByText(/DSEX|FDR/i)).toBeNull();
  expect(screen.getByRole("button", { name: "1Y" }).getAttribute("aria-pressed")).toBe("true");
  fireEvent.click(screen.getByRole("button", { name: "1M" }));
  expect(screen.getByText("Started on 4 Nov 2026")).toBeTruthy();
  expect(screen.getByText("Valued on 4 Dec 2026")).toBeTruthy();
});
