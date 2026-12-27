// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";

import { calendarFile, datesAhead, datesToConfirm, daysToVisit, needBeforeMoney, sumUntil } from "./money-ahead";
import { applyChange, factsOf, newHolding, readGuestFacts, reverseChange, withoutPrivate, withPrivate, withVersions, writeGuestFacts } from "./money-facts";
import { nameOf } from "./money-context";
import { moneyOn } from "./money-flow";
import { daysBetween, firstInstalment, moneyFormat } from "./money-format";
import { getMoneyLanguage } from "./money-language";
import { looksLike, papersFromOldSnapshot } from "./money-old";
import type { HoldingView, MoneyChange, MoneyFacts, MoneyView, ScheduleItem } from "./money-types";

const TODAY = "2026-12-26";
const item = (key: string, on: string, amount: number, more: Partial<ScheduleItem> = {}): ScheduleItem => ({
  after: null, amount, ask_again_on: null, assumed: false, cash: 0, happened_on: null, key, kind: key === "mature" ? "mature" : key.startsWith("pay") ? "pay" : "receive", last: false, on, own: 0, status: "ahead", ...more,
});
const paper = (type: HoldingView["type"], id: string, schedule: ScheduleItem[]): HoldingView => ({
  ...newHolding(type, TODAY), closed_on: null, ends_on: null, expected_own: null, expected_profit: null, expected_total: null, gap_months: 1, id, missing: null, payout: null, profit: null, rate: null, renewal_on: null, schedule, value: 0,
});
const view = (...holdings: HoldingView[]) => ({ events: [], finished: [], holdings, places: [], today: TODAY }) as unknown as MoneyView;

describe("changes and undo", () => {
  const [dps, cash] = [newHolding("dps", TODAY, { amount: 5000, id: "a" }), newHolding("cash", TODAY, { amount: 900, id: "b" })];
  const paid = { amount: 5000, happened_on: TODAY, holding_id: "a", key: "pay:1", recorded_at: "2026-12-26T00:00:00Z", status: "ok" as const };
  const before: MoneyFacts = { events: [paid], holdings: [dps, cash], places: [{ name: "Trip", on: "2027-02-01" }] };
  const sorted = (facts: MoneyFacts) => ({ ...facts, holdings: [...facts.holdings].sort((a, b) => a.id.localeCompare(b.id)) });

  it.each<[string, MoneyChange]>([
    ["a new paper with its answers", { events: [{ ...paid, holding_id: "c" }], holdings: [newHolding("fdr", TODAY, { id: "c" })] }],
    ["an edited paper", { holdings: [{ ...dps, amount: 7000 }] }],
    ["a new and a changed answer", { events: [{ ...paid, amount: 10 }, { ...paid, key: "pay:2" }] }],
    ["an answer taken back", { events: [{ holding_id: "a", key: "pay:1" }] }],
    ["a deleted paper with its answers", { remove: ["a"] }],
    ["a day of one's own", { places: [] }],
  ])("brings back exactly what was there after %s", (_, change) => {
    const after = applyChange(before, change);
    expect(after).not.toEqual(before);
    expect(sorted(applyChange(after, reverseChange(before, change)))).toEqual(sorted(before));
  });

  it("sends the version last seen, and 0 for a new paper", () => {
    const seen = { finished: [], holdings: [{ ...dps, version: 4 }] } as unknown as MoneyView;
    expect(withVersions({ holdings: [dps, newHolding("fdr", TODAY)] }, seen).holdings?.map((holding) => holding.version)).toEqual([4, 0]);
  });
});

describe("guest facts in this browser", () => {
  afterEach(() => window.localStorage.clear());
  it("keeps only what was told, never worked-out values, and survives broken storage", () => {
    const facts = factsOf(view(paper("cash", "a", [])));
    expect(facts.holdings[0]).not.toHaveProperty("value");
    writeGuestFacts(facts);
    expect(readGuestFacts()).toEqual(facts);
    writeGuestFacts({ events: [], holdings: [], places: [] });
    expect(window.localStorage.length).toBe(0);
    window.localStorage.setItem("my-money-v1", "{broken");
    expect(readGuestFacts().holdings).toEqual([]);
  });
});

describe("where a paper is kept", () => {
  const fdr = { ...paper("fdr", "f", [item("mature", "2027-03-20", 324_300, { own: 300_000 })]), account_no: "4311204417736", institution: "City Bank", note: "Nominee", value: 300_000 };

  it("never sends a visitor's bank, number or note to be worked out, and puts them back after", () => {
    const facts = factsOf(view(fdr));
    const sent = withoutPrivate(facts);
    expect(JSON.stringify(sent)).not.toMatch(/4311204417736|City Bank|Nominee/);
    expect(withPrivate(view(...sent.holdings.map((holding) => ({ ...fdr, ...holding }))), facts).holdings[0]).toEqual(fdr);
  });

  it("tells two of a kind apart by their bank, unless the owner named them", () => {
    const t = getMoneyLanguage("bn");
    expect([nameOf(t, fdr), nameOf(t, { ...fdr, name: "House" }), nameOf(t, { ...fdr, institution: "" })]).toEqual(["City Bank FDR", "House", ""]);
  });

  it("keeps the money of an FDR that renews itself out of the cash", () => {
    const seen = (auto_renew: boolean | null) => {
      const mine = view({ ...paper("cash", "c", []), value: 1000 }, { ...fdr, auto_renew });
      const then = moneyOn(mine, "2027-03-20");
      return [then.things.map(({ over, value }) => [value, over]), then.have, sumUntil(datesAhead(mine), "2027-03-20").comes];
    };
    expect(seen(null)).toEqual([[[325_300, false], [0, true]], 325_300, 324_300]);
    expect(seen(true)).toEqual([[[1000, false], [324_300, false]], 325_300, 0]);
  });
});

describe("looking ahead", () => {
  const dps = paper("dps", "d", [item("pay:1", "2026-12-10", 5000, { status: "due" }), item("pay:2", "2027-01-10", 5000), item("mature", "2027-02-10", 12_000, { own: 10_000 })]);
  const loan = paper("loan", "l", [item("pay:1", "2026-12-20", 900, { ask_again_on: "2027-01-02", status: "due" }), item("pay:2", "2027-01-20", 900, { last: true })]);
  const certificate = paper("sanchayapatra", "s", [item("receive:1", "2027-01-15", 400)]);
  const all = view(dps, loan, certificate);

  it("lists dates in order and asks only about those due an answer", () => {
    expect(datesAhead(all).map(({ item: date }) => date.on)).toEqual(["2027-01-10", "2027-01-15", "2027-01-20", "2027-02-10"]);
    expect(datesToConfirm(all).map(({ holding }) => holding.id)).toEqual(["d"]);
  });

  it("splits what comes, own money and profit, and says what is needed before that", () => {
    expect(sumUntil(datesAhead(all), "2027-02-10")).toMatchObject({ comes: 12_400, dps: 5000, emi: 900, goes: 5900, own: 10_000, profit: 2400 });
    expect(needBeforeMoney(datesAhead(all))).toEqual({ amount: 5000, on: "2027-01-15" });
  });

  it("finds days many people plan for", () => {
    expect(daysToVisit(all)).toEqual([{ kind: "eid", on: "2027-05-17" }, { kind: "yearEnd", on: "2027-12-31" }]);
  });

  it("finds the first instalment from how many were paid", () => {
    expect(firstInstalment(TODAY, 34, 10)).toBe("2024-03-10");
    // Today's own instalment, and one later this month, are not among those paid.
    expect([firstInstalment(TODAY, 34, 26), firstInstalment(TODAY, 1, 28)]).toEqual(["2024-02-26", "2026-11-28"]);
    expect(firstInstalment("2027-03-31", 1, 31)).toBe("2027-02-28");
  });

  it("writes a calendar file with alarms and without amounts", () => {
    const file = calendarFile(datesAhead(all), () => "City Bank, EMI");
    expect(file.match(/BEGIN:VEVENT/g)).toHaveLength(4);
    expect(file).toContain("SUMMARY:City Bank\\, EMI");
    expect(file).not.toMatch(/5000|12000/);
    // The day before a payment; on the day of a profit; a week before a maturity and on the day.
    expect(file.match(/TRIGGER:.+/g)?.map((line) => line.trim())).toEqual(["TRIGGER:-PT15H", "TRIGGER:PT9H", "TRIGGER:-PT15H", "TRIGGER:-P6DT15H", "TRIGGER:PT9H"]);
  });
});

describe("the old Money Snapshot", () => {
  const old = {
    assets: [
      { category: "DEPOSIT", label: "DPS", metadata: { deposit_type: "dps", projected_maturity: 1_963_605 }, value: 1_963_605 },
      { category: "DEPOSIT", label: "FDR", metadata: { interest_rate: "9", projected_maturity: 560_000, tenure_years: 3 }, value: 500_000 },
      { category: "CASH", label: "Cash", value: 5000 }, { category: "CASH", label: "Bank", value: 7000 },
      { category: "GOLD", label: "Gold", metadata: { gold_weight: "11.664", gold_weight_unit: "g" }, value: 200_000 },
    ],
    liabilities: [{ balance: 90_000, category: "LOAN", label: "Loan", monthly_emi: 8000, remaining_months: 12 }],
  };
  it("offers papers but never the money a DPS was expected to become", () => {
    const { again, holdings } = papersFromOldSnapshot(old, TODAY);
    expect(again).toBe(1);
    expect(holdings.map(({ amount, balance, gold_ana, type }) => [type, amount ?? balance ?? gold_ana])).toEqual([["cash", 12_000], ["fdr", 500_000], ["gold", 16], ["loan", 8000]]);
    expect(looksLike(holdings[0], [newHolding("cash", TODAY)])).toBe(true);
    expect(looksLike(holdings[1], [newHolding("fdr", TODAY, { amount: 1 })])).toBe(false);
  });
});

describe("words and numbers", () => {
  const bn = moneyFormat("bn", false, TODAY);
  it("writes taka and dates in Bangla, and hides amounts on request", () => {
    expect([bn.taka(1_656_197), bn.date("2027-01-10", true)]).toEqual(["৳১৬,৫৬,১৯৭", "১০ জানুয়ারি ২০২৭"]);
    expect(moneyFormat("bn", true, TODAY).taka(1_656_197)).not.toMatch(/[০-৯]/);
    expect(daysBetween("2026-12-26", "2027-01-25")).toBe(30);
  });

  it("says ট্যাক্স, uses no emoji, and never pushes a login", () => {
    const flat = (value: unknown, path = ""): Array<[string, string]> => {
      if (typeof value === "string") return [[path, value]];
      if (typeof value === "function") return [[path, String(value)]];
      return Object.entries(value as object).flatMap(([key, inner]) => flat(inner, `${path}.${key}`));
    };
    const bangla = flat(getMoneyLanguage("bn"));
    expect(bangla.length).toBeGreaterThan(200);
    expect(bangla.filter(([, text]) => /(^|[\s"`])কর(\s|$|,)|লগইন ছাড়াই|\p{Extended_Pictographic}/u.test(text))).toEqual([]);
  });
});
