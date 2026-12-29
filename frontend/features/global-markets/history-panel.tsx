"use client";
import { globalMarketsLanguage } from "./global-markets-language";

import dynamic from "next/dynamic";
import { useRef, useState, useMemo, useEffect } from "react";
import { ChartNoAxesCombined, Maximize2, Minimize2, Settings2 } from "lucide-react";
import type { AppLocale } from "@/lib/locale/app-locale";
import { MiniSparkline } from "@/components/charts/mini-sparkline";
import { MarketCalendar } from "./market-calendar";
import { GoldDynamics, type HistoricalScenario } from "./gold-dynamics";
import { MarketArt } from "./market-art";
import { observedDrawdown } from "./discovery-math";
import { displayHistory } from "./chart-series";
import { MarketLens } from "./market-lens";
import { YearPicker } from "./year-picker";
import { useMarketHistory } from "./queries";
import {
  TROY_OUNCE_GRAMS,
  assetLabel,
  compareSeries,
  dateLabel,
  localRateStatus,
  money,
  wholeTaka,
  numeral,
  percent,
  purityLabel,
  unitLabel,
  type Currency,
  type Overview,
  type Period,
  type Quote,
} from "./market-data";

const PriceChart = dynamic(() => import("./price-chart").then((m) => m.PriceChart), {
  ssr: false,
  loading: () => <div className="gm-chart-state" aria-busy="true" />,
});
const frames: [Period, string, string][] = [
  ["1w", "1W", "১ সপ্তাহ"],
  ["1m", "1M", "১ মাস"],
  ["3m", "3M", "৩ মাস"],
  ["6m", "6M", "৬ মাস"],
  ["ytd", "YTD", "বছরের শুরু"],
  ["1y", "1Y", "১ বছর"],
  ["all", "All", "সব"],
];

function presetStart(value: string, today: string, earliest: string) {
  if (value === "all" || value === "custom") return earliest;
  if (value === "ytd") return today.slice(0, 4) + "-01-01";
  const date = new Date(today + "T00:00:00Z");
  const days: Record<string, number> = { "1w": 7, "1m": 30, "3m": 90, "6m": 180, "1y": 365 };
  if (days[value]) date.setUTCDate(date.getUTCDate() - days[value] + 1);
  else date.setUTCFullYear(date.getUTCFullYear() - Number(value.slice(0, -1)));
  return date.toISOString().slice(0, 10);
}

export function HistoryPanel({
  data,
  locale,
  purity,
  initialMarket,
  onScenario,
}: {
  data: Overview;
  locale: AppLocale;
  purity: string;
  initialMarket?: string;
  onScenario: (scenario: HistoricalScenario) => void;
}) {
  const copy = globalMarketsLanguage[locale];
  const [selection, setSelection] = useState<string | null>(initialMarket ?? null);
  const [period, setPeriod] = useState<Period>("1y");
  const [periodChoice, setPeriodChoice] = useState("1y");
  const [range, setRange] = useState<[string, string] | null>(null);
  const [rangeStart, setRangeStart] = useState<string | null>(null);
  const [rangeEnd, setRangeEnd] = useState<string | null>(null);
  const [rangeError, setRangeError] = useState(false);
  const startInput = useRef<HTMLInputElement>(null);
  const endInput = useRef<HTMLInputElement>(null);
  const [bdt, setBdt] = useState(true);
  const [mode, setMode] = useState<"price" | "compare" | "dynamics">("price");
  const [candles, setCandles] = useState(false);
  const [overlay, setOverlay] = useState<"sma20" | "sma50" | "sma200" | null>(null);
  const [other, setOther] = useState("silver");
  const local = data.gold_rates.find((r) => r.purity === purity)?.official;
  const overviewAssets = [...(local ? [local] : []), ...data.assets];
  const available = mode === "price" ? overviewAssets : data.assets;
  const preferred = available.find((q) => q.sparkline.length > 1);
  const selected =
    available.find((q) => q.slug === (selection === "local" ? local?.slug : selection)) ??
    preferred ??
    available[0] ??
    overviewAssets[0];
  const label = (q: Quote) =>
    q.category === "local"
      ? (locale === "bn" ? "বাংলাদেশের সোনার ইতিহাস · " : "Bangladesh gold history · ") + purityLabel(locale, purity)
      : assetLabel(locale, q.slug);
  const useBdt = bdt && data.assets.some((q) => q.slug === "usd-bdt");
  const currency: Currency = selected?.currency === "BDT" || useBdt ? "BDT" : "USD";
  const isLocal = selected?.category === "local";
  const options = data.assets.filter((q) => q.slug !== selected?.slug);
  const otherAsset = options.find((q) => q.slug === other) ?? options[0];
  const year = useMarketHistory(selected?.slug ?? null, "all", currency);
  const localHistory = useMarketHistory(local?.slug ?? null, "all", "BDT");
  const noticeRanges = useMemo(() => {
    const equivalent = new Map<Period, Period>();
    if (!isLocal || !year.data?.points.length) return equivalent;
    const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Dhaka" }).format(new Date(data.generated_at));
    const day = Date.parse(today);
    const durations = { "1w": 7, "1m": 30, "3m": 90, "6m": 180, "1y": 365,
      ytd: (day - Date.parse(today.slice(0, 4) + "-01-01")) / 86400000 + 1, all: Infinity };
    const byCount = new Map<number, Period>();
    for (const [key] of [...frames].sort(([a], [b]) => durations[a] - durations[b])) {
      const cutoff = day - (durations[key] - 1) * 86400000;
      const count = year.data.points.filter(point => Date.parse(point.date) >= cutoff).length;
      const shorter = byCount.get(count);
      if (shorter) equivalent.set(key, shorter);
      else byCount.set(count, key);
    }
    return equivalent;
  }, [isLocal, year.data, data.generated_at]);
  const chartPeriod = range ? "all" : noticeRanges.get(period) ?? period;
  const [optionsOpen, setOptionsOpen] = useState(false);
  const [optionsAlign, setOptionsAlign] = useState<"start" | "end">("end");
  const optionsRef = useRef<HTMLDivElement>(null);
  const optionsButton = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!optionsOpen) return;
    const closeOutside = (event: PointerEvent) => {
      if (!optionsRef.current?.contains(event.target as Node)) setOptionsOpen(false);
    };
    const closeEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") { event.preventDefault(); event.stopPropagation(); setOptionsOpen(false); optionsButton.current?.focus(); }
    };
    document.addEventListener("pointerdown", closeOutside);
    document.addEventListener("keydown", closeEscape);
    return () => { document.removeEventListener("pointerdown", closeOutside); document.removeEventListener("keydown", closeEscape); };
  }, [optionsOpen]);
  const first = useMarketHistory(
    mode === "dynamics" ? null : (selected?.slug ?? null),
    chartPeriod,
    currency,
  );
  const second = useMarketHistory(
    mode === "compare" ? (otherAsset?.slug ?? null) : null,
    period,
    otherAsset?.currency === "BDT" || useBdt ? "BDT" : "USD",
  );
  const native = useMarketHistory(
    mode === "price" && useBdt && selected?.currency === "USD" ? selected.slug : null,
    period,
    "USD",
  );
  const matched =
    native.data && first.data && mode === "price" && useBdt && selected?.currency === "USD"
      ? compareSeries(
          native.data.points.filter((p) => !range || (p.date >= range[0] && p.date <= range[1])),
          first.data.points.filter((p) => !range || (p.date >= range[0] && p.date <= range[1])),
        )
      : [];
  const [month, setMonth] = useState("");
  const [weightUnit, setWeightUnit] = useState("bhori");
  const [preferencesReady, setPreferencesReady] = useState(false);
  useEffect(() => {
    try {
      const saved = JSON.parse(sessionStorage.getItem("wealth-global-markets-chart") ?? "{}");
      if (!initialMarket && typeof saved.asset === "string") setSelection(current => current ?? saved.asset);
      const choice = localStorage.getItem("wealth-global-markets-period") ?? saved.period;
      if (["3y", "5y", "7y", "10y"].includes(choice)) {
        const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Dhaka" }).format(new Date(data.generated_at));
        setPeriod("all"); setPeriodChoice(choice); setRange([presetStart(choice, today, ""), today]);
      } else if (frames.some(([key]) => key === choice)) {
        setPeriod(choice); setPeriodChoice(choice);
      }
      if (["bhori", "gram"].includes(saved.unit) || (saved.unit === "troy_oz" && saved.unitVersion === 2)) setWeightUnit(saved.unit);
      if (saved.currencyVersion === 2 && typeof saved.bdt === "boolean") setBdt(saved.bdt);
    } catch {
      /* Storage can be unavailable in private browsing. */
    }
    setPreferencesReady(true);
  }, [initialMarket]);
  useEffect(() => {
    if (!preferencesReady) return;
    try {
      sessionStorage.setItem(
        "wealth-global-markets-chart",
        JSON.stringify({ asset: selection, period, unit: weightUnit, unitVersion: 2, bdt, currencyVersion: 2 }),
      );
      if (periodChoice !== "custom") localStorage.setItem("wealth-global-markets-period", periodChoice);
    } catch {
      /* Public chart preferences are optional. */
    }
  }, [preferencesReady, selection, period, periodChoice, weightUnit, bdt]);
  const panel = useRef<HTMLElement>(null);
  const [expanded, setExpanded] = useState(false);
  const modal = useRef<HTMLDialogElement>(null);
  const expandButton = useRef<HTMLButtonElement>(null);
  const restoringFocus = useRef(false);
  useEffect(() => {
    if (expanded) {
      modal.current?.showModal();
      const previous = document.body.style.overflow;
      document.body.style.overflow = "hidden";
      return () => {
        document.body.style.overflow = previous;
      };
    }
    if (restoringFocus.current) {
      restoringFocus.current = false;
      expandButton.current?.focus({ preventScroll: true });
    }
  }, [expanded]);
  const closeExpanded = () => {
    restoringFocus.current = true;
    setExpanded(false);
  };
  const bn = locale === "bn";
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Dhaka" }).format(new Date(data.generated_at));
  const earliest = year.data?.points[0]?.date ?? "";
  const latest = year.data?.points.at(-1)?.date ?? today;
  const firstYears = [year.data?.points[0]?.date, localHistory.data?.points[0]?.date]
    .filter((value): value is string => Boolean(value))
    .map((value) => Number(value.slice(0, 4)));
  const currentYear = Number(today.slice(0, 4));
  const firstYear = firstYears.length ? Math.min(...firstYears) : currentYear;
  const years = Array.from({ length: Math.max(1, currentYear - firstYear + 1) }, (_, i) => String(currentYear - i));
  const selectPreset = (value: string) => {
    setMonth("");
    setRangeError(false);
    setPeriodChoice(value);
    if (["3y", "5y", "7y", "10y"].includes(value)) {
      const start = presetStart(value, today, earliest);
      setPeriod("all");
      setRange([start, today]);
      setRangeStart(null);
      setRangeEnd(null);
    } else if (value !== "custom") {
      setPeriod(value as Period);
      setRange(null);
      setRangeStart(null);
      setRangeEnd(null);
    }
  };
  const seriesKey = [selected?.slug, period, month, mode, currency, range?.join("/")].join("/");
  const source = (month || range) && mode === "price" ? year : first;
  const factor = isLocal
    ? Number(data.bhori_grams)
    : mode === "price" && selected?.unit === "troy_oz"
      ? weightUnit === "gram"
        ? 1 / TROY_OUNCE_GRAMS
        : weightUnit === "bhori"
          ? Number(data.bhori_grams) / TROY_OUNCE_GRAMS
          : 1
      : 1;
  const history = useMemo(
    () => displayHistory(source.data, month, factor, mode === "price" ? range : null),
    [source.data, month, factor, range, mode],
  );
  const firstPrice = history?.points[0];
  const lastPrice = history?.points.at(-1);
  const mixedCryptoPrices = selected?.category === "crypto" && !!history &&
    new Set(history.points.map((point) => point.quality)).size > 1;
  const comparableStart = mixedCryptoPrices && lastPrice
    ? history?.points.slice(history.points.findLastIndex((point) => point.quality !== lastPrice.quality) + 1)[0]
    : undefined;
  const comparableChange = comparableStart && lastPrice && comparableStart !== lastPrice && comparableStart.value > 0
    ? (lastPrice.value / comparableStart.value - 1) * 100 : null;
  const periodChange = firstPrice && lastPrice && history!.points.length > 1 && firstPrice.value > 0 &&
    (selected?.category !== "crypto" || firstPrice.quality === lastPrice.quality)
    ? (lastPrice.value / firstPrice.value - 1) * 100 : null;
  const sameDates = firstPrice && lastPrice && matched.length > 1 &&
    matched[0].time === firstPrice.date && matched.at(-1)!.time === lastPrice.date;
  const wholeBdt =
    currency === "BDT" && (isLocal || (selected?.unit === "troy_oz" && weightUnit === "bhori"));
  const signals = history?.indicators;
  const comparing = mode === "compare";
  const sharedPrices = comparing && history && second.data ? compareSeries(history.points, second.data.points) : [];
  const shownCount = comparing ? sharedPrices.length : history?.points.length ?? 0;
  const compareCrypto = selected?.category === "crypto" || otherAsset?.category === "crypto";
  const hasHistory =
    history &&
    (comparing
      ? sharedPrices.length > 1
      : history.points.length > 0 || history.carry_in);
  const busy = source.isPending || (comparing && second.isPending);
  const error = source.isError || (comparing && second.isError);
  const canCandle = Boolean(history?.points.some((p) => p.open != null && p.high != null && p.low != null));
  const canOverlay = Boolean(history?.points.some((p) => p.sma20 != null));
  const effectiveOverlay = overlay && history?.points.some((p) => p[overlay] != null) ? overlay : null;
  if (!selected) return null;
  const localPrice = local?.price == null ? null : Number(local.price);
  const localChange = local?.change_per_gram == null ? null : Number(local.change_per_gram);
  const previousLocalPrice = localPrice != null && localChange != null ? localPrice - localChange : null;
  const localReturn = previousLocalPrice != null && previousLocalPrice > 0 && Number.isFinite(previousLocalPrice) && Number.isFinite(localChange)
    ? (localChange! / previousLocalPrice) * 100
    : null;
  const marketCards = (
    <div className="gm-assets" data-crypto={data.assets.some((q) => q.category === "crypto")} role="group" aria-label={copy.selectAMarket}>
      {!local && (
        <div className="gm-unavailable-tile">
          <small>
            {copy.heroLocalRate} <MarketArt icon name="local-gold" />
          </small>
          <b>{purityLabel(locale, purity)}</b>
          <span>{copy.heroRateUnavailable}</span>
        </div>
      )}
      {overviewAssets.map((q) => (
        <button
          key={q.slug}
          disabled={!preferencesReady}
          aria-pressed={mode !== "dynamics" && q.slug === selected.slug}
          onClick={() => {
            setMonth("");
            setRange(["3y", "5y", "7y", "10y"].includes(periodChoice)
              ? [presetStart(periodChoice, today, earliest), today] : null);
            setRangeStart(null);
            setRangeEnd(null);
            setRangeError(false);
            if (periodChoice === "custom") { setPeriod("1y"); setPeriodChoice("1y"); }
            if (mode === "dynamics" || q.category === "local") setMode("price");
            setSelection(q.category === "local" ? "local" : q.slug);
          }}
        >
          <small>
            <span className="gm-tile-name">
              {" "}
              {label(q)}{q.slug === "gold" ? (bn ? " · ২৪ ক্যারেট" : " · 24K") : ""}
              {q.unit === "troy_oz" && (
                <span className="gm-tile-unit"> / {unitLabel(locale, q.unit)}</span>
              )}
            </span>
            {q.category === "crypto" && <span className="gm-coin-icon" data-coin={q.symbol} aria-hidden="true">{q.symbol === "BTC" ? "₿" : "Ξ"}</span>}
            {(q.category === "local" || ["gold", "silver", "usd-bdt"].includes(q.slug)) && (
              <MarketArt
                icon
                name={q.category === "local" ? "local-gold" : q.slug === "gold" ? "spot-gold" : q.slug}
              />
            )}
          </small>
          <strong>
            {q.category === "local"
              ? wholeTaka(locale, data.gold_rates.find((r) => r.purity === purity)?.per_bhori)
              : money(locale, q.price ?? q.last_close, q.currency)}
          </strong>
          <span>
            <span className="gm-tile-status">{q.slug === "silver" && q.price != null && q.change_pct != null && Number.isFinite(q.change_pct) && q.change_from_date
              ? percent(locale, q.change_pct) + (q.freshness === "stale" ? copy.delayed : "") +
                (bn ? " · তুলনা " : " · vs ") + dateLabel(locale, q.change_from_date)
              : q.price == null && q.last_close
                ? copy.lastClose + " · " + dateLabel(locale, q.close_date)
                : q.category === "local"
                  ? [
                      localReturn == null ? (bn ? "প্রতি ভরি" : "per bhori") : percent(locale, localReturn) + (bn ? " · আগের সংরক্ষিত দর থেকে" : " · vs previous saved rate"),
                      q.freshness === "stale" ? copy.lastLocalRate : null,
                    ].filter(Boolean).join(" · ")
                  : q.freshness === "awaiting_quote"
                    ? copy.awaitingQuote
                    : q.freshness === "stale"
                      ? copy.lastKnownQuoteDelayed
                      : q.change_pct != null
                        ? percent(locale, q.change_pct) +
                          (q.change_from_date
                            ? (bn ? " · তুলনা " : " · vs ") + dateLabel(locale, q.change_from_date)
                            : "")
                        : q.category === "crypto" && q.price == null
                          ? (bn ? "দাম এখনও পাওয়া যায়নি" : "Price unavailable")
                          : q.symbol}</span>
            <MiniSparkline
              compact
              points={q.sparkline}
              tone={q.change_pct == null ? "neutral" : q.change_pct < 0 ? "negative" : "positive"}
            />
          </span>
        </button>
      ))}
    </div>
  );
  const chartPanel = (
    <section ref={panel} className="gm-panel gm-history" id="market-history">
      {expanded && marketCards}
      <div className="gm-section-head">
        <h2>
          <ChartNoAxesCombined size={20} />
          {copy.marketHistory}
        </h2>
        <div className="gm-buttons gm-chart-modes" role="group" aria-label={copy.chartView}>
          <button aria-pressed={mode === "price"} onClick={() => { if (mode !== "price") { setPeriodChoice(period); setRangeStart(null); setRangeEnd(null); } setMode("price"); }}>
            {copy.priceHistory}
          </button>
          {data.assets.length >= 2 && (
            <button
              aria-pressed={comparing}
              onClick={() => {
                setMonth("");
                setRange(null);
                setMode("compare");
              }}
            >
              {copy.compareMarkets}
            </button>
          )}
          <button
            aria-pressed={mode === "dynamics"}
            onClick={() => {
              setMonth("");
              setRange(null);
              setMode("dynamics");
            }}
          >
            {bn ? "সোনা ও ডলার" : "Gold & Dollar"}
          </button>
        </div>
      </div>
      {mode === "dynamics" ? (
        <div>
          <div className="gm-buttons gm-dynamics-periods">
            {frames.map(([key, en, bnLabel]) => (
              <button key={key} aria-pressed={period === key} onClick={() => setPeriod(key)}>
                {bn ? bnLabel : en}
              </button>
            ))}
          </div>
          <button
            className="gm-launch"
            ref={expandButton}
            onClick={() => (expanded ? closeExpanded() : setExpanded(true))}
          >
            {expanded ? (bn ? "চার্ট বন্ধ করুন" : "Close chart") : bn ? "পূর্ণ পর্দা" : "Fullscreen"}
          </button>
          <GoldDynamics
            locale={locale}
            period={period}
            onScenario={(scenario) => {
              if (expanded) closeExpanded();
              onScenario(scenario);
            }}
          />
        </div>
      ) : (
        <>
          <div className="gm-toolbar">
            <div className="gm-chart-heading">
              <div>
                <h3>
                  {label(selected)}{!comparing && selected.slug === "gold" ? (bn ? " · ২৪ ক্যারেট" : " · 24K") : ""}
                  {comparing && otherAsset ? " / " + label(otherAsset) : ""}
                </h3>
                <p>
                  {comparing
                    ? copy.returnFromTheFirstSharedObservation
                    : isLocal
                      ? "BDT / " + copy.bhoriUnit
                      : currency +
                        " / " +
                        (factor !== 1
                          ? weightUnit === "bhori"
                            ? copy.bhoriUnit
                            : copy.gram
                          : selected.category === "crypto" ? selected.symbol : unitLabel(locale, selected.unit))}
                </p>
              </div>
              {!comparing && selected.unit === "troy_oz" && (
                <select
                  aria-label={copy.unit}
                  value={weightUnit}
                  onChange={(e) => setWeightUnit(e.target.value)}
                >
                  <option value="troy_oz">{unitLabel(locale, "troy_oz")}</option>
                  <option value="gram">{copy.gram}</option>
                  <option value="bhori">{copy.bhoriUnit}</option>
                </select>
              )}
              {comparing && otherAsset ? (
                <label className="gm-inline">
                  {copy.compareWith}
                  <select value={otherAsset.slug} onChange={(e) => setOther(e.target.value)}>
                    {options.map((q) => (
                      <option value={q.slug} key={q.slug}>
                        {label(q)}
                      </option>
                    ))}
                  </select>
                </label>
              ) : null}
              {!isLocal &&
              data.assets.some((q) => q.slug === "usd-bdt") &&
              (selected.currency === "USD" || comparing) ? (
                <select
                  aria-label={copy.chartCurrency}
                  value={bdt ? "BDT" : "native"}
                  onChange={(e) => setBdt(e.target.value === "BDT")}
                >
                  <option value="native">{comparing ? copy.nativeCurrency : selected.currency}</option>
                  <option value="BDT">BDT</option>
                </select>
              ) : null}
            </div>
            <div className="gm-chart-tools">
              {comparing ? <div className="gm-buttons gm-frames" role="group" aria-label={copy.timeframe}>
                {frames.map(([key, en, bn]) => (
                  <button
                    key={key}
                    onClick={() => {
                      setMonth("");
                      setPeriod(key);
                    }}
                    disabled={noticeRanges.has(key)}
                    aria-pressed={!month && key === chartPeriod}
                  >
                    {locale === "bn" ? bn : en}
                  </button>
                ))}
              </div> : <div className="gm-history-filters" data-custom={periodChoice === "custom"}>
                <label>
                  <span>{bn ? "সময়" : "Period"}</span>
                  <select aria-label="Period" value={periodChoice} onChange={(e) => selectPreset(e.target.value)}>
                    {frames.filter(([key]) => key !== "all").map(([key, en, bnLabel]) => (
                      <option key={key} value={key}>{bn ? bnLabel : en}</option>
                    ))}
                    {[3, 5, 7, 10].map((n) => <option key={n} value={`${n}y`}>{bn ? `${numeral(locale, n)} বছর` : `${n} years`}</option>)}
                    <option value="all">{bn ? "শুরু থেকে" : "All time"}</option>
                    <option value="custom">{bn ? "নিজের মতো" : "Custom range"}</option>
                  </select>
                </label>
                <div className="gm-year-field">
                  <span>{bn ? "বছর" : "Year"}</span>
                  <YearPicker locale={locale} years={years} value={range && range[0].endsWith("-01-01") && range[1] === `${range[0].slice(0, 4)}-12-31` ? range[0].slice(0, 4) : ""} onChange={(y) => {
                    const start = `${y}-01-01`, end = `${y}-12-31`;
                    setMonth(""); setPeriod("all"); setPeriodChoice("custom"); setRange([start, end]); setRangeStart(null); setRangeEnd(null); setRangeError(false);
                  }} />
                </div>
                <label className="gm-own-dates"><span>{bn ? "শুরু" : "From"}</span><input ref={startInput} type="date" aria-label="Start date" value={rangeStart ?? ""} onChange={(e) => { setRangeStart(e.target.value); setRangeError(false); }} /></label>
                <label className="gm-own-dates"><span>{bn ? "শেষ" : "To"}</span><input ref={endInput} type="date" aria-label="End date" value={rangeEnd ?? ""} onChange={(e) => { setRangeEnd(e.target.value); setRangeError(false); }} /></label>
                <button className="gm-own-dates" type="button" onClick={() => {
                  const enteredStart = startInput.current?.value || "", enteredEnd = endInput.current?.value || "";
                  const start = enteredStart || earliest, end = enteredEnd || latest;
                  if ((!enteredStart && !enteredEnd) || !start || !end || start > end || start > today || end < earliest) { setRangeError(true); return; }
                  setMonth(""); setPeriod("all"); setPeriodChoice("custom"); setRange([start, end]); setRangeStart(start); setRangeEnd(end); setRangeError(false);
                }}>{bn ? "দেখুন" : "Apply"}</button>
                {rangeError && <small role="alert">{bn ? "উপলব্ধ সময়ের মধ্যে সঠিক তারিখ দিন।" : "Choose a valid range within the available history."}</small>}
              </div>}
              <button
                className="gm-launch"
                ref={expandButton}
                onClick={() => (expanded ? closeExpanded() : setExpanded(true))}
              >
                {expanded ? <Minimize2 aria-hidden="true" size={16} /> : <Maximize2 aria-hidden="true" size={16} />}
                <span>{expanded ? (bn ? "চার্ট বন্ধ করুন" : "Close chart") : bn ? "পূর্ণ পর্দা" : "Fullscreen"}</span>
              </button>
              {!comparing && !isLocal && !busy && (canCandle || canOverlay) && (
                <div className="gm-chart-options" ref={optionsRef} onBlur={(event) => {
                  if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setOptionsOpen(false);
                }}>
                  <button ref={optionsButton} type="button" className="gm-options-toggle" aria-expanded={optionsOpen} aria-controls="gm-chart-settings" title={bn ? "চার্টের সেটিংস" : "Chart options"} onClick={() => {
                    setOptionsAlign((optionsRef.current?.getBoundingClientRect().left ?? 0) < 240 ? "start" : "end");
                    setOptionsOpen(!optionsOpen);
                  }}>
                    <Settings2 aria-hidden="true" size={16} />
                    <span>{bn ? "চার্টের সেটিংস" : "Chart options"}</span>
                  </button>
                  {optionsOpen && <div id="gm-chart-settings" className="gm-chart-options-menu" data-align={optionsAlign}>
                  <strong>{bn ? "চার্টের সেটিংস" : "Chart options"}</strong>
                  <div className="gm-buttons">
                    {canCandle && (
                      <button aria-pressed={candles} onClick={() => setCandles(!candles)}>
                        {copy.candles}
                      </button>
                    )}
                    {canOverlay &&
                      (["sma20", "sma50", "sma200"] as const)
                        .filter((key) => history?.points.some((p) => p[key] != null))
                        .map((key) => (
                          <button
                            key={key}
                            title={
                              bn
                                ? numeral(locale, Number(key.slice(3)), 0) + "টি ধারাবাহিক দরের গড়"
                                : "Average of " + key.slice(3) + " consecutive daily prices"
                            }
                            aria-pressed={effectiveOverlay === key}
                            onClick={() => setOverlay(effectiveOverlay === key ? null : key)}
                          >
                            {"MA" + key.slice(3)}
                          </button>
                        ))}
                  </div>
                  {canOverlay && <small>{bn ? "MA দেখায় সাম্প্রতিক দামের গড়।" : "MA shows the average of recent prices."}</small>}
                  </div>}
                </div>
              )}
            </div>
          </div>
          {comparing && otherAsset && (
            <div className="gm-legend">
              <span data-asset={selected.slug}>{label(selected)}</span>
              <span data-asset={otherAsset.slug}>{label(otherAsset)}</span>
              {compareCrypto && sharedPrices.length > 1 && history && second.data &&
                new Set(history.points.map(p => p.quality)).size === 1 &&
                new Set(second.data.points.map(p => p.quality)).size === 1 && <small>
                {bn ? "একই তারিখগুলোর দরে সর্বোচ্চ পতন" : "Largest decline on shared dates"} · {label(selected)} {percent(locale, observedDrawdown(sharedPrices.map(p => ({ value: 100 + p.first }))))}
                {" · "}{label(otherAsset)} {percent(locale, observedDrawdown(sharedPrices.map(p => ({ value: 100 + p.second }))))}
              </small>}
            </div>
          )}
          {!comparing && !busy && !error && periodChange != null && firstPrice && lastPrice && (
            <div className="gm-period-insight" data-direction={periodChange > 0 ? "up" : periodChange < 0 ? "down" : "flat"}>
              <div className="gm-period-insight-main">
                <span className="gm-period-insight-icon" aria-hidden="true">{periodChange > 0 ? "↗" : periodChange < 0 ? "↘" : "→"}</span>
                <div>
                  <strong>{label(selected)} {bn
                    ? (periodChange > 0 ? "বেড়েছে" : periodChange < 0 ? "কমেছে" : "অপরিবর্তিত")
                    : (periodChange > 0 ? "rose" : periodChange < 0 ? "fell" : "was unchanged")}{periodChange !== 0 && <> <b>{percent(locale, Math.abs(periodChange)).replace(/^\+/, "")}</b></>}</strong>
                  <small>{dateLabel(locale, firstPrice.date)} – {dateLabel(locale, lastPrice.date)} · {currency}</small>
                </div>
              </div>
              {sameDates && <div className="gm-period-currency">
                <span>USD <b>{percent(locale, matched.at(-1)!.first)}</b></span>
                <span>BDT <b>{percent(locale, matched.at(-1)!.second)}</b></span>
                <small>{bn ? "ডলার রেট বদলালে টাকার রিটার্নও বদলায়।" : "Changes in USD/BDT affect the taka return."}</small>
              </div>}
            </div>
          )}
          {!comparing && !busy && !error && periodChange == null && mixedCryptoPrices && firstPrice && lastPrice && (
            <div className="gm-period-insight" data-direction="flat">
              <div className="gm-period-insight-main">
                <span className="gm-period-insight-icon" aria-hidden="true">≈</span>
                <div>
                  <strong>{comparableChange == null
                    ? (bn ? "এই সময়ের রিটার্ন এখনো পাওয়া যাচ্ছে না" : "Return unavailable for this period")
                    : <>{bn ? "তুলনাযোগ্য দরে পরিবর্তন" : "Change across comparable prices"} · {percent(locale, comparableChange)}</>}</strong>
                  <small>{comparableChange != null && comparableStart && <>{dateLabel(locale, comparableStart.date)} – {dateLabel(locale, lastPrice.date)} · </>}
                    {bn ? "পুরো সময়ে দৈনিক গড় ও শেষ দর দুটোই আছে।" : "The full range includes daily averages and closing prices."}</small>
                </div>
              </div>
            </div>
          )}
          <div className="gm-chart-body">
            <div className="gm-chart-main">
              {!comparing && history?.points.length === 1 && !history.carry_in && !(candles && canCandle) ? (
                <div className="gm-chart-state">
                  <strong>
                    {wholeBdt
                      ? wholeTaka(locale, history.points[0].value)
                      : money(locale, history.points[0].value, currency)}
                  </strong>
                  <span>
                    {dateLabel(locale, history.points[0].time)} ·{" "}
                    {isLocal ? copy.oneLocalRate : copy.oneCompletedObservation}
                    {selected.category === "crypto" && history.points[0].fx_date && " · USD/BDT " + dateLabel(locale, history.points[0].fx_date)}
                  </span>
                </div>
              ) : hasHistory && history ? (
                <PriceChart
                  key={[seriesKey, weightUnit, otherAsset?.slug].join("/")}
                  wholeBdt={Boolean(wholeBdt)}
                  history={history}
                  compare={comparing ? second.data : undefined}
                  locale={locale}
                  candles={candles && canCandle}
                  overlay={effectiveOverlay}
                  asOf={isLocal ? ((month || range) ? (history.points.at(-1)?.time ?? "") : data.generated_at) : ""}
                  localCheckedAt={month || range ? null : selected.checked_at}
                  label={label(selected)}
                  otherLabel={otherAsset ? label(otherAsset) : ""}
                />
              ) : (
                <div className="gm-chart-state" role="status">
                  <ChartNoAxesCombined size={28} />
                  <strong>
                    {error
                      ? copy.historyIsUnavailable
                      : busy
                        ? copy.loadingHistory
                        : comparing
                          ? copy.twoSharedDatesAreNeededToCompareTheseMarkets
                          : isLocal
                            ? (bn ? "এই সময়ে কোনো দাম পাওয়া যায়নি।" : "No prices are available for these dates.")
                            : copy.noCompletedObservationsInThisPeriod}
                  </strong>
                  {!busy && !error && !comparing && !isLocal && selected.price && selected.currency === currency && (
                    <span>
                      {copy.latestQuote} · {money(locale, Number(selected.price) * factor, selected.currency)} ·{" "}
                      {dateLabel(locale, selected.as_of)}
                    </span>
                  )}
                  {error ? (
                    <button
                      onClick={() => {
                        void source.refetch();
                        if (comparing) void second.refetch();
                      }}
                    >
                      {copy.retry}
                    </button>
                  ) : !busy &&
                    !comparing &&
                    !isLocal &&
                    selected.slug !== "usd-bdt" &&
                    data.assets.some((q) => q.slug === "usd-bdt" && q.price) ? (
                    <button onClick={() => setSelection("usd-bdt")}>{copy.viewUSDBDTHistory}</button>
                  ) : null}
                </div>
              )}

              <p className="gm-chart-footnote">
                {isLocal ? (
                  month || range
                    ? (bn ? "বাংলাদেশের সোনার পুরোনো দর" : "Historical Bangladesh gold prices")
                    : localRateStatus(locale, selected)
                ) : (
                  <><a href={selected.source_url} target="_blank" rel="noreferrer">{selected.provider}</a> · {dateLabel(locale, selected.as_of)}</>
                )}
                {!isLocal && (selected.freshness === "closed"
                  ? " · " + copy.marketClosed
                  : selected.freshness === "stale"
                    ? copy.delayed
                    : selected.freshness === "awaiting_quote"
                      ? " · " + copy.awaitingQuote
                      : "")}
                {history && (
                  <>
                    {" "}
                    ·{" "}
                    {numeral(locale, shownCount)}{" "}
                    {isLocal
                      ? (bn ? "দর" : history.points.length === 1 ? "price" : "prices")
                      : bn ? "দিনের দর" : shownCount === 1 ? "trading day" : "trading days"}
                  </>
                )}
                {selected.category === "crypto" && currency === "BDT" && !!history?.fx_missing && (
                  <> · {bn ? "ডলার রেট না থাকায় কিছু দিনের দাম দেখানো যায়নি।" : "Some dates lack a recent USD/BDT reference."}</>
                )}
                {(history?.points.some((p) => p.quality === "daily_average") ||
                  (comparing && second.data?.points.some((p) => p.quality === "daily_average"))) && (
                  <> · {bn ? "চার্টে দৈনিক গড় ও শেষ দর থাকতে পারে।" : "Chart may include daily averages and closing prices."}</>
                )}
                {range && history && history.points.length > 0 && (
                  <> · {bn ? "পাওয়া দর" : "Available prices"}: {dateLabel(locale, history.points[0].time)} – {dateLabel(locale, history.points.at(-1)?.time)}</>
                )}
                {isLocal && year.data?.points[0] && (
                  <>
                    {" "}
                    · {bn ? "শুরু" : "Since"} {dateLabel(locale, year.data.points[0].time)}
                  </>
                )}

              </p>
            </div>
            {!comparing && !isLocal && history && signals?.as_of && (
              <MarketLens
                allPrices={year.data?.points}
                wholeBdt={Boolean(wholeBdt)}
                history={history}
                locale={locale}
                candles={candles && canCandle}
              />
            )}
          </div>
        </>
      )}
    </section>
  );
  return (
    <>
      {!expanded && <div className="gm-zone gm-zone-overview">{marketCards}</div>}
      <div className="gm-zone gm-zone-history">
        {expanded ? (
          <dialog
            className="gm-expanded-chart"
            aria-label={copy.marketHistory}
            ref={modal}
            onCancel={(e) => {
              e.preventDefault();
              closeExpanded();
            }}
          >
            {chartPanel}
          </dialog>
        ) : (
          chartPanel
        )}
          <MarketCalendar
            continuous={selected?.category === "crypto"}
            label={label(selected)}
            loadError={year.isError}
            loading={year.isPending}
            retry={() => void year.refetch()}
            key={selected?.category === "crypto" ? selected.slug : "markets"}
            localSlug={selected?.category === "crypto" ? undefined : local?.slug}
            local={isLocal}
            locale={locale}
            points={year.data?.points ?? []}
            selected={month}
            onMonth={(m) => {
              setSelection(isLocal ? "local" : selected.slug);
              setMonth(m);
              setRange(null);
              setPeriodChoice("custom");
              setRangeStart(null);
              setRangeEnd(null);
              setMode("price");
              panel.current?.scrollIntoView({
                block: "start",
                behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches
                  ? "instant"
                  : "smooth",
              });
            }}
          />
      </div>
    </>
  );
}
