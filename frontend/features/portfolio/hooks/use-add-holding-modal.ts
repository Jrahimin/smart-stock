"use client";

import { useAuth } from "@/features/auth/context/auth-context";
import { useAccountMutation } from "@/features/watchlist/hooks/use-account-mutation";
import { useQuery } from "@tanstack/react-query";
import { useCallback, useEffect, useMemo, useState } from "react";

import {
  applyLatestQuoteToSelectedStock,
  buildAddHoldingPreview,
  isAddHoldingFormValid,
  parsePositiveDecimal,
  parsePositiveInteger,
  resolveExistingWatchlistState,
  selectedStockFromSearchResult,
  validateAddHoldingForm,
  type AddHoldingMode,
  type AddHoldingSelectedStock,
} from "@/features/portfolio/view-models/add-holding-preview";
import { estimateCashAmount, holdingCashTrade, parseCashAmount, portfolioCashError } from "@/features/portfolio/view-models/portfolio-cash";
import { parseDecimal, toQuantityInputValue } from "@/features/portfolio/view-models/portfolio-view-model";
import { useDebouncedStockSearch } from "@/hooks/stocks/use-debounced-stock-search";
import type {
  BackendPortfolioHoldingDto,
  MarketDataState,
} from "@/lib/api/backend-api-types";
import { listDailyPrices } from "@/lib/api/market-data-api";
import {
  addWatchlistItem,
  updateWatchlistItem,
  type UpdateWatchlistItemPayload,
} from "@/lib/api/watchlist-api";

const HIGHLIGHT_MS = 2800;

type UseAddHoldingModalOptions = {
  watchlistItems: BackendPortfolioHoldingDto[];
  publishedMarketDate: string | null;
  dataState: MarketDataState;
  exchange?: "DSE" | "CSE";
};

function normalizeNote(note: string) {
  const trimmed = note.trim();
  return trimmed || null;
}

export function useAddHoldingModal({
  watchlistItems,
  publishedMarketDate,
  dataState,
  exchange = "DSE",
}: UseAddHoldingModalOptions) {
  const { user } = useAuth();
  const userId = user?.id ?? "anonymous";
  const [isOpen, setIsOpen] = useState(false);
  const [mode, setMode] = useState<AddHoldingMode>("create");
  const [selectedStock, setSelectedStock] = useState<AddHoldingSelectedStock | null>(null);
  const [stockLocked, setStockLocked] = useState(false);
  const [stockPickerLocked, setStockPickerLocked] = useState(false);
  const [query, setQuery] = useState("");
  const [quantity, setQuantity] = useState("");
  const [averageBuyPrice, setAverageBuyPrice] = useState("");
  const [note, setNote] = useState("");
  const [noteExpanded, setNoteExpanded] = useState(false);
  const [showValidation, setShowValidation] = useState(false);
  const [cashDraft, setCashDraft] = useState<{ key: string; enabled: boolean; amount: string | null } | null>(null);
  const [highlightedStockId, setHighlightedStockId] = useState<string | null>(null);
  const [activeOptionIndex, setActiveOptionIndex] = useState(-1);

  useEffect(() => {
    if (!highlightedStockId) return;
    const timeoutId = window.setTimeout(() => setHighlightedStockId(null), HIGHLIGHT_MS);
    return () => window.clearTimeout(timeoutId);
  }, [highlightedStockId]);

  const {
    results: searchResults,
    isSearching,
    isSearchEnabled,
    isError: searchError,
  } = useDebouncedStockSearch({
    query,
    enabled: isOpen && !stockLocked,
    exchange,
    limit: 12,
  });

  const quoteQuery = useQuery({
    queryKey: ["stocks", "latest-quote", selectedStock?.stockId],
    queryFn: async () => {
      const rows = await listDailyPrices(selectedStock!.stockId, { limit: 1 });
      return rows[0] ?? null;
    },
    enabled: isOpen && Boolean(selectedStock?.stockId),
    staleTime: 30_000,
    refetchOnWindowFocus: false,
  });

  const selectedStockWithQuote = useMemo(() => {
    if (!selectedStock) return null;
    if (!quoteQuery.data) return selectedStock;
    return applyLatestQuoteToSelectedStock(
      selectedStock,
      quoteQuery.data,
      publishedMarketDate,
      dataState,
    );
  }, [dataState, publishedMarketDate, quoteQuery.data, selectedStock]);

  const resetForm = useCallback(() => {
    setSelectedStock(null);
    setStockLocked(false);
    setStockPickerLocked(false);
    setQuery("");
    setQuantity("");
    setAverageBuyPrice("");
    setNote("");
    setNoteExpanded(false);
    setShowValidation(false);
    setCashDraft(null);
    setActiveOptionIndex(-1);
    setMode("create");
  }, []);

  const close = useCallback(() => {
    setIsOpen(false);
    resetForm();
  }, [resetForm]);

  const selectStock = useCallback((stock: AddHoldingSelectedStock, displayQuery?: string) => {
    const existing = resolveExistingWatchlistState(watchlistItems, stock.stockId);
    setSelectedStock(stock);
    setStockLocked(true);
    setQuery(displayQuery ?? `${stock.symbol} — ${stock.name}`);
    setActiveOptionIndex(-1);
    if (existing.isHolding && existing.existing) {
      setMode("edit");
      setQuantity(toQuantityInputValue(existing.existing.quantity));
      setAverageBuyPrice(existing.existing.average_buy_price ?? "");
      setNote(existing.existing.note ?? "");
      setNoteExpanded(Boolean(existing.existing.note));
      return;
    }
    if (existing.isWatched) {
      setMode("complete");
      setNote(existing.existing?.note ?? "");
      setNoteExpanded(Boolean(existing.existing?.note));
      return;
    }
    setMode("create");
  }, [watchlistItems]);

  const selectSearchResult = useCallback((stock: (typeof searchResults)[number]) => {
    selectStock(selectedStockFromSearchResult(stock, publishedMarketDate, dataState));
  }, [dataState, publishedMarketDate, selectStock]);

  function openExisting(item: BackendPortfolioHoldingDto) {
    saveMutation.reset();
    resetForm();
    selectStock({
      stockId: item.stock_id, symbol: item.symbol, name: item.name, exchange: item.exchange,
      latestPrice: null, latestTradeDate: null, dataQualityFlag: null, priceStatus: "UNAVAILABLE",
    });
    setStockPickerLocked(true);
    setIsOpen(true);
  }

  const clearSelectedStock = useCallback(() => {
    setSelectedStock(null);
    setStockLocked(false);
    setQuery("");
    setActiveOptionIndex(-1);
    setMode("create");
    setQuantity("");
    setAverageBuyPrice("");
    setNote("");
    setNoteExpanded(false);
  }, []);

  const existingState = useMemo(
    () => resolveExistingWatchlistState(watchlistItems, selectedStockWithQuote?.stockId ?? null),
    [selectedStockWithQuote?.stockId, watchlistItems],
  );

  const quantityValue = parsePositiveInteger(quantity);
  const averageBuyPriceValue = parsePositiveDecimal(averageBuyPrice);
  const oldQuantity = existingState.isHolding ? parseDecimal(existingState.existing?.quantity) : 0;
  const shareChange = quantityValue != null && oldQuantity != null ? quantityValue - oldQuantity : 0;
  const cashDirection: "purchase" | "sale" | null = shareChange > 0 ? "purchase" : shareChange < 0 ? "sale" : null;
  const cashKey = `${selectedStockWithQuote?.stockId}:${cashDirection}`;
  const currentCashDraft = cashDraft?.key === cashKey ? cashDraft : null;
  const cashEnabled = currentCashDraft?.enabled ?? (cashDirection !== null);
  const quotePrice = parseDecimal(existingState.existing?.current_price) ?? selectedStockWithQuote?.latestPrice ?? null;
  const estimatePrice = existingState.isHolding ? quotePrice : averageBuyPriceValue;
  const cashAmount = currentCashDraft?.amount
    ?? estimateCashAmount(Math.abs(shareChange), estimatePrice);
  const parsedCashAmount = parseCashAmount(cashAmount);
  const cashAmountInvalid = cashEnabled && (parsedCashAmount == null
    || (cashDirection === "purchase" && Number(parsedCashAmount) <= 0));

  const preview = useMemo(
    () => buildAddHoldingPreview(
      quantityValue,
      averageBuyPriceValue,
      selectedStockWithQuote?.latestPrice ?? null,
      selectedStockWithQuote?.priceStatus ?? "UNAVAILABLE",
    ),
    [averageBuyPriceValue, quantityValue, selectedStockWithQuote],
  );

  const validation = useMemo(
    () => validateAddHoldingForm({
      stockId: selectedStockWithQuote?.stockId ?? null,
      quantity,
      averageBuyPrice,
    }),
    [averageBuyPrice, quantity, selectedStockWithQuote?.stockId],
  );

  const saveMutation = useAccountMutation("add-holding", async (input: { stockId: string; needsAdd: boolean; payload: UpdateWatchlistItemPayload }, checkSession) => {
    if (input.needsAdd && !input.payload.cash_trade) await addWatchlistItem(input.stockId);
    checkSession();
    return updateWatchlistItem(input.stockId, input.payload);
  }, {
    onSuccess: (_data, input, account) => {
      if (account.userId !== userId) return;
      close();
      setHighlightedStockId(input.stockId);
    },
  });

  function openCreate() {
    saveMutation.reset();
    resetForm();
    setIsOpen(true);
  }

  const submit = useCallback(() => {
    setShowValidation(true);
    if (!isAddHoldingFormValid(validation) || cashAmountInvalid) return;
    if (!selectedStockWithQuote || quantityValue == null || averageBuyPriceValue == null) return;
    saveMutation.mutate({ stockId: selectedStockWithQuote.stockId, needsAdd: !existingState.isWatched,
      payload: {
        is_holding: true, quantity: quantityValue, note: normalizeNote(note),
        ...(cashEnabled && parsedCashAmount != null && cashDirection ? {
          cash_trade: holdingCashTrade(parsedCashAmount, cashDirection, existingState.existing?.quantity ?? null),
        } : {}),
        ...(mode !== "edit" || averageBuyPrice.trim() !== existingState.existing?.average_buy_price ? { buy_price: averageBuyPrice.trim() } : {}),
      } });
  }, [saveMutation, validation, cashAmountInvalid, selectedStockWithQuote, quantityValue, averageBuyPriceValue,
    averageBuyPrice, existingState, mode, note, cashEnabled, cashDirection, parsedCashAmount]);

  function saveDetailsLater() {
    if (mode === "complete" && selectedStockWithQuote) {
      saveMutation.mutate({ stockId: selectedStockWithQuote.stockId, needsAdd: false, payload: { is_holding: true } });
    }
  }

  return {
    isOpen,
    mode,
    openCreate,
    openExisting,
    saveDetailsLater,
    close,
    query,
    setQuery,
    selectedStock: selectedStockWithQuote,
    stockLocked,
    stockPickerLocked,
    clearSelectedStock,
    selectSearchResult,
    searchResults,
    ownedStockIds: new Set(watchlistItems.filter(item => item.is_holding).map(item => item.stock_id)),
    isSearching,
    isSearchEnabled,
    searchError,
    activeOptionIndex,
    setActiveOptionIndex,
    quantity,
    setQuantity,
    averageBuyPrice,
    setAverageBuyPrice,
    note,
    setNote,
    noteExpanded,
    setNoteExpanded,
    showValidation,
    validation,
    preview,
    existingState,
    cashDirection,
    cashEnabled,
    cashAmount,
    cashAmountInvalid,
    cashQuoteDate: existingState.existing?.current_price
      ? existingState.existing.latest_trade_date : selectedStockWithQuote?.latestTradeDate,
    setCashEnabled: (enabled: boolean) => setCashDraft({ key: cashKey, enabled, amount: currentCashDraft?.amount ?? null }),
    setCashAmount: (amount: string) => setCashDraft({ key: cashKey, enabled: true, amount }),
    submit,
    isSaving: saveMutation.isPending,
    saveError: saveMutation.isError,
    cashError: portfolioCashError(saveMutation.error),
    highlightedStockId,
  };
}

export type AddHoldingModalController = ReturnType<typeof useAddHoldingModal>;
