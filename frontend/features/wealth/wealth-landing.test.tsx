// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { VisitTracking } from "@/components/analytics/visit-tracking";
import { frontendConfig } from "@/lib/frontend-config";
import { OPEN_WEALTH_GUIDE_EVENT } from "@/features/guide/components/wealth-guide-launcher";
import { clearCarried, peekCarried } from "@/features/wealth/components/savings/savings-carry";
import { newHolding, writeGuestFacts } from "@/features/wealth/money/money-facts";
import { buildLandingDelay } from "@/features/wealth/view-models/wealth-landing-view-model";
import { WealthWorkspaceView } from "@/features/wealth/wealth-workspace-view";

vi.mock("next/font/local", () => ({ default: () => ({ className: "font" }) }));
vi.mock("next/navigation", () => ({ usePathname: () => "/wealth" }));
vi.mock("@/features/wealth/components/wealth-sub-nav", () => ({ WealthSubNav: () => null }));
const state = vi.hoisted(() => ({
  auth: { isLoading: false, user: null as unknown },
  money: undefined as unknown,
  market: { data: undefined as unknown, isPending: false },
}));
vi.mock("@/features/auth/context/auth-context", () => ({ useAuth: () => state.auth }));
vi.mock("@/features/wealth/money/use-money", () => ({ useMoneyView: (enabled: boolean) => ({ data: enabled ? state.money : undefined }) }));
vi.mock("@/features/global-markets/queries", () => ({ useMarketOverview: () => state.market }));

function gold(freshness: string, price: string | null = "202078.80") {
  return { assets: [], gold_rates: [{ purity: "22k", per_bhori: price, official: { slug: "gold", as_of: "2026-12-20T06:00:00Z", freshness } }] };
}

beforeEach(() => {
  window.localStorage.clear();
  clearCarried("dps");
  state.auth = { isLoading: false, user: null };
  state.money = undefined;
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

it.each(["range", "stop"])("counts the first delay change via %s without sending the value", (method) => {
  const dataLayer: Array<ArrayLike<unknown>> = [];
  const fbq = vi.fn();
  vi.stubGlobal("dataLayer", dataLayer);
  vi.stubGlobal("fbq", fbq);
  const { gaMeasurementId, metaPixelId } = frontendConfig;
  try {
    Object.assign(frontendConfig, { gaMeasurementId: "G-TEST", metaPixelId: "123" });
    render(<><VisitTracking /><main><WealthWorkspaceView locale="bn" /></main></>);
    const slider = screen.getByRole("slider");
    const initialStop = screen.getByText("৩", { selector: "span[data-current=true]" });
    fireEvent.focus(slider);
    fireEvent.click(slider);
    fireEvent.click(initialStop);
    expect(dataLayer).toEqual([]);
    expect(fbq.mock.calls).toEqual([["track", "PageView"]]);

    if (method === "range") fireEvent.input(slider, { target: { value: "5" } });
    else fireEvent.click(screen.getByText("৫", { selector: "span[data-current=false]" }));
    expect((slider as HTMLInputElement).value).toBe("5");
    expect(dataLayer).toHaveLength(1);
    fireEvent.input(slider, { target: { value: "6" } });
    fireEvent.click(initialStop);
    expect(dataLayer.map(entry => Array.from(entry))).toEqual([["event", "calculator_used", { calculator: "wealth_delay" }]]);
    expect(fbq.mock.calls).toEqual([["track", "PageView"], ["trackCustom", "CalculatorUsed", { calculator: "wealth_delay" }]]);
  } finally {
    Object.assign(frontendConfig, { gaMeasurementId, metaPixelId });
  }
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

it.each(["bn", "en"] as const)("links the three large cards, the six tools and the smaller ones (%s)", (locale) => {
  render(<WealthWorkspaceView locale={locale} />);
  const links = screen.getAllByRole("link").map((link) => link.getAttribute("href"));
  expect(links).toEqual([
    "/wealth/tools/dps",
    "/wealth/snapshot",
    "/wealth/global-markets#investment-time-machine", "/wealth/tools/tax-planner",
    "/wealth/tools/dps", "/wealth/tools/fdr", "/wealth/tools/sanchayapatra", "/tools/invest", "/wealth/tools/emi", "/wealth/tools/zakat",
    "/wealth/tools/retirement", "/wealth/tools/cagr", "/wealth/compare/dps-vs-fdr",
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

it("invites new visitors to My Money without an amount and shows returning ones their own", () => {
  const first = render(<WealthWorkspaceView locale="bn" />);
  expect(screen.getByRole("link", { name: /My Money/ }).textContent).toBe("My Moneyসব টাকা মিলিয়ে কত আছে, এক পাতায় দেখুনশুরু করুন");
  first.unmount();
  state.money = { holdings: [{}], totals: { have: 1_700_000 } };
  writeGuestFacts({ events: [], holdings: [newHolding("cash", "2026-12-26", { amount: 5000 })], places: [] });
  const guest = render(<WealthWorkspaceView locale="bn" />);
  expect(screen.getByText("৳১৭,০০,০০০")).toBeTruthy();
  expect(screen.queryByText("শুরু করুন")).toBeNull();
  guest.unmount();
  window.localStorage.clear();
  state.auth = { isLoading: false, user: { id: "1" } };
  render(<WealthWorkspaceView locale="bn" />);
  expect(screen.getByText("আজ আপনার যা আছে")).toBeTruthy();
});

it("keeps the tour shut until asked, runs three steps and closes in one tap", () => {
  render(<WealthWorkspaceView locale="bn" />);
  expect(screen.queryByRole("dialog")).toBeNull();
  openTour();
  expect(screen.getByRole("dialog", { name: "এটা টেনে দেখুন" })).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "পরেরটা" }));
  expect(screen.getByRole("dialog", { name: "আপনার নিজের হিসাব এখানে" })).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "পরেরটা" }));
  expect(screen.getByRole("dialog", { name: "একটা প্রশ্ন বেছে নিন" })).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "বুঝেছি" }));
  expect(screen.queryByRole("dialog")).toBeNull();
  openTour();
  fireEvent.click(screen.getByRole("button", { name: "বন্ধ করুন" }));
  expect(screen.queryByRole("dialog")).toBeNull();
  openTour();
  fireEvent.keyDown(window, { key: "Escape" });
  expect(screen.queryByRole("dialog")).toBeNull();
});
