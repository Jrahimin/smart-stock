// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { MarketCalendar } from "./market-calendar";
import type { Point } from "./market-data";

vi.mock("./queries", () => ({
  useMarketHistory: () => ({ data: undefined, isPending: false, isError: false }),
}));

afterEach(cleanup);

it.each(["en", "bn"] as const)("shows monthly local gold changes and handles sparse data in %s", (locale) => {
  const points = [
    { date: "2025-12-31", time: "2025-12-31T12:00:00Z", value: 100 },
    { date: "2026-01-02", time: "2026-01-02T12:00:00Z", value: 100 },
    { date: "2026-01-31", time: "2026-01-31T12:00:00Z", value: 110 },
    { date: "2026-02-01", time: "2026-02-01T12:00:00Z", value: 110 },
    { date: "2026-02-28", time: "2026-02-28T12:00:00Z", value: 99 },
    { date: "2026-05-10", time: "2026-05-10T12:00:00Z", value: 90 },
  ] as Point[];
  const onMonth = vi.fn();
  render(
    <MarketCalendar points={points} locale={locale} local localSlug="bajus-22k"
      loadError={false} loading={false} retry={() => {}} onMonth={onMonth}
      selected="" label="Gold" />,
  );
  const january = screen.getByRole("button", { name: /January|জানুয়ারি/ });
  expect(january.textContent).toContain(locale === "bn" ? "+১০%" : "+10%");
  expect(screen.getByRole("button", { name: /February|ফেব্রুয়ারি/ }).textContent)
    .toContain(locale === "bn" ? "-১০%" : "-10%");
  const may = screen.getByRole("button", { name: /May|মে/ });
  expect(may.textContent).toContain("—");
  expect(may.textContent).toContain(locale === "bn" ? "আংশিক" : "Partial");
  expect(screen.getByText(locale === "bn" ? /প্রথম ও শেষ সংরক্ষিত/ : /first and last saved prices/)).toBeTruthy();
  fireEvent.click(january);
  expect(onMonth).toHaveBeenCalledWith("2026-01");
});

it("uses the singular label for a month with one saved price", () => {
  const points = [{ date: "2026-05-10", time: "2026-05-10T12:00:00Z", value: 90 }] as Point[];
  render(
    <MarketCalendar points={points} locale="en" local loadError={false} loading={false}
      retry={() => {}} onMonth={() => {}} selected="2026-05" label="Gold" />,
  );
  expect(screen.getByText(/1 price$/)).toBeTruthy();
});

it("requires exact month-end baselines for a continuously traded asset", () => {
  const points = [
    {date: "2025-12-29", value: 50},
    {date: "2026-01-01", value: 100},
    {date: "2026-01-31", value: 110},
    {date: "2026-02-28", value: 99},
  ].map(p => ({ ...p, time: p.date })) as Point[];
  render(<MarketCalendar points={points} locale="en" local={false} continuous
    loadError={false} loading={false} retry={() => {}} onMonth={() => {}}
    selected="" label="Bitcoin" />);
  const january = screen.getByRole("button", { name: /January/ });
  expect(january.textContent).toContain("+10%");
  expect(january.textContent).toContain("Partial");
  const february = screen.getByRole("button", { name: /February/ });
  expect(february.textContent).toContain("-10%");
  expect(february.textContent).not.toContain("Partial");
});

it.each(["en", "bn"] as const)("does not compare an average with a close in %s", (locale) => {
  const points = [
    { date: "2025-12-31", time: "2025-12-31", value: 100, quality: "daily_average" },
    { date: "2026-01-31", time: "2026-01-31", value: 110, quality: "ohlc" },
    { date: "2026-02-28", time: "2026-02-28", value: 121, quality: "ohlc" },
  ] as Point[];
  render(<MarketCalendar points={points} locale={locale} local={false} continuous
    loadError={false} loading={false} retry={() => {}} onMonth={() => {}}
    selected="" label="Bitcoin" />);
  expect(screen.getByRole("button", { name: /January|জানুয়ারি/ }).textContent).toContain("—");
  expect(screen.getByRole("button", { name: /February|ফেব্রুয়ারি/ }).textContent)
    .toContain(locale === "bn" ? "+১০%" : "+10%");
});

it("starts folded and opens from its heading, for phones", () => {
  render(<MarketCalendar points={[]} locale="en" local loadError={false} loading={false}
    retry={() => {}} onMonth={() => {}} selected="" label="Gold" />);
  const toggle = screen.getByRole("button", { name: "Month by month" });
  const section = document.getElementById(toggle.getAttribute("aria-controls")!)!;
  expect([toggle.getAttribute("aria-expanded"), section.dataset.open]).toEqual(["false", "false"]);
  fireEvent.click(toggle);
  expect([toggle.getAttribute("aria-expanded"), section.dataset.open]).toEqual(["true", "true"]);
});
