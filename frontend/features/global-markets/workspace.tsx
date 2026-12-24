"use client";
import { globalMarketsLanguage } from "./global-markets-language";

import { useState } from "react";
import type { AppLocale } from "@/lib/locale/app-locale";
import { WealthSubNav } from "@/features/wealth/components/wealth-sub-nav";

import { TimeMachine } from "./time-machine";
import type { HistoricalScenario } from "./gold-dynamics";
import { GoldValuation } from "./gold-valuation";
import { MarketBrief } from "./market-brief";
import { GoldBoard } from "./gold-board";
import { HistoryPanel } from "./history-panel";
import type { Overview } from "./market-data";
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
  const hero = (
    <GoldBoard
      brief={
        data && (
          <MarketBrief
            data={data}
            locale={locale}
            purity={purity}
            local={data.gold_rates.find((r) => r.purity === purity)?.official}
          />
        )
      }
      data={data}
      locale={locale}
      purity={purity}
      onPurity={setPurity}
      showHistory={(market) => setChartRequest((r) => ({ market, revision: r.revision + 1 }))}
    />
  );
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
      <div className="gm-zone gm-zone-overview">{hero}</div>
      <div className="gm-zone gm-zone-personal">
        <GoldValuation
          scenario={scenario}
          onPurity={setPurity}
          locale={locale}
          purity={purity}
          data={data}
        />
      </div>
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
      <div className="gm-zone gm-zone-personal">
        <TimeMachine locale={locale} />
      </div>
    </div>
  );
}
