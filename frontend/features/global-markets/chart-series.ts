import type { History, Point } from "./market-data";

// Match the API's date windows when the calendar selects a historical endpoint.
function returnsAt(points: Point[], last: Point | undefined, crypto: boolean) {
  if (!last) return {};
  const day = 86_400_000;
  const end = Date.parse(last.date);
  return Object.fromEntries(
    [7, 30, 90, 365].map((days) => {
      const target = end - days * day;
      const base = points.findLast((point) => Date.parse(point.date) <= target);
      const eligible =
        base && base.value > 0 && target - Date.parse(base.date) <= (crypto ? 0 : 4 * day) &&
        (!crypto || points.filter((p) => p.date >= base.date && p.date <= last.date).every((p) => p.quality === last.quality));
      return [days, eligible ? Number(((last.value / base.value - 1) * 100).toFixed(4)) : null];
    }),
  );
}

export function displayHistory(
  raw: History | undefined,
  month: string,
  factor: number,
  range: [string, string] | null = null,
): History | undefined {
  if (!raw || (!month && !range && factor === 1)) return raw;
  const scale = (v: number | null) => (v === null ? null : v * factor);
  const points = raw.points
    .filter((p) => (!month || p.date.startsWith(month)) && (!range || (p.date >= range[0] && p.date <= range[1])))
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
  if (month || range)
    Object.assign(indicators, {
      as_of: last?.time ?? null,
      low: points.length ? Math.min(...points.map((p) => p.low ?? p.value)) : null,
      high: points.length ? Math.max(...points.map((p) => p.high ?? p.value)) : null,
      returns: returnsAt(
        raw.points,
        raw.points.findLast((p) => p.date === last?.date),
        ["bitcoin", "ethereum"].includes(raw.asset),
      ),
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
    start_date: month ? month + "-01" : range ? range[0] : raw.start_date,
    carry_in: month || range || !raw.carry_in ? null : { ...raw.carry_in, value: raw.carry_in.value * factor },
  };
}
