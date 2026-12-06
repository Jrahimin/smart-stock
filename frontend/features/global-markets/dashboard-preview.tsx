"use client";

import Link from "next/link";
import { ArrowUpRight, Globe2 } from "lucide-react";
import { MiniSparkline } from "@/components/charts/mini-sparkline";
import type { AppLocale } from "@/lib/locale/app-locale";
import { MARKETS_PATH, assetLabel, money, percent, type Quote } from "./market-data";
import { useCurrentOverview } from "./use-current-overview";
import { globalMarketsLanguage } from "./global-markets-language";
import { useMarketOverview } from "./queries";
import "./preview.css";

export function GlobalMarketsPreview({ locale }: { locale: AppLocale }) {
  const query = useMarketOverview();
  const bn = locale === "bn";
  const assets =
    useCurrentOverview(query.data)?.assets.filter((q) =>
      ["gold", "silver", "usd-bdt"].includes(q.slug),
    ) ?? [];
  const display = (q: Quote) =>
    q.freshness === "awaiting_quote"
      ? globalMarketsLanguage[locale].awaitingQuote
      : q.freshness === "stale"
        ? bn
          ? "বিলম্বিত"
          : "Delayed"
        : q.change_pct == null
          ? q.symbol
          : percent(locale, q.change_pct);
  return (
    <section className="gm-preview">
      <Link className="gm-preview-title" href={MARKETS_PATH}>
        <Globe2 size={17} />
        <span>Global Markets</span>
        <ArrowUpRight size={14} />
      </Link>
      {assets.length ? (
        <div className="gm-preview-quotes">
          {assets.map((q) => (
            <Link href={MARKETS_PATH + "?market=" + q.slug + "#market-history"} key={q.slug}>
              <span>{assetLabel(locale, q.slug)}</span>
              <b>{money(locale, q.price, q.currency)}</b>
              <small>{display(q)}</small>
              <MiniSparkline
                compact
                points={q.sparkline}
                tone={q.change_pct == null ? "neutral" : q.change_pct < 0 ? "negative" : "positive"}
              />
            </Link>
          ))}
        </div>
      ) : (
        <span className="gm-preview-fallback">
          {bn ? "সোনার মূল্য ও সম্পদ পরিকল্পনা" : "Gold valuation and wealth planning"}
        </span>
      )}
    </section>
  );
}
