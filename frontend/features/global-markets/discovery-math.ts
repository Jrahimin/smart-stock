import type { Point } from "./market-data";

export function scenarioValue(base: number, gold: number, fx: number) {
  return base * (1 + gold / 100) * (1 + fx / 100);
}

export function alignedDates(series: { date: string }[][]) {
  if (!series.length) return [];
  const eligible = series.slice(1).map((points) => new Set(points.map((p) => p.date)));
  return series[0].map((p) => p.date).filter((date) => eligible.every((set) => set.has(date)));
}

export function observationOnOrBefore(points: Point[], date: string) {
  return points.findLast((p) => p.date <= date);
}

export function observedDrawdown(points: Pick<Point, "value">[]) {
  if (points.length < 2) return null;
  let peak = points[0].value;
  let worst = 0;
  for (const p of points) {
    peak = Math.max(peak, p.value);
    worst = Math.min(worst, (p.value / peak - 1) * 100);
  }
  return worst;
}

// Pearson correlation of adjacent, matched returns. A long gap breaks the window.
export function pairedReturnCorrelation(
  points: { day: number; index: number[] }[],
  end: number,
  count: number,
) {
  if (end < count) return null;
  let sx = 0,
    sy = 0,
    sxx = 0,
    syy = 0,
    sxy = 0;
  for (let i = end - count + 1; i <= end; i++) {
    const prev = points[i - 1],
      curr = points[i];
    if (curr.day - prev.day > 4 * 86400000) return null;
    const x = curr.index[0] / prev.index[0] - 1,
      y = curr.index[1] / prev.index[1] - 1;
    sx += x;
    sy += y;
    sxx += x * x;
    syy += y * y;
    sxy += x * y;
  }
  const denom = Math.sqrt(Math.max(0, count * sxx - sx * sx) * Math.max(0, count * syy - sy * sy));
  return denom > 0 ? Math.max(-1, Math.min(1, (count * sxy - sx * sy) / denom)) : null;
}
