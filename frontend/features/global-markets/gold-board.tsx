"use client";

import { ArrowDown, Calculator, ChevronDown, ExternalLink, FileText, TrendingUp } from "lucide-react";
import Link from "next/link";
import type { AppLocale } from "@/lib/locale/app-locale";
import { globalMarketsLanguage } from "./global-markets-language";
import { BAJUS_URL, dateLabel, money, purityLabel, type Overview } from "./market-data";

const PURITIES = ["22k", "21k", "18k", "traditional"];

export function GoldBoard({
  data,
  locale,
  purity,
  onPurity,
  showHistory,
}: {
  data?: Overview;
  locale: AppLocale;
  purity: string;
  showHistory: (market: string) => void;
  onPurity: (p: string) => void;
}) {
  const copy = globalMarketsLanguage[locale];
  const rate = data?.gold_rates.find((r) => r.purity === purity);
  const official = rate?.official;
  const local = Number(rate?.per_bhori) || 0;
  const currentLocal = local > 0 && official?.freshness === "notice";
  const gold = data?.assets.find((q) => q.slug === "gold");
  const fx = data?.assets.find((q) => q.slug === "usd-bdt");
  const closed = gold?.freshness === "closed";
  const fridayEstimate =
    gold?.freshness === "fresh" && rate?.spot_per_bhori ? null : rate?.friday_estimate;
  const spot = Number(fridayEstimate?.per_bhori ?? rate?.spot_per_bhori) || 0;
  let spotStatus: string = copy.heroRateUnavailable;
  if (spot > 0) {
    const usingClose = Boolean(fridayEstimate) || closed || gold?.freshness === "awaiting_quote";
    const goldDate = fridayEstimate?.gold_date ?? (usingClose ? gold?.as_of?.slice(0, 10) : gold?.as_of);
    const fxDate = fridayEstimate?.fx_date ?? fx?.as_of;
    const status = closed
      ? copy.marketClosed
      : gold?.freshness === "fresh"
        ? copy.awaitingFx
        : copy.awaitingQuote;
    spotStatus = `${usingClose ? `${status} · ${copy.fridayCloseEstimate}` : "Spot"} · ${dateLabel(locale, goldDate)} · FX ${dateLabel(locale, fxDate)}`;
  } else if (purity === "traditional") {
    spotStatus = copy.heroNoTraditionalSpot;
  } else if (gold?.freshness === "stale" && fx?.freshness === "stale") {
    spotStatus = locale === "bn" ? "স্পট ও ডলারের দর বিলম্বিত" : "Spot and FX rates delayed";
  } else if (gold?.freshness === "stale") {
    spotStatus = locale === "bn" ? "আন্তর্জাতিক সোনার দর বিলম্বিত" : "Spot gold quote delayed";
  } else if (fx?.freshness === "stale") {
    spotStatus = locale === "bn" ? "ডলারের রেফারেন্স দর বিলম্বিত" : "USD/BDT reference delayed";
  }
  const revision =
    currentLocal && official?.change_per_gram != null
      ? Number(official.change_per_gram) * Number(data?.bhori_grams)
      : null;
  const quotes = [
    {
      label: copy.heroLocalRate,
      value: local,
      status:
        local > 0
          ? [
              currentLocal ? (locale === "bn" ? "যাচাইকৃত" : "Verified") : copy.heroLastNotice,
              dateLabel(locale, official?.as_of),
            ]
              .filter(Boolean)
              .join(" · ")
          : copy.heroRateUnavailable,
    },
    {
      label: copy.heroSpotEquivalent,
      value: spot,
      status: spotStatus,
    },
  ];

  return (
    <section className="gm-board gm-panel">
      <div className="gm-hero-body">
        <header className="gm-board-title">
          <h1>{locale === "bn" ? "বিশ্ববাজার" : "Global Markets"}</h1>
        </header>
        <div className="gm-buttons gm-purities" role="group" aria-label={copy.goldPurity}>
          {PURITIES.map((p) => (
            <button key={p} type="button" aria-pressed={p === purity} onClick={() => onPurity(p)}>
              {purityLabel(locale, p)}
            </button>
          ))}
        </div>
        <div className="gm-hero-comparison">
          <dl className="gm-hero-quotes">
            {quotes.map(({ label, value, status }, index) => (
              <div className="gm-hero-quote" key={label}>
                <dt>{label}</dt>
                <dd>
                  <strong>{money(locale, value || null)}</strong>
                  {value > 0 && <span>/ {copy.bhori}</span>}
                </dd>
                <dd className="gm-note">
                  {index === 0 && revision !== null && (
                    <span className="gm-revision">
                      {locale === "bn" ? "শেষ পরিবর্তন" : "Last revision"} {revision > 0 ? "+" : ""}
                      {money(locale, revision)} ·{" "}
                    </span>
                  )}
                  {status}
                </dd>
              </div>
            ))}
          </dl>
        </div>
        <div className="gm-hero-footer">
          <div className="gm-links">
            <Link href="#gold-valuation" prefetch={false}>
              <Calculator size={15} aria-hidden="true" />
              {copy.valueMyGold}
              <ArrowDown size={13} aria-hidden="true" />
            </Link>
            {(local > 0 || Boolean(data?.assets.length)) && (
              <Link
                href="#market-history"
                prefetch={false}
                onClick={() => showHistory(local > 0 ? "local" : "gold")}
              >
                <TrendingUp size={15} aria-hidden="true" />
                {copy.seeRateChanges}
              </Link>
            )}
          </div>
          <details className="gm-source">
            <summary>
              <FileText size={15} aria-hidden="true" />
              {locale === "bn" ? "বাজুসের বিজ্ঞপ্তি" : "BAJUS notice"}
              <ChevronDown className="gm-source-chevron" size={14} aria-hidden="true" />
            </summary>
            <p>
              {official?.as_of
                ? copy.noticeEffective +
                  dateLabel(locale, official.as_of, official.quality === "notice_time") +
                  " · "
                : copy.officialRatesAreAvailableFromBAJUS}
              <a href={official?.source_url ?? BAJUS_URL} target="_blank" rel="noreferrer">
                {copy.bajusRateNotice} <ExternalLink size={12} />
              </a>
            </p>
            {official?.verified_at && (
              <p>
                {locale === "bn" ? "শেষ যাচাই" : "Last verified"} ·{" "}
                {dateLabel(locale, official.verified_at, true)}
              </p>
            )}
          </details>
        </div>
        <div className="gm-hero-art">
          <picture>
            <source
              media="(max-width: 700px)"
              srcSet="/wealth/global-markets/bengal-gold-compact.webp"
            />
            <img
              className="gm-gold-art"
              src="/wealth/global-markets/bengal-gold.webp"
              width="1100"
              height="619"
              alt=""
              fetchPriority="high"
            />
          </picture>
        </div>
      </div>
      {official?.notice_pending && (
        <b>
          {locale === "bn"
            ? "নতুন বিজ্ঞপ্তি পাওয়া গেছে, যাচাই চলছে। "
            : "New notice detected. Verification is pending. "}
          {official.detected_notice_url && (
            <a href={official.detected_notice_url}>
              {dateLabel(locale, official.detected_notice_at, true)} ↗
            </a>
          )}
        </b>
      )}
    </section>
  );
}
