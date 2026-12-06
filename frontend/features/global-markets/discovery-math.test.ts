import { describe, expect, it } from "vitest";
import {
  alignedDates,
  pairedReturnCorrelation,
  observedDrawdown,
  observationOnOrBefore,
  scenarioValue,
} from "./discovery-math";
import type { Point } from "./market-data";

function point(date: string, value: number): Point {
  return {
    date,
    time: date,
    value,
    quality: "reference",
    open: null,
    high: null,
    low: null,
    volume: null,
    sma20: null,
  };
}
const series = [point("2026-01-01", 100), point("2026-01-05", 125), point("2026-01-06", 100)];
describe("market discovery", () => {
  it("multiplies gold and FX factors and preserves a neutral baseline", () => {
    expect(scenarioValue(100000, 10, 5)).toBeCloseTo(115500);
    expect(scenarioValue(100, -10, 8)).toBeCloseTo(97.2);
    expect(scenarioValue(100000, 0, 0)).toBe(100000);
  });
  it("correlates paired returns and rejects short, flat or interrupted windows", () => {
    const dates = [100, 101, 99, 105].map((v, i) => ({ day: i * 86400000, index: [v, v * 2] }));
    expect(pairedReturnCorrelation(dates, 3, 3)).toBeCloseTo(1);
    expect(pairedReturnCorrelation(dates, 2, 3)).toBeNull();
    expect(
      pairedReturnCorrelation(
        dates.map((p) => ({ ...p, index: [p.index[0], 100] })),
        3,
        3,
      ),
    ).toBeNull();
    expect(
      pairedReturnCorrelation([...dates.slice(0, 3), { ...dates[3], day: 12 * 86400000 }], 3, 3),
    ).toBeNull();
  });
  it("uses only common dates for a comparison and never looks ahead", () => {
    expect(alignedDates([series, series.slice(1), series.slice(2)])).toEqual(["2026-01-06"]);
    expect(alignedDates([series, []])).toEqual([]);
    expect(observationOnOrBefore(series, "2026-01-04")?.value).toBe(100);
    expect(observationOnOrBefore(series, "2025-12-31")).toBeUndefined();
  });
  it("measures the decline from a preceding peak", () => {
    expect(observedDrawdown(series)).toBeCloseTo(-20);
    expect(observedDrawdown(series.slice(0, 1))).toBeNull();
  });
});
