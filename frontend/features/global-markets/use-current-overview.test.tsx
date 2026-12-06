// @vitest-environment jsdom
import { act, renderHook } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { useCurrentOverview } from "./use-current-overview";
import type { Overview, Quote } from "./market-data";

it.each([
  { status: "fresh", nextStatus: "stale", amount: null },
  { status: "closed", nextStatus: "awaiting_quote", amount: "42" },
] as const)("updates a cached $status valuation at its deadline", ({ status, nextStatus, amount }) => {
  vi.useFakeTimers();
  const time = Date.UTC(2026, 11, 2);
  vi.setSystemTime(time);
  const quote: Quote = {
    slug: "gold",
    currency: "USD",
    unit: "troy_oz",
    symbol: "XAU",
    category: "metal",
    price: "100",
    freshness: status,
    quality: "sample",
    source_url: "",
    provider: "Gold-API",
    as_of: new Date(time).toISOString(),
    verified_at: null,
    valid_until: new Date(time + 60000).toISOString(),
    vat: null,
    change_pct: null,
    sparkline: [],
  };
  const data: Overview = {
    assets: [quote],
    generated_at: quote.as_of!,
    bajus_public: false,
    bhori_grams: "11.664",
    gold_rates: [
      {
        purity: "22k",
        per_gram: null,
        per_bhori: null,
        spot_per_gram: "42",
        spot_per_bhori: "490",
        difference_per_gram: null,
        official: null,
      },
    ],
  };
  const hook = renderHook(() => useCurrentOverview(data));
  try {
    expect(hook.result.current?.gold_rates[0].spot_per_gram).toBe("42");
    act(() => vi.advanceTimersByTime(60001));
    expect(hook.result.current?.assets[0].freshness).toBe(nextStatus);
    expect(hook.result.current?.gold_rates[0].spot_per_gram).toBe(amount);
    expect(data.assets[0].freshness).toBe(status);
  } finally {
    hook.unmount();
    vi.useRealTimers();
  }
});
