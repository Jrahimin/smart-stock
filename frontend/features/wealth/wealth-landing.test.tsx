// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { OPEN_WEALTH_GUIDE_EVENT } from "@/features/guide/components/wealth-guide-launcher";
import { clearCarried, peekCarried } from "@/features/wealth/components/savings/savings-carry";
import { saveLocalMoneySnapshotDraft } from "@/features/wealth/lib/local-money-snapshot";
import { buildLandingDelay } from "@/features/wealth/view-models/wealth-landing-view-model";
import { WealthWorkspaceView } from "@/features/wealth/wealth-workspace-view";

vi.mock("next/font/local", () => ({ default: () => ({ className: "font" }) }));
vi.mock("@/features/wealth/components/wealth-sub-nav", () => ({ WealthSubNav: () => null }));
const state = vi.hoisted(() => ({
  auth: { isAuthenticated: false, isLoading: false },
  dashboard: undefined as unknown,
  market: { data: undefined as unknown, isPending: false },
}));
vi.mock("@/features/auth/context/auth-context", () => ({ useAuth: () => state.auth }));
vi.mock("@/features/wealth/hooks/use-wealth-dashboard", () => ({ useWealthDashboard: () => ({ dashboard: state.dashboard }) }));
vi.mock("@/features/global-markets/queries", () => ({ useMarketOverview: () => state.market }));

function gold(freshness: string, price: string | null = "202078.80") {
  return { assets: [], gold_rates: [{ purity: "22k", per_bhori: price, official: { slug: "gold", as_of: "2026-12-20T06:00:00Z", freshness } }] };
}

beforeEach(() => {
  window.localStorage.clear();
  clearCarried("dps");
  state.auth = { isAuthenticated: false, isLoading: false };
  state.dashboard = undefined;
  state.market = { data: gold("fresh"), isPending: false };
  vi.stubGlobal("matchMedia", () => ({ matches: true, addEventListener: vi.fn(), removeEventListener: vi.fn() }));
  vi.stubGlobal("ResizeObserver", class { observe() {} disconnect() {} });
  window.scrollBy = vi.fn() as unknown as typeof window.scrollBy;
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

const before = (first: Element, second: Element) => Boolean(first.compareDocumentPosition(second) & Node.DOCUMENT_POSITION_FOLLOWING);
const openTour = () => act(() => { window.dispatchEvent(new Event(OPEN_WEALTH_GUIDE_EVENT)); });

it("shows the advertised number first, with trees whose area matches the money", () => {
  expect(buildLandingDelay(3)).toMatchObject({ gap: 791_051, later: 1_172_554, today: 1_963_605 });
  expect(buildLandingDelay(3).laterHeight ** 2).toBeCloseTo(1_172_554 / 1_963_605, 5);
  render(<WealthWorkspaceView locale="bn" />);
  expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("৩ বছর দেরি করলে কত কম পাবেন?");
  expect(screen.getAllByText("৳৭,৯১,০৫১").length).toBeGreaterThan(0);
  expect(screen.getByText("উদাহরণ: মাসে ৳১০,০০০, ১০ বছর, ১০% profit, ট্যাক্স বাদে")).toBeTruthy();
});

it("changes the number with the slider and opens DPS on the same delay", () => {
  render(<WealthWorkspaceView locale="en" />);
  fireEvent.change(screen.getByRole("slider"), { target: { value: "1" } });
  expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("What if you start 1 year later?");
  const link = screen.getByRole("link", { name: "Try it with your money" });
  expect(link.getAttribute("href")).toBe("/wealth/tools/dps");
  link.addEventListener("click", (event) => event.preventDefault());
  fireEvent.click(link);
  expect(peekCarried("dps")).toEqual({ amount: 10_000, delay: 1, years: 10 });
});

it.each(["bn", "en"] as const)("links the two large cards, the six tools and the smaller ones (%s)", (locale) => {
  render(<WealthWorkspaceView locale={locale} />);
  const links = screen.getAllByRole("link").map((link) => link.getAttribute("href"));
  expect(links).toEqual([
    "/wealth/tools/dps",
    "/wealth/global-markets#investment-time-machine", "/wealth/tools/tax-planner",
    "/wealth/tools/dps", "/wealth/tools/fdr", "/wealth/tools/sanchayapatra", "/tools/invest", "/wealth/tools/emi", "/wealth/tools/zakat",
    "/wealth/tools/retirement", "/wealth/tools/cagr", "/wealth/compare/dps-vs-fdr",
    "/wealth/snapshot",
  ]);
  expect(document.body.textContent).not.toMatch(/কর(?=\s|$)|undefined|NaN/);
});

it("carries the gold question's amount and years to the what-if tool", () => {
  render(<WealthWorkspaceView locale="en" />);
  const card = screen.getByRole("link", { name: /See its value today/ });
  card.addEventListener("click", (event) => event.preventDefault());
  fireEvent.click(card);
  expect(peekCarried("gold")).toEqual({ amount: 100_000, years: 5 });
  clearCarried("gold");
});

it("names the day of an older price and never calls it today's", () => {
  state.market = { data: gold("stale"), isPending: false };
  const page = render(<WealthWorkspaceView locale="en" />);
  expect(screen.getByText(/Gold on 20 Dec 2026/)).toBeTruthy();
  page.unmount();
  state.market = { data: gold("fresh", null), isPending: false };
  render(<WealthWorkspaceView locale="en" />);
  expect(screen.getByText("See today's gold price")).toBeTruthy();
});

it("shows the dollar rate with its poisha", () => {
  state.market = { data: { ...gold("fresh"), assets: [{ slug: "usd-bdt", price: "124.95000000", as_of: "2026-12-23T00:00:00Z", freshness: "fresh" }] }, isPending: false };
  render(<WealthWorkspaceView locale="bn" />);
  expect(screen.getByText("৳১২৪.৯৫")).toBeTruthy();
});

it("turns the bar at the foot into the saved money for people who have some", () => {
  const first = render(<WealthWorkspaceView locale="bn" />);
  expect(screen.getByText("Snapshot বানান")).toBeTruthy();
  first.unmount();
  saveLocalMoneySnapshotDraft({ assets: [{ category: "CASH", label: "Cash", value: 5000 }], liabilities: [] });
  const second = render(<WealthWorkspaceView locale="bn" />);
  expect(before(screen.getByRole("heading", { level: 1 }), screen.getByText("আপনার জমানো হিসাব"))).toBe(true);
  expect(screen.queryByText("Snapshot বানান")).toBeNull();
  second.unmount();
  state.auth = { isAuthenticated: true, isLoading: false };
  state.dashboard = { assets: [], goals: [], net_worth: "1500000", saved_scenarios: [], total_assets: "1500000", total_liabilities: "0" };
  render(<WealthWorkspaceView locale="bn" />);
  expect(screen.getByText("৳১৫,০০,০০০")).toBeTruthy();
});

it("keeps the tour shut until asked, runs three steps and closes in one tap", () => {
  render(<WealthWorkspaceView locale="bn" />);
  expect(screen.queryByRole("dialog")).toBeNull();
  openTour();
  expect(screen.getByRole("dialog", { name: "এটা টেনে দেখুন" })).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "পরেরটা" }));
  expect(screen.getByRole("dialog", { name: "একটা প্রশ্ন বেছে নিন" })).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "পরেরটা" }));
  fireEvent.click(screen.getByRole("button", { name: "বুঝেছি" }));
  expect(screen.queryByRole("dialog")).toBeNull();
  openTour();
  fireEvent.click(screen.getByRole("button", { name: "বন্ধ করুন" }));
  expect(screen.queryByRole("dialog")).toBeNull();
  openTour();
  fireEvent.keyDown(window, { key: "Escape" });
  expect(screen.queryByRole("dialog")).toBeNull();
});
