"use client";

import { useEffect, useState } from "react";

import { useAuth } from "@/features/auth/context/auth-context";
import { useMarketOverview } from "@/features/global-markets/queries";
import { useCurrentOverview } from "@/features/global-markets/use-current-overview";
import { readGuestFacts } from "@/features/wealth/money/money-facts";
import { useMoneyView } from "@/features/wealth/money/use-money";
import { readLandingDollar, readLandingGold } from "@/features/wealth/view-models/wealth-landing-view-model";

export function useLandingPrices() {
  const market = useMarketOverview();
  const current = useCurrentOverview(market.data);
  return { dollar: readLandingDollar(current), gold: readLandingGold(current), isPending: market.isPending };
}

/** What My Money says today, for an account or for this browser. Null until something is added. */
export function useSavedMoney() {
  const { user } = useAuth();
  const [inBrowser, setInBrowser] = useState(false);
  useEffect(() => setInBrowser(readGuestFacts().holdings.length > 0), []);
  const { data } = useMoneyView(Boolean(user) || inBrowser);
  if (!data?.holdings.length) return null;
  return { have: data.totals.have };
}
