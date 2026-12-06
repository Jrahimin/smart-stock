"use client";
import { globalMarketsLanguage } from "./global-markets-language";

import dynamic from "next/dynamic";
import type { ReactNode } from "react";
import { useRef, useState, useMemo, useEffect } from "react";
import { ChartNoAxesCombined, Maximize2, Minimize2, Settings2 } from "lucide-react";
import type { AppLocale } from "@/lib/locale/app-locale";
import { MiniSparkline } from "@/components/charts/mini-sparkline";
import { MarketCalendar } from "./market-calendar";
import { GoldDynamics, type HistoricalScenario } from "./gold-dynamics";
import { LocalComparison } from "./gold-lab";
import { MarketArt } from "./market-art";
import { displayHistory } from "./chart-series";
import { comparableQuote, completedMove } from "./market-editorial";
import { RecentNotices } from "./recent-notices";
import { MarketLens } from "./market-lens";
import { useMarketHistory } from "./queries";
import {
  TROY_OUNCE_GRAMS,
  assetLabel,
  compareSeries,
  dateLabel,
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

export function HistoryPanel({
  data,
  locale,
  purity,
  hero,
  initialMarket,
  onScenario,
}: {
  data: Overview;
  locale: AppLocale;
  purity: string;
  hero: ReactNode;
  initialMarket?: string;
  onScenario: (scenario: HistoricalScenario) => void;
}) {
  const copy = globalMarketsLanguage[locale];
  const [selection, setSelection] = useState<string | null>(initialMarket ?? null);
  const [period, setPeriod] = useState<Period>("1m");
  const [bdt, setBdt] = useState(false);
  const [mode, setMode] = useState<"price" | "compare" | "dynamics">("price");
  const [candles, setCandles] = useState(false);
  const [overlay, setOverlay] = useState<"sma20" | "sma50" | "sma200" | null>(null);
  const [other, setOther] = useState("silver");
  const local = data.gold_rates.find((r) => r.purity === purity)?.official;
  const overviewAssets = [...(local?.price ? [local] : []), ...data.assets];
  const available = mode === "price" ? overviewAssets : data.assets;
  const preferred = available.find((q) => q.sparkline.length > 1);
  const selected =
    available.find((q) => q.slug === (selection === "local" ? local?.slug : selection)) ??
    preferred ??
    available[0] ??
    overviewAssets[0];
  const label = (q: Quote) =>
    q.category === "local"
      ? (locale === "bn" ? "বাজুস · " : "BAJUS · ") + purityLabel(locale, purity)
      : assetLabel(locale, q.slug);
  const currency: Currency = selected?.currency === "BDT" || bdt ? "BDT" : "USD";
  const isLocal = selected?.category === "local";
  const options = data.assets.filter((q) => q.slug !== selected?.slug);
  const otherAsset = options.find((q) => q.slug === other) ?? options[0];
  const year = useMarketHistory(selected?.slug ?? null, "all", currency);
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
  const chartPeriod = noticeRanges.get(period) ?? period;
  const [optionsOpen, setOptionsOpen] = useState(false);
  const first = useMarketHistory(
    mode === "dynamics" ? null : (selected?.slug ?? null),
    chartPeriod,
    currency,
  );
  const second = useMarketHistory(
    mode === "compare" ? (otherAsset?.slug ?? null) : null,
    period,
    otherAsset?.currency === "BDT" || bdt ? "BDT" : "USD",
  );
  const native = useMarketHistory(
    mode === "price" && bdt && selected?.currency === "USD" ? selected.slug : null,
    period,
    "USD",
  );
  const matched =
    native.data && first.data && mode === "price" && bdt && selected?.currency === "USD"
      ? compareSeries(native.data.points, first.data.points)
      : [];
  const [month, setMonth] = useState("");
  const [weightUnit, setWeightUnit] = useState("troy_oz");
  const [preferencesReady, setPreferencesReady] = useState(false);
  useEffect(() => {
    try {
      const saved = JSON.parse(sessionStorage.getItem("wealth-global-markets-chart") ?? "{}");
      if (!initialMarket && typeof saved.asset === "string") setSelection(saved.asset);
      if (frames.some(([key]) => key === saved.period)) setPeriod(saved.period);
      if (["troy_oz", "bhori", "gram"].includes(saved.unit)) setWeightUnit(saved.unit);
      if (saved.bdt === true) setBdt(true);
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
        JSON.stringify({ asset: selection, period, unit: weightUnit, bdt }),
      );
    } catch {
      /* Public chart preferences are optional. */
    }
  }, [preferencesReady, selection, period, weightUnit, bdt]);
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
  const silver = data.assets.find((q) => q.slug === "silver");
  const silverHistory = useMarketHistory(
    silver && !comparableQuote(silver, data.generated_at) ? "silver" : null,
    "all",
    "BDT",
  );
  const silverMove = completedMove(silverHistory.data?.points ?? [], data.generated_at);
  const seriesKey = [selected?.slug, period, month, mode, currency].join("/");
  const [measurement, setMeasurement] = useState<{
    key: string;
    range: [string, string] | null;
  } | null>(null);
  const source = month && mode === "price" ? year : first;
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
    () => displayHistory(source.data, month, factor),
    [source.data, month, factor],
  );
  const wholeBdt =
    currency === "BDT" && (isLocal || (selected?.unit === "troy_oz" && weightUnit === "bhori"));
  const signals = history?.indicators;
  const comparing = mode === "compare";
  const hasHistory =
    history &&
    (comparing
      ? second.data && compareSeries(history.points, second.data.points).length > 1
      : history.points.length > 0 || history.carry_in);
  const busy = source.isPending || (comparing && second.isPending);
  const error = source.isError || (comparing && second.isError);
  const canCandle = Boolean(history?.points.some((p) => p.open !== null));
  const canOverlay = Boolean(history?.points.some((p) => p.sma20 !== null));
  if (!selected) return hero;
  const localChange = local?.change_per_gram == null ? null : Number(local.change_per_gram) * Number(data.bhori_grams);
  const noticeDate = local?.as_of && new Intl.DateTimeFormat(bn ? "bn-BD" : "en-GB", {
    day: "numeric", month: "short", timeZone: "Asia/Dhaka",
  }).format(new Date(local.as_of));
  const changeLabel = localChange == null || !noticeDate ? copy.heroLastNotice
    : [localChange > 0 ? "▲" : localChange < 0 ? "▼" : "", wholeTaka(locale, Math.abs(localChange)), "·", noticeDate].filter(Boolean).join(" ");
  const marketCards = (
    <div className="gm-assets" role="group" aria-label={copy.selectAMarket}>
      {!local?.price && (
        <div className="gm-unavailable-tile">
          <small>
            {bn ? "বাজুস" : "BAJUS"} <MarketArt icon name="local-gold" />
          </small>
          <b>{purityLabel(locale, purity)}</b>
          <a href="https://www.bajus.org/gold-price">
            {bn ? "যাচাই করা দর নেই ↗" : "Verified rate unavailable ↗"}
          </a>
        </div>
      )}
      {overviewAssets.map((q) => (
        <button
          key={q.slug}
          aria-pressed={mode !== "dynamics" && q.slug === selected.slug}
          onClick={() => {
            setMonth("");
            if (mode === "dynamics" || q.category === "local") setMode("price");
            setSelection(q.category === "local" ? "local" : q.slug);
          }}
        >
          <small>
            <span className="gm-tile-name">
              {" "}
              {label(q)}
              {q.unit === "troy_oz" && (
                <span className="gm-tile-unit"> / {unitLabel(locale, q.unit)}</span>
              )}
            </span>
            {(q.category === "local" || ["gold", "silver", "usd-bdt"].includes(q.slug)) && (
              <MarketArt
                icon
                name={q.category === "local" ? "local-gold" : q.slug === "gold" ? "spot-gold" : q.slug}
              />
            )}
          </small>
          <strong>
            {q.category === "local" ? changeLabel : money(locale, q.price ?? q.last_close, q.currency)}
          </strong>
          <span>
            <span className="gm-tile-status" title={q.slug === "silver" && silverMove ? dateLabel(locale, silverMove.date) : undefined}>{q.slug === "silver" && !comparableQuote(q, data.generated_at) && silverMove
              ? (bn ? "টাকায় " : "In taka ") +
                percent(locale, silverMove.change) +
                (q.freshness === "stale" ? copy.delayed : " · " + dateLabel(locale, silverMove.date))
              : q.price == null && q.last_close
                ? copy.lastClose + " · " + dateLabel(locale, q.close_date)
                : q.category === "local"
                  ? (bn ? "প্রতি ভরি" : "per bhori") + (q.freshness === "stale" ? copy.delayed : "")
                  : q.freshness === "awaiting_quote"
                    ? copy.awaitingQuote
                    : q.freshness === "stale"
                      ? copy.lastKnownQuoteDelayed
                      : q.change_pct != null
                        ? percent(locale, q.change_pct) +
                          (q.change_from_date
                            ? (bn ? " · তুলনা " : " · vs ") + dateLabel(locale, q.change_from_date)
                            : "")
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
          <button aria-pressed={mode === "price"} onClick={() => setMode("price")}>
            {copy.priceHistory}
          </button>
          {data.assets.length >= 2 && (
            <button
              aria-pressed={comparing}
              onClick={() => {
                setMonth("");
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
                  {label(selected)}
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
                          : unitLabel(locale, selected.unit))}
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
              <div className="gm-buttons gm-frames" role="group" aria-label={copy.timeframe}>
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
              </div>
              <button
                className="gm-launch"
                ref={expandButton}
                onClick={() => (expanded ? closeExpanded() : setExpanded(true))}
              >
                {expanded ? <Minimize2 aria-hidden="true" size={16} /> : <Maximize2 aria-hidden="true" size={16} />}
                <span>{expanded ? (bn ? "চার্ট বন্ধ করুন" : "Close chart") : bn ? "পূর্ণ পর্দা" : "Fullscreen"}</span>
              </button>
              {!comparing && !isLocal && (busy || canCandle || canOverlay) && (
                <>
                  <button type="button" className="gm-options-toggle" aria-expanded={optionsOpen} aria-controls="gm-chart-settings" onClick={() => setOptionsOpen(!optionsOpen)}>
                    <Settings2 aria-hidden="true" size={16} />
                    <span>{bn ? "চার্টের সেটিংস" : "Chart options"}</span>
                  </button>
                  <div id="gm-chart-settings" hidden={!optionsOpen}>
                  {busy && <small role="status">{copy.loadingHistory}</small>}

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
                            aria-pressed={overlay === key}
                            onClick={() => setOverlay(overlay === key ? null : key)}
                          >
                            {"MA" + key.slice(3)}
                          </button>
                        ))}
                  </div>
                  </div>
                </>
              )}
            </div>
          </div>
          {comparing && otherAsset && (
            <div className="gm-legend">
              <span>{label(selected)}</span>
              <span>{label(otherAsset)}</span>
            </div>
          )}
          {!month && matched.length > 1 && (
            <p className="gm-note">
              {copy.sharedCurrencyReturn} · USD {percent(locale, matched.at(-1)!.first)} · BDT{" "}
              {percent(locale, matched.at(-1)!.second)} · {dateLabel(locale, matched[0].time)} –{" "}
              {dateLabel(locale, matched.at(-1)!.time)}
            </p>
          )}
          <div className="gm-chart-body">
            <div className="gm-chart-main">
              {!comparing && history?.points.length === 1 && !history.carry_in ? (
                <div className="gm-chart-state">
                  <strong>
                    {wholeBdt
                      ? wholeTaka(locale, history.points[0].value)
                      : money(locale, history.points[0].value, currency)}
                  </strong>
                  <span>
                    {dateLabel(locale, history.points[0].time)} ·{" "}
                    {isLocal ? copy.oneRecordedNotice : copy.oneCompletedObservation}
                  </span>
                </div>
              ) : hasHistory && history ? (
                <PriceChart
                  key={[seriesKey, weightUnit, otherAsset?.slug].join("/")}
                  onMeasure={
                    !comparing && history.points.length > 1
                      ? (range) => setMeasurement({ key: seriesKey, range })
                      : undefined
                  }
                  wholeBdt={Boolean(wholeBdt)}
                  zoomRange={measurement?.key === seriesKey ? measurement.range : null}
                  history={history}
                  compare={comparing ? second.data : undefined}
                  locale={locale}
                  candles={candles && canCandle}
                  overlay={canOverlay ? overlay : null}
                  asOf={isLocal ? (month ? (history.points.at(-1)?.time ?? "") : data.generated_at) : ""}
                  verifiedAt={month ? null : selected.verified_at}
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
                          : copy.noCompletedObservationsInThisPeriod}
                  </strong>
                  {!busy && !error && !comparing && !isLocal && selected.price && (
                    <span>
                      {copy.latestQuote} · {money(locale, selected.price, selected.currency)} ·{" "}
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
                    selected.slug !== "usd-bdt" &&
                    data.assets.some((q) => q.slug === "usd-bdt" && q.price) ? (
                    <button onClick={() => setSelection("usd-bdt")}>{copy.viewUSDBDTHistory}</button>
                  ) : null}
                </div>
              )}

              {isLocal && history && history.points.length > 1 && (
                <p className="gm-note">{copy.noticeCoverage}</p>
              )}
              {isLocal && !comparing && (
                <RecentNotices locale={locale} bhoriGrams={Number(data.bhori_grams)} />
              )}
              <p className="gm-chart-footnote">
                {isLocal && (bn ? "সর্বশেষ বিজ্ঞপ্তি · " : "Latest notice · ")}
                <a href={selected.source_url} target="_blank" rel="noreferrer">{isLocal && bn ? "বাজুস" : selected.provider}</a> · {dateLabel(locale, selected.as_of)}
                {selected.freshness === "closed"
                  ? " · " + copy.marketClosed
                  : selected.freshness === "stale"
                    ? copy.delayed
                    : selected.freshness === "awaiting_quote"
                      ? " · " + copy.awaitingQuote
                      : ""}
                {history && (
                  <>
                    {" "}
                    ·{" "}
                    {numeral(
                      locale,
                      comparing && second.data
                        ? compareSeries(history.points, second.data.points).length
                        : history.points.length,
                    )}{" "}
                    {isLocal ? copy.rateNotices : bn ? "দিনের দর" : "trading days"}
                  </>
                )}
                {isLocal && year.data?.points[0] && (
                  <>
                    {" "}
                    · {bn ? "প্রথম বিজ্ঞপ্তি" : "Since"} {dateLabel(locale, year.data.points[0].time)}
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
      <div className="gm-zone gm-zone-overview">{hero}{!expanded && marketCards}</div>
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
        <div className="gm-pair">
          <LocalComparison data={data} purity={purity} locale={locale} />
          <MarketCalendar
            label={label(selected)}
            loadError={year.isError}
            loading={year.isPending}
            retry={() => void year.refetch()}
            noticeSlug={local?.slug}
            local={isLocal}
            locale={locale}
            points={year.data?.points ?? []}
            selected={month}
            onMonth={(m) => {
              setSelection(isLocal ? "local" : selected.slug);
              setMonth(m);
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
      </div>
    </>
  );
}
