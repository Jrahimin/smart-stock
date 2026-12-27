import { describe, expect, it } from "vitest";

import { undated } from "./money-ahead";
import { newHolding } from "./money-facts";
import { changeSince, valuesOf } from "./money-since";
import type { HoldingView, MoneyView } from "./money-types";

const [THEN, TODAY] = ["2026-11-20", "2026-12-26"];
const thing = (type: HoldingView["type"], id: string, value: number | null, more: Partial<HoldingView> = {}): HoldingView => ({
  ...newHolding(type, TODAY), closed_on: null, ends_on: null, expected_own: null, expected_profit: null, expected_total: null, gap_months: 1, id, missing: null, payout: null, profit: null, rate: null, renewal_on: null, schedule: [], value, ...more,
});
const view = (holdings: HoldingView[], more: Partial<MoneyView> = {}) => ({ events: [], finished: [], holdings, places: [], today: TODAY, ...more }) as unknown as MoneyView;
const open = (id: string) => ({ amount: 1, happened_on: TODAY, holding_id: id, key: "open", recorded_at: "", status: "ok" as const });

describe("how much more there is than before", () => {
  const before = { on: THEN, values: valuesOf(view([thing("cash", "c", 50_000), thing("fdr", "f", 300_000), thing("loan", "l", 9000)])) };
  const [cash, fdr] = [thing("cash", "c", 60_000), thing("fdr", "f", 300_000)];

  it("counts what the same things gained, and never a loan", () => {
    expect(before.values).toEqual({ c: 50_000, f: 300_000 });
    expect(changeSince(before, view([cash, fdr]))).toBe(10_000);
  });

  it("does not call a thing richer or poorer for being added or deleted", () => {
    expect(changeSince(before, view([cash, fdr, thing("gold", "g", 400_000)]))).toBe(10_000);
    expect(changeSince(before, view([cash]))).toBe(10_000);
    // Older instalments still to be checked were there all along.
    const unchecked = thing("dps", "d", 0, { schedule: [{ status: "unchecked" }] as HoldingView["schedule"] });
    expect(valuesOf(view([unchecked]))).toEqual({});
  });

  it("follows money from one thing into another", () => {
    const bought = view([thing("cash", "c", 10_000), fdr, thing("sanchayapatra", "s", 40_000)], { events: [open("s")] });
    expect(changeSince(before, bought)).toBe(0);
    const ended = { finished: [thing("fdr", "f", 0, { closed_on: TODAY })] };
    expect(changeSince(before, view([thing("cash", "c", 50_000), thing("fdr", "n", 324_300)], { ...ended, events: [open("n")] }))).toBe(24_300);
    expect(changeSince({ on: THEN, values: { f: 300_000 } }, view([thing("cash", "new", 324_300)], ended))).toBe(24_300);
  });
});

describe("monthly payments without a date", () => {
  it("are known to be due, but only those whose day was not told", () => {
    const papers = [thing("loan", "l", 200_000, { amount: 10_000 }), thing("dps", "d", 0, { amount: 5000 }), thing("loan", "m", 700, { amount: 900 }), thing("dps", "e", 0, { amount: 800, start_on: THEN }), thing("loan", "n", 100)];
    expect(undated(view(papers))).toMatchObject({ amount: 15_700, papers: [{ id: "l" }, { id: "d" }, { id: "m" }] });
  });
});
