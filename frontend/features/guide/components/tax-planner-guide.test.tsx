/** @vitest-environment jsdom */
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { TaxPlannerGuide, useTaxPlannerGuide } from "./tax-planner-guide";

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal("matchMedia", (query: string) => ({ matches: query.includes("reduced-motion") }));
  vi.stubGlobal("ResizeObserver", class { observe() { } disconnect() { } });
  vi.stubGlobal("scrollBy", vi.fn());
  vi.stubGlobal("scrollTo", vi.fn());
});
afterEach(() => { cleanup(); vi.useRealTimers(); vi.unstubAllGlobals(); localStorage.clear(); });

function setup(detailed = false) {
  const enter = vi.fn();
  function Harness() {
    const controller = useTaxPlannerGuide();
    return <main className="wealth-tax-planner-workspace">
    <button onClick={() => window.dispatchEvent(new Event("tax-planner-guide:open"))}>Guide</button>
    <div id="tax-guide-quick-preview" />
    <div className="wealth-tax-quick"><div className="wealth-form-grid"><input aria-label="Salary" defaultValue="920000" /></div></div>
    <article className="wealth-tax-results-region" /><article className="wealth-tax-results-region" />
    <div data-tax-tour-slider><input type="range" defaultValue={35} /></div><div data-tax-tour-example />
    <TaxPlannerGuide controller={controller} locale="en" detailed={detailed} onEstimate={enter} />
    </main>;
  }
  render(<Harness />);
  const launch = () => { const button = screen.getByText("Guide"); button.focus(); fireEvent.click(button); };
  launch();
  return { enter, launch };
}
const tick = (ms: number) => act(() => { vi.advanceTimersByTime(ms); });
const next = () => fireEvent.click(screen.getByRole("button", { name: /Next: try the slider|See how tax is calculated/ }));

it("plays three stops, holds the finish while focused and closes after ten unheld seconds", () => {
  vi.stubGlobal("scrollY", 265);
  setup();
  tick(6080);
  expect(screen.getByRole("heading", { name: "Investment simulator" })).toBeTruthy();
  fireEvent.wheel(window);
  Object.defineProperty(window, "scrollY", { configurable: true, value: 40 });
  fireEvent.scroll(window);
  tick(10000);
  expect(screen.getByText("Paused")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Resume" }));
  tick(8080);
  expect(screen.getByRole("heading", { name: "Tax Journey" })).toBeTruthy();
  tick(7500);
  const primary = screen.getByRole("button", { name: "Try my own estimate" });
  act(() => primary.focus());
  tick(11000);
  expect(primary.isConnected).toBe(true);
  act(() => primary.blur());
  tick(10100);
  expect(primary.isConnected).toBe(false);
  expect(document.activeElement).toBe(screen.getByText("Guide"));
  expect(window.scrollTo).toHaveBeenLastCalledWith({ top: 265, behavior: "instant" });
});

it("isolates Detailed's preview and yields immediately to real editing", () => {
  const { enter, launch } = setup(true);
  expect(screen.getByText("Quick estimate · Example")).toBeTruthy();
  const salary = screen.getByRole("textbox") as HTMLInputElement;
  fireEvent.input(salary, { target: { value: "940000" } });
  expect(screen.queryByRole("progressbar")).toBeNull();
  launch();
  next();
  const slider = screen.getByRole("slider") as HTMLInputElement;
  fireEvent.pointerDown(slider);
  expect(screen.getByText("Paused")).toBeTruthy();
  expect(slider.value).toBe("35");
  launch(); next(); next();
  fireEvent.click(screen.getByRole("button", { name: "Try my own estimate" }));
  expect(enter).toHaveBeenCalledOnce();
  expect(salary.value).toBe("940000");
});

it("keeps the completion card open after focus leaves and resumes its countdown on request", () => {
  setup();
  next(); next(); tick(7100);
  const keepOpen = screen.getByRole("button", { name: "Keep open" });
  fireEvent.click(keepOpen);
  tick(15000);
  expect(screen.getByRole("timer").textContent).toBe("Guide closes in 10 seconds");
  fireEvent.click(screen.getByRole("button", { name: "Resume" }));
  fireEvent.click(document.body);
  act(() => (document.activeElement as HTMLElement).blur());
  tick(10100);
  expect(screen.queryByRole("timer")).toBeNull();
});

it("keeps the annual tax explanation and primary action during the idle countdown", () => {
  setup();
  next(); next();
  const action = screen.getByRole("button", { name: "Try my own estimate" });
  tick(7100);
  for (const seconds of [10, 9, 8]) {
    expect(screen.getByRole("heading", { name: "Tax Journey" })).toBeTruthy();
    expect(action.isConnected).toBe(true);
    expect(screen.getByRole("timer").textContent).toBe("Guide closes in " + seconds + " seconds");
    tick(1000);
  }
  tick(7100);
  expect(screen.queryByRole("timer")).toBeNull();
});
