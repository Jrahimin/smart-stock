"use client";

import { freshnessGenerationToken } from "@/lib/market/market-generation";
import { useEffect, useMemo, useRef, useState } from "react";
import { useCurrentEntryBoundary } from "@/hooks/market/use-current-entry-boundary";
import { useQuery, useQueryClient } from "@tanstack/react-query";

import { readMarketPulseSnapshot, writeMarketPulseSnapshot } from "@/features/market-pulse/lib/market-pulse-storage";
import {
  buildMarketPulseSnapshotFromDto,
  buildMarketPulseViewModel,
} from "@/features/market-pulse/view-models/market-pulse-view-model";
import {
  getMarketPulseBriefing,
  getMarketPulseSummary,
  type BackendMarketPulseSummaryDto,
} from "@/lib/api/market-pulse-api";
import type { BackendMarketPulseDto, BackendMarketPulsePreviousSnapshotDto } from "@/lib/api/backend-api-types";
import type { MarketPulseCorePayload } from "@/lib/api/pulse-server";
import type { AppLocale } from "@/lib/locale/app-locale";
import { DEFAULT_LOCALE } from "@/lib/locale/app-locale";
import { useMarketCacheRefresh } from "@/hooks/market/use-market-cache-coordinator";
import { useMarketDataFreshness } from "@/hooks/market/use-market-data-freshness";
import { getMarketRefetchIntervalMs, getMarketStaleTimeMs } from "@/lib/market/market-cache-policy";
import { pulseRetryDelayMs, shouldRetryPulse } from "@/lib/market/universe-cache-retry";
import {
  buildPulseSummaryQueryKey,
  PULSE_ANONYMOUS_BRIEFING_QUERY_KEY,
  PULSE_ANONYMOUS_SUMMARY_QUERY_KEY,
} from "@/lib/market/pulse-query-keys";
import {
  holdSameDecisionSummary,
  resolveMarketPulseBriefing,
  resolveMarketPulseBriefingFlags,
  resolveMarketPulsePresentationFlags,
  resolveMarketPulseSummary,
  shouldWriteMarketPulseSnapshot,
} from "@/features/market-pulse/lib/market-pulse-query-state";

/** Lets the app-wide sync finish first; this only catches what it could not see. */
const STALE_ANSWER_REFETCH_DELAY_MS = 3_000;

/** Without a visit to compare, the personal key is the shared one; ignore its state. */
const NO_PERSONAL_QUERY = { data: undefined, isLoading: false, isSuccess: false, isError: false, isFetching: false };

/** Null when the reader already saw this decision: there is nothing new to compare. */
function toApiPreviousSnapshot(
  stored: ReturnType<typeof readMarketPulseSnapshot>,
  currentDecisionDate: string | null | undefined,
): BackendMarketPulsePreviousSnapshotDto | null {
  if (!stored.lastSyncedAt) {
    return null;
  }

  const seenDecisionDate = stored.decisionSessionDate ?? stored.lastSyncedAt.slice(0, 10);
  if (currentDecisionDate && seenDecisionDate >= currentDecisionDate) {
    return null;
  }

  return {
    last_synced_at: stored.lastSyncedAt,
    decision_session_date: stored.decisionSessionDate,
    score_version: stored.scoreVersion,
    decision_taxonomy_version: stored.decisionTaxonomyVersion,
    focus_stock_ids: stored.focusStockIds,
    scores: stored.scores,
    recommendations: stored.recommendations,
    alert_ids: stored.alertIds,
  };
}

function buildPulseDtoFromSummary(
  summary: BackendMarketPulseSummaryDto,
  briefing: BackendMarketPulseDto["briefing"] | null | undefined,
): BackendMarketPulseDto {
  return {
    ...summary,
    briefing: briefing ?? null,
    today_insight: null,
    changes: [],
    market_movers: { gainers: [], losers: [] },
  };
}

export type MarketPulseHookResult = {
  model: ReturnType<typeof buildMarketPulseViewModel> | null;
  showFullPageLoader: boolean;
  showUnavailable: boolean;
  showPersonalizationWarning: boolean;
  showRefreshWarning: boolean;
  isBriefingLoading: boolean;
  sectionLoading: { focus: boolean };
  isError: boolean;
  refetch: () => void;
};

export function useMarketPulse(options?: {
  initialCore?: MarketPulseCorePayload | null;
  locale?: AppLocale;
}): MarketPulseHookResult {
  const queryClient = useQueryClient();
  const initialCore = options?.initialCore ?? null;
  const locale = options?.locale ?? DEFAULT_LOCALE;
  const refreshMarketCaches = useMarketCacheRefresh();
  const freshnessQuery = useMarketDataFreshness("DSE", {
    refetchInterval: false,
    initialData: initialCore?.freshness ?? undefined,
    initialDataUpdatedAt: initialCore?.fetchedAt,
  });
  const staleTime = getMarketStaleTimeMs(freshnessQuery.data);
  const refetchInterval = getMarketRefetchIntervalMs(freshnessQuery.data);
  const freshnessLastSyncedAt = freshnessQuery.data?.last_synced_at ?? null;
  const freshnessGeneration = freshnessGenerationToken(freshnessQuery.data);

  const [storedSnapshot] = useState(readMarketPulseSnapshot);
  const currentDecisionDate = freshnessQuery.data?.decision_session_date;
  const previousSnapshot = useMemo(
    () => toApiPreviousSnapshot(storedSnapshot, currentDecisionDate),
    [storedSnapshot, currentDecisionDate],
  );
  const hasPersonalizationInputs = Boolean(previousSnapshot);
  const personalizedSummaryKey = buildPulseSummaryQueryKey({ exchange: "DSE", previousSnapshot });

  const anonymousSummaryQuery = useQuery({
    queryKey: PULSE_ANONYMOUS_SUMMARY_QUERY_KEY,
    queryFn: ({ queryKey }) =>
      getMarketPulseSummary({
        fresh: queryClient.getQueryData(queryKey) !== undefined,
        exchange: "DSE",
        previousSnapshot: null,
      }),
    staleTime,
    refetchInterval,
    retry: shouldRetryPulse,
    retryDelay: pulseRetryDelayMs,
    initialData: initialCore?.summary ?? undefined,
    initialDataUpdatedAt: initialCore?.fetchedAt,
  });

  const personalizedQuery = useQuery({
    queryKey: personalizedSummaryKey,
    queryFn: ({ queryKey }) =>
      getMarketPulseSummary({
        fresh: queryClient.getQueryData(queryKey) !== undefined,
        exchange: "DSE",
        previousSnapshot,
      }),
    staleTime,
    refetchInterval,
    retry: shouldRetryPulse,
    retryDelay: pulseRetryDelayMs,
    enabled: hasPersonalizationInputs && !freshnessQuery.isPending,
  });
  const personalizedSummaryQuery = hasPersonalizationInputs ? personalizedQuery : NO_PERSONAL_QUERY;

  const { anonymousSummary, personalizedSummary, resolvedSummary, summaryOwner } = resolveMarketPulseSummary(
    initialCore,
    anonymousSummaryQuery,
    personalizedSummaryQuery,
    freshnessGeneration,
  );

  const { heldSummary, heldOwner } = holdSameDecisionSummary(personalizedSummary, anonymousSummary, freshnessGeneration);
  const displayedSummary = resolvedSummary ?? heldSummary;
  const displayedOwner = summaryOwner ?? heldOwner;

  const boundedSummary = useCurrentEntryBoundary(displayedSummary, freshnessQuery.isError ? undefined : freshnessQuery.data,
    displayedOwner === "personalized" ? personalizedSummaryKey : PULSE_ANONYMOUS_SUMMARY_QUERY_KEY);

  // Freshness and the summary are polled separately, so either can be behind.
  // Ask again for the older one, once per disagreement.
  const catchUpAttempts = useRef(new Set<string>());
  const answerDisagrees = Boolean(freshnessGeneration && anonymousSummary) && !resolvedSummary;
  const answerIsNewer = anonymousSummaryQuery.dataUpdatedAt > freshnessQuery.dataUpdatedAt;
  const isCatchingUp = anonymousSummaryQuery.isFetching || freshnessQuery.isFetching;
  const disagreement = [answerIsNewer, freshnessGeneration, anonymousSummary?.quote_generation_id,
    anonymousSummary?.decision_generation_id, anonymousSummary?.decision_status].join("/");
  useEffect(() => {
    if (!answerDisagrees || isCatchingUp || catchUpAttempts.current.has(disagreement)) return;
    const catchUp = () => {
      catchUpAttempts.current.add(disagreement);
      const queryKey = answerIsNewer ? ["market-freshness", "DSE"] : PULSE_ANONYMOUS_SUMMARY_QUERY_KEY;
      void queryClient.invalidateQueries({ queryKey, exact: true }, { cancelRefetch: false });
    };
    if (answerIsNewer) {
      catchUp();
      return;
    }
    const timer = window.setTimeout(catchUp, STALE_ANSWER_REFETCH_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [answerDisagrees, answerIsNewer, disagreement, isCatchingUp, queryClient]);

  const anonymousBriefingQuery = useQuery({
    queryKey: PULSE_ANONYMOUS_BRIEFING_QUERY_KEY,
    queryFn: () =>
      getMarketPulseBriefing({ exchange: "DSE" }),
    staleTime,
    refetchInterval,
    retry: shouldRetryPulse,
    retryDelay: pulseRetryDelayMs,
    enabled: Boolean(displayedSummary),
    initialData: initialCore?.briefing ?? undefined,
    initialDataUpdatedAt: initialCore?.fetchedAt,
  });

  const { resolvedBriefing } = resolveMarketPulseBriefing(
    initialCore,
    anonymousBriefingQuery,
    freshnessGeneration,
    displayedSummary?.decision_generation_id,
    !resolvedSummary && Boolean(heldSummary),
  );

  const { isBriefingLoading, isBriefingError } =
    resolveMarketPulseBriefingFlags(resolvedBriefing, anonymousBriefingQuery);

  const pulseDto = useMemo<BackendMarketPulseDto | null>(() => {
    if (!boundedSummary) return null;
    return buildPulseDtoFromSummary(boundedSummary, resolvedBriefing);
  }, [resolvedBriefing, boundedSummary]);

  const model = useMemo(
    () => (pulseDto ? buildMarketPulseViewModel(pulseDto, locale) : null),
    [locale, pulseDto],
  );

  const {
    anonymousSettled,
    showFullPageLoader,
    showUnavailable,
    showPersonalizationWarning,
    sectionLoading,
  } = resolveMarketPulsePresentationFlags(
    anonymousSummary,
    displayedSummary,
    anonymousSummaryQuery,
    personalizedSummaryQuery,
    freshnessGeneration,
    freshnessQuery.isPending,
  );

  useEffect(() => {
    const lastSyncedAt = freshnessQuery.data?.last_synced_at;
    if (
      !shouldWriteMarketPulseSnapshot({
        hasPersonalizationInputs,
        anonymousSettled,
        anonymousSummary,
        personalizedSummaryQuerySuccess: personalizedSummaryQuery.isSuccess,
        personalizedSummary,
        lastSyncedAt: freshnessGeneration,
        resolvedSummary,
      })
    ) {
      return;
    }

    const summaryForSnapshot = hasPersonalizationInputs ? personalizedSummary : anonymousSummary;
    if (!summaryForSnapshot) {
      return;
    }

    writeMarketPulseSnapshot({
      ...buildMarketPulseSnapshotFromDto(buildPulseDtoFromSummary(summaryForSnapshot, resolvedBriefing)),
      lastSyncedAt: lastSyncedAt!,
    });
  }, [
    anonymousSettled,
    anonymousSummary,
    resolvedBriefing,
    freshnessQuery.data?.last_synced_at,
    freshnessQuery.data?.market_sync_id,
    freshnessGeneration,
    hasPersonalizationInputs,
    personalizedSummary,
    personalizedSummaryQuery.isSuccess,
    resolvedSummary,
  ]);

  const showRefreshWarning = !resolvedSummary && Boolean(heldSummary) && anonymousSummaryQuery.isError;

  return {
    model,
    showFullPageLoader,
    showUnavailable,
    showPersonalizationWarning: showPersonalizationWarning && !showRefreshWarning,
    showRefreshWarning,
    isBriefingLoading,
    sectionLoading,
    isError: isBriefingError,
    refetch: refreshMarketCaches,
  };
}
