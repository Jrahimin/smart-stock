import { useState } from "react";
import type { AppLocale } from "@/lib/locale/app-locale";
import { dateLabel, money, numeral, percent, type Currency, type Point } from "./market-data";
import { observationOnOrBefore } from "./discovery-math";
import { useMarketHistory } from "./queries";
import { MarketArt } from "./market-art";

export function MeasureDates({
  points,
  locale,
  currency,
  wholeBdt,
  onMeasure,
}: {
  points: Point[];
  locale: AppLocale;
  currency: Currency;
  wholeBdt: boolean;
  onMeasure: (range: [string, string] | null) => void;
}) {
  const [start, setStart] = useState(points[0].date);
  const [end, setEnd] = useState(points.at(-1)!.date);
  const first = observationOnOrBefore(points, start);
  const last = observationOnOrBefore(points, end);
  const min = points[0].date,
    max = points.at(-1)!.date;
  const valid = start >= min && end <= max && first && last && last.time > first.time;
  const bn = locale === "bn";
  return (
    <div>
      <div className="gm-input-row">
        <label>
          {bn ? "শুরু" : "From"}
          <input
            type="date"
            min={min}
            max={end || max}
            value={start}
            onChange={(e) => setStart(e.target.value)}
          />
        </label>
        <label>
          {bn ? "শেষ" : "To"}
          <input
            type="date"
            min={start || min}
            max={max}
            value={end}
            onChange={(e) => setEnd(e.target.value)}
          />
        </label>
      </div>
      <p>
        {valid
          ? dateLabel(locale, first.time) +
            " → " +
            dateLabel(locale, last.time) +
            " · " +
            money(
              locale,
              wholeBdt ? Math.round(last.value - first.value) : last.value - first.value,
              currency,
            ) +
            " · " +
            percent(locale, (last.value / first.value - 1) * 100)
          : bn
            ? "দুটি আলাদা দরের দিন বেছে নিন।"
            : "Choose two different days with prices."}
      </p>
      <div className="gm-buttons">
        <button
          disabled={!valid}
          onClick={() => {
            if (valid) onMeasure([first.time, last.time]);
          }}
        >
          {bn ? "চার্টে দেখুন" : "Zoom to dates"}
        </button>
        <button
          onClick={() => {
            setStart(min);
            setEnd(max);
            onMeasure(null);
          }}
        >
          {bn ? "পুরো সময় দেখুন" : "Reset dates"}
        </button>
      </div>
      <small>
        {bn
          ? "ছুটির দিনে তার আগের সর্বশেষ দর নেওয়া হয়।"
          : "When a day has no price, we use the previous available price."}
      </small>
    </div>
  );
}

export function MarketCalendar({
  points,
  locale,
  noticeSlug,
  loadError,
  loading,
  retry,
  onMonth,
  selected,
  label,
  local,
}: {
  points: Point[];
  locale: AppLocale;
  noticeSlug?: string;
  loadError: boolean;
  loading: boolean;
  retry: () => void;
  onMonth: (v: string) => void;
  selected: string;
  label: string;
  local: boolean;
}) {
  const bn = locale === "bn";
  const [showNotices, setShowNotices] = useState(false);
  const notices = useMarketHistory(showNotices && noticeSlug ? noticeSlug : null, "all", "BDT");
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
  const periods = Array.from(months, ([key, rows]) => {
    const first = rows[0],
      last = rows.at(-1)!;
    const priorEnd = new Date(Date.parse(key + "-01") - 86400000);
    const previous = months.get(priorEnd.toISOString().slice(0, 7))?.at(-1);
    const monthEnd = new Date(Date.UTC(+key.slice(0, 4), +key.slice(5), 0));
    const complete =
      !!previous &&
      priorEnd.getTime() - Date.parse(previous.date) <= 4 * 86400000 &&
      monthEnd.toISOString().slice(0, 10) < today &&
      monthEnd.getTime() - Date.parse(last.date) <= 4 * 86400000;
    const base =
      previous && priorEnd.getTime() - Date.parse(previous.date) <= 4 * 86400000 ? previous : first;
    return {
      key,
      rows,
      last,
      base,
      complete,
      change: last.time !== base.time ? (last.value / base.value - 1) * 100 : null,
    };
  }).filter((p) => p.key.startsWith(year ?? ""));
  const ranked = periods
    .filter((p) => p.complete && p.change != null)
    .sort((a, b) => b.change! - a.change!);
  const picked = periods.find((p) => p.key === selected);
  return (
    <section className="gm-panel gm-feature">
      <h2>
        <MarketArt name="market-calendar" icon />
        {bn ? "মাসভিত্তিক বাজারচিত্র" : "Month by month"}
      </h2>
      <p className="gm-note">
        {label} · {bn ? "চার্টে দেখতে মাস বেছে নিন" : "Choose a month to see it on the chart"}
      </p>
      {noticeSlug && (
        <div className="gm-buttons">
          <button aria-pressed={!showNotices} onClick={() => setShowNotices(false)}>
            {bn ? "মাসভিত্তিক" : "By month"}
          </button>
          <button aria-pressed={showNotices} onClick={() => setShowNotices(true)}>
            {bn ? "বাজুসের বিজ্ঞপ্তি" : "BAJUS revisions"}
          </button>
        </div>
      )}
      {showNotices && noticeSlug ? (
        <div className="gm-notices">
          {notices.data?.points
            .slice()
            .reverse()
            .map((p) => (
              <div key={p.time}>
                <a href={p.notice_url ?? undefined}>
                  {dateLabel(locale, p.time, p.quality === "notice_time")}
                </a>
                <b>
                  {money(locale, p.value)} / {bn ? "গ্রাম" : "gram"}
                </b>
              </div>
            ))}
          {!notices.data?.points.length && (
            <p>
              {notices.isLoading
                ? bn
                  ? "লোড হচ্ছে…"
                  : "Loading…"
                : bn
                  ? "কোনো বিজ্ঞপ্তি পাওয়া যায়নি।"
                  : "No notices available."}
            </p>
          )}
          {notices.isError && (
            <button onClick={() => void notices.refetch()}>{bn ? "আবার দেখুন" : "Retry"}</button>
          )}
        </div>
      ) : (
        <>
          {years.length > 0 && (
            <label className="gm-calendar-year">
              {bn ? "বছর" : "Year"}{" "}
              <select value={year} onChange={(e) => setChosenYear(e.target.value)}>
                {years.map((y) => (
                  <option key={y} value={y}>
                    {numeral(locale, +y, 0).replace(/[,٬]/g, "")}
                  </option>
                ))}
              </select>
            </label>
          )}
          <div className="gm-months">
            {periods.map((p) => (
              <button
                key={p.key}
                data-move={
                  local || p.change == null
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
                <b>
                  {local
                    ? numeral(locale, p.rows.length) + (bn ? " বিজ্ঞপ্তি" : " notices")
                    : percent(locale, p.change)}
                </b>
                {!local && !p.complete && <small>{bn ? "আংশিক" : "Partial"}</small>}
              </button>
            ))}
          </div>
          {picked && (
            <p>
              {dateLabel(locale, picked.base.date)} → {dateLabel(locale, picked.last.date)} ·{" "}
              {numeral(locale, picked.rows.length)}{" "}
              {local ? (bn ? "বিজ্ঞপ্তি" : "notices") : bn ? "দিনের দর" : "prices"}
            </p>
          )}
          <p className="gm-note">
          {!local && ranked.length > 1 && (
            <span>
              {bn ? "সেরা মাস" : "Strongest month"} · {monthName(ranked[0].key)}{" "}
              {percent(locale, ranked[0].change)}
              {" · "}
              {bn ? "সবচেয়ে দুর্বল মাস" : "Weakest month"} · {monthName(ranked.at(-1)!.key)}{" "}
              {percent(locale, ranked.at(-1)!.change)}
            {" "}</span>
          )}
            {loading ? (
              bn ? (
                "লোড হচ্ছে…"
              ) : (
                "Loading…"
              )
            ) : loadError ? (
              <button onClick={retry}>{bn ? "দিনপঞ্জি আবার দেখুন" : "Retry calendar"}</button>
            ) : months.size && local ? (
              bn ? (
                months.size === 1 ? "প্রতি মাসে কতটি বিজ্ঞপ্তি এসেছে তা দেখানো হয়েছে। আরও বিজ্ঞপ্তি যোগ হলে অন্য মাসের দরও দেখা যাবে।" : "প্রতি মাসে প্রকাশিত বিজ্ঞপ্তির সংখ্যা।"
              ) : (
                months.size === 1 ? "Notice count by month. More months will appear as notices are added." : "Notice count by month."
              )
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
        </>
      )}
    </section>
  );
}
