/** @vitest-environment jsdom */
import { type ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { useMarketPulse } from "./use-market-pulse";
import { useMarketCacheSyncCoordinator } from "@/hooks/market/use-market-cache-coordinator";
import type { BackendMarketBriefingDto, BackendMarketFreshnessDto } from "@/lib/api/backend-api-types";
import type { BackendMarketPulseSummaryDto } from "@/lib/api/market-pulse-api";
import { ENTRY_NOW, entryFreshness, entryWorkspace } from "@/test-fixtures/current-entry-fixtures";
import { order4SurfaceFixture } from "@/test-fixtures/order4-surface-fixtures";

const requests = vi.hoisted(() => ({ summary: vi.fn(), briefing: vi.fn(), freshness: vi.fn(), stored: vi.fn() }));
vi.mock("@/features/market-pulse/lib/market-pulse-storage", () => ({ readMarketPulseSnapshot: () => requests.stored(), writeMarketPulseSnapshot: vi.fn() }));
vi.mock("@/lib/api/market-pulse-api", () => ({
  getMarketPulseSummary: (...args: unknown[]) => requests.summary(...args),
  getMarketPulseBriefing: (...args: unknown[]) => requests.briefing(...args),
}));
vi.mock("@/lib/api/market-data-api", () => ({ getMarketFreshness: () => requests.freshness() }));

const EMPTY_VISIT = { lastSyncedAt: null, decisionSessionDate: null, scoreVersion: null, decisionTaxonomyVersion: null, focusStockIds: [], scores: {}, recommendations: {}, alertIds: [] };
const DECISION_DATE = "2026-11-10";

const freshness = (quote = "quote-1", patch: object = {}) =>
  ({ ...entryFreshness(), market_sync_id: quote, quote_generation_id: undefined, decision_session_date: DECISION_DATE, ...patch }) as BackendMarketFreshnessDto;

function summary(quote = "quote-1", decision = "decision-1") {
  const pulse = order4SurfaceFixture().pulse;
  for (const stock of [...pulse.focus_stocks, ...pulse.monitor_candidates]) {
    stock.entry_applicability = { ...entryWorkspace().decision_support.entry_applicability } as never;
    stock.display_quote!.current_price = 100;
  }
  return { ...pulse, quote_generation_id: quote, decision_generation_id: decision, market_sync_id: decision } as unknown as BackendMarketPulseSummaryDto;
}
const briefing = {
  decision_generation_id: "decision-1", market_sync_id: "decision-1", decision_status: "CURRENT",
  story: { headline: "Mixed market", explanation: "", tone: "neutral", metrics: [] },
  state: { dimensions: [], overall_label: "Selective Opportunity", overall_tone: "info" },
  money_flow: { inflows: [], outflows: [] },
  opportunity_score: { score: 60, label: "Selective", history: [], previous_session: null, weekly_average: null, trend_label: null },
  playbook: { question: "What to watch?", items: [] }, high_priority: null,
  leadership: { cards: [], fresh_buy_signals: [], narrative: "", fresh_new_count: 0, fresh_upgraded_count: 0 },
  summary: { text: "Selective.", tone: "neutral", highlights: [], trading_environment: null },
} as unknown as BackendMarketBriefingDto;

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (error: Error) => void;
  const promise = new Promise<T>((yes, no) => { resolve = yes; reject = no; });
  return { promise, resolve, reject };
}
const settle = (ms = 50) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });

function open() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
  const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
  const hook = renderHook(() => { useMarketCacheSyncCoordinator(); return useMarketPulse({ locale: "en" }); }, { wrapper });
  return { client, page: () => hook.result.current };
}
const publish = (client: QueryClient) => act(async () => {
  void client.invalidateQueries({ queryKey: ["market-freshness"] });
  await vi.advanceTimersByTimeAsync(50);
});

beforeEach(() => {
  vi.useFakeTimers(); vi.setSystemTime(ENTRY_NOW);
  requests.freshness.mockResolvedValue(freshness());
  requests.summary.mockResolvedValue(summary());
  requests.briefing.mockResolvedValue(briefing);
  requests.stored.mockReturnValue(EMPTY_VISIT);
});
afterEach(() => { cleanup(); vi.useRealTimers(); vi.resetAllMocks(); });

describe("a new price snapshot for the same decision", () => {
  it("keeps the page while the new answer loads, without claiming entry timing from the old price", async () => {
    const { client, page } = open();
    await settle();
    expect(page().model?.focusStocks[0].entryApplicability?.status).toBe("APPLICABLE");

    const next = deferred<BackendMarketPulseSummaryDto>();
    requests.freshness.mockResolvedValue(freshness("quote-2"));
    requests.summary.mockReturnValue(next.promise);
    await publish(client);

    expect(page()).toMatchObject({ showFullPageLoader: false, showUnavailable: false, showRefreshWarning: false });
    expect(page().model?.focusStocks).toHaveLength(1);
    expect(page().model?.focusStocks[0].entryApplicability).toBeNull();

    await act(async () => { next.resolve(summary("quote-2")); await vi.advanceTimersByTimeAsync(50); });
    expect(page().model?.focusStocks[0].entryApplicability?.status).toBe("APPLICABLE");
  });

  it("keeps the page and says so when the new answer fails to load", async () => {
    const { client, page } = open();
    await settle();
    requests.freshness.mockResolvedValue(freshness("quote-2"));
    requests.summary.mockRejectedValue(new Error("network"));
    await publish(client);
    expect(page()).toMatchObject({ showFullPageLoader: false, showUnavailable: false, showRefreshWarning: false });

    await settle(2_000);
    expect(page()).toMatchObject({ showFullPageLoader: false, showUnavailable: false, showRefreshWarning: true, showPersonalizationWarning: false });
    expect(page().model?.focusStocks[0].entryApplicability).toBeNull();
  });

  it("catches up at once when the answer is newer than the known snapshot", async () => {
    const { client, page } = open();
    await settle();
    requests.freshness.mockClear().mockResolvedValue(freshness("quote-2"));
    requests.summary.mockResolvedValue(summary("quote-2"));
    await act(async () => { void client.refetchQueries({ queryKey: ["market-pulse-summary"] }); await vi.advanceTimersByTimeAsync(50); });

    expect(requests.freshness).toHaveBeenCalledTimes(1);
    expect(page()).toMatchObject({ showFullPageLoader: false, showUnavailable: false });
    expect(page().model?.focusStocks[0].entryApplicability?.status).toBe("APPLICABLE");
  });
});

describe("a different decision", () => {
  it("never shows the previous decision while the new one loads", async () => {
    const { client, page } = open();
    await settle();
    requests.freshness.mockResolvedValue(freshness("quote-1", { decision_generation_id: "decision-2" }));
    requests.summary.mockReturnValue(deferred<BackendMarketPulseSummaryDto>().promise);
    await publish(client);

    expect(page().model).toBeNull();
    expect(page()).toMatchObject({ showFullPageLoader: true, showUnavailable: false });
  });

  it("drops a withdrawn decision", async () => {
    const { client, page } = open();
    await settle();
    requests.freshness.mockResolvedValue(freshness("quote-1", { decision_generation_id: null, decision_status: "UNAVAILABLE" }));
    requests.summary.mockReturnValue(deferred<BackendMarketPulseSummaryDto>().promise);
    await publish(client);

    expect(page().model).toBeNull();
  });
});

describe("first load", () => {
  it("waits for freshness instead of saying unavailable when the summary arrives first", async () => {
    const pending = deferred<BackendMarketFreshnessDto>();
    requests.freshness.mockReturnValue(pending.promise);
    const { page } = open();
    await settle();
    expect(page()).toMatchObject({ showFullPageLoader: true, showUnavailable: false });

    await act(async () => { pending.resolve(freshness()); await vi.advanceTimersByTimeAsync(50); });
    expect(page().model?.focusStocks).toHaveLength(1);
  });

  it("asks again when a stored answer turns out to be behind the published snapshot", async () => {
    requests.freshness.mockResolvedValue(freshness("quote-2"));
    requests.summary.mockResolvedValueOnce(summary("quote-1")).mockResolvedValue(summary("quote-2"));
    const { page } = open();
    await settle();
    expect(page()).toMatchObject({ showFullPageLoader: false, showUnavailable: false });

    await settle(4_000);
    expect(page().model?.focusStocks[0].entryApplicability?.status).toBe("APPLICABLE");
    expect(requests.summary).toHaveBeenCalledTimes(2);
  });

  it("stops asking when the two never agree", async () => {
    requests.freshness.mockResolvedValue(freshness("quote-2"));
    const { page } = open();
    await settle(60_000);
    expect(requests.summary.mock.calls.length).toBeLessThanOrEqual(3);
    expect(requests.freshness.mock.calls.length).toBeLessThanOrEqual(3);
    expect(page().model?.focusStocks).toHaveLength(1);
  });

  it("recovers by itself from one dropped connection", async () => {
    requests.summary.mockRejectedValueOnce(new TypeError("Failed to fetch"));
    const { page } = open();
    await settle();
    expect(page()).toMatchObject({ showFullPageLoader: true, showUnavailable: false });
    await settle(2_000);
    expect(page().model?.focusStocks).toHaveLength(1);
  });

  it("says unavailable when freshness cannot be loaded", async () => {
    requests.freshness.mockRejectedValue(new Error("network"));
    const { page } = open();
    await settle();
    expect(page()).toMatchObject({ showFullPageLoader: false, showUnavailable: true });
  });
});

describe("personal request", () => {
  const visit = (decisionSessionDate: string | null, lastSyncedAt = "2026-11-10T05:00:00Z") =>
    ({ ...EMPTY_VISIT, decisionSessionDate, lastSyncedAt });
  const personalCalls = () => requests.summary.mock.calls.filter(([params]) => params.previousSnapshot);

  it("is not sent on a first visit", async () => {
    open();
    await settle();
    expect(personalCalls()).toHaveLength(0);
    expect(requests.briefing).toHaveBeenCalledTimes(1);
  });

  it("is not sent again for a decision the reader has already seen", async () => {
    requests.stored.mockReturnValue(visit(DECISION_DATE));
    open();
    await settle();
    expect(personalCalls()).toHaveLength(0);
  });

  it("compares with the decision seen last time, even if that visit was during a later session", async () => {
    // Seen on 10 Nov at 11:00, when the page still showed the 9 Nov decision.
    requests.stored.mockReturnValue(visit("2026-11-09"));
    open();
    await settle();
    expect(personalCalls().length).toBeGreaterThan(0);
    for (const [params] of personalCalls()) {
      expect(params.previousSnapshot).toMatchObject({ decision_session_date: "2026-11-09" });
    }
  });
});
