// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import type { ZakatInputs, ZakatResult } from "@/features/wealth/types/zakat-types";

const calculateZakat = vi.hoisted(() => vi.fn());
vi.mock("next/font/local", () => ({ default: () => ({ className: "" }) }));
vi.mock("@/lib/api/wealth-api", () => ({ calculateZakat, saveWealthScenario: vi.fn() }));
vi.mock("@/features/auth/context/auth-context", () => ({ useAuth: () => ({ isAuthenticated: false }) }));
vi.mock("@/features/wealth/components/wealth-sub-nav", () => ({ WealthSubNav: () => null }));

function answer(inputs: ZakatInputs, saved: "fresh" | "stale" | "missing"): ZakatResult {
  const rate = saved === "fresh" ? 200000 : null;
  const bhori = (inputs.gold_bhori ?? 0) + (inputs.gold_ana ?? 0) / 16;
  const wealth = inputs.cash + inputs.gold + bhori * (rate ?? 0) + inputs.investments + inputs.receivables - inputs.liabilities;
  const price = inputs.price_per_bhori ?? (saved === "fresh" ? 3207.6 : null);
  const amount = price && price * 52.5;
  const status = !amount ? "price_needed" : wealth >= amount ? "due" : "not_due";
  return {
    status, wealth: String(wealth), zakat_amount: amount ? String(status === "due" ? wealth * 0.025 : 0) : null, zakat_rate: "2.5",
    gold_only: inputs.gold + bhori > 0 && inputs.cash === 0,
    nisab_gap: amount ? String(wealth - amount) : null,
    gold: {
      purity: inputs.gold_purity, price_per_bhori: rate && String(rate), price_status: saved,
      price_at: "2026-12-24T13:00:00Z", provider: "Gold Price Bangladesh", source_url: "https://gold-price.bd/",
      value: rate && String(bhori * rate),
    },
    nisab: {
      basis: inputs.basis, weight_bhori: "52.5", purity: "22k", price_per_bhori: price ? String(price) : null,
      amount: amount ? String(amount) : null, price_from: inputs.price_per_bhori ? "user" : price ? "saved" : null,
      saved_price_status: saved, saved_price_per_bhori: saved === "missing" ? null : "3207.6",
      saved_price_at: saved === "missing" ? null : "2026-12-24T13:00:00Z",
      provider: "Gold Price Bangladesh", source_url: "https://gold-price.bd/",
    },
  };
}

async function open(saved: "fresh" | "stale" | "missing" = "fresh", gold?: string) {
  calculateZakat.mockImplementation(async (inputs: ZakatInputs) => answer(inputs, saved));
  // A fresh module each time, because the page keeps entries in memory between visits.
  vi.resetModules();
  if (gold) (await import("@/features/wealth/lib/gold-valuation-draft")).offerGoldDraft("zakat", { amount: gold, grams: 1, note: "২২ ক্যারেট" });
  const { ZakatToolWorkspace } = await import("./zakat-tool-workspace");
  const page = () => (
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <ZakatToolWorkspace locale="bn" />
    </QueryClientProvider>
  );
  const view = render(page());
  await waitFor(() => expect(calculateZakat).toHaveBeenCalled());
  return { ...view, page };
}

const cash = () => screen.getByLabelText<HTMLInputElement>("ক্যাশ, ব্যাংক ও মোবাইল ওয়ালেট");
const type = (value: string) => fireEvent.change(cash(), { target: { value } });

beforeEach(() => {
  calculateZakat.mockReset();
  vi.stubGlobal("matchMedia", () => ({ matches: true }));
});
afterEach(cleanup);

it("starts with a labelled example, empty boxes, and the nisab with its price, date and source", async () => {
  await open();
  expect(await screen.findByText("নিসাব: রুপা · ৳১,৬৮,৩৯৯")).toBeTruthy();
  expect(screen.getByText("উদাহরণ: ৳৩,০০,০০০ থাকলে যাকাত")).toBeTruthy();
  expect(screen.getByText("উদাহরণ")).toBeTruthy();
  expect(cash().placeholder).toBe("৳৩,০০,০০০");
  expect(screen.queryByText(/যাকাত দিতে হবে$/)).toBeNull();
  expect(cash().value).toBe("");
  expect(screen.getByText(/রুপা ৳৩,২০৮\/ভরি · ২৪/)).toBeTruthy();
  expect(screen.queryByText(/estimate/)).toBeNull();
  expect(screen.getByText("Gold Price Bangladesh").getAttribute("href")).toBe("https://gold-price.bd/");
  expect(screen.queryByText("গ্রামে হিসাব")).toBeNull();
});

it("reads Bangla digits", async () => {
  await open();
  type("৫,০০,০০০");
  expect(await screen.findByText("হ্যাঁ, যাকাত দিতে হবে")).toBeTruthy();
  expect(screen.getAllByText("৳১২,৫০০").length).toBeTruthy();
  expect(calculateZakat.mock.lastCall?.[0]).toMatchObject({ basis: "silver", cash: 500000 });
});

it.each(["abc", "-5", "১২ক"])("answers bad input %s with a message, not an amount", async (value) => {
  await open();
  type("500000");
  await screen.findAllByText("৳১২,৫০০");
  const calls = calculateZakat.mock.calls.length;
  type(value);
  expect(screen.getByText("শূন্য বা তার বেশি একটা সংখ্যা লিখুন।")).toBeTruthy();
  expect(screen.queryAllByText("৳১২,৫০০")).toHaveLength(0);
  expect(screen.queryAllByText("৳০")).toHaveLength(0);
  expect(calculateZakat.mock.calls.length).toBe(calls);
});

it.each([["missing", /আজকের রুপার দর পাওয়া যায়নি/], ["stale", /রুপার শেষ দরটা ২৪/]] as const)(
  "asks for a price when the saved one is %s", async (saved, message) => {
    await open(saved);
    type("500000");
    expect(await screen.findByText("উত্তর জানতে একটা দর লাগবে")).toBeTruthy();
    expect(screen.getByText(message)).toBeTruthy();
    fireEvent.change(screen.getByLabelText("রুপার দর, প্রতি ভরি"), { target: { value: "২০০০" } });
    expect(await screen.findByText("হ্যাঁ, যাকাত দিতে হবে")).toBeTruthy();
    expect(calculateZakat.mock.lastCall?.[0]).toMatchObject({ price_per_bhori: 2000 });
  },
);

it("takes the value from the gold tool and keeps other amounts between visits", async () => {
  const { unmount, page } = await open("fresh", "505197.00");
  expect(await screen.findByText("শুধু সোনা থাকলে সাধারণত সোনার নিসাব ধরা হয়।")).toBeTruthy();
  type("1000");
  unmount();
  render(page());
  await waitFor(() => expect(cash().value).toBe("৳১,০০০"));
  expect(screen.getByLabelText<HTMLInputElement>("সোনার মূল্য").value).toBe("৳৫,০৫,১৯৭");
});

it("shows how far the wealth is from nisab, and the gold slice only when due", async () => {
  const { container } = await open();
  const slice = () => container.querySelector("svg[data-due]")?.getAttribute("data-due");
  type("100000");
  expect(await screen.findByText("যাকাত দিতে হবে না")).toBeTruthy();
  expect(screen.getByText("নিসাবের চেয়ে ৳৬৮,৩৯৯ কম")).toBeTruthy();
  expect(slice()).toBe("false");
  type("250000");
  expect(await screen.findByText("নিসাবের চেয়ে ৳৮১,৬০১ বেশি")).toBeTruthy();
  expect(slice()).toBe("true");
});

it("keeps debts behind Add more and takes them off", async () => {
  await open();
  type("250000");
  expect(screen.queryByLabelText("দেনা")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: /আরও যোগ করুন.*investment/ }));
  fireEvent.change(screen.getByLabelText("দেনা"), { target: { value: "100000" } });
  expect(await screen.findByText("যাকাত দিতে হবে না")).toBeTruthy();
});

it("takes gold in bhori and ana, shows today's BAJUS rate, and carries the value over to taka", async () => {
  await open();
  expect(await screen.findByText("BAJUS দর ৳২,০০,০০০/ভরি")).toBeTruthy();
  expect(screen.getByText(/BAJUS/).title).toMatch(/Gold Price Bangladesh, ২৪/);
  fireEvent.change(screen.getByLabelText("ভরি"), { target: { value: "২" } });
  fireEvent.change(screen.getByLabelText("আনা"), { target: { value: "৮" } });
  expect(await screen.findAllByText("৳৫,০০,০০০", { selector: "b" })).toHaveLength(2);
  expect(calculateZakat.mock.lastCall?.[0]).toMatchObject({ gold: 0, gold_bhori: 2, gold_ana: 8, gold_purity: "22k" });
  fireEvent.click(screen.getByRole("button", { name: "টাকা" }));
  expect(screen.getByLabelText<HTMLInputElement>("সোনার মূল্য").value).toBe("৳৫,০০,০০০");
  await waitFor(() => expect(calculateZakat.mock.lastCall?.[0]).toMatchObject({ gold: 500000, gold_bhori: 0, gold_ana: 0 }));
});

it("asks for less than 16 ana", async () => {
  await open();
  fireEvent.change(screen.getByLabelText("আনা"), { target: { value: "16" } });
  expect(screen.getByRole("alert").textContent).toBe("সংখ্যা লিখুন। আনা ১৬-এর কম হবে।");
});

it("takes gold only in taka when today's gold rate is missing", async () => {
  await open("stale");
  expect(await screen.findByLabelText("সোনার মূল্য")).toBeTruthy();
  expect(screen.getByRole<HTMLButtonElement>("button", { name: "ভরি" }).disabled).toBe(true);
});

it("does not answer half-typed amounts, and keeps the last answer until the next is ready", async () => {
  await open();
  type("100000");
  expect(await screen.findByText("যাকাত দিতে হবে না")).toBeTruthy();
  const calls = calculateZakat.mock.calls.length;
  for (const value of ["2", "25", "250", "2500", "25000", "250000"]) type(value);
  expect(screen.getByText("যাকাত দিতে হবে না")).toBeTruthy();
  expect(await screen.findByText("হ্যাঁ, যাকাত দিতে হবে")).toBeTruthy();
  expect(calculateZakat.mock.calls.length).toBe(calls + 1);
});

it("drops the example as soon as something is entered", async () => {
  await open();
  await screen.findByText("উদাহরণ: ৳৩,০০,০০০ থাকলে যাকাত");
  fireEvent.change(screen.getByLabelText("ভরি"), { target: { value: "1" } });
  expect(cash().placeholder).toBe("৳");
  await waitFor(() => expect(screen.queryByText(/উদাহরণ/)).toBeNull());
  expect(calculateZakat.mock.lastCall?.[0]).toMatchObject({ cash: 0, gold_bhori: 1 });
});
