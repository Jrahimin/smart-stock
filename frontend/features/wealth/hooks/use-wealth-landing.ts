"use client";

import { useEffect, useState } from "react";

import { useAuth } from "@/features/auth/context/auth-context";
import { useMarketOverview } from "@/features/global-markets/queries";
import { useCurrentOverview } from "@/features/global-markets/use-current-overview";
import { useWealthDashboard } from "@/features/wealth/hooks/use-wealth-dashboard";
import { readLocalMoneySnapshot } from "@/features/wealth/lib/local-money-snapshot";
import { hasAccountMoney, hasLocalMoney, readLandingDollar, readLandingGold } from "@/features/wealth/view-models/wealth-landing-view-model";

export function useLandingPrices() {
  const market = useMarketOverview();
  const current = useCurrentOverview(market.data);
  return { dollar: readLandingDollar(current), gold: readLandingGold(current), isPending: market.isPending };
}

/** Whether this visitor has saved anything, on this device or in the account. */
export function useSavedMoney() {
  const { isAuthenticated, isLoading } = useAuth();
  const { dashboard } = useWealthDashboard();
  const [hasSaved, setHasSaved] = useState(false);

  useEffect(() => {
    if (isLoading || (isAuthenticated && !dashboard)) return;
    setHasSaved(dashboard && isAuthenticated ? hasAccountMoney(dashboard) : hasLocalMoney(readLocalMoneySnapshot()));
  }, [dashboard, isAuthenticated, isLoading]);

  return { hasSaved, netWorth: isAuthenticated && dashboard ? dashboard.net_worth : null, onDevice: !isAuthenticated };
}
