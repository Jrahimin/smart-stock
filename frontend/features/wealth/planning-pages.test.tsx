// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { ReactElement } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { DpsSimulatorWorkspace } from "@/features/wealth/components/dps-simulator-workspace";
import { FdrToolWorkspace } from "@/features/wealth/components/fdr-tool-workspace";
import { GrowthToolWorkspace } from "@/features/wealth/components/growth-tool-workspace";
import { InvestmentPlannerWorkspace } from "@/features/wealth/components/investment-planner-workspace";
import { LoanToolWorkspace } from "@/features/wealth/components/loan-tool-workspace";
import { RetirementToolWorkspace } from "@/features/wealth/components/retirement-tool-workspace";
import { dropPaper, peekPaper } from "@/features/wealth/money/money-carry";
import { loanBalance } from "@/features/wealth/lib/net-savings-math";
import {
  addMonthsToDay,
  buildGrowthStory,
  buildLoanProgress,
  buildLoanStory,
  buildRetirementStory,
  type RetirementInputs,
} from "@/features/wealth/view-models/planning-view-model";

vi.mock("next/font/local", () => ({ default: () => ({ className: "font" }) }));
vi.mock("next/navigation", () => ({ usePathname: () => "/wealth/tools/emi", useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }) }));
vi.mock("@/features/auth/context/auth-context", () => ({ useAuth: () => ({ isAuthenticated: false }) }));
vi.mock("@/features/wealth/components/wealth-sub-nav", () => ({ WealthSubNav: () => null }));

const market = vi.hoisted(() => ({ data: undefined as unknown, isPending: false }));
vi.mock("@/features/global-markets/queries", () => ({ useMarketOverview: () => market }));

beforeEach(() => {
  window.localStorage.clear();
  vi.stubGlobal("matchMedia", () => ({ matches: true, addEventListener: vi.fn(), removeEventListener: vi.fn() }));
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const show = (page: ReactElement) => render(page).container;

// The EMI and CAGR figures are asserted against the backend in backend/app/tests/test_wealth_calculations.py.
describe("loan maths", () => {
  const loan = { principal: 1_000_000, annualRate: 12, months: 60 };

  it("gives the EMI, the interest and what a year less changes", () => {
    expect(buildLoanStory(loan)).toMatchObject({ emi: 22_244, total: 1_334_667, interest: 334_667, sooner: { saved: 70_643, more: 4_090 } });
  });

  it("pays the loan off exactly at the end", () => {
    expect(loanBalance(1_000_000, 12, 60, 0)).toBe(1_000_000);
    expect(loanBalance(1_000_000, 12, 60, 60)).toBeLessThan(0.01);
  });

  it("splits the first and last EMI into loan and interest", () => {
    expect(buildLoanStory(loan)).toMatchObject({ first: { principal: 12_244, interest: 10_000 }, last: { principal: 22_024, interest: 220 } });
    expect(buildLoanStory({ principal: 120_000, annualRate: 0, months: 12 }).last).toEqual({ principal: 10_000, interest: 0 });
  });

  it("handles no interest and the shortest term", () => {
    expect(buildLoanStory({ principal: 120_000, annualRate: 0, months: 12 })).toMatchObject({ emi: 10_000, interest: 0, sooner: null });
  });

  it("follows a running loan", () => {
    expect(buildLoanProgress(200_000, 50_000)).toEqual({ remaining: 150_000, percent: 25 });
    expect(buildLoanProgress(200_000, 900_000)).toEqual({ remaining: 0, percent: 100 });
    expect(addMonthsToDay("2026-01-31", 1)).toBe("2026-02-28");
    expect(addMonthsToDay("2026-12-15", 60)).toBe("2031-12-15");
  });
});

describe("retirement maths", () => {
  const base: RetirementInputs = {
    mode: "need", spending: 30_000, monthly: 0, saved: 500_000, years: 25, yearsAfter: 20, annualRate: 10, inflationRate: 8,
  };

  it("turns spending today into a monthly saving, and back again", () => {
    const need = buildRetirementStory(base);
    expect(need).toMatchObject({ laterSpending: 205_454, saving: 32_619 });
    expect(need.target).toBe(Math.round(30_000 * 1.08 ** 25 * 240));
    const have = buildRetirementStory({ ...base, mode: "have", monthly: need.saving });
    expect(Math.abs(have.income - 30_000)).toBeLessThanOrEqual(1);
    expect(have.own + have.growth).toBe(have.fund);
  });

  it("asks for nothing when the savings already get there", () => {
    expect(buildRetirementStory({ ...base, saved: 50_000_000 }).saving).toBe(0);
  });

  it("is plain addition when nothing grows", () => {
    expect(buildRetirementStory({ ...base, saved: 0, years: 20, annualRate: 0, inflationRate: 0 }).saving).toBe(30_000);
  });
});

describe("growth maths", () => {
  const base = { start: 100_000, years: 4, fdrRate: 9, fdrTaxRate: 10, inflationRate: 8 };

  it("finds the yearly rate and the two comparisons", () => {
    const story = buildGrowthStory({ ...base, end: 146_410 });
    expect(story.rate).toBeCloseTo(10, 6);
    expect(story).toMatchObject({ change: 46_410, fdr: 137_042, keepingUp: 136_049, doubleYears: 7.5, recovery: null });
    expect(story.realRate).toBeCloseTo((1.1 / 1.08 - 1) * 100, 6);
  });

  it("describes a fall and the way back", () => {
    const story = buildGrowthStory({ ...base, end: 50_000, years: 1 });
    expect(story.rate).toBeCloseTo(-50, 6);
    expect(story).toMatchObject({ change: -50_000, doubleYears: null, recovery: 100 });
  });
});

describe("pages", () => {
  it("answers retirement both ways", () => {
    show(<RetirementToolWorkspace locale="bn" />);
    fireEvent.click(screen.getByText("আগের জমা আছে?"));
    fireEvent.change(screen.getByLabelText("এখন কত জমা আছে"), { target: { value: "500000" } });
    expect(screen.getAllByText("৳৩২,৬১৯").length).toBeGreaterThan(0);
    fireEvent.click(screen.getByText("যা জমাই তাতে কত"));
    expect(screen.getByText("যা জমাচ্ছি, অবসরে চলবে?")).toBeTruthy();
    expect(screen.getByLabelText("মাসে কত জমান", { selector: "input[type=text]" })).toBeTruthy();
  });

  it("shows the loan interest rate beside the amount and follows it", () => {
    show(<LoanToolWorkspace locale="bn" />);
    const rate = screen.getByLabelText("বছরে interest rate");
    expect(rate).toHaveProperty("value", "১২");
    const before = document.body.textContent;
    fireEvent.change(rate, { target: { value: "৯" } });
    expect(rate).toHaveProperty("value", "৯");
    expect(document.body.textContent).not.toBe(before);
  });

  it("takes the loan to My Money without the example rate's EMI", () => {
    show(<LoanToolWorkspace locale="en" />);
    expect(screen.getAllByText("৳22,244").length).toBeGreaterThan(0);
    const link = screen.getByRole("link", { name: "Add to My Money" });
    link.addEventListener("click", (event) => event.preventDefault());
    expect(link.getAttribute("href")).toBe("/wealth/snapshot");
    fireEvent.click(link);
    expect(peekPaper()).toEqual({ given: {}, type: "loan" });
    fireEvent.change(screen.getByLabelText("Yearly interest"), { target: { value: "9" } });
    fireEvent.click(link);
    expect(peekPaper()?.given?.amount).toBe(20_758);
    dropPaper();
  });

  it("keeps the last answer but marks a box that cannot be read", () => {
    show(<LoanToolWorkspace locale="bn" />);
    const box = screen.getByLabelText("কত টাকা loan", { selector: "input[type=text]" });
    fireEvent.change(box, { target: { value: "abc" } });
    expect(screen.getByRole("alert")).toBeTruthy();
    fireEvent.change(box, { target: { value: "২০০০০০০" } });
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.getAllByText("৳৪৪,৪৮৯").length).toBeGreaterThan(0);
  });

  it("shows CAGR as growth or as a fall", () => {
    show(<GrowthToolWorkspace locale="bn" />);
    expect(screen.getAllByText("১২.৪৭%").length).toBeGreaterThan(0);
    fireEvent.change(screen.getByLabelText("এখন কত আছে"), { target: { value: "50000" } });
    expect(screen.getByText("বছরে গড়ে কমেছে (CAGR)")).toBeTruthy();
    expect(screen.getByText("১০০%")).toBeTruthy();
  });
});

describe("heroes with artwork", () => {
  it.each([
    ["dps", <DpsSimulatorWorkspace key="dps" locale="bn" />],
    ["fdr", <FdrToolWorkspace key="fdr" locale="bn" />],
    ["invest", <InvestmentPlannerWorkspace key="invest" locale="bn" />],
    ["loan", <LoanToolWorkspace key="loan" locale="bn" />],
  ])("%s shows its own picture, hidden from screen readers", (name, page) => {
    const image = show(page).querySelector("[data-art] img")!;
    expect(decodeURIComponent(image.getAttribute("src")!)).toContain(`/wealth/calculators/${name}.webp`);
    expect(image.getAttribute("alt")).toBe("");
  });

  it("follows the delay slider to both ends", () => {
    const page = show(<DpsSimulatorWorkspace locale="en" />);
    expect(page.textContent).toContain("3 years late৳7,91,051 less");
    const slider = screen.getByLabelText("How many years late?");
    fireEvent.change(slider, { target: { value: "0" } });
    expect(page.textContent).toContain("Nothing is lost");
    fireEvent.change(slider, { target: { value: "10" } });
    expect(page.textContent).toContain("Never start৳19,63,605 less");
  });

  it("shows what a late start costs each month when working from a target", () => {
    const page = show(<DpsSimulatorWorkspace locale="en" />);
    fireEvent.click(screen.getByText("From a target"));
    expect(page.textContent).toContain("3 years late৳34,357 more a month");
    fireEvent.change(screen.getByLabelText("How many years late?"), { target: { value: "10" } });
    expect(page.textContent).toContain("No time left");
  });

  describe("Invest cards", () => {
    const pick = (name: string) => fireEvent.click(screen.getByRole("radio", { name: new RegExp(name) }));

    it("keeps the numbers of each card and warns about a loss", () => {
      const page = show(<InvestmentPlannerWorkspace locale="en" />);
      expect(page.textContent).toContain("Total profit in 5 years৳6,00,000");
      fireEvent.click(screen.getByText("Change"));
      fireEvent.change(screen.getByLabelText("Your own money back at the end"), { target: { value: "100000" } });
      expect(page.textContent).toContain("Total loss in 5 years৳3,00,000");
      pick("Flat");
      expect(page.textContent).toContain("30 yrs 3 months");
      pick("Anything");
      expect(page.textContent).toContain("Total loss in 5 years৳3,00,000");
    });

    it("keeps one deal the same in all three ways of saying it", () => {
      const page = show(<InvestmentPlannerWorkspace locale="en" />);
      const box = () => screen.getByLabelText(/^(Profit a (year|month)|Taka a month you get)$/, { selector: "input[type=text]" }) as HTMLInputElement;
      const say = (mode: string) => fireEvent.click(screen.getByRole("button", { name: mode }));
      fireEvent.change(box(), { target: { value: "10" } });
      expect(page.textContent).toContain("Total profit in 5 years৳5,00,000");
      say("Monthly %");
      expect(box().value).toBe("0.83");
      expect(page.textContent).toContain("Total profit in 5 years৳5,00,000");
      say("Taka a month");
      expect(box().value).toBe("৳8,333");
      say("Yearly %");
      expect(box().value).toBe("10");
      fireEvent.click(screen.getByText("Add back"));
      expect(page.textContent).toContain("Total profit in 5 years৳6,10,510");
    });

    it("sends a very high rate to the offer card with the same numbers", () => {
      const page = show(<InvestmentPlannerWorkspace locale="en" />);
      expect(screen.queryByText("Check this offer")).toBeNull();
      fireEvent.click(screen.getByRole("button", { name: "Monthly %" }));
      fireEvent.change(screen.getByLabelText("Profit a month", { selector: "input[type=text]" }), { target: { value: "2" } });
      expect(page.textContent).toContain("24% a year, 3 times an FDR");
      fireEvent.click(screen.getByText("Check this offer"));
      expect((screen.getByLabelText("Money they ask for") as HTMLInputElement).value).toBe("৳10,00,000");
      expect(page.textContent).toContain("Be very careful");
    });

    it("answers a different question on each card", () => {
      const page = show(<InvestmentPlannerWorkspace locale="bn" />);
      pick("জমি");
      expect(page.textContent).toContain("৳৬,৫৩,২৯৫");
      pick("Offer");
      expect(page.textContent).toContain("খুব সাবধান");
      expect(page.textContent).toContain("৳৭০,০০০ loss");
      fireEvent.change(screen.getAllByLabelText("মাসে কত দেবে বলেছে")[0], { target: { value: "700" } });
      expect(page.textContent).toContain("FDR-এর কাছাকাছি");
    });

    it("uses the saved gold price, and a typed one when there is none", () => {
      market.data = { gold_rates: [{ purity: "22k", per_bhori: "200000.00", official: { freshness: "fresh", as_of: "2026-12-24T00:00:00Z" } }] };
      const page = show(<InvestmentPlannerWorkspace locale="en" />);
      pick("Gold");
      expect(page.textContent).toContain("৳1,70,000");
      market.data = undefined;
      fireEvent.change(screen.getByLabelText("Purity"), { target: { value: "21k" } });
      expect(screen.getByRole("alert").textContent).toContain("Enter the price of one bhori");
      fireEvent.change(screen.getByLabelText("Gold price per bhori"), { target: { value: "100000" } });
      expect(screen.queryByRole("alert")).toBeNull();
      expect(page.textContent).toContain("৳85,000");
    });
  });
});
