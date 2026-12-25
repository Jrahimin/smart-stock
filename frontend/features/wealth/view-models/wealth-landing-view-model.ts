import type { Overview } from "@/features/global-markets/market-data";
import { WEALTH_DEFAULT_RATES } from "@/features/wealth/catalog/wealth-catalog";
import type { LocalMoneySnapshotDraft, WealthDashboard } from "@/features/wealth/types/wealth-types";
import { buildDpsDelayStory } from "@/features/wealth/view-models/savings-view-model";

/** The same starting numbers as the DPS page, so its button opens on the answer shown here. */
export const LANDING_EXAMPLE = { monthly: 10_000, annualRate: Number(WEALTH_DEFAULT_RATES.dps), years: 10, taxRate: 10 };
export const LANDING_DELAY = { first: 3, max: 7, min: 1, stops: [1, 3, 5, 7] };
/** The question on the Global Markets card; its link opens the "what if" tool on the same numbers. */
export const LANDING_GOLD_BACK = { amount: 100_000, years: 5 };

export function buildLandingDelay(delayYears: number) {
  const { gap, later, today } = buildDpsDelayStory({ ...LANDING_EXAMPLE, delayYears });
  // Both trees keep one shape, so the height follows the square root and the area matches the money.
  return { gap, later, today, laterHeight: Math.sqrt(later / today) };
}

/** Saved 22K price for one bhori. `asOf` is set only when the price is not today's. */
export function readLandingGold(overview?: Overview) {
  const rate = overview?.gold_rates.find((item) => item.purity === "22k");
  const price = Number(rate?.per_bhori);
  if (!rate || !Number.isFinite(price) || price <= 0) return null;
  const old = rate.official && rate.official.freshness !== "fresh";
  return { price: Math.round(price), asOf: old ? rate.official?.as_of ?? null : null, old: Boolean(old) };
}

/** Last dollar rate in taka. `asOf` is set only when the rate has gone out of date. */
export function readLandingDollar(overview?: Overview) {
  const quote = overview?.assets.find((item) => item.slug === "usd-bdt");
  const price = Number(quote?.price);
  if (!quote || !Number.isFinite(price) || price <= 0) return null;
  const old = quote.freshness === "stale" || quote.freshness === "unavailable";
  return { price, asOf: old ? quote.as_of : null, old };
}

export function hasLocalMoney(draft: LocalMoneySnapshotDraft) {
  return Boolean(draft.assets.length || draft.liabilities.length || draft.savedScenarioTitles.length || Number(draft.monthly_savings) > 0);
}

export function hasAccountMoney(dashboard: WealthDashboard) {
  return Boolean(
    Number(dashboard.total_assets) || Number(dashboard.total_liabilities) || Number(dashboard.monthly_savings)
    || dashboard.goals.length || dashboard.saved_scenarios.length,
  );
}
