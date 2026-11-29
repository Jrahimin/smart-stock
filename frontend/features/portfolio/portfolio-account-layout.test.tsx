/** @vitest-environment jsdom */
import { shortTradeDate } from "@/lib/formatters/trader-formatters";
import React, { type ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { PortfolioWorkspaceView, WatchlistToReview } from "./portfolio-workspace-view";
import { accountRow, accountWorkspace } from "@/test-fixtures/account-fixtures";
import { portfolioLanguage } from "./portfolio-language";
import { order4SurfaceFixture } from "@/test-fixtures/order4-surface-fixtures";
import { buildStockDecisionViewModel, withStockHolderInstruction } from "@/features/stock-workspace/view-models/stock-decision-view-model";
import { TraderDecisionCard } from "@/features/stock-workspace/components/trader-decision-card";
import { getStockWorkspaceLanguage } from "@/features/stock-workspace/stock-workspace-language";
import { renderToStaticMarkup } from "react-dom/server";
import type { PortfolioLiquidityDto, PortfolioUpcomingEventsDto } from "@/lib/api/portfolio-api";
import type { NoticePage } from "@/features/news-timeline/news-timeline-types";
const state = vi.hoisted(() => ({ data: {} as unknown, update: vi.fn(), remove: vi.fn(), liquidity: vi.fn(), events: vi.fn(), news: vi.fn() }));
vi.mock("@/features/auth/context/auth-context", () => ({ useAuth: () => ({ user: { id: "user-a" }, isAuthenticated: true }) }));
vi.mock("@/features/portfolio/hooks/use-portfolio-workspace", () => ({ usePortfolioWorkspace: () => ({ data: state.data, isPending: false, isError: false }), resolvePortfolioWorkspaceLoadState: () => "ready" }));
vi.mock("@/features/portfolio/hooks/use-portfolio-email-preference", () => ({ usePortfolioEmailPreference: () => ({ enabled: false, ready: true, saving: false, toggle: vi.fn() }) }));
vi.mock("@/features/portfolio/hooks/use-add-holding-modal", () => ({ useAddHoldingModal: () => ({ isOpen: false, highlightedStockId: null, openCreate: vi.fn() }) }));
vi.mock("@/features/portfolio/components/add-holding-modal", () => ({ AddHoldingModal: () => null }));
vi.mock("@/components/layout/market-data-freshness-bar", () => ({ MarketDataFreshnessBar: () => null }));
vi.mock("@/features/market-dashboard/components/dashboard-locale-switcher", () => ({ DashboardLocaleSwitcher: () => null }));
vi.mock("@/lib/api/watchlist-api", () => ({ updateWatchlistItem: (...args: unknown[]) => state.update(...args), removeWatchlistItem: (...args: unknown[]) => state.remove(...args) }));
vi.mock("@/lib/api/portfolio-api", () => ({
  getPortfolioLiquidity: (...args: unknown[]) => state.liquidity(...args),
  getPortfolioUpcomingEvents: (...args: unknown[]) => state.events(...args),
  getPortfolioNewsTimeline: (...args: unknown[]) => state.news(...args),
}));
function mount(locale: "en" | "bn") { const client = new QueryClient(); const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>; return render(<PortfolioWorkspaceView locale={locale} />, { wrapper }); }
beforeEach(() => {
  Element.prototype.scrollIntoView = vi.fn();
  state.data = accountWorkspace();
  state.events.mockResolvedValue({ status: "UNAVAILABLE", events: [] });
  state.news.mockResolvedValue({ status: "AVAILABLE", items: [], range_start: null, range_end: "2026-11-27", next_cursor: null } satisfies NoticePage);
});
afterEach(() => { cleanup(); vi.resetAllMocks(); window.history.replaceState(null, "", window.location.pathname); });

it("links the hero to the nearest event and expands the rest in place", async () => {
  const rows = ["ONE", "TWO", "THREE", "FOUR"].map((symbol, index) => accountRow({ stock_id: `stock-${index}`, symbol }));
  const data = accountWorkspace(rows[0]);
  data.holdings = data.watchlist_items = rows;
  data.shape.position_exposure = [{ label: "ONE", current_value: "1030", weight_percent: "25.42" }];
  state.data = data;
  state.events.mockResolvedValue({
    status: "AVAILABLE", events: rows.map((row, index) => ({
      stock_id: row.stock_id, symbol: row.symbol, date: `2026-11-${27 + index}`, kind: "BOARD_MEETING", source_url: null,
      title: "Board meeting schedule", announcement: "The company announced the meeting date.",
    })),
  } satisfies PortfolioUpcomingEventsDto);
  const { container } = mount("bn");
  const shortcut = await screen.findByRole("link", { name: /নিকটতম ইভেন্ট · ONE/ });
  fireEvent.click(shortcut);
  const target = container.querySelector(shortcut.getAttribute("href")!);
  expect(target?.getAttribute("data-nearest")).toBe("true");
  expect(target?.textContent).toContain("25.42%");
  expect(document.activeElement).toBe(target);
  expect(screen.getByRole("tab", { name: "আসন্ন" }).getAttribute("aria-selected")).toBe("true");
  fireEvent.click(screen.getByRole("button", { name: "ONE · ঘোষণা দেখুন" }));
  expect(screen.getByRole("dialog").textContent).toContain("The company announced the meeting date.");
  fireEvent.click(screen.getByRole("button", { name: "ঘোষণা বন্ধ করুন" }));
  const more = screen.getByRole("button", { name: "সব দেখুন" });
  expect(screen.queryByRole("link", { name: /^FOUR ·/ })).toBeNull();
  fireEvent.click(more);
  expect(screen.getByRole("link", { name: /^FOUR ·/ }).getAttribute("href")).toBe("https://www.dse.com.bd/news");
});

it.each([
  ["AVAILABLE", "No announced events for your owned shares in the next 14 days."],
  ["UNAVAILABLE", "Upcoming event data is unavailable."],
] as const)("shows distinct schedule states when the event feed is %s", async (status, label) => {
  state.events.mockResolvedValue({ status, events: [] } satisfies PortfolioUpcomingEventsDto);
  mount("en");
  fireEvent.click(screen.getByRole("tab", { name: "Upcoming" }));
  expect(await screen.findByText(label)).toBeTruthy();
});

it("sends a quarter shortcut and debounced ticker search across all stored dates", async () => {
  state.data = accountWorkspace(accountRow({ symbol: "BRACBANK", name: "BRAC Bank PLC" }));
  mount("en");
  fireEvent.click(screen.getByRole("button", { name: /^Q3$/ }));
  fireEvent.click(screen.getByRole("button", { name: /^Dividend$/ }));
  const dateRange = screen.getByRole<HTMLSelectElement>("combobox", { name: "Date range" });
  expect(dateRange.value).toBe("all");
  expect(dateRange.disabled).toBe(true);
  fireEvent.change(screen.getByRole("combobox", { name: "Search stocks or notices" }), { target: { value: " bRaCbAnK " } });
  await waitFor(() => expect(state.news).toHaveBeenLastCalledWith(
    "DSE", { range: "all", tags: ["dividend", "q3"], q: "bRaCbAnK", cursor: null }, expect.any(AbortSignal),
  ));
  fireEvent.click(screen.getByRole("option", { name: /BRACBANK/ }));
  expect(await screen.findByRole("button", { name: "Remove BRACBANK filter" })).toBeTruthy();
  await waitFor(() => expect(state.news).toHaveBeenLastCalledWith(
    "DSE", { range: "all", tags: ["dividend", "q3"], ticker: "BRACBANK", q: "", cursor: null }, expect.any(AbortSignal),
  ));
});

it("switches owned table views lazily and keeps search while distinguishing zero from missing liquidity", async () => {
  const data = accountWorkspace();
  data.watchlist_items = [
    accountRow({ stock_id: "a", symbol: "ALPHA", quantity: "25" }),
    accountRow({ stock_id: "b", symbol: "BETA" }),
    accountRow({ stock_id: "c", symbol: "CHARLIE" }),
    accountRow({ stock_id: "w", symbol: "WATCH", is_holding: false }),
  ];
  state.data = data;
  state.liquidity.mockResolvedValue({
    window_size: 20, available_sessions: 20, session_date: "2026-11-10", rows: {
      a: { median_volume: "100", volume_observations: 20, traded_sessions: 19, trading_observations: 20 },
      b: { median_volume: "0", volume_observations: 20, traded_sessions: 0, trading_observations: 20 },
    },
  } satisfies PortfolioLiquidityDto);
  const { container } = mount("en");
  const row = (id: string) => container.querySelector(`tr[data-stock-id="${id}"]`);
  const holdings = screen.getByRole("button", { name: "Holdings" });
  const liquidity = screen.getByRole("button", { name: "Liquidity Check" });
  expect(holdings.getAttribute("aria-pressed")).toBe("true");
  expect(state.liquidity).not.toHaveBeenCalled();
  fireEvent.click(liquidity);
  await screen.findByRole("table", { name: "Liquidity Check" });
  expect(row("a")?.textContent).toContain("25%");
  expect(row("a")?.textContent).toContain("19/20");
  expect(row("b")?.textContent).toContain("0/20");
  expect(row("b")?.textContent).toContain("Zero median volume");
  expect(row("c")?.textContent).toContain("Volume unavailable");
  expect(row("c")?.textContent).not.toContain("0/20");
  expect(row("w")).toBeNull();
  const holdingsSearch = screen.getByRole("searchbox", { name: "Find a stock" });
  fireEvent.change(holdingsSearch, { target: { value: "aLpHa" } });
  await waitFor(() => expect(row("b")).toBeNull());
  fireEvent.click(holdings);
  expect(row("a")).not.toBeNull();
  expect(row("b")).toBeNull();
  expect(holdingsSearch).toHaveProperty("value", "aLpHa");
  fireEvent.click(screen.getByRole("tab", { name: /Watching/ }));
  expect(screen.queryByRole("button", { name: "Liquidity Check" })).toBeNull();
});

it.each((["en", "bn"] as const).flatMap(locale => (["SELL", "HOLD", "REVIEW"] as const).map(action => ({ locale, action }))))("rendered account row and Detail retain identical canonical holder evidence ($locale/$action)", ({ locale, action }) => {
  const reason = action === "SELL" ? "bearish_directional_evidence" : action === "HOLD" ? "constructive_watch" : "illiquid";
  const row = accountRow({ holder_action: action, action: action === "REVIEW" ? "WAIT" : action, primary_reason_code: reason,
    what_next_code: action === "SELL" ? "REVIEW_SELL_OR_REDUCE" : action === "HOLD" ? "NO_ACTION_NEEDED" : "REVIEW_HOLDER_GUIDANCE" });
  state.data = accountWorkspace(row);
  mount(locale);
  const support = order4SurfaceFixture().support;
  support.decision.holder_action = action; support.decision.display_action = row.action!; support.decision.primary_reason_code = reason;
  const detail = withStockHolderInstruction(buildStockDecisionViewModel(support, locale), support, true);
  const html = renderToStaticMarkup(<TraderDecisionCard decision={detail} copy={getStockWorkspaceLanguage(locale).decision} />);
  const label = portfolioLanguage.en.table.signalLabels[action];
  fireEvent.click(screen.getByRole("button", { name: `TEST · ${portfolioLanguage[locale].table.signal} · ${label}` }));
  expect(screen.getByRole("dialog").querySelector(".holdings-signal-reason")?.textContent).toBe(detail.holderInstruction?.reason);
  expect(screen.getByRole("link", { name: portfolioLanguage[locale].stockDetails }).getAttribute("href")).toBe("/stocks/DSE/TEST");
  expect(html).toContain(detail.holderInstruction!.reason);
});
it.each(["en", "bn"] as const)("server money, dated quote and localized holder instruction agree (%s)", (locale) => {
  const { container } = mount(locale);
  expect(container.textContent).toContain("৳103");
  expect(container.querySelector(".holdings-move")?.textContent).toContain("+1.98%");
  expect(container.querySelector(".holdings-profit")?.textContent).toContain("+3.00%");
  expect(container.querySelector(".holdings-move time")?.textContent).toBe(shortTradeDate("2026-11-10", locale));
  expect(container.querySelector(".holdings-signal-pill")?.textContent).toBe(portfolioLanguage.en.table.signalLabels.REDUCE);
});
it("attention click displays server-selected names even with no row-level review flag", () => {
  const a = accountRow({ stock_id: "a", symbol: "AAA", requires_attention: false }); const b = accountRow({ stock_id: "b", symbol: "BBB", requires_attention: false });
  const data = accountWorkspace(a); data.watchlist_items = [a, b, accountRow({ stock_id: "c", symbol: "CCC", requires_attention: false })]; data.holdings = data.watchlist_items;
  data.attention = [{ code: "HIGH_CONCENTRATION", severity: "MEDIUM", stock_ids: ["a", "b"], symbols: ["AAA", "BBB"], count: 2 }]; state.data = data;
  const { container } = mount("en"); fireEvent.click(screen.getByRole("button", { name: /High position concentration/ }));
  expect([...container.querySelectorAll("tr[data-stock-id]")].map(row => row.getAttribute("data-stock-id"))).toEqual(["a", "b"]);
});
it.each(["en","bn"] as const)("hides freshness-only attention without replacing it with a positive health claim (%s)",locale=>{
  const row=accountRow({price_status:"STALE_LAST_KNOWN",what_next_code:"PRICE_STALE_OR_SUSPENDED"});
  const data=accountWorkspace(row);data.meta.is_provisional=true;
  data.attention=[{code:"PRICE_QUALITY",severity:"HIGH",stock_ids:[row.stock_id],symbols:[row.symbol],count:1}];state.data=data;
  const {container}=mount(locale);
  expect(container.querySelector(".portfolio-attention")).toBeNull();
  expect(container.textContent).not.toContain(portfolioLanguage[locale].provisional);
  expect(container.textContent).not.toContain(portfolioLanguage[locale].recordedPrice);
  expect(container.textContent).toContain("৳103");
  expect(container.textContent).toContain(portfolioLanguage.en.table.signalLabels.REDUCE);
});
it("fractional average-cost edit preserves four-decimal input and keeps money confirmed while pending", async () => {
  const row = accountRow({ average_buy_price: "20.1760", quantity: "50", current_price: "20.8", current_value: "1040", unrealized_gain_amount: "31.20", unrealized_gain_percent: "3.09" }); state.data = accountWorkspace(row);
  let finish!: (value: unknown) => void; state.update.mockReturnValue(new Promise(resolve => { finish = resolve; }));
  const { container } = mount("en");
  expect(container.querySelector(".holdings-price")?.textContent).toContain("৳20.18");
  const edit = () => fireEvent.click(screen.getByRole("button", { name: "TEST · Edit average price" }));
  edit();
  const input = () => screen.getByRole("spinbutton", { name: "Average buy price" }) as HTMLInputElement;
  expect(input().value).toBe("20.1760");
  fireEvent.submit(input().form!);
  expect(state.update).not.toHaveBeenCalled();
  edit();
  fireEvent.change(input(), { target: { value: "20.1234" } });
  fireEvent.submit(input().form!);
  await waitFor(() => expect(state.update).toHaveBeenCalledWith("stock-1", { buy_price: "20.1234" }));
  expect(container.textContent).toContain("+3.09%");
  expect(container.textContent).toContain("৳1,040");
  expect(screen.getByRole("dialog").textContent).toContain(portfolioLanguage.en.pendingValues);
  await act(async () => { finish({}); });
});

it.each(["en", "bn"] as const)("known value is independent of missing cost (%s)", (locale) => {
  const row = accountRow({ average_buy_price: null, current_value: "1030", invested_amount: null, unrealized_gain_amount: null, unrealized_gain_percent: null, what_next_code: "DATA_INCOMPLETE" });
  const data = accountWorkspace(row); data.pulse.invested_amount_is_complete = false; data.pulse.unrealized_gain_is_complete = false; state.data = data;
  const { container } = mount(locale); const record = container.querySelector("tr[data-stock-id]")!;
  expect(record.textContent).toContain("৳1,030"); expect(record.textContent).not.toContain("+3.00%"); expect(record.textContent).toContain(portfolioLanguage[locale].addAveragePrice);
  expect(container.textContent).toContain(portfolioLanguage[locale].coverage(1, 1));
});
it("missing marked value is unavailable and coverage is zero", () => {
  const data = accountWorkspace(accountRow({ current_price: null, current_value: null, display_quote: null, price_status: "UNAVAILABLE", unrealized_gain_amount: null, unrealized_gain_percent: null }));
  data.pulse.current_value_is_complete = false; data.pulse.valued_holding_count = 0; state.data = data;
  const { container } = mount("en"); const record = container.querySelector("tr[data-stock-id]")!;
  expect(record.textContent).not.toContain("৳1,030"); expect(container.textContent).toContain(portfolioLanguage.en.coverage(0, 1));
});
it.each(["en", "bn"] as const)("holder filter options and neutral-risk Review reason agree (%s)", (locale) => {
  const data = accountWorkspace(); const actions = ["REVIEW", "REDUCE", "SELL", null] as const;
  data.watchlist_items = actions.map((action, index) => accountRow({ stock_id: `s${index}`, symbol: `S${index}`, holder_action: action, action: action === "REVIEW" ? "WAIT" : action ? "SELL" : null, requires_attention: action === "REVIEW", primary_reason_code: "illiquid", what_next_code: action === "REVIEW" ? "REVIEW_HOLDER_GUIDANCE" : "NO_ACTION_NEEDED", risk: "LOW" }));
  data.holdings = data.watchlist_items; data.holder_review_attention = { code: "HOLDER_REVIEW", severity: "MEDIUM", stock_ids: ["s0"], symbols: ["S0"], count: 1 }; data.shape.action_groups = [{ action: "WAIT", count: 1, current_value: "1030" }, { action: "SELL", count: 2, current_value: "2060" }];
  data.shape.holder_action_groups = actions.map(holder_action => ({ holder_action, count: 1, current_value: "1030" })); state.data = data;
  const { container } = mount(locale);
  expect(container.querySelector('tr[data-stock-id="s0"]')?.textContent).not.toContain(portfolioLanguage[locale].guidance.NO_ACTION_NEEDED);
  expect(screen.getByRole("button", { name: new RegExp(portfolioLanguage[locale].attentionLabels.HOLDER_REVIEW) })).toBeTruthy();
  const actionSelect = screen.getByRole("combobox", { name: portfolioLanguage[locale].table.signal });
  for (const action of ["REVIEW", "REDUCE", "SELL"]) expect(actionSelect.textContent).toContain(portfolioLanguage.en.table.signalLabels[action]);
  fireEvent.change(actionSelect, { target: { value: "REVIEW" } });
  expect([...container.querySelectorAll("tr[data-stock-id]")].map(row => row.getAttribute("data-stock-id"))).toEqual(["s0"]);
});
it("suggestions retain the account price and omit legacy or unusable unattributed day change", () => {
  const data = accountWorkspace(); data.watchlist_to_review = [{ stock_id: "idea", symbol: "IDEA", name: "Fixture", exchange: "DSE", sector: null, current_price: "103", price_change_percent: "99", action: "WAIT", trend: "UNKNOWN", risk: null, reason_code: "SUPPORT_REBOUND", scanner_condition: "SUPPORT_REBOUND", relevant_event: null, display_quote: { current_price: 0, observation_status: "UNAVAILABLE", price_change_percent: -100 } }]; state.data = data;
  const { container, rerender } = render(<WatchlistToReview data={data} locale="en" />); let card = container.querySelector(".portfolio-idea")!; expect(card.textContent).toContain("৳103"); expect(card.textContent).not.toContain("99%"); expect(card.textContent).not.toContain("100%");
  data.watchlist_to_review[0] = { ...data.watchlist_to_review[0], display_quote: accountRow().display_quote, price_status: "FINALIZED", price_change_percent: "1.98" }; state.data = { ...data }; rerender(<WatchlistToReview data={data} locale="en" />);
  card = container.querySelector(".portfolio-idea")!; expect(card.textContent).toContain("৳103"); expect(card.textContent).toContain("+1.98%");
});

it("a legacy mismatched suggestion quote cannot relabel the account mark with its date or daily change", () => {
  const data = accountWorkspace(); data.watchlist_to_review = [{ stock_id: "legacy", symbol: "LEGACY", name: "Fixture", exchange: "DSE", sector: null, current_price: "100", price_change_percent: "99", action: "WAIT", trend: "UNKNOWN", risk: null, reason_code: "IMPORTANT_EVENT", scanner_condition: null, relevant_event: null, price_status: "FINALIZED", display_quote: { current_price: 110, observation_status: "FINALIZED", as_of_trade_date: "2026-12-31", observation_session_date: "2026-12-31", price_change_percent: 10 } }]; state.data = data;
  const { container } = render(<WatchlistToReview data={data} locale="en" />); const card = container.querySelector(".portfolio-idea")!;
  expect(card.textContent).toContain("৳100"); expect(card.textContent).not.toContain("2026-12-31"); expect(card.textContent).not.toContain("10.00%"); expect(card.textContent).not.toContain("99.00%");
});

it.each(["en", "bn"] as const)("suggestion retains familiar English decision terms in either locale (%s)", (locale) => {
  const data = accountWorkspace(); data.watchlist_to_review = [{ stock_id: "localized", symbol: "LOCALE", name: "Fixture", exchange: "DSE", sector: null, current_price: "103", price_change_percent: "1.98", display_quote: accountRow().display_quote, price_status: "FINALIZED", action: "WAIT", trend: "UNKNOWN", risk: null, reason_code: "SUPPORT_REBOUND", scanner_condition: "SUPPORT_REBOUND", relevant_event: null }]; state.data = data;
  const { container } = render(<WatchlistToReview data={data} locale={locale} />); expect(container.querySelector(".portfolio-idea .portfolio-status")?.textContent).toBe(portfolioLanguage[locale].actionLabels.WAIT);
  expect(container.querySelector(".portfolio-idea .portfolio-status")?.textContent).toBe("WAIT");
  expect(portfolioLanguage[locale].actionLabels.POTENTIAL_BUY).toBe("Potential Buy");
});

it.each(["en", "bn"] as const)("watch-only suggestion uses contextual AVOID and recorded authority in %s", (locale) => {
  const data=accountWorkspace();data.watchlist_to_review=[{ stock_id:"avoid",symbol:"ETL",name:"Fixture",exchange:"DSE",sector:null,current_price:"103",price_change_percent:"1.98",
    display_quote:accountRow().display_quote,price_status:"FINALIZED",mark_authority:"RECORDED",action:"WAIT",non_holder_action:"AVOID",trend:"UNKNOWN",risk:"HIGH",reason_code:"ELEVATED_RISK",scanner_condition:null,relevant_event:null }];
  state.data=data;const {container}=render(<WatchlistToReview data={data} locale={locale} />);
  expect(container.querySelector(".portfolio-idea .portfolio-status")?.textContent).toBe("AVOID");
  expect(container.querySelector(".portfolio-idea")?.textContent).not.toContain(portfolioLanguage[locale].recordedPrice);
  expect(container.querySelector(".portfolio-idea")?.textContent).toContain("৳103");
});

it.each(["en", "bn"] as const)("compact priority preview preserves every attention drilldown and visible partial coverage (%s)", (locale) => {
  const data = accountWorkspace();
  data.attention = [{ code: "IMPORTANT_EVENT", severity: "INFO", stock_ids: ["stock-1"], symbols: ["EVENT"], count: 1 },
    { code: "ELEVATED_RISK", severity: "HIGH", stock_ids: ["stock-1"], symbols: ["RISK"], count: 1 }];
  data.holder_review_attention = { code: "HOLDER_REVIEW", severity: "MEDIUM", stock_ids: ["stock-1"], symbols: ["REVIEW"], count: 1 };
  data.pulse.unrealized_gain_is_complete = false; state.data = data;
  const { container } = mount(locale); const list = container.querySelector(".portfolio-attention-list")!;
  expect(list.textContent).toContain(portfolioLanguage[locale].attentionLabels.ELEVATED_RISK);
  expect(list.textContent).toContain(portfolioLanguage[locale].attentionLabels.HOLDER_REVIEW);
  expect(list.textContent).not.toContain(portfolioLanguage[locale].attentionLabels.IMPORTANT_EVENT);
  expect(container.querySelector(".portfolio-partial-flag")?.textContent).toBe(portfolioLanguage[locale].partialAccount);
  fireEvent.click(screen.getByRole("button", { name: portfolioLanguage[locale].valueCoverage }));
  expect(screen.getByRole("dialog").textContent).toContain(portfolioLanguage[locale].partialPL);
  fireEvent.click(screen.getByRole("button", { name: locale === "bn" ? "বন্ধ করুন" : "Close" }));
  const expand = container.querySelector<HTMLButtonElement>(".portfolio-attention footer button, .portfolio-attention-more, .portfolio-attention .portfolio-text-button");
  expect(expand).not.toBeNull(); fireEvent.click(expand!);
  fireEvent.click(screen.getByRole("button", { name: new RegExp(portfolioLanguage[locale].attentionLabels.IMPORTANT_EVENT) }));
  expect(container.querySelector('tr[data-stock-id="stock-1"]')).not.toBeNull();
});
