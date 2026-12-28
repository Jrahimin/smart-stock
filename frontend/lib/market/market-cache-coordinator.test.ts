import { describe, expect, it, vi, beforeEach } from "vitest";

import * as backendApi from "@/lib/api/backend-api-client";
import {
  MARKET_TANSTACK_QUERY_ROOTS,
  setMarketFreshnessGeneration,
  syncMarketClientCachesOnBackendUpdate,
  invalidateMarketClientCaches,
} from "@/lib/market/market-cache-coordinator";

describe("isMarketApiCacheUrl", () => {
  it("matches market intelligence paths and stock market subresources", () => {
    expect(backendApi.isMarketApiCacheUrl("http://localhost:8000/api/v1/dashboard/movers?exchange=DSE")).toBe(true);
    expect(backendApi.isMarketApiCacheUrl("http://localhost:8000/api/v1/market/universe-rows?exchange=DSE")).toBe(true);
    expect(backendApi.isMarketApiCacheUrl("http://localhost:8000/api/v1/stock-details/DSE/GP/workspace")).toBe(true);
    expect(backendApi.isMarketApiCacheUrl("http://localhost:8000/api/v1/stocks/abc/prices?limit=100")).toBe(true);
  });

  it("does not match non-market paths", () => {
    expect(backendApi.isMarketApiCacheUrl("http://localhost:8000/api/v1/stocks/search?q=gp")).toBe(false);
    expect(backendApi.isMarketApiCacheUrl("http://localhost:8000/api/v1/wealth/snapshot")).toBe(false);
  });
});

describe("market cache coordinator sync path", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("clears market IndexedDB entries before TanStack invalidation", async () => {
    const clearMarketSpy = vi.spyOn(backendApi, "clearMarketBackendApiCache").mockResolvedValue();
    const clearAllSpy = vi.spyOn(backendApi, "clearBackendApiCache").mockResolvedValue();
    const invalidateSpy = vi.fn().mockResolvedValue(undefined);
    const queryClient = {
      invalidateQueries: invalidateSpy,
    } as unknown as import("@tanstack/react-query").QueryClient;

    await syncMarketClientCachesOnBackendUpdate(queryClient);

    expect(clearMarketSpy).toHaveBeenCalledTimes(1);
    expect(clearAllSpy).not.toHaveBeenCalled();
    expect(invalidateSpy).toHaveBeenCalled();
    expect(clearMarketSpy.mock.invocationCallOrder[0]).toBeLessThan(invalidateSpy.mock.invocationCallOrder[0]!);
  });

  it("manual refresh still clears all IndexedDB entries", async () => {
    const clearMarketSpy = vi.spyOn(backendApi, "clearMarketBackendApiCache").mockResolvedValue();
    const clearAllSpy = vi.spyOn(backendApi, "clearBackendApiCache").mockResolvedValue();
    const invalidateSpy = vi.fn().mockResolvedValue(undefined);
    const queryClient = {
      invalidateQueries: invalidateSpy,
    } as unknown as import("@tanstack/react-query").QueryClient;

    await invalidateMarketClientCaches(queryClient);

    expect(clearAllSpy).toHaveBeenCalledTimes(1);
    expect(clearMarketSpy).not.toHaveBeenCalled();
    expect(invalidateSpy).toHaveBeenCalled();
  });

  it("sync path clears only market IndexedDB entries, not unrelated default-scope caches", async () => {
    const clearMarketSpy = vi.spyOn(backendApi, "clearMarketBackendApiCache").mockResolvedValue();
    const clearAllSpy = vi.spyOn(backendApi, "clearBackendApiCache").mockResolvedValue();
    const queryClient = {
      invalidateQueries: vi.fn().mockResolvedValue(undefined),
    } as unknown as import("@tanstack/react-query").QueryClient;

    await syncMarketClientCachesOnBackendUpdate(queryClient);

    expect(clearMarketSpy).toHaveBeenCalledTimes(1);
    expect(clearAllSpy).not.toHaveBeenCalled();
  });

  it("syncs again when another snapshot is published while a sync is running", async () => {
    vi.spyOn(backendApi, "clearMarketBackendApiCache").mockResolvedValue();
    let finishFirst!: () => void;
    const firstRefetch = new Promise<void>((resolve) => { finishFirst = resolve; });
    const invalidateSpy = vi.fn().mockReturnValueOnce(firstRefetch).mockResolvedValue(undefined);
    const queryClient = { invalidateQueries: invalidateSpy } as unknown as import("@tanstack/react-query").QueryClient;

    const first = syncMarketClientCachesOnBackendUpdate(queryClient);
    await vi.waitFor(() => expect(invalidateSpy).toHaveBeenCalledTimes(MARKET_TANSTACK_QUERY_ROOTS.length));
    setMarketFreshnessGeneration("quote-2|decision-1|CURRENT");
    const second = syncMarketClientCachesOnBackendUpdate(queryClient);
    finishFirst();
    await Promise.all([first, second]);

    expect(invalidateSpy).toHaveBeenCalledTimes(MARKET_TANSTACK_QUERY_ROOTS.length * 2);
  });

  it("runs one sync when two callers report the same snapshot", async () => {
    vi.spyOn(backendApi, "clearMarketBackendApiCache").mockResolvedValue();
    const invalidateSpy = vi.fn().mockResolvedValue(undefined);
    const queryClient = { invalidateQueries: invalidateSpy } as unknown as import("@tanstack/react-query").QueryClient;

    await Promise.all([
      syncMarketClientCachesOnBackendUpdate(queryClient),
      syncMarketClientCachesOnBackendUpdate(queryClient),
    ]);

    expect(invalidateSpy).toHaveBeenCalledTimes(MARKET_TANSTACK_QUERY_ROOTS.length);
  });
});
