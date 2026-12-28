// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { GoldBoard } from "./gold-board";
import { GoldLab, LocalComparison } from "./gold-lab";
import { GoldValuation } from "./gold-valuation";
import type { Overview, Quote } from "./market-data";

afterEach(cleanup);

const quote: Quote = {
  slug: "bajus-22k",
  symbol: "22K",
  category: "local",
  currency: "BDT",
  unit: "gram",
  provider: "Gold Price Bangladesh",
  source_url: "https://gold-price.bd/api/gold/latest.json",
  price: "17955",
  freshness: "fresh",
  vat: "unspecified",
  as_of: "2026-12-04T18:00:00Z",
  verified_at: null,
  checked_at: "2026-12-05T12:00:00Z",
  change_pct: null,
  quality: "local_reference",
  sparkline: [],
};
const market: Overview = {
  assets: [],
  bhori_grams: "11.664",
  bajus_public: true,
  generated_at: "2026-12-05T12:00:00Z",
  gold_rates: [
    {
      purity: "22k",
      per_gram: "17955",
      per_bhori: "209427.12",
      spot_per_gram: null,
      spot_per_bhori: "100000",
      difference_per_gram: null,
      official: quote,
    },
  ],
};

it("labels the successful check and keeps the last local rate visible when stale", () => {
  const props = { locale: "en" as const, purity: "22k", onPurity: () => {}, showHistory: () => {} };
  const rate = { ...market.gold_rates[0], official: { ...quote, change_per_gram: "585" } };
  const { rerender } = render(<GoldBoard {...props} data={{ ...market, gold_rates: [rate] }} />);
  expect(screen.getByText(/^Checked /)).toBeTruthy();
  rerender(<GoldBoard {...props} data={{ ...market, gold_rates: [
    { ...rate, official: { ...rate.official, freshness: "stale" } },
  ] }} />);
  expect(screen.getByText(/^Last available rate/)).toBeTruthy();
});

it("labels the dated Friday estimate until a fresh spot quote replaces it", () => {
  const friday: Quote = { ...quote, slug: "gold", freshness: "closed", as_of: "2026-12-04T23:40:15Z" };
  const fx: Quote = { ...quote, slug: "usd-bdt", freshness: "fresh", as_of: "2026-12-04T00:00:00Z" };
  const props = { locale: "en" as const, purity: "22k", onPurity: () => {}, showHistory: () => {} };
  const { rerender } = render(<GoldBoard {...props} data={{ ...market, assets: [friday, fx] }} />);
  expect(
    screen.getByText("Based on Friday’s close · reopens Monday morning"),
  ).toBeTruthy();
  rerender(
    <GoldBoard
      {...props}
      data={{ ...market, assets: [{ ...friday, freshness: "awaiting_quote" }, fx] }}
    />,
  );
  expect(
    screen.getByText("Waiting for a new price · Friday close estimate"),
  ).toBeTruthy();
  expect(screen.getAllByText("৳1,00,000").length).toBeGreaterThan(0);
  rerender(
    <GoldBoard
      {...props}
      data={{
        ...market,
        assets: [{ ...friday, freshness: "fresh", as_of: "2026-12-06T22:05:00Z" }, fx],
      }}
    />,
  );
  expect(screen.queryByText(/Market closed/)).toBeNull();
  expect(screen.getByText("Spot")).toBeTruthy();
});

it("keeps the Friday estimate when a new spot quote is waiting for FX", () => {
  const gold: Quote = { ...quote, slug: "gold", freshness: "fresh", as_of: "2026-12-07T11:00:00Z" };
  const usdBdt: Quote = { ...quote, slug: "usd-bdt", freshness: "stale", as_of: "2026-12-01T00:00:00Z" };
  const rate = {
    ...market.gold_rates[0],
    spot_per_bhori: null,
    friday_estimate: { per_bhori: "163284", gold_date: "2026-12-04", fx_date: "2026-12-01" },
  };
  const props = { locale: "en" as const, purity: "22k", onPurity: () => {}, showHistory: () => {} };
  const { rerender } = render(
    <GoldBoard {...props} data={{ ...market, assets: [gold, usdBdt], gold_rates: [rate] }} />,
  );
  expect(screen.getByText("৳1,63,284")).toBeTruthy();
  expect(screen.getByText(/Waiting for a fresh USD\/BDT rate · Friday close estimate/)).toBeTruthy();
  rerender(
    <GoldBoard
      {...props}
      data={{
        ...market,
        assets: [gold, { ...usdBdt, freshness: "fresh", as_of: "2026-12-07T00:00:00Z" }],
        gold_rates: [{ ...rate, spot_per_bhori: "170000" }],
      }}
    />,
  );
  expect(screen.getByText("৳1,70,000")).toBeTruthy();
  expect(screen.getByText("Spot")).toBeTruthy();
});

it("applies historical USD and FX changes multiplicatively and keeps stale spot out of the estimate", () => {
  const scenario = { gold: -10, fx: 5, from: "2026-11-01", to: "2026-11-30" };
  const { rerender } = render(
    <GoldLab bhoriWeight={1} locale="en" purity="22k" scenario={scenario} data={market} />,
  );
  expect(screen.getByText("Estimated value in this scenario")).toBeTruthy();
  expect(screen.getByText("৳94,500")).toBeTruthy();
  expect(screen.getByText(/-5.5%/)).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Weaker taka" }));
  expect(screen.getByText("৳1,05,000")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Reset" }));
  expect(screen.getAllByText(/৳1,00,000/).length).toBeGreaterThan(0);
  rerender(
    <GoldLab
      bhoriWeight={1}
      locale="en"
      purity="22k"
      scenario={scenario}
      data={{ ...market, gold_rates: [{ ...market.gold_rates[0], spot_per_bhori: null }] }}
    />,
  );
  expect(screen.getByText("This estimate needs recent spot and FX rates.")).toBeTruthy();
});

it("applies editable VAT and deductions to the selected local rate", () => {
  render(<GoldValuation locale="en" purity="22k" onPurity={() => {}} data={market} />);
  expect(screen.getByText("৳2,09,427")).toBeTruthy();
  fireEvent.click(screen.getByRole("radio", { name: "Buying cost" }));
  fireEvent.click(screen.getByRole("button", { name: "About the gold valuation" }));
  expect(screen.getByText(/does not specify whether the local rate includes VAT/)).toBeTruthy();
  expect(screen.getByText("৳2,19,898")).toBeTruthy();
  fireEvent.click(screen.getByText("Making charges and deduction options"));
  fireEvent.change(screen.getByLabelText("Workmanship (৳)"), { target: { value: "1200" } });
  fireEvent.change(screen.getByLabelText("VAT (%)"), {
    target: { value: "10" },
  });
  expect(screen.getByText("৳2,31,570")).toBeTruthy();
  fireEvent.click(screen.getByRole("radio", { name: "Selling value" }));
  expect(screen.getByText("৳1,67,542")).toBeTruthy();
  fireEvent.change(screen.getByLabelText("Deduction (%)"), { target: { value: "100" } });
  expect(screen.getByText("৳0")).toBeTruthy();
  fireEvent.change(screen.getByLabelText("Deduction (%)"), { target: { value: "101" } });
  expect(screen.getByText("Enter a deduction between 0% and 100%.")).toBeTruthy();
});

it("defaults to the last local rate without offering manual prices", () => {
  const stale: Overview = { ...market, gold_rates: [{ ...market.gold_rates[0], spot_per_gram: "14000", official: { ...quote, freshness: "stale" } }] };
  render(<GoldValuation locale="en" purity="22k" onPurity={() => {}} data={stale} />);
  expect((screen.getByLabelText("Price to use") as HTMLSelectElement).value).toBe("local");
  expect(screen.queryByText(/Last available rate ·/)).toBeNull();
  expect(screen.getByRole("option", { name: "Bangladesh rate" })).toBeTruthy();
  expect(screen.getByRole("option", { name: "International rate" })).toBeTruthy();
  expect(screen.getByText("৳2,09,427")).toBeTruthy();
  expect(screen.queryByRole("option", { name: "Enter your own rate" })).toBeNull();
  fireEvent.change(screen.getByLabelText("Price to use"), { target: { value: "spot" } });
  expect((screen.getByLabelText("Price to use") as HTMLSelectElement).value).toBe("spot");
});

it("keeps dated fee shortcuts editable and recalculates a selected making charge with weight", () => {
  const policy = { as_of: "2026-05-01", source_url: "https://www.bajus.org/example.pdf" };
  const data: Overview = {
    ...market,
    jewellery_presets: [
      { ...policy, kind: "making", percent: "2" },
      { ...policy, kind: "exchange", percent: "7" },
      { ...policy, kind: "buyback", percent: "11" },
    ],
  };
  render(<GoldValuation locale="en" data={data} purity="22k" onPurity={() => {}} />);
  expect(screen.queryByText(/Minimum making charge/)).toBeNull();
  fireEvent.click(screen.getByRole("radio", { name: "Buying cost" }));
  fireEvent.click(screen.getByText("Making charges and deduction options"));
  fireEvent.click(screen.getByRole("button", { name: /Minimum making charge/ }));
  const amount = screen.getByLabelText("Workmanship (৳)") as HTMLInputElement;
  expect(Number(amount.value)).toBeCloseTo(4188.54, 2);
  fireEvent.change(screen.getByLabelText("Weight"), { target: { value: "2" } });
  expect(Number(amount.value)).toBeCloseTo(8377.08, 2);
  fireEvent.change(amount, { target: { value: "350" } });
  expect(amount.value).toBe("350");
  fireEvent.click(screen.getByRole("radio", { name: "Selling value" }));
  fireEvent.click(screen.getByRole("button", { name: /Exchange deduction/ }));
  expect((screen.getByLabelText("Deduction (%)") as HTMLInputElement).value).toBe("7");
  fireEvent.click(screen.getByRole("button", { name: /Buy-back deduction/ }));
  expect((screen.getByLabelText("Deduction (%)") as HTMLInputElement).value).toBe("11");
});

it("uses one weight for the valuation and world-price scenario, including small gram weights", () => {
  render(<GoldValuation locale="en" data={market} purity="22k" onPurity={() => {}} />);
  const disclosure = screen.getByText("What if gold or the dollar moves?").closest("details")!;
  fireEvent.click(disclosure.querySelector("summary")!);
  fireEvent.change(screen.getByLabelText("Unit"), { target: { value: "gram" } });
  fireEvent.change(screen.getByLabelText("Weight"), { target: { value: "0.01" } });
  expect(disclosure.querySelector(".gm-result strong")?.textContent).toBe("৳86");
});

it.each(["en", "bn"] as const)("discloses an unspecified local VAT basis in %s", locale => {
  render(<QueryClientProvider client={new QueryClient()}><LocalComparison data={market} purity="22k" locale={locale} /></QueryClientProvider>);
  expect(screen.getByText(locale === "en" ? /source does not specify whether the local rate includes VAT/ : /দরে ভ্যাট ধরা আছে কি না উৎসে বলা নেই/)).toBeTruthy();
});

it("shares the gold value on screen, and nothing without a valid weight", () => {
  const open = vi.spyOn(window, "open").mockReturnValue({} as Window);
  render(<GoldValuation locale="en" purity="22k" onPurity={() => {}} data={market} />);
  const share = screen.getByRole("button", { name: "Send on WhatsApp" }) as HTMLButtonElement;
  fireEvent.click(share);
  expect(new URL(String(open.mock.calls[0][0])).searchParams.get("text")).toContain("1 bhori of 22K gold is worth about ৳2,09,427.\nBangladesh gold rate, 5 December 2026.");
  fireEvent.change(screen.getByLabelText("Weight"), { target: { value: "0" } });
  expect(share.disabled).toBe(true);
  open.mockRestore();
});
