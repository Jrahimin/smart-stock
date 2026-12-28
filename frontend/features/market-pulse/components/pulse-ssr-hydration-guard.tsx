"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef } from "react";

import type { MarketPulseCorePayload } from "@/lib/api/pulse-server";
import { useMarketDataFreshness } from "@/hooks/market/use-market-data-freshness";
import { shouldInvalidatePulseSsrSeed } from "@/features/market-pulse/lib/market-pulse-query-state";
import { setMarketFreshnessGeneration, syncMarketClientCachesOnBackendUpdate } from "@/lib/market/market-cache-coordinator";
import { freshnessGenerationToken } from "@/lib/market/market-generation";

type PulseSsrHydrationGuardProps = {
  initialCore: MarketPulseCorePayload;
};

/**
 * One-shot TanStack invalidation when live freshness disagrees with the SSR seed.
 */
export function PulseSsrHydrationGuard({ initialCore }: PulseSsrHydrationGuardProps) {
  const queryClient = useQueryClient();
  const hasInvalidatedRef = useRef(false);
  const { data: freshness } = useMarketDataFreshness("DSE", { refetchInterval: false });

  useEffect(() => {
    if (
      !shouldInvalidatePulseSsrSeed(
        initialCore,
        freshness?.market_sync_id ?? freshness?.last_synced_at,
        hasInvalidatedRef.current,
      )
    ) {
      return;
    }

    hasInvalidatedRef.current = true;
    // Same generation as the app coordinator reports, so both share one sync.
    setMarketFreshnessGeneration(freshnessGenerationToken(freshness));
    void syncMarketClientCachesOnBackendUpdate(queryClient);
  }, [freshness, initialCore, queryClient]);

  return null;
}
