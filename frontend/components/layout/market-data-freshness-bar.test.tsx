/** @vitest-environment jsdom */
import { afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ComponentProps } from "react";
import { MarketDataFreshnessBar } from "./market-data-freshness-bar";
import { entryFreshness } from "@/test-fixtures/current-entry-fixtures";
const state = vi.hoisted(() => ({ status: "PRE_OPEN", timestamp: "2026-11-12T08:05:00Z" as string | null, refresh: vi.fn(async () => {}) }));
vi.mock("@/hooks/market/use-market-cache-coordinator", () => ({ useMarketCacheRefresh: () => state.refresh }));
vi.mock("@/hooks/market/use-market-data-freshness", async (original) => ({
  ...await original<typeof import("@/hooks/market/use-market-data-freshness")>(),
  useMarketDataFreshness: () => ({ data: { ...entryFreshness(), market_status: state.status, last_synced_at: state.timestamp }, isLoading: false, isError: false }),
}));
afterEach(() => { cleanup(); vi.useRealTimers(); vi.clearAllMocks(); });
function mount(props: ComponentProps<typeof MarketDataFreshnessBar>) {
  const client = new QueryClient();
  return { client, ...render(<QueryClientProvider client={client}>
    <MarketDataFreshnessBar {...props} />
  </QueryClientProvider>) };
}
it.each(["PRE_OPEN", "HOLIDAY", "POST_CLOSE"])("permits a client-cache refresh during %s without ingesting provider data", (status) => {
  state.status = status;
  const view = mount({ locale: "en" });
  const button = view.getByRole("button", { name: "Refresh market data" }) as HTMLButtonElement;
  expect(button.disabled).toBe(false);
  fireEvent.click(button);
  expect(state.refresh).toHaveBeenCalledOnce();
});
it("shows the age of the market publication alongside refresh", () => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-11-12T08:12:00Z"));
  const view = mount({ locale: "en" });
  expect(view.getByText("Last updated 7 minutes ago").getAttribute("datetime")).toBe(state.timestamp);
  expect(view.getByRole("button", { name: "Refresh market data" })).toBeTruthy();
});
it("keeps recovery available when no valid publication time is available", () => {
  state.status = "HOLIDAY";
  state.timestamp = null;
  const view = mount({ locale: "en" });
  expect(view.queryByRole("status")).toBeNull();
  expect(view.getByRole("button",{name:"Refresh market data"})).toBeTruthy();
  expect(view.container.textContent).toBe("");
  state.timestamp = "2026-11-12T08:05:00Z";
});

it.each(["updated", "unchanged", "failed"] as const)("announces the %s outcome when a page opts in", async (outcome) => {
  const view = mount({ refreshFeedback: { updated: "Updated", unchanged: "Unchanged", failed: "Failed" } });
  const baseline = entryFreshness();
  state.refresh.mockImplementationOnce(async () => {
    if (outcome === "failed") return;
    view.client.setQueryData(["market-freshness", "DSE"], {
      ...baseline,
      last_synced_at: outcome === "updated" ? "2026-11-12T09:05:00Z" : state.timestamp,
      market_sync_id: outcome === "updated" ? "new-publication" : baseline.market_sync_id,
    });
  });
  fireEvent.click(view.getByRole("button", { name: "Refresh market data" }));
  await waitFor(() => expect(view.getByRole("status").dataset.outcome).toBe(outcome));
});

it("reports an offline refresh as failed and retries once the browser reconnects", async () => {
  const view = mount({ refreshFeedback: { updated: "Updated", unchanged: "Unchanged", failed: "Failed" } });
  const online = vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
  try {
    const button = view.getByRole("button", { name: "Refresh market data" }) as HTMLButtonElement;
    fireEvent.click(button);
    expect(view.getByRole("status").textContent).toBe("Failed");
    expect(button.disabled).toBe(false);
    expect(state.refresh).not.toHaveBeenCalled();
    online.mockReturnValue(true);
    state.refresh.mockImplementationOnce(async () => {
      view.client.setQueryData(["market-freshness", "DSE"], { ...entryFreshness(), last_synced_at: state.timestamp });
    });
    fireEvent.click(button);
    await waitFor(() => expect(view.getByRole("status").textContent).toBe("Unchanged"));
  } finally {
    online.mockRestore();
  }
});
