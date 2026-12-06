import { describe, expect, it } from "vitest";
import { compareSeries, money, purityLabel, type Point } from "./market-data";

const p = (date: string, value: number): Point => ({
  date,
  time: date,
  value,
  open: null,
  high: null,
  low: null,
  sma20: null,
  volume: null,
  quality: "reference",
});
describe("Global Markets presentation", () => {
  it("normalizes to the first shared day and discards unmatched dates", () => {
    const out = compareSeries(
      [p("2026-01-01", 80), p("2026-01-02", 100), p("2026-01-04", 120)],
      [p("2026-01-02", 10), p("2026-01-03", 3), p("2026-01-04", 8)],
    );
    expect(out.map((x) => x.time)).toEqual(["2026-01-02", "2026-01-04"]);
    expect(out[0].first).toBe(0);
    expect(out[1].first).toBeCloseTo(20);
    expect(out[1].second).toBeCloseTo(-20);
  });
  it("requires two shared dates", () =>
    expect(compareSeries([p("2026-01-01", 3)], [p("2026-01-01", 5)])).toEqual([]));
  it("shows zero, missing data, and Bangla units distinctly", () => {
    expect(money("en", null)).toBe("—");
    expect(money("en", 0, "USD")).toBe("$0");
    expect(money("bn", "123")).toBe("৳১২৩");
    expect(purityLabel("bn", "22k")).toBe("২২ ক্যারেট");
  });
});
