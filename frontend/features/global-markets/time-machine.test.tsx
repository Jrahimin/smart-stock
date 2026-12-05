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

vi.mock("@tanstack/react-query", () => ({
  useQuery: ({ enabled, queryKey }: { enabled: boolean; queryKey: string[] }) =>
    enabled && queryKey.includes("dsex")
      ? {
          data: [
            { date: "2026-07-01", value: 5000 },
            { date: "2026-07-21", value: 4800 },
          ],
        }
      : {},
}));

it("keeps the chosen lookback and the main comparison when DSEX coverage is shorter", () => {
  render(<TimeMachine locale="en" />);
  fireEvent.click(screen.getByText("Compare with DSEX or an FDR"));
  fireEvent.click(screen.getByRole("button", { name: "DSEX" }));
  const results = screen.getByRole("list");
  expect(within(results).getByText("DSEX")).toBeTruthy();
  expect(screen.getByText("Valued on 21 Jul 2026")).toBeTruthy();
  expect(screen.getByRole("button", { name: "1Y" }).getAttribute("aria-pressed")).toBe("true");
  fireEvent.click(screen.getByRole("button", { name: "1M" }));
  expect(within(results).queryByText("DSEX")).toBeNull();
  expect(within(results).getAllByRole("listitem")).toHaveLength(3);
  expect(screen.getByText("Valued on 4 Dec 2026")).toBeTruthy();
  expect(screen.getByText("DSEX has insufficient data for this period.")).toBeTruthy();
});
