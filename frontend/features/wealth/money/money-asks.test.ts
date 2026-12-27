import { describe, expect, it } from "vitest";

import { ASKS, clash, clashOf, isSealed, nextAsk, nextOn, revealsOf, slotOf, withDetails, type AskKey } from "./money-asks";
import { newHolding } from "./money-facts";
import { addMonths, instalmentsBefore } from "./money-format";
import { shortfall, tipsOf } from "./money-tips";
import type { HoldingView, MoneyView, ScheduleItem } from "./money-types";

const TODAY = "2026-12-27";
const item = (key: string, on: string, amount: number): ScheduleItem => ({ after: null, amount, ask_again_on: null, assumed: false, cash: 0, happened_on: null, key, kind: key === "mature" ? "mature" : "pay", last: false, on, own: amount, status: "ahead" });
const paper = (type: HoldingView["type"], more: Partial<HoldingView> = {}): HoldingView => ({
  ...newHolding(type, TODAY), closed_on: null, ends_on: null, expected_own: null, expected_profit: null, expected_total: null, gap_months: 1, missing: null, payout: null, profit: null, rate: null, renewal_on: null, schedule: [], value: more.amount ?? null, ...more,
});
const viewOf = (...holdings: HoldingView[]) => ({ events: [], finished: [], holdings, journey: null, places: [], today: TODAY, totals: { have: holdings.reduce((sum, h) => sum + (h.type === "loan" ? 0 : h.value ?? 0), 0), owe: 0 } }) as unknown as MoneyView;
/** Answers every question the way the page does, and returns the order they came in. */
function walk(h: HoldingView, answers: Partial<Record<AskKey, number | string>>) {
  const asked: AskKey[] = [];
  for (let ask = nextAsk(h, asked); ask; ask = nextAsk(h, asked)) {
    const answer = answers[ask.key];
    asked.push(ask.key);
    if (answer !== undefined) h = { ...h, ...ask.put(answer, h, TODAY) };
  }
  return { asked, h };
}

describe("the questions after something is added", () => {
  it("turns the answers about a DPS into its dates", () => {
    const { asked, h } = walk(paper("dps", { amount: 5000 }), { day: 5, paid: 14, rate: 9, years: 5 });
    expect(asked).toEqual(["paid", "years", "rate", "day"]);
    expect(h).toMatchObject({ annual_rate: 9, months: 60, start_approx: false, start_on: "2025-11-05" });
    expect(instalmentsBefore(TODAY, h.start_on!)).toBe(14);
  });

  it("asks a DPS for its start only when the count is not known, and stops when nothing can be shown", () => {
    expect(walk(paper("dps", { amount: 5000 }), {}).asked).toEqual(["paid", "start"]);
    expect(walk(paper("dps", { amount: 5000 }), { start: "2025-03-10" }).asked).toEqual(["paid", "start", "years"]);
  });

  it("finds an FDR's first day from its last one", () => {
    const { asked, h } = walk(paper("fdr", { amount: 300_000 }), { end: "2027-02-15", months: 12, rate: 10 });
    expect(asked).toEqual(["months", "end", "rate"]);
    expect(h.start_on).toBe("2026-02-15");
    expect(addMonths("2026-08-31", -6)).toBe("2026-02-28");
  });

  it("puts a loan's next EMI on the coming day", () => {
    expect(walk(paper("loan", { value: 800_000 }), { day: 7, emi: 18_000, rate: 12.5 }).asked).toEqual(["emi", "day", "rate"]);
    expect([nextOn(TODAY, 7), nextOn(TODAY, 27), nextOn(TODAY, 30), nextOn("2027-01-31", 31)]).toEqual(["2027-01-07", "2027-01-27", "2026-12-30", "2027-02-28"]);
  });

  it("leaves one question on each row of the book, and none on a finished answer", () => {
    expect(slotOf(paper("cash", { amount: 42_000 }), null)?.key).toBe("spend");
    expect(slotOf(paper("cash", { amount: 42_000 }), 25_000)).toBeUndefined();
    expect(slotOf(paper("gold", { value: 200_000 }), null)?.key).toBe("cost");
    expect(slotOf(paper("fdr", { amount: 1, months: 6, start_on: "2026-12-01", annual_rate: 9 }), null)).toBeUndefined();
    expect(slotOf(paper("stock", { from_portfolio: true }), null)).toBeUndefined();
  });

  it("notices answers that cannot be right together", () => {
    const ask = (type: "dps" | "fdr" | "loan", key: AskKey) => ASKS[type].find((one) => one.key === key)!;
    expect(clash(ask("dps", "years"), paper("dps", { months: 12, start_on: "2025-11-05" }), TODAY)).toBe("short");
    expect(clash(ask("fdr", "end"), paper("fdr", { months: 3, start_on: "2027-04-01" }), TODAY)).toBe("early");
    expect(clash(ask("loan", "rate"), paper("loan", { amount: 5000 }), TODAY)).toBe("interest");
    expect(clash(ask("dps", "years"), paper("dps", { months: 60, start_on: "2025-11-05" }), TODAY)).toBeNull();
  });
});

describe("the details given while adding", () => {
  const open = (h: HoldingView, spend: number | null = null) => revealsOf(h, spend).filter((one) => one.open).map((one) => one.key);

  it("puts them on the paper in the order the figures need", () => {
    expect(withDetails(newHolding("dps", TODAY, { amount: 5000 }), { paid: 14, rate: 9, years: 5 }, TODAY)).toMatchObject({ annual_rate: 9, months: 60, start_approx: true });
    expect(withDetails(newHolding("fdr", TODAY, { amount: 1 }), { end: "2027-02-15", months: 12 }, TODAY).start_on).toBe("2026-02-15");
    // Without the term, the last day cannot give a first one. What is left blank changes nothing.
    expect(withDetails(newHolding("fdr", TODAY, { amount: 1 }), { end: "2027-02-15", rate: null }, TODAY)).toMatchObject({ annual_rate: null, start_on: null });
  });

  it("opens a result only when everything it needs is there", () => {
    expect(open(paper("dps", { annual_rate: 9 }))).toEqual([]);
    expect(open(paper("dps", { annual_rate: 9, start_on: "2025-11-05" }))).toEqual(["paid"]);
    expect(open(paper("loan", { amount: 9000, start_on: "2027-01-07" }))).toEqual(["emi", "day"]);
    expect(open(paper("sanchayapatra", { missing: "rate", start_on: "2020-01-07" }))).toEqual([]);
  });

  it("gives the seal when all are open, and never to shares that come from Portfolio", () => {
    expect(isSealed(paper("fdr", { annual_rate: 9, months: 12, start_on: "2026-02-15" }), null)).toBe(true);
    expect([isSealed(paper("cash"), null), isSealed(paper("cash"), 25_000)]).toEqual([false, true]);
    expect(isSealed(paper("stock", { from_portfolio: true }), null)).toBe(false);
  });

  it("notices two details that cannot both be right", () => {
    expect(clashOf(paper("dps", { months: 12, start_on: "2025-11-05" }), TODAY)).toBe("short");
    expect(clashOf(paper("dps", { months: 60, start_on: "2025-11-05" }), TODAY)).toBeNull();
    expect(clashOf(undefined, TODAY)).toBeNull();
  });
});

describe("what is worth knowing", () => {
  const cash = paper("cash", { amount: 10_000 });
  const loan = paper("loan", { amount: 7000, schedule: [item("pay:1", "2027-01-07", 7000), item("pay:2", "2027-02-07", 7000)], value: 90_000 });
  const fdr = paper("fdr", { amount: 300_000, ends_on: "2027-02-15", annual_rate: 10, months: 12, rate: 10, schedule: [item("mature", "2027-02-15", 327_000)], start_on: "2026-02-15" });

  it("finds the day cash falls short and who comes to help", () => {
    expect(shortfall(viewOf(cash, loan, fdr))).toMatchObject({ amount: 4000, help: { days: 8, holding: { id: fdr.id } }, on: "2027-02-07" });
    expect(shortfall(viewOf(cash, { ...loan, schedule: [loan.schedule[0]] }))).toBeNull();
    // Money that renews by itself does not come to hand, and unknown cash cannot fall short.
    expect(shortfall(viewOf(cash, loan, { ...fdr, auto_renew: true }))?.help).toBeUndefined();
    expect(shortfall(viewOf(loan, fdr))).toBeNull();
  });

  it("tells facts first and asks after", () => {
    const kinds = tipsOf(viewOf(cash, loan, fdr, paper("gold", { value: 1000 })), 25_000).map((tip) => tip.kind);
    expect(kinds).toEqual(["short", "ends", "most", "lasts", "ask", "ask"]);
    expect(tipsOf(viewOf(paper("cash", { amount: 500 })), null).map((tip) => tip.kind)).toEqual(["ask"]);
  });
});
