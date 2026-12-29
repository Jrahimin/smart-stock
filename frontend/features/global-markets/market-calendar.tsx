import { useState } from "react";
import { FoldButton } from "./fold-button";
import type { AppLocale } from "@/lib/locale/app-locale";
import { dateLabel, money, numeral, percent, type Point } from "./market-data";
import { useMarketHistory } from "./queries";
import { MarketArt } from "./market-art";

export function MarketCalendar({
  points,
  locale,
  continuous = false,
  localSlug,
  loadError,
  loading,
  retry,
  onMonth,
  selected,
  label,
  local,
}: {
  continuous?: boolean;
  points: Point[];
  locale: AppLocale;
  localSlug?: string;
  loadError: boolean;
  loading: boolean;
  retry: () => void;
  onMonth: (v: string) => void;
  selected: string;
  label: string;
  local: boolean;
}) {
  const bn = locale === "bn";
  const [open, setOpen] = useState(false);
  const [showPrices, setShowPrices] = useState(false);
  const prices = useMarketHistory(showPrices ? localSlug ?? null : null, "all", "BDT");
  const months = new Map<string, Point[]>();
  for (const point of points) {
    const key = point.date.slice(0, 7);
    const existing = months.get(key);
    if (existing) existing.push(point);
    else months.set(key, [point]);
  }
  const [chosenYear, setChosenYear] = useState("");
  const years = [...new Set(Array.from(months.keys(), (key) => key.slice(0, 4)))];
  const year = years.includes(chosenYear) ? chosenYear : years.at(-1);
  const monthNames = new Intl.DateTimeFormat(bn ? "bn-BD" : "en-GB", { month: "long", timeZone: "UTC" });
  const monthName = (key: string) => monthNames.format(new Date(key + "-01"));
  const today = new Date().toISOString().slice(0, 10);
  const tolerance = continuous ? 0 : 4 * 86400000;
  const periods = Array.from(months, ([key, rows]) => {
    const first = rows[0],
      last = rows.at(-1)!;
    const priorEnd = new Date(Date.parse(key + "-01") - 86400000);
    const previous = months.get(priorEnd.toISOString().slice(0, 7))?.at(-1);
    const monthEnd = new Date(Date.UTC(+key.slice(0, 4), +key.slice(5), 0));
    const monthStart = new Date(key + "-01");
    const complete = local
      ? Date.parse(first.date) - monthStart.getTime() <= tolerance &&
        monthEnd.toISOString().slice(0, 10) < today &&
        monthEnd.getTime() - Date.parse(last.date) <= tolerance
      : !!previous &&
        priorEnd.getTime() - Date.parse(previous.date) <= tolerance &&
        monthEnd.toISOString().slice(0, 10) < today &&
        monthEnd.getTime() - Date.parse(last.date) <= tolerance;
    const base = !local && previous && priorEnd.getTime() - Date.parse(previous.date) <= tolerance
      ? previous : first;
    return {
      key,
      rows,
      last,
      base,
      complete,
      change: last.time !== base.time && (!continuous || last.quality === base.quality)
        ? (last.value / base.value - 1) * 100 : null,
    };
  }).filter((p) => p.key.startsWith(year ?? ""));
  const ranked = periods
    .filter((p) => p.complete && p.change != null)
    .sort((a, b) => b.change! - a.change!);
  const picked = periods.find((p) => p.key === selected);
  return (
    <section className="gm-panel gm-feature gm-calendar gm-fold" data-open={open} id="market-months">
      <header className="gm-calendar-header">
        <div className="gm-calendar-heading">
          <h2>
            <MarketArt name="market-calendar" icon />
            {bn ? "মাসভিত্তিক বাজারচিত্র" : "Month by month"}
          </h2>
          <p className="gm-note">{bn ? "চার্টে দেখতে মাস বেছে নিন" : "Select a month to view its chart"}</p>
          <FoldButton controls="market-months" label={bn ? "মাসভিত্তিক বাজারচিত্র" : "Month by month"} onToggle={() => setOpen(!open)} open={open} />
        </div>
        <span className="gm-calendar-asset">{label}</span>
        <div className="gm-calendar-controls">
      {localSlug && (
        <div className="gm-buttons">
          <button aria-pressed={!showPrices} onClick={() => setShowPrices(false)}>
            {bn ? "মাসভিত্তিক" : "By month"}
          </button>
          <button aria-pressed={showPrices} onClick={() => setShowPrices(true)}>
            {bn ? "সংরক্ষিত দর" : "Saved prices"}
          </button>
        </div>
      )}
      {!showPrices && years.length > 0 && (
        <label className="gm-calendar-year">
          <span className="gm-calendar-year-label">{bn ? "বছর" : "Year"}</span>
          <select aria-label="Year" value={year} onChange={(e) => setChosenYear(e.target.value)}>
            {years.map((y) => (
              <option key={y} value={y}>
                {numeral(locale, +y, 0).replace(/[,٬]/g, "")}
              </option>
            ))}
          </select>
        </label>
      )}
        </div>
      </header>
      {showPrices ? (
        <div className="gm-notices gm-calendar-prices">
          {prices.data?.points.slice().reverse().map((p) => (
            <div key={p.time}>
              <span>{dateLabel(locale, p.time, p.quality === "notice_time" || p.quality === "local_reference")}</span>
              <b>{money(locale, p.value)} / {bn ? "গ্রাম" : "gram"}</b>
            </div>
          ))}
          {prices.isPending && <p>{bn ? "লোড হচ্ছে…" : "Loading…"}</p>}
          {!prices.isPending && !prices.isError && !prices.data?.points.length && (
            <p>{bn ? "সংরক্ষিত দর পাওয়া যায়নি।" : "No saved prices available."}</p>
          )}
          {prices.isError && (
            <button onClick={() => void prices.refetch()}>{bn ? "আবার দেখুন" : "Retry"}</button>
          )}
        </div>
      ) : (
      <>
      <div className="gm-months">
        {periods.map((p) => (
          <button
            key={p.key}
            data-move={
              p.change == null
                ? undefined
                : p.change > 0
                  ? "up"
                  : p.change < 0
                    ? "down"
                    : undefined
            }
            aria-pressed={selected === p.key}
            onClick={() => onMonth(p.key)}
          >
            {monthName(p.key)}
            <span className="gm-month-value">
              <b>{percent(locale, p.change)}</b>
              {!p.complete && <small>{bn ? "আংশিক" : "Partial"}</small>}
            </span>
          </button>
        ))}
      </div>
      {picked && (
        <p>
          {dateLabel(locale, picked.base.date)} → {dateLabel(locale, picked.last.date)} ·{" "}
          {numeral(locale, picked.rows.length)}{" "}
          {bn ? (local ? "দর" : "দিনের দর") : picked.rows.length === 1 ? "price" : "prices"}
        </p>
      )}
      <div className="gm-calendar-insights">
      {ranked.length > 1 && (
        <div className="gm-calendar-ranks">
          <span><small>{bn ? "সেরা মাস" : "Best"}</small> {monthName(ranked[0].key)} {percent(locale, ranked[0].change)}</span>
          <span><small>{bn ? "সবচেয়ে দুর্বল মাস" : "Weakest"}</small> {monthName(ranked.at(-1)!.key)} {percent(locale, ranked.at(-1)!.change)}</span>
        </div>
      )}
      {loading ? <span className="gm-note">{bn ? "লোড হচ্ছে…" : "Loading…"}</span> : loadError ? (
        <button onClick={retry}>{bn ? "দিনপঞ্জি আবার দেখুন" : "Retry calendar"}</button>
      ) : (
      <details className="gm-calendar-method">
        <summary>{bn ? "হিসাবের বিবরণ" : "About these figures"}</summary>
        <p className="gm-note">
      {continuous && points.some((p) => p.quality === "daily_average") && (
        <span>{bn ? "দৈনিক গড় ও শেষ দর থাকতে পারে। " : "May include daily averages and closing prices. "}</span>
      )}
        {months.size && local ? (
          bn
            ? "প্রতিটি মাসে প্রথম ও শেষ সংরক্ষিত দরের পরিবর্তন। মাসের শুরু বা শেষের কাছাকাছি দর না থাকলে আংশিক দেখানো হয়। মাঝেও ফাঁক থাকতে পারে।"
            : "Change between the first and last saved prices in each month. Partial marks missing prices near the start or end; records may also have gaps within the month."
        ) : months.size ? (
          bn ? (
            "আগের মাসের শেষ দর থেকে পরিবর্তন। সেই দর না থাকলে মাসের প্রথম পাওয়া দর থেকে আংশিক হিসাব।"
          ) : (
            "Change since the previous month-end. Partial periods use available endpoints."
          )
        ) : bn ? (
          "এই বাজারের রেকর্ড এখনও পাওয়া যায়নি।"
        ) : (
          "There are no saved prices for this market yet."
        )}
      </p>
      </details>
      )}
      </div>
      </>
      )}
    </section>
  );
}
