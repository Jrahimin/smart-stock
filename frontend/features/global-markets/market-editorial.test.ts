import { displayHistory } from "./chart-series";
import { describe, expect, it } from "vitest";
import type { History, Point, Quote } from "./market-data";
import {
  below52WeekHigh,
  comparableQuote,
  completedMove,
  historicalInsight,
  rankBriefMoves,
  verifiedRevision,
} from "./market-editorial";

const now = "2026-12-05T10:00:00Z";
const points = [120, 100, 101, 102, 103, 105].map((value, i) => ({
  value,
  date: `2026-11-${25 + i}`,
})) as Point[];
const history = (rows: Point[], changes: History["indicators"]["returns"] = {}) =>
  ({ points: rows, indicators: { returns: changes } }) as History;

describe("market editorial", () => {
  it("uses the same weekly and monthly returns as the chips", () => {
    const series = history(points, { "7": 3.98, "30": -4.28 });
    expect(historicalInsight("en", "Gold", series)).toBe(
      "Gold rose 4% over the past week, but fell 4% over the past month.",
    );
    expect(historicalInsight("bn", "সোনার দাম", series)).toContain("৪% কমেছে");
    expect(historicalInsight("en", "Gold", history(points))).toBeNull();
  });
  it("uses fresh compared quotes and completed observations with recent, nearby reference dates", () => {
    const quote = {
      as_of: "2026-12-05T04:00:00Z",
      change_pct: 2,
      change_from_date: "2026-12-04",
      price: "100",
      freshness: "fresh",
    } as Quote;
    expect(comparableQuote(quote, now)).toMatchObject({ change: 2, baseline: "2026-12-04" });
    expect(comparableQuote({ ...quote, freshness: "stale" }, now)).toBeNull();
    expect(completedMove(points, now)).toBeNull();
    expect(
      completedMove(
        [
          { ...points[0], date: "2026-12-03" },
          { ...points[1], date: "2026-12-04" },
        ],
        now,
      )?.change,
    ).toBeCloseTo(-100 / 6);
  });

  it("prioritizes material moves and omits flat and small changes", () => {
    const base = { date: "2026-12-04", baseline: "2026-12-03", completed: false };
    expect(
      rankBriefMoves(
        [
          { ...base, market: "gold", change: -1.2 },
          { ...base, market: "silver", change: 0 },
          { ...base, market: "usd-bdt", change: 0.4 },
        ],
        2,
      ).map((p) => p.market),
    ).toEqual(["usd-bdt", "gold"]);
  });

  it("shows a recent BAJUS revision only when the published notice is verified", () => {
    const notice = {
      freshness: "notice",
      verified_at: now,
      as_of: "2026-12-02T11:15:00Z",
      change_per_gram: "45",
    } as Quote;
    expect(verifiedRevision(notice, "11.664", now)?.change).toBeCloseTo(524.88);
    expect(verifiedRevision({ ...notice, freshness: "stale" }, "11.664", now)).toBeNull();
    expect(verifiedRevision({ ...notice, notice_pending: true }, "11.664", now)).toBeNull();
    expect(verifiedRevision(notice, "11.664", "2026-12-12T00:00:00Z")).toBeNull();
  });
});

it("uses full weeks of closes and ignores highs after the selected date", () => {
  const prices = Array.from({ length: 366 }, (_, i) => ({
    date: new Date(Date.UTC(2025, 0, i + 1)).toISOString().slice(0, 10),
    value: i === 365 ? 500 : i === 364 ? 75 : 100,
  })) as Point[];
  const day = prices[364].date;
  expect(below52WeekHigh(prices, day)).toBe(25);
  expect(below52WeekHigh(prices.slice(3), day)).toBeNull();
  expect(
    below52WeekHigh(
      prices.filter((_, i) => i < 30 || i > 47),
      day,
    ),
  ).toBeNull();
});

it("anchors calendar-month returns to the last displayed close and excludes distant baselines", () => {
  const source = history(
    [
      ["2026-10-30", 100],
      ["2026-11-23", 150],
      ["2026-11-30", 120],
      ["2026-12-01", 300],
    ].map(([date, value]) => ({ date, time: date, value })) as Point[],
  );
  const result = displayHistory(source, "2026-11", 11.664);
  expect(result?.indicators.returns).toEqual({ 7: -20, 30: 20, 90: null, 365: null });
});

it("filters custom dates inclusively without carrying an unrelated earlier price", () => {
  const source = history([
    ["2020-12-31", 80], ["2021-01-06", 100], ["2021-12-15", 120], ["2022-01-01", 140],
  ].map(([date, value]) => ({ date, time: date, value, open: null, high: null, low: null })) as Point[]);
  const result = displayHistory(source, "", 1, ["2021-01-01", "2021-12-31"]);
  expect(result?.points.map((p) => p.date)).toEqual(["2021-01-06", "2021-12-15"]);
  expect(result?.start_date).toBe("2021-01-01");
  expect(result?.carry_in).toBeNull();
  expect(result?.indicators.as_of).toBe("2021-12-15");
});
