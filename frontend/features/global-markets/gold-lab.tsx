import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import type { AppLocale } from "@/lib/locale/app-locale";
import type { HistoricalScenario } from "./gold-dynamics";
import { useMarketHistory } from "./queries";
import { MarketArt } from "./market-art";
import {
  TROY_OUNCE_GRAMS,
  carriedEstimateNote,
  dateLabel,
  money,
  numeral,
  percent,
  purityLabel,
  type Overview,
} from "./market-data";
import { scenarioValue } from "./discovery-math";
import { globalMarketsLanguage } from "./global-markets-language";

export function GoldLab({
  data,
  scenario,
  bhoriWeight,
  purity,
  locale,
}: {
  data?: Overview;
  scenario: HistoricalScenario | null;
  bhoriWeight: number;
  purity: string;
  locale: AppLocale;
}) {
  const bn = locale === "bn";
  const rate = data?.gold_rates.find((r) => r.purity === purity);
  const disclosure = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    if (disclosure.current && (scenario || window.location.hash === "#gold-dollar-lab"))
      disclosure.current.open = true;
  }, [scenario]);
  const validWeight = Number.isFinite(bhoriWeight) && bhoriWeight > 0;
  const base = validWeight ? Number(rate?.spot_per_bhori) * bhoriWeight : 0;
  const [gold, setGold] = useState("0");
  const [fx, setFx] = useState("0");
  const [applied, setApplied] = useState<HistoricalScenario | null>(null);
  if (scenario && scenario !== applied) {
    setApplied(scenario);
    setGold(String(+scenario.gold.toFixed(4)));
    setFx(String(+scenario.fx.toFixed(4)));
  }
  const validChanges =
    gold !== "" && fx !== "" && [gold, fx].every((v) => Number.isFinite(Number(v)) && Number(v) > -100);
  const estimate = base > 0 && validChanges ? scenarioValue(base, Number(gold), Number(fx)) : null;
  const result = estimate != null && Number.isFinite(estimate) ? estimate : null;
  const resultDetail = !validWeight
    ? bn
      ? "উপরে সোনার ওজন দিন।"
      : "Enter a positive gold weight above."
    : !validChanges
      ? bn
        ? "দুই পরিবর্তনের হারই −১০০%-এর বেশি হতে হবে।"
        : "Enter changes greater than −100% for both prices."
      : !rate?.spot_per_bhori
        ? purity === "traditional"
          ? globalMarketsLanguage[locale].heroNoTraditionalSpot
          : bn
            ? "এই হিসাবের জন্য সাম্প্রতিক স্পট ও ডলারের দর দরকার।"
            : "This estimate needs recent spot and FX rates."
        : bn
          ? "পরিমাণ বা পরিবর্তনের হার কমিয়ে আবার দেখুন।"
          : "Use a smaller weight or price change.";
  return (
    <details ref={disclosure} className="gm-whatif">
      <summary>{bn ? "সোনা বা ডলারের দাম বদলালে?" : "What if gold or the dollar moves?"}</summary>
      <div id="gold-dollar-lab" className="gm-whatif-body">
        {scenario &&
          Number(gold) === +scenario.gold.toFixed(4) &&
          Number(fx) === +scenario.fx.toFixed(4) && (
            <small className="gm-note">
              {bn ? "এই সময়ের দামের পরিবর্তন ব্যবহার করা হয়েছে" : "Using historical price changes"} ·{" "}
              {dateLabel(locale, scenario.from)} – {dateLabel(locale, scenario.to)}
            </small>
          )}
        <p className="gm-note">
          {purityLabel(locale, purity)} · {bn ? "আন্তর্জাতিক ধাতুমূল্য" : "international metal value"} ·{" "}
          {money(locale, Math.round(base) || null)} · Gold-API{" "}
          {dateLabel(locale, data?.assets.find((a) => a.slug === "gold")?.as_of)} · USD/BDT{" "}
          {dateLabel(locale, data?.assets.find((a) => a.slug === "usd-bdt")?.as_of)}
        </p>
        <div className="gm-scenario-grid">
          <div className="gm-scenario-inputs">
            {[
              {
                label: bn
                  ? "বিশ্ববাজারে সোনার দামের পরিবর্তন"
                  : "International gold price change",
                value: gold,
                set: setGold,
                max: 30,
              },
              { label: bn ? "ডলার রেটের পরিবর্তন" : "USD/BDT change", value: fx, set: setFx, max: 15 },
            ].map(({ label, value, set, max }) => (
              <div className="gm-slider" key={max}>
                <label>
                  {label} (%)
                  <input
                    type="number"
                    value={value}
                    min="-100"
                    step="any"
                    onChange={(e) => set(e.target.value)}
                  />
                </label>
                <input
                  aria-label={label}
                  type="range"
                  min={Math.min(-max, Number(value) || 0)}
                  max={Math.max(max, Number(value) || 0)}
                  step="any"
                  value={value || 0}
                  onChange={(e) => set(e.target.value)}
                />
              </div>
            ))}
            <div className="gm-buttons">
              {[
                [bn ? "সোনা বাড়লে" : "Gold rises", 10, 0],
                [bn ? "টাকা দুর্বল হলে" : "Weaker taka", 0, 5],
                [bn ? "সোনা কমলে" : "Gold falls", -10, 0],
                [bn ? "রিসেট" : "Reset", 0, 0],
              ].map(([label, g, f]) => (
                <button
                  key={label}
                  onClick={() => {
                    setGold(String(g));
                    setFx(String(f));
                  }}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
          <div className="gm-scenario-outcome">
            <div className="gm-result" aria-live="polite">
              <small>{bn ? "বিশ্বদরে সম্ভাব্য মূল্য" : "Projected world gold value"}</small>
              <strong>{money(locale, result == null ? null : Math.round(result))}</strong>
              <small>
                {result != null
                  ? percent(locale, (result / base - 1) * 100) +
                    " · " +
                    money(locale, Math.round(result - base))
                  : resultDetail}
              </small>
            </div>
            {result != null && (
              <p className="gm-note">
                {Number(fx) > 0
                  ? bn
                    ? "টাকা দুর্বল হলে একই সোনার ডলারমূল্য টাকায় বেশি হয়।"
                    : "A weaker taka raises the local value of the same dollar-priced gold."
                  : Number(fx) < 0
                    ? bn
                      ? "টাকা শক্তিশালী হলে একই সোনার ডলারমূল্য টাকায় কম হয়।"
                      : "A stronger taka lowers the local value of the same dollar-priced gold."
                    : Number(gold) !== 0
                      ? bn
                        ? "ডলারের দর স্থির। টাকায় মূল্য শুধু সোনার দামের সঙ্গে বদলেছে।"
                        : "USD/BDT is fixed, so the taka value follows gold alone."
                      : bn
                        ? "স্লাইডার টেনে দেখুন আপনার সোনার দাম কত হতে পারে।"
                        : "Drag a slider to see what your gold would be worth."}
              </p>
            )}
          </div>
        </div>
      </div>
    </details>
  );
}

export function LocalComparison({
  data,
  purity,
  locale,
}: {
  data: Overview;
  purity: string;
  locale: AppLocale;
}) {
  const rate = data.gold_rates.find((r) => r.purity === purity);
  const bn = locale === "bn";
  const [showHistory, setShowHistory] = useState(false);
  const noticeSlug = purity !== "traditional" ? rate?.official?.slug : null;
  const supported = Boolean(noticeSlug);
  const notices = useMarketHistory(showHistory ? (noticeSlug ?? null) : null, "all", "BDT");
  const reference = useMarketHistory(showHistory && supported ? "gold" : null, "all", "BDT");
  const daily = new Map(reference.data?.points.map((p) => [p.date, p.value]));
  const matched = (notices.data?.points ?? []).flatMap((p) => {
    const world = daily.get(p.date);
    if (!world) return [];
    const perGram = ((world / TROY_OUNCE_GRAMS) * parseInt(purity, 10)) / 24;
    return [
      {
        time: p.time,
        timed: p.quality === "notice_time",
        url: p.notice_url,
        difference: (p.value / perGram - 1) * 100,
      },
    ];
  });
  const local = rate?.official?.freshness === "notice" ? Number(rate.per_bhori) : 0;
  const spot = Number(rate?.spot_per_bhori);
  return (
    <section className="gm-panel gm-feature">
      <h2>
        <MarketArt name="local-premium" icon />
        {bn ? "দেশীয় ও আন্তর্জাতিক সোনার দাম" : "Local vs global gold"}
      </h2>
      <p className="gm-note">
        {purityLabel(locale, purity)} · {bn ? "প্রতি ভরি" : "per bhori"}
      </p>
      {[
        [bn ? "বাজুসের যাচাই করা দর" : "Verified BAJUS rate", local],
        [bn ? "আন্তর্জাতিক সমমূল্য" : "International equivalent", spot],
      ].map(([label, value]) => (
        <div className="gm-comparison-row" key={label}>
          <span>{label}</span>
          <b>{money(locale, Math.round(Number(value)) || null)}</b>
          {Number(value) > 0 && (
            <meter aria-label={String(label)} min="0" max={Math.max(local, spot)} value={value} />
          )}
        </div>
      ))}
      <p>
        {local && spot
          ? local === spot
            ? bn
              ? "দেশে ও বিশ্ববাজারে প্রতি ভরির দাম সমান।"
              : "Local and world prices are equal per bhori."
            : (bn
                ? `দেশে ${purityLabel(locale, purity)} সোনার দাম বিশ্ববাজারের চেয়ে ভরিতে ${money(locale, Math.round(Math.abs(local - spot)))} ${local > spot ? "বেশি" : "কম"}`
                : `Bangladesh ${purityLabel(locale, purity)} costs ${money(locale, Math.round(Math.abs(local - spot)))} ${local > spot ? "more" : "less"} per bhori than the world price`) +
              " (" +
              (local > spot ? "+" : "−") +
              numeral(locale, Math.abs(local / spot - 1) * 100, 1) +
              "%)."
          : bn
            ? "দুই দরেরই সাম্প্রতিক তথ্য পেলে পার্থক্য দেখানো হবে।"
            : "The gap appears when both prices can be verified."}
      </p>

      {supported && (
        <details className="gm-disclosure" onToggle={(e) => setShowHistory(e.currentTarget.open)}>
          <summary>{bn ? "বিজ্ঞপ্তির দিনে দামের ফারাক" : "Price differences on notice dates"}</summary>
          <p className="gm-note">
            {bn
              ? "একই দিনের আন্তর্জাতিক ধাতুর রেফারেন্স দরের সঙ্গে তুলনা। বিজ্ঞপ্তির মুহূর্তের spot দর আলাদা হতে পারে।"
              : "Uses the international daily reference for each matched notice date. The intraday spot price at publication can differ."}
          </p>
          {showHistory &&
            (notices.isError || reference.isError ? (
              <button
                onClick={() => {
                  void notices.refetch();
                  void reference.refetch();
                }}
              >
                {bn ? "আবার দেখুন" : "Retry"}
              </button>
            ) : notices.isPending || reference.isPending ? (
              <p role="status">{bn ? "লোড হচ্ছে…" : "Loading…"}</p>
            ) : (
              <>
                {matched.length < 2 && (
                  <p>
                    {bn
                      ? "প্রবণতা দেখাতে অন্তত দুই দিনের মিলিত দর প্রয়োজন।"
                      : "At least two matched notice dates are needed for a trend."}
                  </p>
                )}
                {matched
                  .slice(-12)
                  .reverse()
                  .map((p) => (
                    <div key={p.time} className="gm-comparison-row">
                      <a href={p.url ?? undefined}>{dateLabel(locale, p.time, p.timed)}</a>
                      <b>{percent(locale, p.difference)}</b>
                    </div>
                  ))}
              </>
            ))}
        </details>
      )}
      {rate?.official && (
        <a href={rate.official.source_url} target="_blank" rel="noreferrer">
          {bn ? "বাজুসের মূল বিজ্ঞপ্তি" : "Read the BAJUS notice"} ↗
        </a>
      )}
      <Link
        href="#gold-dollar-lab"
        prefetch={false}
        onClick={() => {
          const disclosure = document.getElementById("gold-dollar-lab")?.closest("details");
          if (disclosure) disclosure.open = true;
        }}
      >
        {bn ? "ডলারের প্রভাব দেখুন" : "Explore currency impact"} ↗
      </Link>
      <p className="gm-note">
        {rate?.official?.vat === "included" &&
          (bn ? "বাজুসের দরে ভ্যাট অন্তর্ভুক্ত। " : "The published BAJUS rate includes VAT. ")}
        {rate?.official?.vat === "excluded" &&
          (bn ? "বাজুসের এই দরে ভ্যাট যোগ করা নেই। " : "This BAJUS rate excludes VAT. ")}
        {bn
          ? "আন্তর্জাতিক হিসাবে শুধু ধাতুর দাম ধরা হয়। গয়নার মজুরি ও পাথরের দাম আলাদা।"
          : "The international estimate covers the metal. Jewellery workmanship and stones are separate."}
        {" "}
        {bn ? "বাজুস" : "BAJUS"} · {dateLabel(locale, rate?.official?.as_of)} · Gold-API ·{" "}
        {dateLabel(locale, data.assets.find((a) => a.slug === "gold")?.as_of)} · USD/BDT ·{" "}
        {dateLabel(locale, data.assets.find((a) => a.slug === "usd-bdt")?.as_of)}{" "}
        {carriedEstimateNote(locale, data, purity)}
      </p>
    </section>
  );
}
