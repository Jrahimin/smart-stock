"use client";
import { globalMarketsLanguage } from "./global-markets-language";

import { useState } from "react";
import type { AppLocale } from "@/lib/locale/app-locale";
import { WealthSubNav } from "@/features/wealth/components/wealth-sub-nav";
import Link from "next/link";
import { MarketArt } from "./market-art";
import { TimeMachine } from "./time-machine";
import type { HistoricalScenario } from "./gold-dynamics";
import { GoldLab } from "./gold-lab";
import { GoldValuation } from "./gold-valuation";
import { GoldBoard } from "./gold-board";
import { HistoryPanel } from "./history-panel";
import { assetLabel, dateLabel, money, type Overview } from "./market-data";
import { useCurrentOverview } from "./use-current-overview";
import { useMarketOverview } from "./queries";
import "./workspace.css";

export function GlobalMarketsWorkspace({
  locale,
  initial,
  initialMarket,
}: {
  locale: AppLocale;
  initial: Overview | null;
  initialMarket?: string;
}) {
  const [scenario, setScenario] = useState<HistoricalScenario | null>(null);
  const [purity, setPurity] = useState("22k");
  const [chartRequest, setChartRequest] = useState({ market: initialMarket, revision: 0 });
  const query = useMarketOverview(initial);
  const data = useCurrentOverview(query.data);
  const copy = globalMarketsLanguage[locale];
  return (
    <div className="wealth-workspace-view gm-workspace">
      <WealthSubNav locale={locale} />
      {query.isError && (
        <p role="status" className="gm-status">
          {data
            ? copy.showingTheLastAvailableMarketUpdate
            : copy.marketDataIsUnavailableYouCanStillValueGoldWithYourOwnRate}
          <button onClick={() => void query.refetch()}>{copy.retry}</button>
        </p>
      )}
      {query.isPending && (
        <p className="gm-note" role="status">
          {copy.loadingMarketObservations}
        </p>
      )}
      <GoldBoard
        data={data}
        locale={locale}
        purity={purity}
        onPurity={setPurity}
        showHistory={(market) => setChartRequest((r) => ({ market, revision: r.revision + 1 }))}
      />
      {data && (
        <HistoryPanel
          key={chartRequest.revision}
          data={data}
          locale={locale}
          purity={purity}
          initialMarket={chartRequest.market}
          onScenario={setScenario}
        />
      )}
      <TimeMachine locale={locale} />
      <div className="gm-pair">
        <GoldValuation onPurity={setPurity} locale={locale} purity={purity} data={data} />
        <GoldLab scenario={scenario} locale={locale} purity={purity} data={data} />
      </div>
      <nav
        className="gm-links gm-wealth-links"
        aria-label={locale === "bn" ? "সম্পদ পরিকল্পনার আরও টুল" : "Explore Wealth tools"}
      >
        <MarketArt icon name="gold-value" />
        <Link href="/wealth/snapshot">Money Snapshot ↗</Link>
        <Link href="/wealth/tools/zakat">Zakat ↗</Link>
        <Link href="/wealth/tools/fdr">FDR ↗</Link>
        <Link href="/wealth/compare/dps-vs-fdr">DPS vs FDR ↗</Link>
      </nav>
      {Boolean(data?.assets.length) && (
        <details id="market-sources" className="gm-reference" aria-label={copy.internationalReferences}>
          <summary>
            {locale === "bn" ? "তথ্যের উৎস ও হিসাবপদ্ধতি" : "Data sources & methodology"}
          </summary>
          {data?.assets.map(
            (q) =>
              q && (
                <div key={q.slug}>
                  <span>{assetLabel(locale, q.slug)}</span>
                  <strong>{money(locale, q.price, q.currency)}</strong>
                  <small>
                    <a href={q.source_url}>{q.provider}</a> ·{" "}
                    {dateLabel(locale, q.as_of, q.quality === "sample")}
                    {q.freshness === "awaiting_quote"
                      ? " · " + copy.awaitingQuote
                      : q.freshness === "stale"
                        ? copy.delayed
                        : q.freshness === "closed"
                          ? copy.closed
                          : ""}
                  </small>
                </div>
              ),
          )}
          <p className="gm-note">
            {locale === "bn"
              ? "USD/BDT একটি রেফারেন্স দর। টাকায় পুরোনো দাম দেখাতে একই দিনের বিনিময় হার লাগে। ১ ভরি = ১১.৬৬৪ গ্রাম।"
              : "USD/BDT is an indicative reference. Historical BDT values require a same-day FX observation. One bhori equals 11.664 grams."}
          </p>
        </details>
      )}
    </div>
  );
}
