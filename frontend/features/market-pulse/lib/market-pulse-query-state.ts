import type { BackendMarketBriefingDto } from "@/lib/api/backend-api-types";
import type { BackendMarketPulseSummaryDto } from "@/lib/api/market-pulse-api";
import type { MarketPulseCorePayload } from "@/lib/api/pulse-server";
import { responseMatchesMarketFreshness, summaryMatchesFreshness } from "@/lib/market/pulse-generation";
import { isSectionLoading } from "@/lib/ui/section-loading";

type SummaryQueryState = {
  data?: BackendMarketPulseSummaryDto | null;
  isLoading: boolean;
  isSuccess: boolean;
  isError: boolean;
  isFetching: boolean;
};

type BriefingQueryState = {
  data?: BackendMarketBriefingDto | null;
  isLoading: boolean;
  isSuccess: boolean;
  isError: boolean;
  isFetching?: boolean;
};

function resolveSeededAnonymousSummary(initialCore: MarketPulseCorePayload | null) {
  if (!initialCore?.summary || !initialCore.freshness) {
    return null;
  }

  return summaryMatchesFreshness(initialCore.summary, initialCore.freshness)
    ? initialCore.summary
    : null;
}

function resolveSeededAnonymousBriefing(initialCore: MarketPulseCorePayload | null) {
  if (!initialCore?.briefing || !initialCore.summary) {
    return null;
  }

  return summaryMatchesFreshness(initialCore.briefing, initialCore.freshness) &&
    initialCore.briefing.decision_generation_id === initialCore.summary.decision_generation_id ? initialCore.briefing : null;
}

export function resolveMarketPulseSummary(
  initialCore: MarketPulseCorePayload | null,
  anonymousSummaryQuery: SummaryQueryState,
  personalizedSummaryQuery: SummaryQueryState,
  freshnessLastSyncedAt: string | null | undefined,
) {
  const seededAnonymousSummary = resolveSeededAnonymousSummary(initialCore);
  const anonymousSummary = anonymousSummaryQuery.data ?? seededAnonymousSummary ?? null;
  const personalizedSummary = personalizedSummaryQuery.data ?? null;

  const freshnessStamp = { last_synced_at: freshnessLastSyncedAt };

  const personalizedValid =
    Boolean(personalizedSummaryQuery.isSuccess && personalizedSummary) &&
    summaryMatchesFreshness(personalizedSummary, freshnessStamp);

  const anonymousValid =
    Boolean(anonymousSummary) && summaryMatchesFreshness(anonymousSummary, freshnessStamp);

  const resolvedSummary = personalizedValid
    ? personalizedSummary
    : anonymousValid
      ? anonymousSummary
      : null;

  return {
    anonymousSummary,
    personalizedSummary,
    resolvedSummary,
    summaryOwner: personalizedValid ? "personalized" as const : anonymousValid ? "anonymous" as const : null,
  };
}

/**
 * The last answer may stay on screen while its replacement loads only when it
 * belongs to the decision that is still published. The entry boundary hides its
 * entry timing, because that was judged on an older price.
 */
export function holdSameDecisionSummary(
  personalizedSummary: BackendMarketPulseSummaryDto | null,
  anonymousSummary: BackendMarketPulseSummaryDto | null,
  freshnessGeneration: string | null | undefined,
) {
  const [, decisionId, decisionStatus] = (freshnessGeneration ?? "").split("|");
  const sameDecision = (summary: BackendMarketPulseSummaryDto | null) =>
    Boolean(decisionId) && decisionStatus !== "UNAVAILABLE" &&
    summary?.decision_generation_id === decisionId && summary.decision_status !== "UNAVAILABLE";

  if (sameDecision(personalizedSummary)) {
    return { heldSummary: personalizedSummary, heldOwner: "personalized" as const };
  }
  return sameDecision(anonymousSummary)
    ? { heldSummary: anonymousSummary, heldOwner: "anonymous" as const }
    : { heldSummary: null, heldOwner: null };
}

export function resolveMarketPulseBriefing(
  initialCore: MarketPulseCorePayload | null,
  anonymousBriefingQuery: BriefingQueryState,
  freshnessGeneration?: string | null,
  decisionGenerationId?: string | null,
  summaryIsHeld = false,
) {
  const seededAnonymousBriefing = resolveSeededAnonymousBriefing(initialCore);
  const anonymousBriefing = anonymousBriefingQuery.data ?? seededAnonymousBriefing ?? null;
  const matchesPublication = anonymousBriefing &&
    (summaryIsHeld || responseMatchesMarketFreshness(anonymousBriefing, freshnessGeneration)) &&
    (decisionGenerationId === undefined || anonymousBriefing.decision_generation_id === decisionGenerationId);

  return {
    anonymousBriefing,
    resolvedBriefing: matchesPublication ? anonymousBriefing : null,
  };
}

export function resolveMarketPulseBriefingFlags(
  resolvedBriefing: BackendMarketBriefingDto | null,
  anonymousBriefingQuery: Pick<BriefingQueryState, "isLoading" | "isError" | "isFetching"> & { isSuccess?: boolean },
) {
  const isWaiting = anonymousBriefingQuery.isLoading || anonymousBriefingQuery.isFetching === true;
  return {
    isBriefingLoading: !resolvedBriefing && isWaiting,
    isBriefingError: !resolvedBriefing && !isWaiting &&
      (anonymousBriefingQuery.isError || anonymousBriefingQuery.isSuccess === true),
  };
}

export function resolveMarketPulsePresentationFlags(
  anonymousSummary: BackendMarketPulseSummaryDto | null,
  resolvedSummary: BackendMarketPulseSummaryDto | null,
  anonymousSummaryQuery: Pick<SummaryQueryState, "isLoading" | "isSuccess" | "isError" | "isFetching">,
  personalizedSummaryQuery: Pick<SummaryQueryState, "isError" | "isFetching" | "data">,
  freshnessLastSyncedAt: string | null | undefined,
  freshnessPending = false,
) {
  const anonymousSettled = anonymousSummaryQuery.isSuccess || anonymousSummaryQuery.isError;
  const anonymousSummaryStale =
    Boolean(anonymousSummary) &&
    Boolean(freshnessLastSyncedAt) &&
    !summaryMatchesFreshness(anonymousSummary, { last_synced_at: freshnessLastSyncedAt });
  // `anonymousSummary` is null, not undefined, before the first answer arrives.
  const awaitingAnonymousSummary = anonymousSummaryQuery.isLoading && !anonymousSummary;
  // An answer cannot be judged before freshness says what is published.
  const showFullPageLoader =
    !resolvedSummary && (freshnessPending ||
      (!anonymousSummaryQuery.isError && (awaitingAnonymousSummary || anonymousSummaryStale)));
  const showUnavailable = anonymousSettled && !resolvedSummary && !showFullPageLoader;
  const showPersonalizationWarning = Boolean(anonymousSummary) && personalizedSummaryQuery.isError;
  const isPersonalizedSummaryLoading =
    personalizedSummaryQuery.isFetching && !personalizedSummaryQuery.data;

  return {
    anonymousSettled,
    showFullPageLoader,
    showUnavailable,
    showPersonalizationWarning,
    isPersonalizedSummaryLoading,
    sectionLoading: {
      focus: isSectionLoading(showFullPageLoader || isPersonalizedSummaryLoading, resolvedSummary),
    },
  };
}

export function shouldWriteMarketPulseSnapshot(params: {
  hasPersonalizationInputs: boolean;
  anonymousSettled: boolean;
  anonymousSummary: BackendMarketPulseSummaryDto | null;
  personalizedSummaryQuerySuccess: boolean;
  personalizedSummary: BackendMarketPulseSummaryDto | null;
  lastSyncedAt: string | null | undefined;
  resolvedSummary: BackendMarketPulseSummaryDto | null;
}): boolean {
  if (!params.lastSyncedAt || !params.resolvedSummary) {
    return false;
  }

  if (!summaryMatchesFreshness(params.resolvedSummary, { last_synced_at: params.lastSyncedAt })) {
    return false;
  }

  if (!params.hasPersonalizationInputs) {
    return params.anonymousSettled && Boolean(params.anonymousSummary);
  }

  return params.personalizedSummaryQuerySuccess && Boolean(params.personalizedSummary);
}

export function shouldInvalidatePulseSsrSeed(
  initialCore: MarketPulseCorePayload,
  liveFreshnessSyncedAt: string | null | undefined,
  hasInvalidated: boolean,
): boolean {
  if (hasInvalidated || !liveFreshnessSyncedAt) {
    return false;
  }

  return Boolean(initialCore.lastSyncedAt) && liveFreshnessSyncedAt !== initialCore.lastSyncedAt;
}
