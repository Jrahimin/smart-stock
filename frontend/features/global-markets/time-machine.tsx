import { useEffect, useRef, useState, type CSSProperties, type RefObject } from "react";
import type { AppLocale } from "@/lib/locale/app-locale";
import { clearCarried, peekCarried } from "@/features/wealth/components/savings/savings-carry";
import { normalizeMoneyInput } from "@/features/wealth/lib/normalize-money-input";
import { alignedDates } from "./discovery-math";
import { wholeTaka, percent } from "./market-data";
import { useMarketHistory } from "./queries";
import { FoldButton } from "./fold-button";
import { MarketArt } from "./market-art";

const amountStep = 50000;
const minAmount = amountStep;
const maxAmount = 1000000;
const stopLabels = [
  [50000, "50k", "৫০ হাজার", "1"],
  [250000, "2.5 lakh", "২.৫ লাখ", "2"],
  [500000, "5 lakh", "৫ লাখ", "1"],
  [750000, "7.5 lakh", "৭.৫ লাখ", "2"],
  [1000000, "10 lakh", "১০ লাখ", "1"],
] as const;
const amountStops = Array.from(
  { length: (maxAmount - minAmount) / amountStep + 1 },
  (_, index) => minAmount + index * amountStep,
);
const lookbacks = [
  [1, "1 month", "১ মাস"],
  [3, "3 months", "৩ মাস"],
  [6, "6 months", "৬ মাস"],
  [12, "1 year", "১ বছর"],
  [36, "3 years", "৩ বছর"],
  [60, "5 years", "৫ বছর"],
  [84, "7 years", "৭ বছর"],
  [120, "10 years", "১০ বছর"],
] as const;
const rowNames: Record<string, [string, string]> = {
  gold: ["Gold", "সোনা"],
  silver: ["Silver", "রুপা"],
  "usd-bdt": ["Dollar", "ডলার"],
};
const rowOrder = ["gold", "usd-bdt", "silver"];

function amountRatio(amount: number) {
  return (amount - minAmount) / (maxAmount - minAmount);
}

function monthCells(year: number, month: number) {
  const lead = new Date(Date.UTC(year, month, 1)).getUTCDay();
  const count = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  const cells: Array<string | null> = Array.from({ length: lead }, () => null);
  for (let day = 1; day <= count; day += 1) {
    cells.push(`${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`);
  }
  return cells;
}

function DateChoice({
  locale,
  min,
  max,
  value,
  custom,
  onPick,
}: {
  locale: AppLocale;
  min?: string;
  max?: string;
  value: string;
  custom: boolean;
  onPick: (day: string) => void;
}) {
  const bn = locale === "bn";
  const [open, setOpen] = useState(false);
  const wrap = useRef<HTMLSpanElement>(null);
  const shown = value || max || min || "2026-01-01";
  const [year, setYear] = useState(Number(shown.slice(0, 4)));
  const [month, setMonth] = useState(Number(shown.slice(5, 7)) - 1);
  useEffect(() => {
    if (!open) return;
    function onPointer(event: PointerEvent) {
      if (!wrap.current?.contains(event.target as Node)) setOpen(false);
    }
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);
  function reveal() {
    const next = value || max || min;
    if (next) {
      setYear(Number(next.slice(0, 4)));
      setMonth(Number(next.slice(5, 7)) - 1);
    }
    setOpen((current) => !current);
  }
  function shift(delta: number) {
    const next = new Date(Date.UTC(year, month + delta, 1));
    setYear(next.getUTCFullYear());
    setMonth(next.getUTCMonth());
  }
  const title = new Intl.DateTimeFormat(bn ? "bn-BD" : "en-GB", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(year, month, 1)));
  const weekdays = bn
    ? ["রবি", "সোম", "মঙ্গল", "বুধ", "বৃহ", "শুক্র", "শনি"]
    : ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"];
  const monthStart = `${year}-${String(month + 1).padStart(2, "0")}-01`;
  const monthEndDate = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  const monthEnd = `${year}-${String(month + 1).padStart(2, "0")}-${String(monthEndDate).padStart(2, "0")}`;
  return (
    <span className="gm-machine-pick-wrap" ref={wrap} data-pressed={custom}>
      <button type="button" className="gm-machine-pick" aria-expanded={open} aria-pressed={custom} onClick={reveal}>
        {custom && value ? longDate(locale, value) : bn ? "তারিখ বেছে নিন" : "Pick a date"}
      </button>
      {open && (
        <div className="gm-machine-calendar" role="dialog" aria-label={bn ? "তারিখ" : "Choose a date"}>
          <div className="gm-machine-calendar-head">
            <button type="button" aria-label={bn ? "আগের মাস" : "Previous month"} disabled={Boolean(min && monthStart <= min)} onClick={() => shift(-1)}>‹</button>
            <strong>{title}</strong>
            <button type="button" aria-label={bn ? "পরের মাস" : "Next month"} disabled={Boolean(max && monthEnd >= max)} onClick={() => shift(1)}>›</button>
          </div>
          <div className="gm-machine-weekdays" aria-hidden="true">
            {weekdays.map((day, index) => <span key={index}>{day}</span>)}
          </div>
          <div className="gm-machine-days">
            {monthCells(year, month).map((day, index) =>
              day ? (
                <button
                  key={day}
                  type="button"
                  aria-label={longDate(locale, day)}
                  aria-pressed={day === value}
                  disabled={Boolean((min && day < min) || (max && day > max))}
                  onClick={() => {
                    onPick(day);
                    setOpen(false);
                  }}
                >
                  {bn ? String(Number(day.slice(8))).replace(/\d/g, (digit) => "০১২৩৪৫৬৭৮৯"[Number(digit)]) : String(Number(day.slice(8)))}
                </button>
              ) : (
                <span key={`blank-${index}`} />
              ),
            )}
          </div>
        </div>
      )}
    </span>
  );
}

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

function longDate(locale: AppLocale, value: string) {
  const zone = { timeZone: "Asia/Dhaka" } as const;
  const tag = locale === "bn" ? "bn-BD" : "en-GB";
  const date = new Date(value);
  const day = new Intl.DateTimeFormat(tag, { ...zone, day: "numeric" }).format(date);
  const month = new Intl.DateTimeFormat(tag, { ...zone, month: "long" }).format(date);
  const year = new Intl.DateTimeFormat(tag, { ...zone, year: "numeric" }).format(date);
  return `${day} ${month} ${year}`;
}

function rowLabel(locale: AppLocale, slug: string) {
  const names = rowNames[slug];
  return names ? names[locale === "bn" ? 1 : 0] : slug;
}

function bnPlace(slug: string) {
  if (slug === "usd-bdt") return "ডলারে";
  if (slug === "silver") return "রুপায়";
  return "সোনায়";
}

function enSubject(slug: string) {
  if (slug === "usd-bdt") return "The US dollar";
  if (slug === "silver") return "Silver";
  return "Gold";
}

type ResultRow = { slug: string; value: number; change: number };

function verdict(locale: AppLocale, rows: ResultRow[], principal: number, first: string) {
  const bn = locale === "bn";
  const best = rows[0];
  const tied = rows.filter((row) => Math.abs(row.value - best.value) < 1).length > 1;
  const when = longDate(locale, first);
  const start = wholeTaka(locale, principal);
  const now = wholeTaka(locale, best.value);
  const moved = Math.abs(best.change) >= 0.005;
  const diff = wholeTaka(locale, Math.abs(best.value - principal));
  const pct = percent(locale, moved ? best.change : 0);
  const outcome = !moved
    ? bn
      ? `${when}-এ ${start} দিলে আজও ${now}।`
      : `${start} on ${when} would still be ${now} today.`
    : best.change > 0
      ? bn
        ? `${when}-এ ${start} দিলে আজ ${now}, ${diff} বেশি (${pct})।`
        : `${start} on ${when} would be ${now} today, up ${diff} (${pct}).`
      : bn
        ? `${when}-এ ${start} দিলে আজ ${now}, ${diff} কম (${pct})।`
        : `${start} on ${when} would be ${now} today, down ${diff} (${pct}).`;
  const lead = tied
    ? bn
      ? "সোনা, রুপা আর ডলার প্রায় একই হতো।"
      : "Gold, silver, and the dollar would be worth about the same."
    : bn
      ? `${bnPlace(best.slug)} ${best.change < -0.005 ? "সবচেয়ে কম ক্ষতি হতো।" : "সবচেয়ে বেশি হতো।"}`
      : `${enSubject(best.slug)} ${best.change < -0.005 ? "lost the least." : "did best."}`;
  return `${lead} ${outcome}`;
}

/**
 * A link straight to this tool should end on it, although the parts above are still loading and
 * pushing it down. It follows for a moment and lets go as soon as the visitor does anything.
 */
function useLandOnTool(tool: RefObject<HTMLElement | null>, ready: boolean, asked: boolean) {
  useEffect(() => {
    const section = tool.current;
    if (!ready || !section) return;
    if (!asked && window.location.hash !== `#${section.id}`) return;
    const land = () => section.scrollIntoView?.({ behavior: "instant", block: "start" });
    const gestures = ["keydown", "pointerdown", "touchstart", "wheel"] as const;
    // The whole page is watched, because it is what grows above the tool.
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(land);
    const stop = () => {
      observer?.disconnect();
      window.clearTimeout(timer);
      gestures.forEach((name) => window.removeEventListener(name, stop));
    };
    const timer = window.setTimeout(stop, 4000);
    gestures.forEach((name) => window.addEventListener(name, stop, { passive: true }));
    observer?.observe(document.body);
    land();
    return stop;
  }, [asked, ready, tool]);
}

export function TimeMachine({ locale }: { locale: AppLocale }) {
  const bn = locale === "bn";
  const tool = useRef<HTMLElement>(null);
  const [open, setOpen] = useState(() => Boolean(peekCarried("gold")));
  // A link to this tool opens it, whether it comes from another page or from this one.
  useEffect(() => {
    const show = () => {
      if (window.location.hash === `#${tool.current?.id}`) setOpen(true);
    };
    show();
    window.addEventListener("hashchange", show);
    return () => window.removeEventListener("hashchange", show);
  }, []);
  return (
    <section
      ref={tool}
      className="gm-panel gm-feature gm-machine gm-fold"
      data-open={open}
      id="investment-time-machine"
      aria-labelledby="gm-machine-heading"
    >
      <header>
        <div>
          <h2 id="gm-machine-heading">
            <MarketArt name="investment-time-machine-v2" icon />
            {bn ? "আগে টাকা দিলে এখন কত হতো?" : "What if you had invested earlier?"}
          </h2>
          <p>
            {bn
              ? "একই টাকা সোনা, রুপা আর ডলারে দিলে আজ কত হতো, দেখে নিন।"
              : "See what the same amount would be worth today in gold, silver, and the US dollar."}
          </p>
          <FoldButton controls="investment-time-machine" label={bn ? "আগে টাকা দিলে এখন কত হতো?" : "What if you had invested earlier?"} onToggle={() => setOpen(!open)} open={open} />
        </div>
      </header>
      <HistoricalValues locale={locale} tool={tool} />
    </section>
  );
}

function HistoricalValues({ locale, tool }: { locale: AppLocale; tool: RefObject<HTMLElement | null> }) {
  const bn = locale === "bn";
  const gold = useMarketHistory("gold", "all", "BDT"),
    silver = useMarketHistory("silver", "all", "BDT"),
    fx = useMarketHistory("usd-bdt", "all", "BDT");
  // A link from the Wealth page can ask about an amount and a number of years.
  const [asked] = useState(() => peekCarried("gold"));
  useEffect(() => clearCarried("gold"), []);
  const [amount, setAmount] = useState(() => String(asked?.amount ?? 100_000));
  const [date, setDate] = useState("");
  const [chosenPeriod, setPeriod] = useState(() => (asked ? asked.years * 12 : 12));
  const queries = [gold, fx, silver];
  const series = queries.flatMap((q) =>
    q.data && q.data.points.length > 1
      ? [{ asset: q.data.asset, points: q.data.points as { date: string; value: number }[] }]
      : [],
  );
  const dates = alignedDates(series.map((s) => s.points));
  const marketEnd = dates.at(-1);
  const yearAgo = marketEnd ? monthsBefore(marketEnd, 12) : "";
  const defaultStart = dates[0] && dates[0] > yearAgo ? dates[0] : yearAgo;
  // Years asked for by a link count only when prices reach that far back.
  const askedStart = !date && chosenPeriod > 12 && marketEnd ? monthsBefore(marketEnd, chosenPeriod) : "";
  const reaches = Boolean(askedStart && askedStart >= dates[0]);
  const period = !date && chosenPeriod > 12 && !reaches ? 12 : chosenPeriod;
  const requestedStart = date || (reaches ? askedStart : defaultStart);
  const windowDates = dates.filter((day) => day >= requestedStart);
  const first = windowDates[0];
  const last = windowDates.at(-1);
  const validAmount =
    /^\d+(\.\d{1,2})?$/.test(amount) && Number(amount) >= minAmount && Number(amount) <= maxAmount;
  const comparable = first && last && first < last && (!date || date >= dates[0]);
  useLandOnTool(tool, queries.every((q) => !q.isLoading), Boolean(asked));
  if (queries.some((q) => q.isLoading))
    return <p role="status">{bn ? "আগের দর আনা হচ্ছে…" : "Loading past prices…"}</p>;
  const rows =
    comparable && validAmount
      ? series
          .map((s) => {
            const factor =
              s.points.find((p) => p.date === last)!.value /
              s.points.find((p) => p.date === first)!.value;
            return { slug: s.asset, value: Number(amount) * factor, change: (factor - 1) * 100 };
          })
          .sort(
            (a, b) =>
              b.value - a.value || rowOrder.indexOf(a.slug) - rowOrder.indexOf(b.slug),
          )
      : [];
  const principal = Number(amount);
  const scaleMax = Math.max(principal, ...rows.map((row) => row.value), 1);
  const winners = rows.filter((row) => Math.abs(row.value - (rows[0]?.value ?? 0)) < 1);
  const groupedAmount = amount.replace(/\B(?=(\d{2})*\d{3}(?:\.|$))/g, ",");
  const displayedAmount = bn ? groupedAmount.replace(/\d/g, (digit) => "০১২৩৪৫৬৭৮৯"[Number(digit)]) : groupedAmount;
  const sliderAmount = Math.min(maxAmount, Math.max(minAmount,
    Math.round((principal || minAmount) / amountStep) * amountStep));
  const periods = lookbacks.map(([months, en, bangla]) => {
    const start = months === 12 ? defaultStart : marketEnd ? monthsBefore(marketEnd, months) : "";
    return {
      months, start, label: bn ? bangla : en,
      available: Boolean(start && start >= dates[0] && start <= (dates.at(-2) ?? "")),
    };
  });
  function choosePeriod(months: number, start: string) {
    setPeriod(months);
    setDate(months === 12 ? "" : start);
  }
  const fromLabel = first ? longDate(locale, first) : "";
  return (
    <>
      <div className="gm-machine-layout">
        <div className="gm-machine-controls">
          <div className="gm-machine-amount">
            <div className="gm-machine-amount-head">
              <label htmlFor="gm-machine-amount-slider">{bn ? "কত টাকা" : "Amount"}</label>
              <input
                aria-label={bn ? "সঠিক পরিমাণ (৳)" : "Exact amount (৳)"}
                inputMode="decimal"
                value={displayedAmount}
                onChange={(e) => setAmount(normalizeMoneyInput(e.target.value))}
              />
            </div>
            <div className="gm-machine-slider">
              <input
                id="gm-machine-amount-slider"
                type="range"
                min={minAmount}
                max={maxAmount}
                step={amountStep}
                value={sliderAmount}
                aria-valuetext={wholeTaka(locale, sliderAmount)}
                style={{ "--gm-ratio": amountRatio(sliderAmount) } as CSSProperties}
                onChange={(e) => setAmount(e.target.value)}
              />
              <div className="gm-machine-stops" aria-hidden="true">
                {amountStops.map((value) => (
                  <i
                    key={value}
                    data-major={value % 100000 === 0}
                    style={{ "--stop": amountRatio(value) } as CSSProperties}
                  />
                ))}
              </div>
            </div>
            <div className="gm-machine-scale" role="group" aria-label={bn ? "টাকার দাগ" : "Amount scale"}>
              {stopLabels.map(([value, en, bangla, priority]) => (
                <button
                  key={value}
                  type="button"
                  data-priority={priority}
                  aria-pressed={principal === value}
                  style={{ "--stop": amountRatio(value) } as CSSProperties}
                  onClick={() => setAmount(String(value))}
                >
                  {bn ? bangla : en}
                </button>
              ))}
            </div>
          </div>
          <div className="gm-machine-period">
            <span id="gm-machine-period-label">{bn ? "কবে থেকে" : "How far back"}</span>
            <div className="gm-machine-chips" role="group" aria-labelledby="gm-machine-period-label">
              {periods.filter((item) => item.months < 12 && item.available).map(({ months, start, label }) => (
                <button
                  key={months}
                  type="button"
                  aria-pressed={period === months}
                  onClick={() => choosePeriod(months, start)}
                >
                  {label}
                </button>
              ))}
              <select
                className="gm-machine-years"
                aria-label={bn ? "বছর" : "Years"}
                data-selected={period >= 12}
                value={period >= 12 && periods.some((item) => item.months === period && item.available) ? period : ""}
                onChange={(event) => {
                  const choice = periods.find((item) => item.months === Number(event.target.value));
                  if (choice?.available) choosePeriod(choice.months, choice.start);
                }}
              >
                {period < 12 && <option value="" disabled>{bn ? "বছর" : "Years"}</option>}
                {periods.filter((item) => item.months >= 12 && item.available).map(({ months, label }) => (
                  <option key={months} value={months}>{label}</option>
                ))}
              </select>
            </div>
            <DateChoice
                locale={locale}
                min={dates[0]}
                max={dates.at(-2)}
                value={requestedStart}
                custom={period === 0}
                onPick={(day) => {
                  setDate(day);
                  setPeriod(0);
                }}
              />
            </div>
          </div>
        <div className="gm-machine-results">
          {rows.length > 0 ? (
            <>
              <p className="gm-machine-verdict" aria-live="polite">
                {verdict(locale, rows, principal, requestedStart)}
              </p>
              <p className="gm-machine-span">{bn ? "দাগটা যেখান থেকে শুরু।" : "The mark is where you started."}</p>
              <ul className="gm-machine-bars" aria-label={bn ? "ফলাফল" : "Results"}>
                {rows.map((row) => {
                  const direction =
                    Math.abs(row.change) < 0.005 ? "flat" : row.change > 0 ? "up" : "down";
                  const moved = wholeTaka(locale, row.value - principal);
                  return (
                    <li
                      className="gm-machine-row"
                      data-asset={row.slug}
                      data-best={winners.length === 1 && winners[0].slug === row.slug ? "true" : undefined}
                      key={row.slug}
                    >
                      <span className="gm-machine-name">{rowLabel(locale, row.slug)}</span>
                      <div className="gm-machine-figures">
                        <strong>{wholeTaka(locale, row.value)}</strong>
                        <span data-direction={direction}>
                          {percent(locale, direction === "flat" ? 0 : row.change)}
                        </span>
                        <small>
                          {row.change > 0 ? "+" : ""}
                          {moved}
                        </small>
                      </div>
                      <div className="gm-machine-track" aria-hidden="true">
                        <span
                          data-direction={direction}
                          style={{ width: `${Math.min(100, (row.value / scaleMax) * 100)}%` }}
                        />
                        <i style={{ insetInlineStart: `${Math.min(100, (principal / scaleMax) * 100)}%` }} />
                      </div>
                    </li>
                  );
                })}
              </ul>
              {first !== requestedStart && (
                <small className="gm-machine-shift">
                {bn
                  ? `দাম শুরু ${fromLabel}-এ, তার পরের দিন সোনা, রুপা আর ডলার তিনটারই দর আছে।`
                  : `Prices start on ${fromLabel}, the next day gold, silver, and the dollar all have a price.`}
                </small>
              )}
            </>
          ) : (
            <p role="status">
              {!validAmount
                ? bn
                  ? "৫০ হাজার থেকে ১০ লাখ টাকার মধ্যে লিখুন।"
                  : "Enter an amount from ৳50,000 to ৳10 lakh."
                : bn
                  ? "এই সময়ের দর এখনো নেই।"
                  : "Prices for this period are not available yet."}
            </p>
          )}
        </div>
      </div>
      {queries.some((q) => q.isError) && (
        <button className="gm-machine-retry" type="button" onClick={() => queries.filter((q) => q.isError).forEach((q) => void q.refetch())}>
          {bn ? "যে দর আসেনি, আবার আনুন" : "Load the missing prices again"}
        </button>
      )}
      <p className="gm-note">
        {bn
          ? "হিসাব টাকায়, আন্তর্জাতিক দরে। এটা দেশের জুয়েলারির দর নয়। ট্যাক্স, ফি আর কেনা-বেচার ফারাক ধরা হয়নি। আগের দাম দেখে সামনের লাভ বলা যায় না।"
          : "In taka, using international prices. This is not the local jewellery rate. Tax, fees, and the buy–sell gap are not included. Past prices do not promise future ones."}
      </p>
    </>
  );
}
