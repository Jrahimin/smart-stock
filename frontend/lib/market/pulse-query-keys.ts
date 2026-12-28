import { PRICE_BASIS_CONTRACT } from "@/lib/market/entry-contract-capability";
import type { BackendMarketPulsePreviousSnapshotDto, ExchangeCode } from "@/lib/api/backend-api-types";

export function normalizeDisplayName(displayName: string | null | undefined): string | null {
  if (displayName == null) {
    return null;
  }

  const trimmed = displayName.trim();
  return trimmed.length > 0 ? trimmed : null;
}

/** Stable TanStack key segment for personalized pulse previous-snapshot inputs. */
export function buildPreviousSnapshotFingerprint(
  snapshot: BackendMarketPulsePreviousSnapshotDto | null | undefined,
): string | null {
  if (!snapshot?.last_synced_at) {
    return null;
  }

  const focusStockIds = [...snapshot.focus_stock_ids].sort();
  const alertIds = [...snapshot.alert_ids].sort();
  const scores = Object.fromEntries(
    Object.entries(snapshot.scores).sort(([left], [right]) => left.localeCompare(right)),
  );
  const recommendations = Object.fromEntries(
    Object.entries(snapshot.recommendations).sort(([left], [right]) => left.localeCompare(right)),
  );

  return JSON.stringify({
    last_synced_at: snapshot.last_synced_at,
    decision_session_date: snapshot.decision_session_date,
    score_version: snapshot.score_version,
    decision_taxonomy_version: snapshot.decision_taxonomy_version,
    focus_stock_ids: focusStockIds,
    alert_ids: alertIds,
    scores,
    recommendations,
  });
}

export function buildPulseSummaryQueryKey(params: {
  exchange?: ExchangeCode;
  displayName?: string | null;
  previousSnapshot?: BackendMarketPulsePreviousSnapshotDto | null;
}): readonly ["market-pulse-summary", typeof PRICE_BASIS_CONTRACT, ExchangeCode, string | null, string | null, "setups-v1"] {
  const exchange = params.exchange ?? "DSE";
  const displayName = normalizeDisplayName(params.displayName);
  const previousSnapshotFingerprint = buildPreviousSnapshotFingerprint(params.previousSnapshot);

  return ["market-pulse-summary", PRICE_BASIS_CONTRACT, exchange, displayName, previousSnapshotFingerprint, "setups-v1"];
}

export function buildPulseBriefingQueryKey(params: {
  exchange?: ExchangeCode;
  displayName?: string | null;
}): readonly ["market-pulse-briefing", typeof PRICE_BASIS_CONTRACT, ExchangeCode, string | null] {
  const exchange = params.exchange ?? "DSE";
  const displayName = normalizeDisplayName(params.displayName);

  return ["market-pulse-briefing", PRICE_BASIS_CONTRACT, exchange, displayName];
}

export const PULSE_ANONYMOUS_SUMMARY_QUERY_KEY = buildPulseSummaryQueryKey({
  exchange: "DSE",
  displayName: null,
  previousSnapshot: null,
});

export const PULSE_ANONYMOUS_BRIEFING_QUERY_KEY = buildPulseBriefingQueryKey({
  exchange: "DSE",
  displayName: null,
});
