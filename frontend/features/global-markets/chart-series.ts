import type { History } from "./market-data";

export function displayHistory(
  raw: History | undefined,
  month: string,
  factor: number,
): History | undefined {
  if (!raw || (!month && factor === 1)) return raw;
  const scale = (v: number | null) => (v === null ? null : v * factor);
  const points = raw.points
    .filter((p) => !month || p.date.startsWith(month))
    .map((p) => ({
      ...p,
      value: p.value * factor,
      open: scale(p.open),
      high: scale(p.high),
      low: scale(p.low),
      sma20: scale(p.sma20),
      sma50: scale(p.sma50 ?? null),
      sma200: scale(p.sma200 ?? null),
    }));
  const last = points.at(-1);
  const indicators = {
    ...raw.indicators,
    low: scale(raw.indicators.low),
    high: scale(raw.indicators.high),
    support: scale(raw.indicators.support),
    resistance: scale(raw.indicators.resistance),
  };
  if (month)
    Object.assign(indicators, {
      as_of: last?.time ?? null,
      low: points.length ? Math.min(...points.map((p) => p.low ?? p.value)) : null,
      high: points.length ? Math.max(...points.map((p) => p.high ?? p.value)) : null,
      returns: {},
      trend: null,
      support: null,
      resistance: null,
      volatility_pct: null,
      rsi14: null,
      pattern: null,
    });
  return {
    ...raw,
    points,
    indicators,
    start_date: month ? month + "-01" : raw.start_date,
    carry_in: month || !raw.carry_in ? null : { ...raw.carry_in, value: raw.carry_in.value * factor },
  };
}
