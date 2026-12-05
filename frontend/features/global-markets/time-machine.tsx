import { useQuery } from "@tanstack/react-query";
import { calculateWealthTool } from "@/lib/api/wealth-api";
import { backendApiGetFresh } from "@/lib/api/backend-api-client";
import { useState } from "react";
import { ChevronDown } from "lucide-react";
import type { AppLocale } from "@/lib/locale/app-locale";
import { normalizeMoneyInput } from "@/features/wealth/lib/normalize-money-input";
import { alignedDates } from "./discovery-math";
import { assetLabel, dateLabel, money, percent } from "./market-data";
import { useMarketHistory } from "./queries";
import { MarketArt } from "./market-art";

const amounts = [50000, 100000, 500000];
const lookbacks = [
  [1, "1M", "১ মাস"],
  [3, "3M", "৩ মাস"],
  [6, "6M", "৬ মাস"],
  [12, "1Y", "১ বছর"],
  [36, "3Y", "৩ বছর"],
  [60, "5Y", "৫ বছর"],
] as const;

function monthsBefore(day: string, months: number) {
  const date = new Date(day);
  const dayOfMonth = date.getUTCDate();
  date.setUTCDate(1);
  date.setUTCMonth(date.getUTCMonth() - months);
  const endOfMonth = new Date(date);
  endOfMonth.setUTCMonth(endOfMonth.getUTCMonth() + 1, 0);
  date.setUTCDate(Math.min(dayOfMonth, endOfMonth.getUTCDate()));
  return date.toISOString().slice(0, 10);
}

export function TimeMachine({ locale }: { locale: AppLocale }) {
  const bn = locale === "bn";
  return (
    <section
      className="gm-panel gm-feature gm-machine"
      id="investment-time-machine"
      aria-labelledby="gm-machine-heading"
    >
      <header>
        <div>
          <h2 id="gm-machine-heading">{bn ? "আগে বিনিয়োগ করলে?" : "Investment Time Machine"}</h2>
          <p>
            {bn
              ? "একই টাকা সোনা, রুপা বা ডলারে রাখলে কত হতো?"
              : "What would the same investment be worth in gold, silver or dollars?"}
          </p>
        </div>
        <MarketArt name="investment-time-machine-v2" />
      </header>
      <HistoricalValues locale={locale} />
    </section>
  );
}

function HistoricalValues({ locale }: { locale: AppLocale }) {
  const bn = locale === "bn";
  const gold = useMarketHistory("gold", "all", "BDT"),
    silver = useMarketHistory("silver", "all", "BDT"),
    fx = useMarketHistory("usd-bdt", "all", "BDT");
  const [amount, setAmount] = useState("100000");
  const [date, setDate] = useState("");
  const queries = [gold, silver, fx];
  const [includeIndex, setIncludeIndex] = useState(false);
  const [fdrRate, setFdrRate] = useState("8");
  const [fdr, setFdr] = useState(false);
  const index = useQuery({
    queryKey: ["global-markets", "comparison", "dsex"],
    queryFn: ({ signal }) =>
      backendApiGetFresh<{ date: string; value: number }[]>(
        "/global-markets/comparison/dsex",
        undefined,
        { signal },
      ),
    enabled: includeIndex,
    staleTime: 300000,
  });
  const series = queries.flatMap((q) =>
    q.data && q.data.points.length > 1
      ? [{ asset: q.data.asset, points: q.data.points as { date: string; value: number }[] }]
      : [],
  );
  const dates = alignedDates(series.map((s) => s.points));
  const marketEnd = dates.at(-1);
  const yearAgo = marketEnd ? monthsBefore(marketEnd, 12) : "";
  const defaultStart = dates[0] && dates[0] > yearAgo ? dates[0] : yearAgo;
  const requestedStart = date || defaultStart;
  const windowDates = dates.filter((day) => day >= requestedStart);
  const indexDays = new Set(includeIndex ? index.data?.map((p) => p.date) : []);
  const matchedIndexDates = windowDates.filter((day) => indexDays.has(day));
  const indexCovered = matchedIndexDates.length > 1;
  if (indexCovered && index.data) {
    series.push({ asset: "DSEX", points: index.data });
  }
  const comparisonDates = indexCovered ? matchedIndexDates : windowDates;
  const first = comparisonDates[0];
  const last = comparisonDates.at(-1);
  const indexShortenedPeriod = indexCovered && (first !== windowDates[0] || last !== marketEnd);
  const validAmount =
    /^\d+(\.\d{1,2})?$/.test(amount) && Number(amount) >= 1 && Number(amount) <= 10000000;
  const comparable = first && last && first < last && (!date || date >= dates[0]);
  const duration = first && last ? (Date.parse(last) - Date.parse(first)) / (86400000 * 365) : 0;
  const annualRate = Number(fdrRate);
  const validFdrRate = annualRate >= 0.01 && annualRate <= 30;
  const projection = useQuery({
    queryKey: ["global-markets", "fdr", duration, fdrRate],
    enabled: fdr && Boolean(comparable) && validFdrRate,
    staleTime: 300000,
    queryFn: () =>
      calculateWealthTool(
        "fdr",
        { principal: 100000, annual_rate: annualRate, years: duration, source_tax_rate: 0 },
        { country_code: "BD", compounding_periods_per_year: 1 },
      ),
  });
  if (queries.some((q) => q.isLoading))
    return <p role="status">{bn ? "পুরোনো দর লোড হচ্ছে…" : "Loading historical prices…"}</p>;
  const rows =
    comparable && validAmount
      ? series
          .map((s) => {
            const factor =
              s.points.find((p) => p.date === last)!.value /
              s.points.find((p) => p.date === first)!.value;
            return { slug: s.asset, value: Number(amount) * factor, change: (factor - 1) * 100 };
          })
          .sort((a, b) => b.value - a.value)
      : [];
  if (fdr && projection.data && comparable && validAmount && validFdrRate) {
    const factor = Number(projection.data.headline_value) / 100000;
    rows.push({ slug: "FDR", value: Number(amount) * factor, change: (factor - 1) * 100 });
    rows.sort((a, b) => b.value - a.value);
  }
  const principal = Number(amount);
  // Reserve a little room beyond the largest value so the starting line stays visible.
  const barMax = Math.max(rows[0]?.value ?? 0, principal) * 1.06;
  const baseline = (principal / barMax) * 100;
  const availableLookbacks = marketEnd
    ? lookbacks
        .map(([months, en, bangla]) => ({
          start: monthsBefore(marketEnd, months),
          label: bn ? bangla : en,
        }))
        .filter(({ start }) => start >= dates[0] && start <= (dates.at(-2) ?? ""))
    : [];
  return (
    <>
      <div className="gm-machine-layout">
        <div className="gm-machine-controls">
          <label>
            {bn ? "বিনিয়োগের পরিমাণ (৳)" : "Starting amount (৳)"}
            <input
              inputMode="decimal"
              value={amount}
              onChange={(e) => setAmount(normalizeMoneyInput(e.target.value))}
            />
          </label>
          <div
            className="gm-buttons gm-machine-presets"
            role="group"
            aria-label={bn ? "দ্রুত পরিমাণ বাছুন" : "Quick investment amounts"}
          >
            {amounts.map((value) => (
              <button
                key={value}
                aria-pressed={principal === value}
                onClick={() => setAmount(String(value))}
              >
                {money(locale, value)}
              </button>
            ))}
          </div>
          <label>
            {bn ? "শুরুর তারিখ" : "Start date"}
            <input
              type="date"
              min={dates[0]}
              max={dates.at(-2)}
              value={requestedStart}
              onChange={(e) => setDate(e.target.value)}
            />
          </label>
          {availableLookbacks.length > 0 && (
            <div
              className="gm-buttons gm-machine-presets"
              role="group"
              aria-label={bn ? "সময়কাল বাছুন" : "Quick time periods"}
            >
              {availableLookbacks.map(({ start, label }) => (
                <button
                  key={start}
                  aria-pressed={start === requestedStart}
                  onClick={() => setDate(start)}
                >
                  {label}
                </button>
              ))}
            </div>
          )}
        </div>
        <div className="gm-machine-results">
          <div className="gm-machine-result-heading">
            <h3>{bn ? "বিনিয়োগের মূল্য দাঁড়াত" : "What it became"}</h3>
            {(last || marketEnd) && (
              <small>
                {bn ? "যে দিনের হিসাবে" : "Valued on"} {dateLabel(locale, last || marketEnd)}
              </small>
            )}
          </div>
          {rows.length > 0 ? (
            <>
              <div className="gm-machine-baseline">
                <small className="gm-capital-key">
                  {bn ? "শুরুর বিনিয়োগ" : "Starting amount"} <b>{money(locale, principal)}</b>
                </small>
                <small>
                  {bn ? "শুরু" : "Started on"} {dateLabel(locale, first)}
                </small>
              </div>
              <ul className="gm-machine-bars">
                {rows.map((row) => (
                  <li className="gm-machine-row" data-asset={row.slug} key={row.slug}>
                    <strong>{assetLabel(locale, row.slug)}</strong>
                    <div className="gm-machine-value">
                      <strong>{money(locale, row.value)}</strong>
                      <span
                        data-direction={
                          Math.abs(row.change) < 0.005 ? "flat" : row.change > 0 ? "up" : "down"
                        }
                      >
                        {percent(locale, Math.abs(row.change) < 0.005 ? 0 : row.change)}
                      </span>
                    </div>
                    <div className="gm-capital-track" aria-hidden="true">
                      <span style={{ width: (row.value / barMax) * 100 + "%" }} />
                      <i style={{ left: baseline + "%" }} />
                    </div>
                    <small>
                      {bn ? "লাভ বা ক্ষতি" : "Gain or loss"} · {money(locale, row.value - principal)}
                    </small>
                  </li>
                ))}
              </ul>
              {(indexShortenedPeriod || first !== requestedStart) && (
                <small>
                  {indexShortenedPeriod
                    ? bn
                      ? "DSEX যোগ হওয়ায় সব বাজারের মিল থাকা তারিখগুলো ধরা হয়েছে।"
                      : "Adding DSEX limits the comparison to dates all markets share."
                    : bn
                      ? "শুরুর তারিখে সব দর নেই। প্রথম মিল পাওয়া দিনের দর দেখানো হয়েছে।"
                      : "The comparison starts on the first date with prices for every selected market."}
                </small>
              )}
            </>
          ) : (
            <p role="status">
              {!validAmount
                ? bn
                  ? "১ থেকে ১ কোটি টাকার মধ্যে লিখুন।"
                  : "Enter an amount between ৳1 and ৳1 crore."
                : bn
                  ? "একই সময়ের দুটি দর প্রয়োজন।"
                  : "Two shared observation dates are required."}
            </p>
          )}
        </div>
      </div>
      <details className="gm-disclosure">
        <summary>
          {bn ? "DSEX ও FDR তুলনায় যোগ করুন" : "Compare with DSEX or an FDR"}{" "}
          <ChevronDown size={15} aria-hidden="true" />
        </summary>
        <div className="gm-buttons">
          <button aria-pressed={includeIndex} onClick={() => setIncludeIndex(!includeIndex)}>
            DSEX
          </button>
          <button aria-pressed={fdr} onClick={() => setFdr(!fdr)}>
            FDR
          </button>
        </div>
        {includeIndex && (
          <small>{bn ? "DSEX মূল্যসূচক। লভ্যাংশ বাদ।" : "DSEX price index, excluding dividends."}</small>
        )}
        {includeIndex && index.isLoading && (
          <small role="status">{bn ? "DSEX লোড হচ্ছে…" : "Loading DSEX…"}</small>
        )}
        {includeIndex && !index.isLoading && !indexCovered && (
          <small>
            {bn
              ? "এই সময়ে তুলনার জন্য যথেষ্ট DSEX তথ্য নেই।"
              : "DSEX has insufficient data for this period."}
          </small>
        )}
        {fdr && (
          <label>
            {bn
              ? "কাল্পনিক FDR হার (%), বার্ষিক চক্রবৃদ্ধি, করের আগে"
              : "FDR scenario rate (%), annual compounding, before tax"}
            <input
              type="number"
              min="0.01"
              max="30"
              step="any"
              value={fdrRate}
              aria-invalid={!validFdrRate}
              onChange={(e) => setFdrRate(e.target.value)}
            />
            {!validFdrRate
              ? bn
                ? "বার্ষিক হার ০.০১% থেকে ৩০%-এর মধ্যে দিন।"
                : "Enter an annual rate between 0.01% and 30%."
              : projection.isError && (bn ? "FDR হিসাব পাওয়া যায়নি।" : "FDR calculation unavailable.")}
          </label>
        )}
      </details>
      {queries.some((q) => q.isError) && (
        <button onClick={() => queries.filter((q) => q.isError).forEach((q) => void q.refetch())}>
          {bn ? "অনুপস্থিত দর আবার দেখুন" : "Retry missing markets"}
        </button>
      )}
      <p className="gm-note">
        {bn
          ? "একই তারিখের টাকায় রূপান্তরিত দর ব্যবহার করা হয়েছে। কর, ফি ও কেনাবেচার দরের ফারাক বাদ।"
          : "Uses BDT values on shared observation dates. Figures exclude taxes, fees and dealing spreads."}
      </p>
    </>
  );
}
