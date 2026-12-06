/** @vitest-environment jsdom */
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { DashboardSidebarGuide } from "./dashboard-sidebar-guide";
import { WealthPreviewLink } from "@/features/market-dashboard/components/wealth-preview-link";

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

it.each([{ mobile: true, reduced: true }, { mobile: true, reduced: false }])(
  "keeps all five stops under manual control with %o", ({ mobile, reduced }) => {
  vi.useFakeTimers();
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: reduced && query === "(prefers-reduced-motion: reduce)", addEventListener: vi.fn(), removeEventListener: vi.fn(),
  }));
  const callbacks = { onNext: vi.fn(), onFinish: vi.fn(), onClose: vi.fn() };
  const guide = render(<DashboardSidebarGuide mobile={mobile} key="dashboard" step="dashboard" locale="en" {...callbacks} />);
  act(() => { vi.advanceTimersByTime(30000); });
  expect(screen.getByText("Market summary")).toBeTruthy();
  expect(screen.queryByRole("button", { name: "Pause" })).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Next" }));
  expect(screen.getByText("Sector map")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Next" }));
  expect(screen.getByText("Shares to watch")).toBeTruthy();
  expect(screen.getByRole("status").textContent).toBe("Ready to explore the menu");
  fireEvent.click(screen.getByRole("button", { name: "Explore menu" }));
  expect(callbacks.onNext).toHaveBeenCalledOnce();
  guide.rerender(<DashboardSidebarGuide mobile={mobile} key="menu" step="menu" locale="en" {...callbacks} />);
  fireEvent.click(screen.getByRole("button", { name: "Next" }));
  expect(screen.getByRole("status").textContent).toBe("Tour complete");
  expect(screen.getByRole("heading", { name: "Where would you like to start?" })).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Finish" }));
  expect(callbacks.onFinish).toHaveBeenCalledOnce();
});

it.each(["dashboard", "menu"] as const)("performs the %s handoff once at the countdown boundary", step => {
  vi.useFakeTimers();
  vi.stubGlobal("matchMedia", () => ({ matches: true, addEventListener: vi.fn(), removeEventListener: vi.fn() }));
  const transition = vi.fn();
  render(<DashboardSidebarGuide step={step} locale="en" onNext={transition} onFinish={transition} onClose={vi.fn()} />);
  const durations = step === "menu" ? [6500, 4300] : [5400, 5400, 5400];
  for (const duration of durations) act(() => { vi.advanceTimersByTime(duration); });
  expect(screen.getByRole("timer").textContent).toContain(step === "menu" ? "10 seconds" : "5 seconds");
  act(() => { vi.advanceTimersByTime(step === "menu" ? 9900 : 4900); });
  expect(transition).not.toHaveBeenCalled();
  const action = screen.getByRole("button", { name: step === "menu" ? "Finish" : "Explore menu" });
  if (step === "dashboard") fireEvent.click(action);
  act(() => { vi.advanceTimersByTime(300); });
  fireEvent.click(action);
  expect(transition).toHaveBeenCalledOnce();
});

it("keeps the Wealth destination direct on touch and cancels a short hover", () => {
  vi.useFakeTimers();
  vi.stubGlobal("matchMedia", () => ({ matches: true }));
  render(<WealthPreviewLink locale="en"><span id="sw-wealth-title">Wealth</span></WealthPreviewLink>);
  const anchor = screen.getByRole("link", { name: "Wealth" });
  vi.spyOn(anchor, "getBoundingClientRect").mockReturnValue(new DOMRect(100, 120, 300, 80));
  vi.spyOn(document.documentElement, "clientHeight", "get").mockReturnValue(768);
  vi.spyOn(document.documentElement, "clientWidth", "get").mockReturnValue(1024);
  vi.stubGlobal("ResizeObserver", class { observe() {} disconnect() {} });
  fireEvent.pointerMove(anchor, { pointerType: "touch" });
  act(() => { vi.advanceTimersByTime(500); });
  expect(screen.queryByRole("list")).toBeNull();
  expect(anchor.getAttribute("href")).toBe("/wealth");
  fireEvent.pointerMove(anchor, { pointerType: "mouse" });
  act(() => { vi.advanceTimersByTime(100); });
  fireEvent.pointerOut(anchor);
  act(() => { vi.advanceTimersByTime(500); });
  expect(screen.queryByRole("list")).toBeNull();
  fireEvent.pointerMove(anchor, { pointerType: "mouse" });
  act(() => { vi.advanceTimersByTime(250); });
  const panel = screen.getByRole("list").parentElement!;
  fireEvent.pointerOut(anchor, { relatedTarget: panel });
  fireEvent.pointerOver(panel, { relatedTarget: anchor });
  act(() => { vi.advanceTimersByTime(300); });
  expect(screen.getByRole("link", { name: "DPS & FDR" }).getAttribute("href")).toBe("/wealth/tools/dps");
  const links = Array.from(screen.getByRole("list").querySelectorAll("a"));
  expect(links.map(item => [item.textContent, item.getAttribute("href")])).toEqual([
    ["DPS & FDR", "/wealth/tools/dps"],
    ["Sanchayapatra", "/wealth/tools/sanchayapatra"],
    ["Tax Planner", "/wealth/tools/tax-planner"],
    ["Global Markets", "/wealth/global-markets"],
    ["Zakat Calculator", "/wealth/tools/zakat"],
  ]);
  fireEvent.keyDown(window, { key: "Escape" });
  expect(screen.queryByRole("list")).toBeNull();
});
