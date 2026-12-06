// @vitest-environment jsdom
import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { GoldDynamics } from "./gold-dynamics";

vi.mock("@tanstack/react-query", () => ({ useQuery: () => ({}) }));
vi.mock("./queries", () => ({
  useMarketHistory: (slug: string) => ({
    data: {
      points: (slug === "gold" ? [100, 90, 120] : [100, 105, 100]).map((value, i) => ({
        date: `2026-11-0${i + 1}`,
        value,
      })),
    },
  }),
}));

it("uses the selected historical date for the taka return, its breakdown and the Lab draft", () => {
  const onScenario = vi.fn();
  render(<GoldDynamics locale="en" period="1m" onScenario={onScenario} />);
  fireEvent.change(screen.getByRole("slider"), { target: { value: "1" } });
  expect(screen.getByText("-5.5%")).toBeTruthy();
  expect(screen.getByText("-10 pp")).toBeTruthy();
  expect(screen.getByText("+4.5 pp")).toBeTruthy();
  fireEvent.click(screen.getByRole("link", { name: /Try these changes/ }));
  const draft = onScenario.mock.calls[0][0];
  expect(draft.gold).toBeCloseTo(-10);
  expect(draft.fx).toBeCloseTo(5);
  expect([draft.from, draft.to]).toEqual(["2026-11-01", "2026-11-02"]);
});
