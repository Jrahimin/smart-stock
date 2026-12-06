import type { AppLocale } from "@/lib/locale/app-locale";
import { assetLabel, numeral, type History, type Point, type Quote } from "./market-data";

const DAY = 86_400_000;
const materialMove = { gold: 1, silver: 1, "usd-bdt": 0.25 };
export type BriefMarket = keyof typeof materialMove;
type PercentMove = { change: number; date: string; baseline: string };

export function priceSubject(locale: AppLocale, market: string, inTaka: boolean) {
  if (market === "usd-bdt") return "USD/BDT";
  const label =
    locale === "bn"
      ? market === "gold"
        ? "সোনার দাম"
        : market === "silver"
          ? "রুপার দাম"
          : assetLabel(locale, market)
      : assetLabel(locale, market);
  return inTaka ? (locale === "bn" ? "টাকায় " + label : label + " in taka") : label;
}

function priceChange(first: Point, last: Point) {
  return (last.value / first.value - 1) * 100;
}

export function historicalInsight(locale: AppLocale, label: string, history: History) {
  const bn = locale === "bn";
  const returns = history.indicators.returns;
  const describe = (value: number, month: boolean) => {
    const size = numeral(locale, Math.abs(value), Math.abs(value) >= 1 ? 0 : 2) + "%";
    const when = month
      ? bn
        ? "গত এক মাসে"
        : "over the past month"
      : bn
        ? "গত এক সপ্তাহে"
        : "over the past week";
    if (value === 0) return bn ? when + " একই আছে" : "was unchanged " + when;
    return bn
      ? when + " " + size + (value > 0 ? " বেড়েছে" : " কমেছে")
      : (value > 0 ? "rose " : "fell ") + size + " " + when;
  };
  const week = returns["7"],
    month = returns["30"];
  const parts = [];
  if (week != null) parts.push(describe(week, false));
  if (month != null) parts.push(describe(month, true));
  if (!parts.length) return null;
  const opposite = week != null && month != null && week * month < 0;
  return (
    label +
    " " +
    parts.join(opposite ? (bn ? ", তবে " : ", but ") : bn ? " এবং " : " and ") +
    (bn ? "।" : ".")
  );
}

export function isRecent(date: string | null | undefined, now: string, days: number) {
  const age = Date.parse(now.slice(0, 10)) - Date.parse(date?.slice(0, 10) ?? "");
  return age >= 0 && age <= days * DAY;
}

export function comparableQuote(quote: Quote | undefined, now: string): PercentMove | null {
  if (
    !quote ||
    !quote.as_of ||
    quote.price == null ||
    (quote.freshness !== "fresh" && quote.freshness !== "closed") ||
    quote.change_pct == null ||
    !Number.isFinite(quote.change_pct) ||
    !quote.change_from_date ||
    !isRecent(quote.as_of, now, 4)
  )
    return null;
  return { change: quote.change_pct, date: quote.as_of, baseline: quote.change_from_date };
}

export function completedMove(points: Point[], now: string): PercentMove | null {
  const previous = points.at(-2);
  const last = points.at(-1);
  if (!last || !previous || !isRecent(last.date, now, 4) || !isRecent(previous.date, last.date, 4)) {
    return null;
  }
  return { change: priceChange(previous, last), date: last.date, baseline: previous.date };
}

export function rankBriefMoves(
  items: (PercentMove & { market: BriefMarket; completed: boolean })[],
  limit: number,
) {
  // FX tends to move less than metals. Compare moves relative to each market's threshold.
  const score = (item: (typeof items)[number]) => Math.abs(item.change) / materialMove[item.market];
  return items
    .filter((item) => score(item) >= 1)
    .sort((a, b) => score(b) - score(a))
    .slice(0, limit);
}

export function verifiedRevision(quote: Quote | null | undefined, bhoriGrams: string, now: string) {
  if (
    !quote ||
    quote.freshness !== "notice" ||
    quote.notice_pending ||
    !quote.verified_at ||
    !quote.as_of
  )
    return null;
  const age = Date.parse(now) - Date.parse(quote.as_of);
  if (!(age >= 0 && age <= 7 * DAY)) return null;
  const change = Number(quote.change_per_gram) * Number(bhoriGrams);
  return Number.isFinite(change) && Math.abs(change) >= 0.01 ? { change, date: quote.as_of } : null;
}
export function below52WeekHigh(points: readonly Point[], asOf: string) {
  const end = Date.parse(asOf.slice(0, 10));
  const start = end - 364 * DAY;
  if (!points.length || Date.parse(points[0].date) > start) return null;
  const weeks = new Set<number>();
  let high = 0;
  let close: number | null = null;
  for (const point of points) {
    const day = Date.parse(point.date);
    if (day <= start || day > end || !(point.value > 0)) continue;
    weeks.add(Math.floor((end - day) / (7 * DAY)));
    high = Math.max(high, point.value);
    if (day === end) close = point.value;
  }
  return close != null && weeks.size === 52 ? (1 - close / high) * 100 : null;
}
