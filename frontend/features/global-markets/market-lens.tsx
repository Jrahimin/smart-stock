import { useId, useState } from "react";
import type { AppLocale } from "@/lib/locale/app-locale";
import { globalMarketsLanguage } from "./global-markets-language";

import { observedDrawdown } from "./discovery-math";
import { dateLabel, money, numeral, percent, type History } from "./market-data";
import { below52WeekHigh, historicalInsight, priceSubject } from "./market-editorial";

export function MarketLens({
  history,
  locale,
  candles,
  wholeBdt,
  allPrices,
}: {
  history: History;
  locale: AppLocale;
  candles: boolean;
  wholeBdt: boolean;
  allPrices?: History["points"];
}) {
  const [showStats, setShowStats] = useState(false);
  const statsId = useId();
  const { currency, indicators: signals } = history;
  const belowHigh = signals.as_of && allPrices && !allPrices.some((p) => p.quality === "daily_average")
    ? below52WeekHigh(allPrices, signals.as_of) : null;
  const bn = locale === "bn";
  const hasAverages = history.points.some((p) => p.quality === "daily_average");
  const copy = globalMarketsLanguage[locale];
  const subject = priceSubject(locale, history.asset, currency === "BDT");
  const insight = historicalInsight(locale, subject, history);
  const lastBar = history.points.filter((p) => p.open != null && p.low != null && p.high != null).at(-1);
  const closes = history.points.map((p) => p.value);
  const low = candles ? lastBar?.low : closes.length ? Math.min(...closes) : null;
  const high = candles ? lastBar?.high : closes.length ? Math.max(...closes) : null;
  const price = (v: number | null | undefined) =>
    money(locale, wholeBdt && v != null ? Math.round(v) : v, currency);
  const technicalStats = [
    ...(["bitcoin", "ethereum"].includes(history.asset) && history.points.length > 1 && new Set(history.points.map((p) => p.quality)).size === 1
      ? [[bn ? "এই সময়ে সর্বোচ্চ পতন" : "Largest decline in this period", percent(locale, observedDrawdown(history.points))]] : []),
    ["RSI (14)", numeral(locale, signals.rsi14)],
    [
      copy.annualizedVolatility20,
      signals.volatility_pct == null ? "—" : numeral(locale, signals.volatility_pct) + "%",
    ],
    [copy.swingSupport, price(signals.support)],
    [copy.swingResistance, price(signals.resistance)],
  ].filter(([, v]) => v !== "—");
  return (
    <div className="gm-analysis">
      <h3>{bn ? "বাজারের চিত্র" : "Market Insights"}</h3>
      {insight && <p className="gm-insight-lead">{insight}</p>}
      <small className="gm-note">
        {hasAverages ? (bn ? "দৈনিক দর · " : "Daily prices up to ") : (bn ? "দৈনিক শেষ দর · " : "Daily closes up to ")}
        {dateLabel(locale, signals.as_of)}
      </small>
      <button className="gm-stats-toggle" aria-controls={statsId} aria-expanded={showStats} onClick={() => setShowStats(!showStats)}>
        {showStats ? (bn ? "পরিসংখ্যান লুকান" : "Hide statistics") : (bn ? "পরিসংখ্যান দেখুন" : "View statistics")}
      </button>
      <div className="gm-lens-stats" id={statsId} data-open={showStats}>
        <div className="gm-stat-row">
          <div>
            <small>{candles ? (bn ? "দিনের সর্বনিম্ন" : "Day’s low") : copy.observedLow}</small>
            <b>{price(low ?? null)}</b>
          </div>
          <div>
            <small>{candles ? (bn ? "দিনের সর্বোচ্চ" : "Day’s high") : copy.observedHigh}</small>
            <b>{price(high ?? null)}</b>
          </div>
        </div>
        {candles && lastBar && <small>{dateLabel(locale, lastBar.date)}</small>}
        <dl className="gm-return-chips">
          {[
            [7, "1W", "১ সপ্তাহ"],
            [30, "1M", "১ মাস"],
            [90, "3M", "৩ মাস"],
            [365, "1Y", "১ বছর"],
          ].map(([days, en, bangla]) => (
            <div key={days}>
              <dt>{bn ? bangla : en}</dt>
              <dd>{percent(locale, signals.returns[days])}</dd>
            </div>
          ))}
        </dl>
        {belowHigh != null && (
          <small className="gm-note">
            {belowHigh === 0
              ? bn
                ? "গত ৫২ সপ্তাহের সর্বোচ্চ সমাপনী দর।"
                : "At the highest close in 52 weeks."
              : bn
                ? "গত ৫২ সপ্তাহের সর্বোচ্চ সমাপনী দর থেকে " + numeral(locale, belowHigh) + "% নিচে।"
                : numeral(locale, belowHigh) + "% below the highest close in 52 weeks."}
          </small>
        )}
        {technicalStats.length > 0 && (
          <dl aria-label={copy.technicalIndicators}>
              {technicalStats.map(([k, v]) => (
                <div key={k}>
                  <dt>{k}</dt>
                  <dd>{v}</dd>
                </div>
              ))}
          </dl>
        )}
      </div>
    </div>
  );
}
