import { describe, expect, it } from "vitest";
import type { History, Point, Quote } from "./market-data";
import {
  comparableQuote,
  completedMove,
  historicalInsight,
  priceChanges,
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
  it("distinguishes a five-price rebound from a broader decline in both languages", () => {
    const series = history(points, { "30": -12.5 });
    const changes = priceChanges(series);
    expect(changes.recent).toBeCloseTo(5);
    expect(changes.visible).toBeCloseTo(-12.5);
    expect(historicalInsight("en", "Gold", series, changes)).toBe(
      "Gold rose 5% across the last five daily prices, but fell 12.5% over 30 days.",
    );
    expect(historicalInsight("bn", "সোনার দাম", series, changes)).toContain("৫% বেড়েছে");
    expect(historicalInsight("bn", "সোনার দাম", series, changes)).toContain("১২.৫% কমেছে");
  });

  it("does not infer a trend from one point and uses the displayed period for short histories", () => {
    const single = history(points.slice(0, 1));
    const pair = history(points.slice(-2));
    expect(historicalInsight("en", "Gold", single, priceChanges(single))).toBeNull();
    expect(historicalInsight("en", "Gold", pair, priceChanges(pair))).toContain(
      "over the displayed period",
    );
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
