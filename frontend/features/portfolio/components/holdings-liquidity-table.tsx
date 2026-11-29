"use client";

import { useQuery } from "@tanstack/react-query";
import { ArrowDown, ArrowUp, Info } from "lucide-react";
import Link from "next/link";

import { InfoPanel } from "@/components/ui/info-panel";
import { HoldingsScroll } from "./holdings-scroll";
import { useAuth } from "@/features/auth/context/auth-context";
import { portfolioLanguage } from "@/features/portfolio/portfolio-language";
import { formatPortfolioNumber, formatPortfolioQuantity, parseDecimal } from "@/features/portfolio/view-models/portfolio-view-model";
import { assertBackendAuthSession, getBackendAuthSessionVersion } from "@/lib/api/backend-api-client";
import type { BackendPortfolioHoldingDto, BackendPortfolioWorkspaceDto } from "@/lib/api/backend-api-types";
import { getPortfolioLiquidity, type PortfolioLiquidityRowDto } from "@/lib/api/portfolio-api";
import { shortTradeDate } from "@/lib/formatters/trader-formatters";
import type { AppLocale } from "@/lib/locale/app-locale";
import { buildStockDetailPath } from "@/lib/seo/stock-page-seo";

type Props = {
  items: BackendPortfolioHoldingDto[];
  market: BackendPortfolioWorkspaceDto["meta"];
  ownedIds: string;
  locale: AppLocale;
  descending: boolean;
  onSort: () => void;
};

function positionRatio(quantity: string | null, volume: string | null | undefined) {
  const shares = parseDecimal(quantity);
  const median = parseDecimal(volume);
  return shares != null && median != null && median > 0 ? shares * 100 / median : null;
}

function LiquidityRow({ item, data, ratio, windowSize, availableSessions, locale }: {
  item: BackendPortfolioHoldingDto;
  data?: PortfolioLiquidityRowDto;
  ratio: number | null;
  windowSize: number;
  availableSessions: number;
  locale: AppLocale;
}) {
  const t = portfolioLanguage[locale].table;
  const copy = t.liquidity;
  const traded = data?.traded_sessions;
  const median = parseDecimal(data?.median_volume);
  return (
    <tr role="row" data-stock-id={item.stock_id}>
      <th role="rowheader" scope="row" className="holdings-stock">
        <Link title={item.name} href={buildStockDetailPath(item.exchange, item.symbol)}>{item.symbol}</Link>
      </th>
      <td role="cell" className="holdings-liquidity-quantity holdings-number">
        <span className="holdings-mobile-label">{copy.quantity}</span>
        <strong>{formatPortfolioQuantity(item.quantity)}</strong>
      </td>
      <td role="cell" className="holdings-liquidity-volume holdings-number">
        <span className="holdings-mobile-label">{copy.mobileVolume}</span>
        <strong>{formatPortfolioNumber(median, 1)}</strong>
        {median == null ? <small>{copy.noVolume}</small> : data && data.volume_observations < availableSessions &&
          <small>{copy.coverage(data.volume_observations, windowSize)}</small>}
      </td>
      <td role="cell" className="holdings-liquidity-ratio holdings-number" data-available={ratio != null}>
        <span className="holdings-mobile-label">{copy.ratio}</span>
        <strong>{ratio == null ? "—" : ratio > 0 && ratio < 0.01 ? "<0.01%" : `${formatPortfolioNumber(ratio)}%`}</strong>
        {median === 0 && <small>{copy.zeroMedian}</small>}
      </td>
      <td role="cell" className="holdings-liquidity-traded holdings-number">
        <span className="holdings-mobile-label">{copy.traded}</span>
        <div className="holdings-liquidity-count">
          <strong>
            {traded == null ? "—" : <>
              <span className="holdings-liquidity-count-number" aria-hidden="true">{traded}/{windowSize}</span>
              <span className="holdings-liquidity-count-caption" aria-hidden="true">{copy.tradedCount(traded, windowSize)}</span>
              <span className="sr-only">{copy.tradedCount(traded, windowSize)}</span>
            </>}
          </strong>
          {data && <span className="holdings-liquidity-meter" aria-hidden="true">
            <span className="liquidity-meter-traded" style={{ flexGrow: data.traded_sessions }} />
            <span className="liquidity-meter-untraded" style={{ flexGrow: data.trading_observations - data.traded_sessions }} />
            <span className="liquidity-meter-missing" style={{ flexGrow: windowSize - data.trading_observations }} />
          </span>}
        </div>
        {traded == null ? <small>{copy.noTradesData}</small> : data && data.trading_observations < availableSessions &&
          <small>{copy.coverage(data.trading_observations, windowSize)}</small>}
      </td>
    </tr>
  );
}

export function HoldingsLiquidityTable({ items, market, ownedIds, locale, descending, onSort }: Props) {
  const t = portfolioLanguage[locale].table;
  const copy = t.liquidity;
  const { user } = useAuth();
  const authVersion = getBackendAuthSessionVersion();
  const dataQuery = useQuery({
    queryKey: ["portfolio", "liquidity", user?.id, authVersion, market.exchange, market.market_sync_id, market.published_market_date, ownedIds],
    queryFn: ({ signal }) => {
      assertBackendAuthSession(authVersion);
      return getPortfolioLiquidity(market.exchange, signal);
    },
    enabled: Boolean(user),
    staleTime: 60_000,
  });

  if (dataQuery.isPending) return <div className="holdings-empty" role="status">{copy.loading}</div>;
  if (dataQuery.isError) return <div className="holdings-empty" role="alert">
    <strong>{copy.error}</strong>
    <button type="button" onClick={() => void dataQuery.refetch()}>{copy.retry}</button>
  </div>;

  const { rows, window_size: windowSize, available_sessions: availableSessions, session_date: sessionDate } = dataQuery.data;
  const ordered = items
    .map(item => ({ item, ratio: positionRatio(item.quantity, rows[item.stock_id]?.median_volume) }))
    .sort((a, b) => {
      if (a.ratio == null || b.ratio == null) return Number(a.ratio == null) - Number(b.ratio == null);
      return descending ? b.ratio - a.ratio : a.ratio - b.ratio;
    });
  const SortIcon = descending ? ArrowDown : ArrowUp;
  const sortButton = <button type="button" onClick={onSort}
    aria-label={`${t.sort} · ${copy.ratio} · ${descending ? t.descending : t.ascending}`}>
    {copy.ratio}<SortIcon size={13} aria-hidden="true" />
  </button>;

  return (
    <>
      <div className="holdings-liquidity-context">
        <div className="holdings-liquidity-window">
          <span>{copy.window(windowSize)}{sessionDate && <> · <time dateTime={sessionDate}>{shortTradeDate(sessionDate, locale)}</time></>}</span>
          <InfoPanel label={copy.helpTitle} locale={locale} triggerClassName="holdings-move-help holdings-liquidity-help"
            triggerContent={<Info size={14} aria-hidden="true" />}><p>{copy.help}</p></InfoPanel>
        </div>
        {availableSessions < windowSize && <span className="holdings-liquidity-coverage">{copy.partialWindow(availableSessions)}</span>}
        <div className="holdings-liquidity-mobile-sort holdings-column-heading">{sortButton}</div>
      </div>
      <HoldingsScroll count={ordered.length} label={copy.check}>
      <table role="table" className="holdings-table holdings-liquidity-table" aria-label={copy.check}>
        <colgroup>
          <col className="holdings-liquidity-col-stock" />
          <col className="holdings-liquidity-col-quantity" />
          <col className="holdings-liquidity-col-volume" />
          <col className="holdings-liquidity-col-ratio" />
          <col className="holdings-liquidity-col-traded" />
        </colgroup>
        <thead role="rowgroup"><tr role="row">
          <th role="columnheader" scope="col">{t.stock}</th>
          <th role="columnheader" scope="col" className="holdings-number">{copy.quantity}</th>
          <th role="columnheader" scope="col" className="holdings-number">{copy.volume}</th>
          <th role="columnheader" scope="col" className="holdings-number" aria-sort={descending ? "descending" : "ascending"}>
            <div className="holdings-column-heading">{sortButton}</div>
          </th>
          <th role="columnheader" scope="col" className="holdings-number">{copy.traded}</th>
        </tr></thead>
        <tbody role="rowgroup">
          {ordered.map(({ item, ratio }) => <LiquidityRow key={item.stock_id} item={item} ratio={ratio}
            data={rows[item.stock_id]} windowSize={windowSize} availableSessions={availableSessions} locale={locale} />)}
        </tbody>
      </table>
      </HoldingsScroll>
    </>
  );
}
