// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { HistoryPanel } from "./history-panel";
import type { History, Overview, Quote } from "./market-data";

const mockHistory = vi.hoisted(() => ({ value: undefined as unknown }));
vi.mock("./queries", () => ({
  useMarketHistory: () => ({ data: mockHistory.value, isPending: false, isError: false }),
}));
vi.mock("next/dynamic", () => ({ default: () => () => null }));
vi.mock("./market-calendar", () => ({ MarketCalendar: () => null }));
vi.mock("./gold-lab", () => ({ LocalComparison: () => null }));
vi.mock("./gold-dynamics", () => ({ GoldDynamics: () => null }));

const silver = {
  slug: "silver", symbol: "XAG", category: "metal", currency: "USD", unit: "troy_oz",
  price: "46.35", as_of: "2026-12-04T20:00:00Z", change_pct: 2.5,
  change_from_date: "2026-12-03", freshness: "stale", sparkline: [45, 46.35],
} as Quote;
const data = {
  assets: [silver], gold_rates: [], bhori_grams: "11.664", bajus_public: true, generated_at: "2026-12-06T12:00:00Z",
} as Overview;
const panel = (locale: "en" | "bn" = "en") =>
  <HistoryPanel data={data} locale={locale} purity="22k" hero={null} onScenario={() => {}} />;

beforeEach(() => { localStorage.clear(); sessionStorage.clear(); mockHistory.value = undefined; });
afterEach(cleanup);

it("defaults to one year and restores a long preset after a subsequent visit", () => {
  const view = render(panel());
  const period = screen.getByRole("combobox", { name: "Period" }) as HTMLSelectElement;
  expect(period.value).toBe("1y");
  fireEvent.change(period, { target: { value: "5y" } });
  view.unmount();
  sessionStorage.clear();
  render(panel());
  expect((screen.getByRole("combobox", { name: "Period" }) as HTMLSelectElement).value).toBe("5y");
});

it.each(["en", "bn"] as const)("keeps the silver quote and return in USD for %s", locale => {
  render(panel(locale));
  const card = within(screen.getByRole("group", { name: locale === "bn" ? "বাজার বেছে নিন" : "Select a market" })).getByRole("button");
  expect(card.textContent).toContain(locale === "bn" ? "$৪৬.৩৫" : "$46.35");
  expect(card.textContent).toContain(locale === "bn" ? "+২.৫%" : "+2.5%");
  expect(card.textContent).not.toMatch(/In taka|টাকায়/);
});

it.each(["en", "bn"] as const)("labels spot gold purity in the market card in %s", locale => {
  const gold = { ...silver, slug: "gold", symbol: "XAU" } as Quote;
  render(<HistoryPanel data={{ ...data, assets: [gold] }} locale={locale} purity="22k" hero={null} onScenario={() => {}} />);
  const card = within(screen.getByRole("group", { name: locale === "bn" ? "বাজার বেছে নিন" : "Select a market" })).getByRole("button");
  expect(card.textContent).toContain(locale === "bn" ? "২৪ ক্যারেট" : "24K");
});

it.each(["en", "bn"] as const)("shows the local price and change from the previous saved rate in %s", locale => {
  const local = {
    slug: "bajus-22k", category: "local", currency: "BDT", price: "17955",
    symbol: "22K", unit: "gram", provider: "Gold Price Bangladesh", source_url: "https://gold-price.bd/",
    as_of: "2026-12-06T12:00:00Z", verified_at: null, change_pct: null, quality: "local_reference", vat: null,
    change_per_gram: "585", freshness: "fresh", sparkline: [],
  } as Quote;
  const market = {
    ...data,
    gold_rates: [{ purity: "22k", per_bhori: "209427.12", official: local }],
  } as Overview;
  render(<HistoryPanel data={market} locale={locale} purity="22k" hero={null} onScenario={() => {}} />);
  const card = within(screen.getByRole("group", { name: locale === "bn" ? "বাজার বেছে নিন" : "Select a market" })).getAllByRole("button")[0];
  expect(card.textContent).toContain(locale === "bn" ? "৳২,০৯,৪২৭" : "৳2,09,427");
  expect(card.textContent).toContain(locale === "bn" ? "+৩.৩৭%" : "+3.37%");
  expect(card.textContent).toContain(locale === "bn" ? "আগের সংরক্ষিত দর থেকে" : "vs previous saved rate");
});

it.each(["start", "end"])("applies a range with only the %s date", side => {
  mockHistory.value = { asset: "silver", points: [
    { date: "2025-01-01", time: "2025-01-01", value: 10, quality: "ohlc" },
    { date: "2026-12-01", time: "2026-12-01", value: 20, quality: "ohlc" },
  ], indicators: { returns: {} }, carry_in: null, fx_missing: 0 } as History;
  render(panel());
  const start = screen.getByLabelText("Start date") as HTMLInputElement;
  const end = screen.getByLabelText("End date") as HTMLInputElement;
  fireEvent.change(side === "start" ? start : end, { target: { value: "2026-01-01" } });
  fireEvent.click(screen.getByRole("button", { name: "Apply" }));
  expect(start.value).toBe(side === "start" ? "2026-01-01" : "2025-01-01");
  expect(end.value).toBe(side === "start" ? "2026-12-01" : "2026-01-01");
  expect(screen.queryByRole("alert")).toBeNull();
});

it.each(["en", "bn"] as const)("shows a dated comparable return when crypto history mixes methods in %s", locale => {
  const bitcoin = { ...silver, slug: "bitcoin", symbol: "BTC", category: "crypto", unit: "coin" } as Quote;
  mockHistory.value = { asset: "bitcoin", points: [
    { date: "2026-01-01", time: "2026-01-01", value: 100, quality: "daily_average", open: null, high: null, low: null },
    { date: "2026-12-01", time: "2026-12-01", value: 200, quality: "ohlc", open: null, high: null, low: null },
    { date: "2026-12-02", time: "2026-12-02", value: 220, quality: "ohlc", open: null, high: null, low: null },
  ], indicators: { returns: {} }, carry_in: null, fx_missing: 0 } as History;
  render(<HistoryPanel data={{ ...data, assets: [bitcoin] }} locale={locale} purity="22k" hero={null} onScenario={() => {}} />);
  expect(screen.getByText(locale === "bn" ? /তুলনাযোগ্য দরে পরিবর্তন/ : /Change across comparable prices/).textContent)
    .toContain(locale === "bn" ? "+১০%" : "+10%");
});
