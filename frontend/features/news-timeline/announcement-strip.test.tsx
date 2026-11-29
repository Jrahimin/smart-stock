/** @vitest-environment jsdom */
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";

import { AnnouncementStrip } from "./announcement-strip";
import type { TimelineNotice } from "./news-timeline-types";

const sampleNotice = (symbol: string): TimelineNotice => ({
  id: symbol, stock_id: symbol, symbol, title: "Q3 Financials", body: "Archived notice.",
  category: "RESULTS", quarter: "q3", date: "2026-11-10", date_basis: "RECORDED_DATE",
  published_at: null, source: "AMARSTOCK_NEWS_API", source_url: null, scheduled_events: [],
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

it("preserves the active tile and its position when newer notices arrive", () => {
  vi.stubGlobal("matchMedia", () => ({ matches: true }));
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (this: HTMLElement) {
    const parent = this.parentElement;
    if (!parent || !this.matches(".announcement-tile")) return new DOMRect(0, 0, 400, 100);
    const index = Array.from(parent.children).indexOf(this);
    return new DOMRect(2 + index * 200 - parent.scrollLeft, 0, 190, 100);
  });
  const items = ["AAA", "BBB", "CCC", "DDD"].map(sampleNotice);
  const strip = (notices: TimelineNotice[]) => <AnnouncementStrip items={notices} locale="en" filter={null}
    visible hasMore={false} isLoadingMore={false} loadError={false} onLoadMore={vi.fn()} />;
  const { container, rerender } = render(strip(items));
  const track = container.querySelector<HTMLElement>(".announcement-track")!;
  Object.defineProperties(track, {
    clientWidth: { value: 400 },
    scrollWidth: { get: () => track.children.length * 200 },
  });
  fireEvent.click(screen.getByRole("button", { name: "Older announcement" }));
  expect(track.scrollLeft).toBe(200);
  expect(track.dataset.snapping).toBeUndefined();
  expect(container.querySelector('[data-active="true"]')?.getAttribute("data-notice-id")).toBe("BBB");

  rerender(strip([sampleNotice("NEW"), ...items]));
  expect(track.scrollLeft).toBe(400);
  expect(container.querySelector('[data-active="true"]')?.getAttribute("data-notice-id")).toBe("BBB");

  fireEvent.click(screen.getByRole("button", { name: "Jump to latest" }));
  expect(track.scrollLeft).toBe(0);
  expect(document.activeElement?.getAttribute("data-notice-id")).toBe("NEW");
});

it("requires fresh pointer movement after scrolling before showing a delayed preview", () => {
  vi.useFakeTimers();
  vi.stubGlobal("matchMedia", (query: string) => ({ matches: query.includes("hover: hover") }));
  const { container } = render(<AnnouncementStrip items={["AAA", "BBB"].map(sampleNotice)}
    locale="en" filter={null} visible hasMore={false} isLoadingMore={false} loadError={false} onLoadMore={vi.fn()} />);
  const tile = screen.getByRole("button", { name: /^\[AAA\]/ });
  const track = container.querySelector(".announcement-track")!;
  fireEvent.pointerMove(tile, { pointerType: "mouse", clientX: 35, clientY: 20 });
  fireEvent.scroll(track);
  act(() => { vi.advanceTimersByTime(400); });
  fireEvent.pointerMove(tile, { pointerType: "mouse", clientX: 35, clientY: 20 });
  act(() => { vi.advanceTimersByTime(250); });
  expect(screen.queryByRole("dialog")).toBeNull();

  const matches = tile.matches.bind(tile);
  vi.spyOn(tile, "matches").mockImplementation(selector => selector === ":hover" || matches(selector));
  fireEvent.pointerMove(tile, { pointerType: "mouse", clientX: 37, clientY: 20 });
  act(() => { vi.advanceTimersByTime(150); });
  expect(screen.queryByRole("dialog")).toBeNull();
  act(() => { vi.advanceTimersByTime(50); });
  const popup = screen.getByRole("dialog");
  vi.spyOn(tile, "getBoundingClientRect").mockReturnValue(new DOMRect(20, 140, 180, 55));
  vi.spyOn(popup, "getBoundingClientRect").mockReturnValue(new DOMRect(10, 10, 220, 70));
  fireEvent.pointerMove(document, { pointerType: "mouse", clientX: 90, clientY: 110 });
  act(() => { vi.advanceTimersByTime(450); });
  expect(screen.getByRole("dialog")).toBe(popup);
  fireEvent.pointerMove(document, { pointerType: "mouse", clientX: 90, clientY: 45 });
  act(() => { vi.advanceTimersByTime(450); });
  expect(screen.getByRole("dialog")).toBe(popup);
  fireEvent.pointerMove(document, { pointerType: "mouse", clientX: 290, clientY: 45 });
  act(() => { vi.advanceTimersByTime(250); });
  expect(screen.queryByRole("dialog")).toBeNull();
});

it("fades the last group in place and resets only while hidden", () => {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
  vi.stubGlobal("matchMedia", () => ({ matches: false }));
  vi.spyOn(document, "hidden", "get").mockReturnValue(false);
  let advance: FrameRequestCallback = () => {};
  vi.stubGlobal("requestAnimationFrame", (callback: FrameRequestCallback) => {
    advance = callback;
    return 1;
  });
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (this: HTMLElement) {
    const parent = this.parentElement;
    if (!parent?.matches(".announcement-track")) return new DOMRect(0, 0, 400, 100);
    const index = Array.from(parent.children).indexOf(this);
    return new DOMRect(2 + index * 200 - parent.scrollLeft, 0, 190, 100);
  });
  const items = ["AAA", "BBB", "CCC", "DDD", "EEE"].map(sampleNotice);
  const { container } = render(<AnnouncementStrip items={items} locale="en" filter={null}
    visible hasMore={false} isLoadingMore={false} loadError={false} onLoadMore={vi.fn()} />);
  const track = container.querySelector<HTMLElement>(".announcement-track")!;
  Object.defineProperties(track, {
    clientWidth: { value: 400 },
    scrollWidth: { value: 1400 },
  });
  const grip = screen.getByRole<HTMLInputElement>("slider");
  fireEvent.change(grip, { target: { value: "4" } });
  expect(track.scrollLeft).toBe(800);
  expect(screen.getAllByRole("button", { name: /^\[AAA\]/ })).toHaveLength(1);

  act(() => vi.advanceTimersByTime(900));
  expect(track.hasAttribute("data-at-end")).toBe(true);
  expect(track.scrollLeft).toBe(800);
  expect(track.hasAttribute("data-snapping")).toBe(false);
  const start = performance.now();
  act(() => vi.advanceTimersByTime(200));
  expect(track.hasAttribute("data-snapping")).toBe(true);
  act(() => advance(start + 190));
  expect(track.scrollLeft).toBe(800);
  expect(grip.value).toBe("4");
  expect(Number(track.style.getPropertyValue("--wrap-row-opacity"))).toBeLessThan(1);
  act(() => advance(start + 410));
  expect(track.style.getPropertyValue("--wrap-row-opacity")).toBe("0");
  expect(track.scrollLeft).toBe(0);
  expect(grip.value).toBe("0");
  act(() => advance(start + 650));
  expect(track.scrollLeft).toBe(0);
  expect(Number(track.style.getPropertyValue("--wrap-row-opacity"))).toBeGreaterThan(0);
  expect(Number(track.style.getPropertyValue("--wrap-row-opacity"))).toBeLessThan(1);
  act(() => advance(start + 1100));
  expect(grip.value).toBe("0");
  expect(track.scrollLeft).toBe(0);
  expect(track.hasAttribute("data-at-end")).toBe(false);
  expect(track.hasAttribute("data-wrapping")).toBe(false);
  expect(track.style.getPropertyValue("--wrap-row-opacity")).toBe("1");
  expect(screen.getByRole("button", { name: /^\[AAA\]/ }).getAttribute("data-active")).toBe("true");

  vi.stubGlobal("matchMedia", () => ({ matches: true }));
  fireEvent.change(grip, { target: { value: "4" } });
  act(() => vi.advanceTimersByTime(1200));
  expect(track.scrollLeft).toBe(800);
  expect(track.hasAttribute("data-snapping")).toBe(false);
  fireEvent.click(screen.getByRole("button", { name: "Back to the newest announcement" }));
  expect(grip.value).toBe("0");
  expect(track.scrollLeft).toBe(0);
});
