// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";
import { GoldBoard } from "./gold-board";
import { GoldLab } from "./gold-lab";
import { GoldValuation } from "./gold-valuation";
import type { Overview, Quote } from "./market-data";

afterEach(cleanup);

const quote: Quote = {
  slug: "bajus-22k",
  symbol: "22K",
  category: "local",
  currency: "BDT",
  unit: "gram",
  provider: "BAJUS",
  source_url: "https://www.bajus.org/gold-price",
  price: "17955",
  freshness: "notice",
  vat: "included",
  as_of: "2026-12-04T18:00:00Z",
  verified_at: null,
  change_pct: null,
  quality: "notice",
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

it("labels the dated Friday estimate until a fresh spot quote replaces it", () => {
  const friday: Quote = { ...quote, slug: "gold", freshness: "closed", as_of: "2026-12-04T23:40:15Z" };
  const fx: Quote = { ...quote, slug: "usd-bdt", freshness: "fresh", as_of: "2026-12-04T00:00:00Z" };
  const props = { locale: "en" as const, purity: "22k", onPurity: () => {}, showHistory: () => {} };
  const { rerender } = render(<GoldBoard {...props} data={{ ...market, assets: [friday, fx] }} />);
  expect(
    screen.getByText("Market closed · Friday close estimate · 4 Dec 2026 · FX 4 Dec 2026"),
  ).toBeTruthy();
  rerender(
    <GoldBoard
      {...props}
      data={{ ...market, assets: [{ ...friday, freshness: "awaiting_quote" }, fx] }}
    />,
  );
  expect(
    screen.getByText("Waiting for a fresh quote · Friday close estimate · 4 Dec 2026 · FX 4 Dec 2026"),
  ).toBeTruthy();
  expect(screen.getByText("৳1,00,000")).toBeTruthy();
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
  expect(screen.getByText("Spot · 7 Dec 2026 · FX 4 Dec 2026")).toBeTruthy();
});

it("keeps both Friday estimate dates when a new spot quote is waiting for FX", () => {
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
  expect(screen.getByText(/Waiting for a fresh USD\/BDT rate.*4 Dec 2026 · FX 1 Dec 2026/)).toBeTruthy();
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
  expect(screen.getByText("Spot · 7 Dec 2026 · FX 7 Dec 2026")).toBeTruthy();
});

it("applies historical USD and FX changes multiplicatively and keeps stale spot out of the estimate", () => {
  const scenario = { gold: -10, fx: 5, from: "2026-11-01", to: "2026-11-30" };
  const { rerender } = render(<GoldLab locale="en" purity="22k" scenario={scenario} data={market} />);
  expect(screen.getByText("৳94,500")).toBeTruthy();
  expect(screen.getByText(/-5.5%/)).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Weaker taka" }));
  expect(screen.getByText("৳1,05,000")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Reset" }));
  expect(screen.getAllByText(/৳1,00,000/).length).toBeGreaterThan(0);
  rerender(
    <GoldLab
      locale="en"
      purity="22k"
      scenario={scenario}
      data={{ ...market, gold_rates: [{ ...market.gold_rates[0], spot_per_bhori: null }] }}
    />,
  );
  expect(screen.getByText("This estimate needs recent spot and FX rates.")).toBeTruthy();
});

it("uses the published VAT-inclusive rate as-is and itemizes only the amounts entered in Buy mode", () => {
  render(<GoldValuation locale="en" purity="22k" onPurity={() => {}} data={market} />);
  expect(screen.getByText("৳2,09,427.12")).toBeTruthy();
  expect(screen.getByText(/published BAJUS rate includes VAT/)).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Buy" }));
  fireEvent.change(screen.getByLabelText("Workmanship (৳)"), { target: { value: "1200" } });
  fireEvent.change(screen.getByLabelText("Separately quoted tax (৳)"), {
    target: { value: "300" },
  });
  expect(screen.getByText("৳2,10,927.12")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Sell" }));
  fireEvent.change(screen.getByLabelText("Dealer deduction (%)"), { target: { value: "100" } });
  expect(screen.getByText("৳0")).toBeTruthy();
  fireEvent.change(screen.getByLabelText("Dealer deduction (%)"), { target: { value: "101" } });
  expect(screen.getByText("Enter a deduction between 0% and 100%.")).toBeTruthy();
});
