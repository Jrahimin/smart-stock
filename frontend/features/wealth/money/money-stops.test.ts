import { describe, expect, it } from "vitest";

import { newHolding } from "./money-facts";
import { crossed, daysAt, daysOf, moneyOn, placeOf, wayBy } from "./money-flow";
import { aheadStops, coinsOf, doneStops, lastsFor, stacksOf, thingsOf } from "./money-stops";
import type { HoldingView, Journey, Milestone, MoneyView, ScheduleItem } from "./money-types";

const TODAY = "2026-12-26";
const item = (key: string, on: string, amount: number, more: Partial<ScheduleItem> = {}): ScheduleItem => ({
  after: null, amount, ask_again_on: null, assumed: false, cash: 0, happened_on: null, key, kind: key === "mature" ? "mature" : key.startsWith("pay") ? "pay" : "receive", last: false, on, own: 0, status: "ahead", ...more,
});
const paper = (type: HoldingView["type"], id: string, value: number | null, schedule: ScheduleItem[] = [], more: Partial<HoldingView> = {}): HoldingView => ({
  ...newHolding(type, TODAY), closed_on: null, ends_on: null, expected_own: null, expected_profit: null, expected_total: null, gap_months: 1, id, missing: null, payout: null, profit: null, rate: null, renewal_on: null, schedule, value, ...more,
});
const day = (kind: Milestone["kind"], on: string, value = 0) => ({ holding_id: "d", kind, on, value }) as Milestone;
const dps = paper("dps", "d", 5000, [item("pay:1", "2026-11-10", 5000, { status: "ok" }), item("pay:2", "2026-12-10", 5000, { status: "due" }), item("pay:3", "2027-01-10", 5000), item("pay:4", "2027-02-10", 5000), item("mature", "2027-03-10", 21_000, { own: 20_000 })], { amount: 5000, months: 4, rate: 9 });
const loan = paper("loan", "l", 900, [item("pay:1", "2027-01-20", 900, { last: true })], { amount: 900 });
const view = {
  events: [], finished: [], holdings: [paper("cash", "c", 700), dps, loan, paper("gold", "g", null), paper("gold", "h", 300)],
  journey: { days: [day("first", "2026-11-10")], next: null, years: [] } as unknown as Journey, places: [{ name: "Trip", on: "2027-02-01" }, { name: "Past", on: "2026-02-01" }], today: TODAY,
} as unknown as MoneyView;

describe("the strip of days", () => {
  it("keeps what happened, what waits for an answer and what is ahead apart", () => {
    expect(doneStops(view).map(({ on, state }) => [on, state])).toEqual([["2026-11-10", "past"], ["2026-12-10", "ask"]]);
    expect(aheadStops(view).map(({ on, state }) => [on, state])).toEqual([["2027-01-10", "put"], ["2027-01-20", "mark"], ["2027-02-01", "mark"], ["2027-02-10", "put"], ["2027-03-10", "in"]]);
    const ids = [...doneStops(view), ...aheadStops(view)].map((stop) => stop.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("gives one mark to a day, named after its most telling date", () => {
    const same = { ...view, places: [{ name: "Trip", on: "2027-01-10" }] };
    expect(daysOf(same).map(({ big, items, on }) => [on, big, items.length])).toEqual([["2027-01-10", true, 1], ["2027-01-20", true, 1], ["2027-02-10", false, 1], ["2027-03-10", true, 1]]);
  });

  it("finds the same day back from its place, near and far", () => {
    for (const days of [0, 1, 45, 730, 731, 2000]) expect(daysAt(placeOf(days))).toBe(days);
  });
});

describe("money on a day ahead", () => {
  const rich = { ...view, holdings: [paper("cash", "c", 20_000), dps, loan] };
  const value = (from: MoneyView, day: string) => { const then = moneyOn(from, day); return [then.have, then.extra, then.owe]; };

  it("moves an instalment without changing the total, and lets an EMI leave it", () => {
    expect(value(rich, TODAY)).toEqual([25_000, 0, 900]);
    expect(value(rich, "2027-01-10")).toEqual([25_000, 0, 900]);
    const paid = { ...rich, holdings: [rich.holdings[0], dps, paper("loan", "l", 900, [item("pay:1", "2027-01-20", 900, { after: 0, last: true })], { amount: 900 })] };
    expect(value(paid, "2027-01-20")).toEqual([24_100, 0, 0]);
  });

  it("adds only the new profit when a paper ends", () => {
    const fdr = { ...view, holdings: [paper("cash", "c", 100), paper("fdr", "f", 1000, [item("mature", "2027-03-20", 1080, { own: 1000 })])] };
    expect(value(fdr, "2027-03-19")[0]).toBe(1100);
    expect(moneyOn(fdr, "2027-03-20")).toMatchObject({ have: 1180, things: [{ over: false, type: "cash", value: 1180 }, { over: true, type: "fdr", value: 0 }] });
  });

  it("never lets cash fall below zero, but says what is still to be earned", () => {
    const poor = moneyOn({ ...view, holdings: [paper("cash", "c", 700), dps] }, "2027-02-10");
    expect(poor.extra).toBe(9300);
    expect(poor.things[0]).toMatchObject({ type: "cash", value: 0 });
  });

  it("does not guess cash nobody told us about", () => {
    const then = moneyOn({ ...view, holdings: [dps] }, "2027-01-10");
    expect(then).toMatchObject({ cashKnown: false, extra: 0, have: 5000 });
  });

  it("lists what is passed on the way, and in reverse on the way back", () => {
    const there = crossed(view, TODAY, "2027-01-20").map(({ item: date }) => date.on);
    expect(there).toEqual(["2027-01-10", "2027-01-20"]);
    expect(crossed(view, "2027-01-20", TODAY).map(({ item: date }) => date.on)).toEqual(there.reverse());
  });
});

describe("what the picture shows", () => {
  it("has one object for each kind and never a loan", () => {
    expect(thingsOf(view)).toEqual([{ type: "cash", value: 700 }, { type: "dps", value: 5000 }, { type: "gold", value: 300 }]);
  });

  it("keeps the owner's own money apart from profit", () => {
    expect(stacksOf({ holding: dps, id: "", item: dps.schedule[4], on: "", scene: "stacks", state: "in" })).toEqual({ gain: 1000, own: 20_000 });
    expect(coinsOf({ day: day("lakh", TODAY, 100_000), holding: dps, id: "", on: "", scene: "coins", state: "past" })).toBe(20);
  });

  it("counts only confirmed instalments as way behind", () => {
    expect(wayBy(dps, TODAY)).toBe(0.25);
    expect(wayBy(paper("fdr", "f", 1, [], { ends_on: "2027-12-26", start_on: "2025-12-26" }), TODAY)).toBeCloseTo(0.5);
    expect(wayBy(loan, TODAY)).toBeNull();
  });

  it("says how long cash lasts in days, months or years", () => {
    expect(lastsFor(18_000, 10_000)).toEqual({ count: 54, unit: "day" });
    expect(lastsFor(85_000, 25_000)).toEqual({ count: 3, unit: "month" });
    expect(lastsFor(300_000, 10_000)).toEqual({ count: 2, unit: "year" });
  });
});
