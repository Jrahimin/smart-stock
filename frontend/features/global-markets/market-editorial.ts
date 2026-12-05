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

export function priceChanges(history: History) {
  const last = history.points.at(-1);
  const recentStart = history.points.at(-5);
  const recent = last && recentStart ? priceChange(recentStart, last) : null;
  const visible = last && history.points.length > 1 ? priceChange(history.points[0], last) : null;
  return { recent, visible };
}

function priceChange(first: Point, last: Point) {
  return (last.value / first.value - 1) * 100;
}

export function historicalInsight(
  locale: AppLocale,
  label: string,
  history: History,
  { recent, visible }: ReturnType<typeof priceChanges>,
) {
  const thirtyDay = history.indicators.returns["30"];
  const broader = thirtyDay ?? (history.points.length > 5 ? visible : null);
  const bn = locale === "bn";
  const direction = (change: number) => (Math.abs(change) < 0.1 ? 0 : Math.sign(change));
  const movement = (change: number) => {
    const magnitude = numeral(locale, Math.abs(change)) + "%";
    if (!direction(change)) return bn ? "প্রায় একই আছে" : "was little changed";
    return bn
      ? magnitude + (change > 0 ? " বেড়েছে" : " কমেছে")
      : (change > 0 ? "rose " : "fell ") + magnitude;
  };
  const broaderPeriod =
    thirtyDay == null
      ? bn
        ? "চার্টে দেখানো সময়ে"
        : "over the displayed period"
      : bn
        ? "গত ৩০ দিনে"
        : "over 30 days";
  if (recent != null && broader != null && direction(recent) !== direction(broader)) {
    return bn
      ? `সর্বশেষ পাঁচটি দরের হিসাবে ${label} ${movement(recent)}। তবে ${broaderPeriod} দাম ${movement(broader)}।`
      : `${label} ${movement(recent)} across the last five daily prices, but ${movement(broader)} ${broaderPeriod}.`;
  }
  const change = broader ?? recent ?? visible;
  const period =
    broader != null || recent == null
      ? broaderPeriod
      : bn
        ? "সর্বশেষ পাঁচটি দরের হিসাবে"
        : "across the last five daily prices";
  if (change == null) return null;
  return bn ? `${period} ${label} ${movement(change)}।` : `${label} ${movement(change)} ${period}.`;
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
