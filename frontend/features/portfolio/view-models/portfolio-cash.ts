import { BackendApiError } from "@/lib/api/backend-api-client";
import type { UpdateWatchlistItemPayload } from "@/lib/api/watchlist-api";

export function parseCashAmount(value: string) {
  const digits = value.trim().replace(/[০-৯]/g, (digit) => String(digit.charCodeAt(0) - 0x9e6));
  return /^\d{1,14}(\.\d{1,2})?$/.test(digits) ? digits : null;
}

export function estimateCashAmount(quantity: number, price: number | null) {
  if (price == null || price <= 0 || quantity <= 0) return "";
  return (quantity * price).toFixed(2);
}

export function holdingCashTrade(
  amount: string, direction: "sale" | "purchase", quantity: string | null, remove = false,
): NonNullable<UpdateWatchlistItemPayload["cash_trade"]> {
  return {
    expected_quantity: quantity,
    cash_change_bdt: direction === "purchase" ? `-${amount}` : amount,
    ...(remove ? { remove_after_sale: true } : {}),
  };
}

export function portfolioCashError(error: Error | null): "insufficient" | "tradeStale" | null {
  if (!(error instanceof BackendApiError)) return null;
  if (error.code === "INSUFFICIENT_PORTFOLIO_CASH") return "insufficient";
  return error.status === 409 ? "tradeStale" : null;
}
