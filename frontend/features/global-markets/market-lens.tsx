import type { AppLocale } from "@/lib/locale/app-locale";
import { globalMarketsLanguage } from "./global-markets-language";
import { observedDrawdown } from "./discovery-math";
import { dateLabel, money, numeral, percent, type History } from "./market-data";
import { historicalInsight, priceChanges, priceSubject } from "./market-editorial";

export function MarketLens({
  history,
  locale,
  month,
}: {
  history: History;
  locale: AppLocale;
  month: string;
}) {
  const { currency, indicators: signals } = history;
  const bn = locale === "bn";
  const copy = globalMarketsLanguage[locale];
  const subject = priceSubject(locale, history.asset, currency === "BDT");
  const changes = priceChanges(history);
  const insight = historicalInsight(locale, subject, history, changes);
  const latest = history.points.at(-1);
  return (
    <div className="gm-analysis">
      <h3>{bn ? "বাজারের চিত্র" : "Market Insights"}</h3>
      {insight && <p className="gm-insight-lead">{insight}</p>}
      <small className="gm-note">
        {bn ? "সমাপ্ত দিনের দর · " : "Completed daily prices through "}
        {dateLabel(locale, signals.as_of)}
      </small>
      <div className="gm-stat-row">
        <div>
          <small>{copy.observedLow}</small>
          <b>{money(locale, signals.low, currency)}</b>
        </div>
        <div>
          <small>{copy.observedHigh}</small>
          <b>{money(locale, signals.high, currency)}</b>
        </div>
        <div>
          <small>{copy.changeAcrossShownDates}</small>
          <b>{percent(locale, changes.visible)}</b>
        </div>
      </div>
      <p className="gm-note">
        {bn ? "সর্বোচ্চ দাম থেকে পতন" : "Maximum drawdown"} ·{" "}
        {percent(locale, observedDrawdown(history.points))}
      </p>
      {latest && signals.low != null && signals.high != null && signals.high > signals.low && (
        <label className="gm-lens-range">
          {bn ? "মূল্যসীমায় সর্বশেষ দিনের অবস্থান" : "Position within price range"}
          <meter min={signals.low} max={signals.high} value={latest.value} />
        </label>
      )}
      <details>
        <summary>{copy.technicalIndicators}</summary>
        {changes.recent != null && (
          <p className="gm-note">
            {bn ? "সর্বশেষ পাঁচটি দৈনিক দরের পরিবর্তন" : "Change over the last five price observations"}{" "}
            · {percent(locale, changes.recent)}
          </p>
        )}

        {month && (
          <p className="gm-note">
            {bn
              ? "সম্পূর্ণ সময়সীমার সূচক দেখতে উপরের সময়কাল বেছে নিন।"
              : "Select a standard range to see its technical indicators."}
          </p>
        )}
        {signals.returns["30"] != null && (
          <p className="gm-note">
            {bn
              ? "৩০ দিনের হিসাবের জন্য সর্বশেষ দিনের দর ও প্রায় ৩০ দিন আগের দর ধরা হয়। চার্টের রিটার্নে দেখানো প্রথম ও শেষ দিনের দর ব্যবহার করা হয়।"
              : "30D compares the latest daily price with one about 30 days earlier. Period return uses the chart’s first and last prices."}
          </p>
        )}
        <dl>
          {[
            ["30D", percent(locale, signals.returns["30"])],
            ["7D", percent(locale, signals.returns["7"])],
            ["90D", percent(locale, signals.returns["90"])],
            ["1Y", percent(locale, signals.returns["365"])],
            ["RSI (14)", numeral(locale, signals.rsi14)],
            [
              copy.annualizedVolatility20,
              signals.volatility_pct == null ? "—" : numeral(locale, signals.volatility_pct) + "%",
            ],
            [copy.swingSupport, money(locale, signals.support, currency)],
            [copy.swingResistance, money(locale, signals.resistance, currency)],
          ]
            .filter(([, v]) => v !== "—")
            .map(([k, v]) => (
              <div key={k}>
                <dt>{k}</dt>
                <dd>{v}</dd>
              </div>
            ))}
        </dl>
        {signals.pattern && (
          <p>
            {signals.pattern === "inside_bar"
              ? copy.insideBarTheLatestRangeFellWithinThePreviousRange
              : copy.outsideBarTheLatestRangeExceededBothPriorExtremes}
          </p>
        )}
      </details>
    </div>
  );
}
