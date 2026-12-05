import { useId, useMemo, useState } from "react";
import Link from "next/link";
import type { AppLocale } from "@/lib/locale/app-locale";
import { compareSeries, dateLabel, numeral, percent, type Period } from "./market-data";
import { useQuery } from "@tanstack/react-query";
import { backendApiGetFresh } from "@/lib/api/backend-api-client";
import { pairedReturnCorrelation, scenarioValue } from "./discovery-math";
import { MarketArt } from "./market-art";
import { useMarketHistory } from "./queries";

export type HistoricalScenario = { gold: number; fx: number; from: string; to: string };

export function GoldDynamics({
  locale,
  period,
  onScenario,
}: {
  locale: AppLocale;
  period: Period;
  onScenario: (scenario: HistoricalScenario) => void;
}) {
  const bn = locale === "bn";
  const gold = useMarketHistory("gold", period, "USD");
  const fx = useMarketHistory("usd-bdt", period, "BDT");
  const [globalView, setGlobalView] = useState(false);
  const [showLocalValue, setShowLocalValue] = useState(false);
  const broad = useQuery({
    queryKey: ["global-markets", "comparison", "broad-dollar"],
    queryFn: ({ signal }) =>
      backendApiGetFresh<{ date: string; value: number }[]>(
        "/global-markets/comparison/broad-dollar",
        undefined,
        { signal },
      ),
    enabled: globalView,
    staleTime: 3600000,
  });
  const benchmark = globalView ? broad.data : fx.data?.points;
  const points = useMemo(
    () =>
      compareSeries(gold.data?.points ?? [], benchmark ?? []).map((p) => ({
        ...p,
        index: globalView
          ? [100 + p.first, 100 + p.second]
          : [100 + p.first, 100 + p.second, scenarioValue(100, p.first, p.second)],
        day: Date.parse(p.time),
      })),
    [gold.data, benchmark, globalView],
  );
  const [cursor, setCursor] = useState<number | null>(null);
  const id = useId();
  const start = points[0],
    end = points.at(-1);
  const labels = [
    bn ? "সোনা · USD" : "Gold · USD",
    globalView ? (bn ? "ডলার সূচক" : "Broad dollar index") : "USD/BDT",
    bn ? "সোনা · BDT" : "Gold · BDT",
  ];
  const colors = ["var(--gm-gold-series)", "var(--wealth-accent-muted)", "var(--primary)"];
  const visible = !globalView && showLocalValue ? [0, 1, 2] : [0, 1];
  const plotOrder = visible.length === 3 ? [2, 0, 1] : visible;
  const selectedIndex = Math.min(cursor ?? points.length - 1, points.length - 1);
  const active = points[selectedIndex];
  const values = points.flatMap((p) => visible.map((i) => p.index[i]));
  const low = Math.floor(Math.min(...values)),
    high = Math.max(low + 1, Math.ceil(Math.max(...values)));
  const x = (day: number) => 43 + ((day - start.day) / (end!.day - start.day)) * 645;
  const y = (v: number) => 146 - ((v - low) / (high - low)) * 132;
  const regimes = {
    flat: ["One or both prices held steady", "এক বা দুই দরই স্থির ছিল"],
    gain: ["Both moves amplified the gain", "দুই দরই বেড়েছে"],
    offset: [
      "A stronger taka offset gold gains",
      "টাকা শক্তিশালী হওয়ায় সোনার মূল্যবৃদ্ধির প্রভাব কমেছে",
    ],
    cushion: ["A weaker taka cushioned the fall in gold", "টাকার মান কমায় সোনার দরপতনের প্রভাব কমেছে"],
    decline: ["Both moves weighed on taka value", "দুই দরই কমেছে"],
  };
  const direction =
    !active || !active.first || !active.second
      ? "flat"
      : active.first > 0
        ? active.second > 0
          ? "gain"
          : "offset"
        : active.second > 0
          ? "cushion"
          : "decline";
  const contributions = active
    ? [active.first, active.second, (active.first * active.second) / 100]
    : [];
  const scale = Math.max(1, ...contributions.map(Math.abs));
  const regime = regimes[direction][bn ? 1 : 0];
  return (
    <div className="gm-dynamics">
      <header>
        <div>
          <h3>{bn ? "সোনা আর ডলার কোন দিকে গেল?" : "How did gold and the dollar move?"}</h3>
          <p className="gm-note">
            {bn
              ? "তুলনার সুবিধায় একই তারিখে দুই দরের সূচক ১০০ থেকে শুরু।"
              : "Both lines start at 100 so their moves can be compared on one scale."}
          </p>
        </div>
        <MarketArt name="gold-dollar-dynamics" />
      </header>
      <div className="gm-buttons">
        <button
          aria-pressed={!globalView}
          onClick={() => {
            setGlobalView(false);
            setCursor(null);
          }}
        >
          {bn ? "বাংলাদেশে প্রভাব" : "Bangladesh impact"}
        </button>
        <button
          aria-pressed={globalView}
          onClick={() => {
            setGlobalView(true);
            setCursor(null);
          }}
        >
          {bn ? "বৈশ্বিক ডলার সূচক" : "Broad US dollar index"}
        </button>
      </div>
      {gold.isError || (globalView ? broad.isError : fx.isError) ? (
        <button
          onClick={() => {
            void gold.refetch();
            if (globalView) void broad.refetch();
            else void fx.refetch();
          }}
        >
          {bn ? "আবার চেষ্টা করুন" : "Retry history"}
        </button>
      ) : gold.isPending || (globalView ? broad.isPending : fx.isPending) ? (
        <p role="status">{bn ? "দর আসছে…" : "Loading observations…"}</p>
      ) : !end || !active ? (
        <p>
          {bn ? "এই সময়ে একই দিনের পর্যাপ্ত দর নেই।" : "Too few shared observations for this period."}
        </p>
      ) : (
        <>
          <div className="gm-dynamics-figure">
            <div className="gm-dynamics-legend">
              <div className="gm-series-cards">
                {visible.map((i) => (
                  <div className="gm-series-card" key={i}>
                    <span
                      className={
                        [
                          "gm-line-key",
                          "gm-line-key gm-line-key-dashed",
                          "gm-line-key gm-line-key-dotted",
                        ][i]
                      }
                      style={{ color: colors[i] }}
                    />
                    <span>{labels[i]}</span>
                    <strong>{percent(locale, active.index[i] - 100)}</strong>
                  </div>
                ))}
              </div>
              {!globalView && (
                <label className="gm-series-toggle">
                  <input
                    type="checkbox"
                    checked={showLocalValue}
                    onChange={(e) => setShowLocalValue(e.target.checked)}
                  />
                  {bn ? "টাকায় সোনার রেখা দেখান" : "Show gold in taka"}
                </label>
              )}
            </div>
            <svg role="img" aria-labelledby={id} viewBox="0 0 700 160" className="gm-index-plot">
              <title id={id}>
                {visible.map((i) => labels[i]).join(" / ")} · {dateLabel(locale, start.time)} –{" "}
                {dateLabel(locale, end.time)}
              </title>
              {Array.from(new Set([low, 100, high]))
                .filter((v) => v === 100 || Math.abs(y(v) - y(100)) >= 18)
                .map((v) => (
                  <g key={v}>
                    <line
                      x1="43"
                      x2="688"
                      y1={y(v)}
                      y2={y(v)}
                      stroke="var(--border)"
                      strokeDasharray={v === 100 ? "3 3" : undefined}
                    />
                    <text x="1" y={y(v) + 4} fill="var(--muted)" fontSize="12">
                      {numeral(locale, v, 1)}
                    </text>
                  </g>
                ))}
              {plotOrder.map((i) => (
                <polyline
                  key={i}
                  points={points.map((p) => x(p.day) + "," + y(p.index[i])).join(" ")}
                  fill="none"
                  stroke={colors[i]}
                  strokeWidth={i === 2 ? 1.5 : 2.5}
                  vectorEffect="non-scaling-stroke"
                  strokeDasharray={i === 1 ? "7 4" : i === 2 ? "2 3" : undefined}
                />
              ))}
              <line
                x1={x(active.day)}
                x2={x(active.day)}
                y1="10"
                y2="150"
                stroke="var(--muted)"
                strokeDasharray="2 3"
              />
              {visible.map((i) => (
                <circle
                  key={i}
                  cx={x(active.day)}
                  cy={y(active.index[i])}
                  r="3.3"
                  fill={colors[i]}
                  stroke="var(--panel)"
                />
              ))}
            </svg>
            <label className="gm-index-scrub">
              {dateLabel(locale, active.time)}
              <input
                type="range"
                min="0"
                max={points.length - 1}
                value={selectedIndex}
                aria-label={bn ? "তারিখ দেখুন" : "Explore observation date"}
                aria-valuetext={dateLabel(locale, active.time)}
                onChange={(e) => setCursor(Number(e.target.value))}
              />
            </label>
            <p className="gm-note">
              {dateLabel(locale, start.time)} – {dateLabel(locale, end.time)} ·{" "}
              {numeral(locale, points.length)} {bn ? "দিনের মিলিত দর" : "matched daily observations"}
            </p>
          </div>
          <div className="gm-dynamics-summary">
            {globalView ? (
              <>
                <h4>
                  {bn ? "দৈনিক রিটার্নের সম্পর্ক" : "Daily return correlation"} ·{" "}
                  {dateLabel(locale, active.time)}
                </h4>
                <div className="gm-dynamics-readout">
                  {[30, 90].map((n) => (
                    <span key={n}>
                      {numeral(locale, n)} {bn ? "জোড়া রিটার্ন" : "paired returns"}{" "}
                      <b>{numeral(locale, pairedReturnCorrelation(points, selectedIndex, n))}</b>
                    </span>
                  ))}
                </div>
                <p className="gm-note">
                  {bn
                    ? "পর্যাপ্ত জোড়া রিটার্ন ও ওঠানামা থাকলেই সম্পর্ক দেখানো হয়। এই সম্পর্ক বদলায়, ভবিষ্যৎ দর বলে না।"
                    : "Requires enough paired, varying returns. Correlation changes over time and does not predict prices."}
                </p>
                <small className="gm-note">
                  {bn
                    ? "H.10 সাধারণত সপ্তাহে একবার প্রকাশিত হয়। সর্বশেষ সংরক্ষিত সূচক"
                    : "H.10 is generally released weekly. Latest stored index observation"}{" "}
                  · {dateLabel(locale, broad.data?.at(-1)?.date)}
                </small>
                <a href="https://fred.stlouisfed.org/series/DTWEXBGS" target="_blank" rel="noreferrer">
                  Federal Reserve Board · H.10 via FRED ↗
                </a>
              </>
            ) : (
              <>
                <div className="gm-dynamics-impact">
                  <div>
                    <small>{bn ? "টাকায় সোনার পরিবর্তন" : "Gold return in taka"}</small>
                    <strong>{percent(locale, active.index[2] - 100)}</strong>
                  </div>
                  <h4>{regime}</h4>
                </div>
                <small className="gm-note">
                  {bn
                    ? "মোট রিটার্নে প্রতিটি অংশের অবদান (শতাংশ পয়েন্ট)"
                    : "Contributions to the total return, in percentage points"}
                </small>
                <div className="gm-dynamics-readout">
                  {[...labels.slice(0, 2), bn ? "যৌথ প্রভাব" : "Interaction"].map((label, i) => (
                    <span className="gm-contribution" key={label}>
                      {label}{" "}
                      <b>
                        {contributions[i] > 0 ? "+" : ""}
                        {numeral(locale, contributions[i])} {bn ? "পয়েন্ট" : "pp"}
                      </b>
                      <i
                        aria-hidden="true"
                        style={{
                          width: (Math.abs(contributions[i]) / scale) * 100 + "%",
                          background: colors[i],
                        }}
                      />
                    </span>
                  ))}
                </div>
                <p className="gm-note">
                  {bn
                    ? "টাকায় আন্তর্জাতিক ধাতুর রিটার্ন। বাজুসের গয়নার দর আলাদা।"
                    : "Returns describe international metal value in taka. BAJUS retail rates have a separate basis."}
                </p>
                <Link
                  className="gm-dynamics-action"
                  href="#gold-dollar-lab"
                  prefetch={false}
                  onClick={() =>
                    onScenario({
                      gold: active.first,
                      fx: active.second,
                      from: start.time,
                      to: active.time,
                    })
                  }
                >
                  {bn ? "এই পরিবর্তন Lab-এ দেখুন" : "Try these changes in the Lab"} ↗
                </Link>
              </>
            )}
          </div>
        </>
      )}
      {globalView && !broad.isError && !broad.isPending && !broad.data?.length && (
        <small className="gm-note">
          {bn
            ? "বৈশ্বিক ডলার সূচকের দর এখনও পাওয়া যায়নি।"
            : "Broad dollar observations are unavailable."}{" "}
        </small>
      )}
    </div>
  );
}
