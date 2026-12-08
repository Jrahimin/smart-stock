import { backendApiGet, backendApiPut } from "@/lib/api/backend-api-client";
import type { BackendPortfolioWorkspaceDto, ExchangeCode } from "@/lib/api/backend-api-types";
import type { NoticeDateBasis, NoticePage, NoticeRange, NoticeTag, ScheduledNoticeKind } from "@/features/news-timeline/news-timeline-types";

const NO_STORE = { cache: "no-store" } as RequestInit;

export type PortfolioEmailPreferenceDto = {
  enabled: boolean;
  locale: "en" | "bn";
};

export type PortfolioLiquidityDto = {
  window_size: number;
  available_sessions: number;
  session_date: string | null;
  rows: Record<string, PortfolioLiquidityRowDto>;
};

export type PortfolioLiquidityRowDto = {
  median_volume: string | null;
  volume_observations: number;
  traded_sessions: number;
  trading_observations: number;
};

export type PortfolioUpcomingEventDto = {
  stock_id: string;
  symbol: string;
  kind: ScheduledNoticeKind;
  date: string;
  source_url: string | null;
  title: string | null;
  announcement: string | null;
  notice_id?: string | null;
  notice_basis?: NoticeDateBasis | null;
  notice_date?: string | null;
};

export type PortfolioUpcomingEventsDto = {
  status: "AVAILABLE" | "UNAVAILABLE" | "NO_HOLDINGS";
  events: PortfolioUpcomingEventDto[];
  latest_recorded_date?: string | null;
};

export function getPortfolioWorkspace(exchange: ExchangeCode = "DSE") {
  return backendApiGet<BackendPortfolioWorkspaceDto>(
    "/portfolio/workspace",
    { exchange },
    NO_STORE,
  );
}

export function savePortfolioCash(payload: { portfolio_cash_bdt: string; expected_portfolio_cash_bdt: string }) {
  return backendApiPut<{ portfolio_cash_bdt: string }>("/portfolio/cash", payload, NO_STORE);
}

export function getPortfolioLiquidity(exchange: ExchangeCode, signal: AbortSignal) {
  return backendApiGet<PortfolioLiquidityDto>("/portfolio/liquidity", { exchange }, { ...NO_STORE, signal });
}

export function getPortfolioUpcomingEvents(exchange: ExchangeCode, signal: AbortSignal) {
  return backendApiGet<PortfolioUpcomingEventsDto>("/portfolio/upcoming-events", { exchange }, { ...NO_STORE, signal });
}

export function getPortfolioNewsTimeline(exchange: ExchangeCode, filters: {
  range: NoticeRange;
  tags: NoticeTag[];
  ticker?: string;
  q: string;
  cursor: string | null;
}, signal: AbortSignal) {
  const { tags, ...params } = filters;
  return backendApiGet<NoticePage>("/portfolio/news-timeline", { exchange, ...params, tag: tags.join(",") }, { ...NO_STORE, signal });
}

export function getPortfolioEmailPreference() {
  return backendApiGet<PortfolioEmailPreferenceDto>("/portfolio/email-preference", undefined, NO_STORE);
}

export function savePortfolioEmailPreference(payload: PortfolioEmailPreferenceDto) {
  return backendApiPut<PortfolioEmailPreferenceDto>("/portfolio/email-preference", payload, NO_STORE);
}
