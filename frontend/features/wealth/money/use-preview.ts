import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useDeferredValue } from "react";

import { useMoneyPage } from "./money-context";
import type { Holding, MoneyEvent } from "./money-types";

/** How a paper would look with what is typed so far. Only the backend works that out. */
export function usePreview(holding: Holding | null, events: MoneyEvent[] = []) {
  const { money } = useMoneyPage();
  // Only what the figures need: names, numbers and notes never leave the form before saving.
  const key = useDeferredValue(holding && JSON.stringify({ ...holding, account_no: "", institution: "", name: "", note: "", size: "" }));
  return useQuery({ enabled: Boolean(key), placeholderData: keepPreviousData, queryFn: () => money.preview(JSON.parse(key!) as Holding, events), queryKey: ["my-money-paper", key, events.length], staleTime: Infinity }).data;
}
