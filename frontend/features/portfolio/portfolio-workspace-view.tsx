"use client";

import {
  AlertTriangle, ArrowRight, Eye,
} from "lucide-react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { DecisionPublicationLabel } from "@/components/ui/market-publication-label";
import { HoldingsTable } from "@/features/portfolio/components/holdings-table";
import type { HoldingsShortcut } from "@/features/portfolio/view-models/holdings-table";
import { PortfolioSummary } from "@/features/portfolio/components/portfolio-summary";
import { PortfolioHero } from "@/features/portfolio/components/portfolio-hero";
import { PortfolioNewsTimeline, type UpcomingFocus } from "@/features/portfolio/components/portfolio-news-timeline";
import { useAuth } from "@/features/auth/context/auth-context";
import { PortfolioPricePublication } from "@/features/portfolio/components/portfolio-price-publication";
import { AddHoldingModal } from "@/features/portfolio/components/add-holding-modal";
import { useAddHoldingModal } from "@/features/portfolio/hooks/use-add-holding-modal";
import {
  resolvePortfolioWorkspaceLoadState,
  usePortfolioWorkspace,
} from "@/features/portfolio/hooks/use-portfolio-workspace";
import { portfolioLanguage } from "@/features/portfolio/portfolio-language";
import {
  accountQuoteForPrice,
  countCompletedHoldings,
  financialTone,
  formatPortfolioMoney,
  formatSignedPercent,
} from "@/features/portfolio/view-models/portfolio-view-model";
import type {
  BackendPortfolioWorkspaceDto,
  PortfolioAttentionCode,
} from "@/lib/api/backend-api-types";
import { assertBackendAuthSession, getBackendAuthSessionVersion } from "@/lib/api/backend-api-client";
import { getPortfolioUpcomingEvents } from "@/lib/api/portfolio-api";
import type { AppLocale } from "@/lib/locale/app-locale";
import { buildStockDetailPath } from "@/lib/seo/stock-page-seo";

type PortfolioWorkspaceViewProps = { locale: AppLocale };

export function WatchlistToReview({ data, locale }: { data: BackendPortfolioWorkspaceDto; locale: AppLocale }) {
  const t = portfolioLanguage[locale];
  const items = data.watchlist_to_review.slice(0, 4);

  return (
    <section className="portfolio-panel portfolio-watchlist-review portfolio-watchlist-review-v2" aria-labelledby="portfolio-watchlist-title">
      <div className="portfolio-section-heading">
        <div className="portfolio-section-icon"><Eye size={17} /></div>
        <h2 id="portfolio-watchlist-title">{t.watchlist}</h2>
        <DecisionPublicationLabel decision={data.meta} locale={locale} />
      </div>
      {items.length ? (
        <div className="portfolio-ideas portfolio-ideas-v2">
          {items.map((item) => {
            const action = item.non_holder_action === "AVOID" ? "AVOID" : item.action;
            const quote = accountQuoteForPrice(item);
            const usableChange = quote && (item.price_status === "FINALIZED" || item.price_status === "PROVISIONAL");
            const change = usableChange ? quote.price_change_percent ?? null : null;
            const price = item.current_price;
            return (
            <Link className="portfolio-idea" href={buildStockDetailPath(item.exchange, item.symbol)} key={item.stock_id}>
              <div className="portfolio-idea-head">
                <span className="portfolio-symbol-tile is-compact">
                  <strong>{item.symbol}</strong>
                  <span>{item.name}</span>
                </span>
              </div>
              <p>{t.reasonLabels[item.reason_code] ?? item.reason_code.replaceAll("_", " ")}</p>
              <footer>
                <span className={`portfolio-status action-${action.toLowerCase()}`}>{t.actionLabels[action]}</span>
                {change != null && <span className={`portfolio-idea-change is-${financialTone(change)}`}>{formatSignedPercent(change)}</span>}
                <span>{formatPortfolioMoney(price, locale)}</span>
                <em>{t.viewStock}<ArrowRight size={13} /></em>
              </footer>
              <PortfolioPricePublication item={item} locale={locale} />
            </Link>
            );
          })}
        </div>
      ) : (
        <div className="portfolio-quiet-empty">{t.watchlistEmpty}</div>
      )}
    </section>
  );
}

export function PortfolioWorkspaceContent({
  data,
  locale,
}: PortfolioWorkspaceViewProps & { data: BackendPortfolioWorkspaceDto }) {
  const holdingsRef = useRef<HTMLElement | null>(null);
  const [shortcut, setShortcut] = useState<HoldingsShortcut | null>(null);
  const [eventFocus, setEventFocus] = useState<UpcomingFocus | null>(null);
  const { user, isAuthenticated } = useAuth();
  const authVersion = getBackendAuthSessionVersion();
  const ownedKey = useMemo(() => data.holdings.map(holding => holding.stock_id).sort().join(","), [data.holdings]);
  const upcoming = useQuery({
    queryKey: ["portfolio", "upcoming-events", user?.id, authVersion, data.meta.exchange, ownedKey],
    queryFn: ({ signal }) => {
      assertBackendAuthSession(authVersion);
      return getPortfolioUpcomingEvents(data.meta.exchange, signal);
    },
    enabled: isAuthenticated && Boolean(ownedKey),
    staleTime: 60_000,
    refetchInterval: 120_000,
    retry: 1,
  });
  const addHolding = useAddHoldingModal({
    watchlistItems: data.watchlist_items,
    publishedMarketDate: data.meta.published_market_date,
    dataState: data.meta.data_state,
    exchange: data.meta.exchange,
  });

  const completedCount = useMemo(() => countCompletedHoldings(data.watchlist_items), [data.watchlist_items]);

  const scrollToHoldings = useCallback(() => {
    holdingsRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, []);

  const focusIncomplete = useCallback(() => {
    setShortcut({ kind: "incomplete" });
    scrollToHoldings();
  }, [scrollToHoldings]);

  const handleAttentionSelect = useCallback((code: PortfolioAttentionCode | null, ids: string[]) => {
    setShortcut(code ? { kind: "alert", code, ids: new Set(ids) } : null);
    if (code) scrollToHoldings();
  }, [scrollToHoldings]);

  const clearAttentionFilter = useCallback(() => setShortcut(null), []);

  useEffect(() => {
    if (addHolding.highlightedStockId) clearAttentionFilter();
  }, [addHolding.highlightedStockId, clearAttentionFilter]);

  useEffect(() => {
    if (!addHolding.highlightedStockId || shortcut) return;
    const node = [...(holdingsRef.current?.querySelectorAll<HTMLElement>("[data-stock-id]") ?? [])]
      .find(row => row.dataset.stockId === addHolding.highlightedStockId);
    node?.scrollIntoView({ behavior: "instant", block: "nearest" });
    node?.querySelector<HTMLElement>(".holdings-menu-trigger")?.focus({ preventScroll: true });
  }, [addHolding.highlightedStockId, data.watchlist_items, shortcut]);

  return (
    <div className="portfolio-page portfolio-page-v2">
      <PortfolioHero
        completedCount={completedCount}
        data={data}
        locale={locale}
        nearestEvent={upcoming.data?.events[0]}
        onUpcomingSelect={id => {
          window.history.replaceState(window.history.state, "", `#${id}`);
          setEventFocus({ id });
        }}
        onAttentionSelect={handleAttentionSelect}
        onCompleteHoldings={focusIncomplete}
        selectedCode={shortcut?.kind === "alert" ? shortcut.code : null}
      />
      <HoldingsTable
        decisionDate={data.meta.decision_session_date}
        highlightedStockId={addHolding.highlightedStockId}
        items={data.watchlist_items}
        locale={locale}
        market={data.meta}
        onAddHolding={addHolding.openCreate}
        onEditHolding={addHolding.openExisting}
        onClearShortcut={clearAttentionFilter}
        sectionRef={holdingsRef}
        shortcut={shortcut}
      />
      <PortfolioSummary data={data} locale={locale}>
        <PortfolioNewsTimeline data={data} ownedKey={ownedKey} schedule={upcoming.data} scheduleLoading={upcoming.isPending}
          eventFocus={eventFocus} locale={locale} />
      </PortfolioSummary>
      <AddHoldingModal controller={addHolding} locale={locale} />
    </div>
  );
}

export function PortfolioWorkspaceView({ locale }: PortfolioWorkspaceViewProps) {
  const t = portfolioLanguage[locale];
  const query = usePortfolioWorkspace("DSE");
  const loadState = resolvePortfolioWorkspaceLoadState(query);

  if (loadState === "loading") {
    return (
      <div className="portfolio-page">
        <div className="portfolio-loading"><span /><p>{t.loading}</p></div>
      </div>
    );
  }

  if (loadState === "error" || !query.data) {
    return (
      <div className="portfolio-page">
        <div className="portfolio-error">
          <AlertTriangle size={24} />
          <h1>{t.error}</h1>
          <button onClick={() => void query.refetch()} type="button">{t.retry}</button>
        </div>
      </div>
    );
  }

  return <PortfolioWorkspaceContent data={query.data} locale={locale} />;
}
