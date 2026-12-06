import { useState } from "react";
import type { AppLocale } from "@/lib/locale/app-locale";
import { normalizeMoneyInput } from "@/features/wealth/lib/normalize-money-input";
import { alignedDates } from "./discovery-math";
import { assetLabel, dateLabel, wholeTaka, percent } from "./market-data";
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
          <h2 id="gm-machine-heading"><MarketArt name="investment-time-machine-v2" icon />{bn ? "আগে বিনিয়োগ করলে?" : "If you’d invested earlier…"}</h2>
          <p>
            {bn
              ? "সোনা, রুপা বা ডলারে ১ লাখ টাকা রাখলে আজ কত হতো?"
              : "What ৳1 lakh in gold, silver or dollars would be worth today"}
          </p>
        </div>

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
  const first = windowDates[0];
  const last = windowDates.at(-1);
  const validAmount =
    /^\d+(\.\d{1,2})?$/.test(amount) && Number(amount) >= 1 && Number(amount) <= 10000000;
  const comparable = first && last && first < last && (!date || date >= dates[0]);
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
              value={amount.replace(/\B(?=(\d{2})*\d{3}(?:\.|$))/g, ",")}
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
                {wholeTaka(locale, value)}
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
                  {bn ? "শুরুর বিনিয়োগ" : "Starting amount"} <b>{wholeTaka(locale, principal)}</b>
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
                      <strong>{wholeTaka(locale, row.value)}</strong>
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
                      {bn ? "লাভ বা ক্ষতি" : "Gain or loss"} · {wholeTaka(locale, row.value - principal)}
                    </small>
                  </li>
                ))}
              </ul>
              {first !== requestedStart && (
                <small>
                  {bn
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
      {queries.some((q) => q.isError) && (
        <button onClick={() => queries.filter((q) => q.isError).forEach((q) => void q.refetch())}>
          {bn ? "অনুপস্থিত দর আবার দেখুন" : "Retry missing markets"}
        </button>
      )}
      <p className="gm-note">
        {bn
          ? "হিসাব টাকায়। কর, ফি ও কেনাবেচার দামের ফারাক ধরা হয়নি।"
          : "In taka, before taxes, fees and buy/sell spreads."}
      </p>
    </>
  );
}
