import type { BackendPortfolioHoldingDto, PortfolioAttentionCode } from "@/lib/api/backend-api-types";
import { accountQuoteForPrice, parseDecimal, portfolioRowAction } from "./portfolio-view-model";

export type HoldingsTab = "owned" | "watched";
export type HoldingsShortcut =
  | { kind: "incomplete" }
  | { kind: "alert"; code: PortfolioAttentionCode; ids: Set<string> };

export type HoldingsSortKey = "stock" | "quantity" | "price" | "move" | "value" | "profit" | "signal";
export type HoldingsSort = { key: HoldingsSortKey; direction: "asc" | "desc" };

export function holdingQuoteMove(item: BackendPortfolioHoldingDto) {
  const quote = accountQuoteForPrice(item);
  const date = quote?.as_of_trade_date ?? item.latest_trade_date;
  const status = item.price_status;
  if (status === "SUSPENDED" || status === "SUSPICIOUS" || status === "STALE_LAST_KNOWN") {
    return { date, percent: null, amount: null, quality: status };
  }
  if (status === "NON_TRADED" || quote?.observation_status === "NO_TRADE") {
    return { date, percent: null, amount: null, quality: "NON_TRADED" as const };
  }
  if (status === "UNAVAILABLE" || item.current_price == null) {
    return { date, percent: null, amount: null, quality: "UNAVAILABLE" as const };
  }
  if (!quote || !["FINALIZED", "PROVISIONAL"].includes(quote.observation_status)
    || quote.session_date_verified === false
    || (quote.observation_session_date && quote.observation_session_date !== quote.as_of_trade_date)) {
    return { date, percent: null, amount: null, quality: "NON_COMPARABLE" as const };
  }
  const percent = parseDecimal(quote.price_change_percent);
  const amount = parseDecimal(quote.price_change);
  return { date, percent, amount, quality: percent == null ? "NON_COMPARABLE" as const : null };
}

const sortValues: Record<HoldingsSortKey, (item: BackendPortfolioHoldingDto) => string | number | null> = {
  stock: (item) => item.symbol,
  quantity: (item) => parseDecimal(item.quantity),
  price: (item) => parseDecimal(item.current_price),
  move: (item) => holdingQuoteMove(item).percent,
  value: (item) => parseDecimal(item.current_value),
  profit: (item) => parseDecimal(item.unrealized_gain_amount),
  signal: portfolioRowAction,
};

export function sortHoldingsTable(items: BackendPortfolioHoldingDto[], { key, direction }: HoldingsSort) {
  const valueFor = sortValues[key];
  return items.map((item) => ({ item, value: valueFor(item) })).sort((a, b) => {
    if (a.value == null && b.value != null) return 1;
    if (a.value != null && b.value == null) return -1;
    const comparison = typeof a.value === "number" && typeof b.value === "number"
      ? a.value - b.value
      : String(a.value ?? "").localeCompare(String(b.value ?? ""));
    return (direction === "asc" ? comparison : -comparison) || a.item.symbol.localeCompare(b.item.symbol);
  }).map(({ item }) => item);
}
