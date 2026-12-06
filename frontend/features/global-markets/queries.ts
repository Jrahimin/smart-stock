"use client";

import { useQuery } from "@tanstack/react-query";
import { backendApiGetFresh } from "@/lib/api/backend-api-client";
import type { Currency, History, Overview, Period } from "./market-data";

export function useMarketOverview(initial?: Overview | null) {
  return useQuery({
    queryKey: ["global-markets", "overview"],
    queryFn: ({ signal }) =>
      backendApiGetFresh<Overview>("/global-markets/overview", undefined, { signal }),
    initialData: initial ?? undefined,
    staleTime: 60_000,
    refetchInterval: 90_000,
    retry: 1,
  });
}
export function useMarketHistory(slug: string | null, period: Period, currency: Currency) {
  return useQuery({
    queryKey: ["global-markets", "history", slug, period, currency],
    queryFn: ({ signal }) =>
      backendApiGetFresh<History>("/global-markets/history/" + slug, { period, currency }, { signal }),
    enabled: Boolean(slug),
    staleTime: 300_000,
    retry: 1,
  });
}
