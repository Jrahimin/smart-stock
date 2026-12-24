import type { WealthInsightCard } from "@/features/wealth/types/wealth-types";
import {
  formatBangladeshCurrency,
  formatBangladeshNumber,
} from "@/features/wealth/lib/wealth-formatters";

export function formatWealthCurrency(value: string | number | null | undefined) {
  return formatBangladeshCurrency(value);
}

export function formatWealthNumber(value: string | number | null | undefined) {
  return formatBangladeshNumber(value);
}

export function insightToneClass(severity: WealthInsightCard["severity"]) {
  switch (severity) {
    case "POSITIVE":
      return "wealth-insight-positive";
    case "WARNING":
      return "wealth-insight-warning";
    case "INFO":
      return "wealth-insight-info";
    default:
      return "wealth-insight-neutral";
  }
}
