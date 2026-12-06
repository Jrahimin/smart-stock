import { useId, useMemo, useState } from "react";
import Link from "next/link";
import type { AppLocale } from "@/lib/locale/app-locale";
import { compareSeries, dateLabel, numeral, percent, type Period } from "./market-data";
import { scenarioValue } from "./discovery-math";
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
  const [showLocalValue, setShowLocalValue] = useState(false);
  const benchmark = fx.data?.points;
  const points = useMemo(
    () =>
      compareSeries(gold.data?.points ?? [], benchmark ?? []).map((p) => ({
        ...p,
        index: [100 + p.first, 100 + p.second, scenarioValue(100, p.first, p.second)],
        day: Date.parse(p.time),
      })),
    [gold.data, benchmark],
  );
  const [cursor, setCursor] = useState<number | null>(null);
  const id = useId();
  const start = points[0],
    end = points.at(-1);
  const labels = [bn ? "সোনা · USD" : "Gold · USD", "USD/BDT", bn ? "সোনা · BDT" : "Gold · BDT"];
  const colors = ["var(--gm-gold-series)", "var(--wealth-accent-muted)", "var(--primary)"];
  const visible = showLocalValue ? [0, 1, 2] : [0, 1];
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
  const contributions = active ? [active.first, active.second * (1 + active.first / 100)] : [];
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
      {gold.isError || fx.isError ? (
        <button
          onClick={() => {
            void gold.refetch();
            void fx.refetch();
          }}
        >
          {bn ? "আবার চেষ্টা করুন" : "Retry history"}
        </button>
      ) : gold.isPending || fx.isPending ? (
        <p role="status">{bn ? "দর আসছে…" : "Loading prices…"}</p>
      ) : !end || !active ? (
        <p>
          {bn
            ? "এই সময়ে একই দিনের পর্যাপ্ত দর নেই।"
            : "There are too few days with prices for both markets."}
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
              <label className="gm-series-toggle">
                <input
                  type="checkbox"
                  checked={showLocalValue}
                  onChange={(e) => setShowLocalValue(e.target.checked)}
                />
                {bn ? "টাকায় সোনার রেখা দেখান" : "Show gold in taka"}
              </label>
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
              {numeral(locale, points.length)} {bn ? "দিনের সোনা ও ডলারের দাম" : "days with both prices"}
            </p>
          </div>
          <div className="gm-dynamics-summary">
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
                {labels.slice(0, 2).map((label, i) => (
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
                  ? "সোনার দাম বদলানোর পর ডলার রেট কতটা প্রভাব ফেলেছে, তা দেখানো হয়েছে। দেশের গয়নার দাম আলাদা।"
                  : "The dollar contribution applies to gold’s changed value. Bangladesh jewellery prices are separate."}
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
                {bn ? "এই পরিবর্তনে আপনার সোনার মূল্য দেখুন" : "Try these changes with my gold"} ↗
              </Link>
            </>
          </div>
        </>
      )}
    </div>
  );
}
