import { describe, expect, it } from "vitest";

import { getInvestmentLanguage } from "@/features/wealth/investment-language";
import { getWealthSavingsLanguage } from "@/features/wealth/wealth-savings-language";
import { WEALTH_COMPARISON_DEFAULTS, WEALTH_DEFAULT_RATES } from "@/features/wealth/catalog/wealth-catalog";
import { requiredMonthlyForTarget } from "@/features/wealth/lib/net-savings-math";
import { parseSavingsNumber, yearStops } from "@/features/wealth/lib/savings-input";
import { formatTaka } from "@/features/wealth/lib/wealth-formatters";
import {
  milestoneMonth,
  buildDpsDelayStory,
  buildDpsVsFdrStory,
  buildFdrStory,
  monthsToReach,
} from "@/features/wealth/view-models/savings-view-model";
import { listWealthSitemapPaths } from "@/lib/seo/wealth-page-seo";
import nextConfig from "../../next.config";

// The same figures are asserted against the backend in backend/app/tests/test_wealth_calculations.py.
const dps = (monthly: number, delayYears: number, years = 10) =>
  buildDpsDelayStory({ monthly, delayYears, years, annualRate: 10, taxRate: 10 });

describe("DPS cost of waiting", () => {
  it("matches the film's example and its two parts", () => {
    expect(dps(10_000, 3)).toMatchObject({ today: 1_963_605, later: 1_172_554, gap: 791_051, notDeposited: 360_000, lostGrowth: 431_051 });
  });

  it.each([
    [5_000, 3, 395_526, 215_526],
    [20_000, 3, 1_582_102, 862_102],
    [10_000, 5, 1_206_671, 606_671],
  ])("monthly %i, %i years late", (monthly, delay, gap, lostGrowth) => {
    expect(dps(monthly, delay)).toMatchObject({ gap, lostGrowth });
  });

  it("caps a delay at the whole period and never invents a loss", () => {
    const whole = { later: 0, gap: 1_963_605, notDeposited: 1_200_000, lostGrowth: 763_605, catchUpMonthly: null };
    expect(dps(10_000, 10)).toMatchObject(whole);
    expect(dps(10_000, 15)).toMatchObject(whole);
    expect(dps(10_000, 0)).toMatchObject({ gap: 0, notDeposited: 0, lostGrowth: 0 });
  });

  it("finds the monthly amount that makes up for a late start", () => {
    expect(Math.round(dps(10_000, 3).catchUpMonthly ?? 0)).toBe(16_746);
    expect(Math.round(requiredMonthlyForTarget(1_963_605, 10, 7, 10) ?? 0)).toBe(16_746);
    expect(requiredMonthlyForTarget(120_000, 0, 1, 10)).toBe(10_000);
  });

  it("splits both starts into deposits and payments", () => {
    expect(dps(10_000, 3)).toMatchObject({
      deposits: { today: 1_200_000, later: 840_000 },
      payments: { all: 120, missed: 36, left: 84 },
      catchUp: { deposited: 1_406_697, more: 6_746 },
    });
    expect(dps(10_000, 10)).toMatchObject({ deposits: { later: 0 }, payments: { left: 0 }, catchUp: null });
  });

  it("finds the month a milestone is reached", () => {
    expect(monthsToReach(1_000_000, { monthly: 10_000, annualRate: 0, taxRate: 10 })).toBe(100);
    expect(monthsToReach(1_000_000_000, { monthly: 1, annualRate: 0, taxRate: 10 })).toBeNull();
  });
});

describe("FDR", () => {
  const base = { principal: 500_000, annualRate: 9, months: 36, taxRate: 10, inflationRate: 8 };

  it("shows the maturity value and what it buys today", () => {
    expect(buildFdrStory({ ...base, payout: "maturity" })).toMatchObject({ headline: 632_763, profit: 132_763, inTodaysPrice: 502_308, realGain: 2_308 });
  });

  it.each([["monthly", 3_375], ["quarterly", 10_125], ["yearly", 40_500]] as const)("%s payout returns the principal at the end", (payout, headline) => {
    expect(buildFdrStory({ ...base, payout })).toMatchObject({ headline, profit: 121_500, returned: 500_000 });
  });

  it("supports terms shorter than a year", () => {
    expect(buildFdrStory({ ...base, months: 6, payout: "monthly" }).profit).toBe(20_250);
    // Under a year there is nothing to compound, so taking the profit at the end gives the same.
    expect(buildFdrStory({ ...base, months: 6, payout: "maturity" }).profit).toBe(20_250);
  });
});

describe("DPS vs FDR", () => {
  const base = { monthly: 10_000, dpsRate: 10, fdrRate: 9, years: 5, taxRate: 10, fdrPrincipal: null };

  it("uses the same after-tax results as the single tools", () => {
    const story = buildDpsVsFdrStory(base);
    expect(story).toMatchObject({ dps: 756_934, fdr: 890_857, gap: 133_923, leader: "fdr", principal: 600_000, matchingPrincipal: 509_801 });
    expect(story.dps).toBe(dps(10_000, 0, 5).today);
    expect(story.fdr).toBe(buildFdrStory({ principal: 600_000, annualRate: 9, months: 60, taxRate: 10, inflationRate: 8, payout: "maturity" }).total);
  });

  it("keeps an edited FDR amount and a real 0% rate", () => {
    expect(buildDpsVsFdrStory({ ...base, fdrPrincipal: 300_000 })).toMatchObject({ leader: "dps", sameTotal: false });
    expect(buildDpsVsFdrStory({ ...base, dpsRate: 0, fdrRate: 0 })).toMatchObject({ dps: 600_000, fdr: 600_000, leader: "tie" });
  });
});

describe("shared inputs and rates", () => {
  it("reads Bangla and English digits the same way", () => {
    expect(parseSavingsNumber("৫০০০")).toBe(5_000);
    expect(parseSavingsNumber("৳৫,০০,০০০")).toBe(parseSavingsNumber("5,00,000"));
    expect(parseSavingsNumber("১০.৫%")).toBe(10.5);
    expect(parseSavingsNumber("−3", { min: -50 })).toBe(-3);
  });

  it("rejects blank, wrong, negative and absurd amounts", () => {
    for (const raw of ["", " ", "abc", "-5", "1.2.3", "9".repeat(20)]) expect(parseSavingsNumber(raw)).toBeNull();
    expect(parseSavingsNumber("0", { min: 1 })).toBeNull();
  });

  it("writes taka in the page's own digits", () => {
    expect(formatTaka(791_051, "bn")).toBe("৳৭,৯১,০৫১");
    expect(formatTaka(791_051, "en")).toBe("৳7,91,051");
    expect(formatTaka(-5_000, "en")).toBe("−৳5,000");
    expect(formatTaka(null, "bn")).toBe("—");
  });

  it("uses one example rate per product", () => {
    expect(WEALTH_DEFAULT_RATES).toMatchObject({ dps: "10", fdr: "9" });
    expect(WEALTH_COMPARISON_DEFAULTS["dps-vs-fdr"]).toMatchObject({ left: { annual_rate: "10" }, right: { annual_rate: "9" } });
  });
});

/** Words people say in English, kept that way in the Bangla copy. */
const FAMILIAR_ENGLISH = /\b(My Money|Profit|profit|rate|Rate|Save|save|Target|target|Slider|bar|Grey|estimate|prediction|risk|investment|check|Check|Card|notice|website|load|limit|Joint|joint|Loss|loss|Registration|advance|invest|Invest|Flat|flat|registration|Offer|offer|gold|coin|design)\b/g;

describe("Bangla pages", () => {
  /** Every string on the pages, with functions called using plain Bangla values. */
  function collect(value: unknown): string[] {
    if (typeof value === "string") return [value];
    if (typeof value === "function") return collect((value as (...args: unknown[]) => unknown)(...(value.length === 1 ? [3] : ["৩", "৪", "৫", "৬", "৭"])));
    return value && typeof value === "object" ? Object.values(value).flatMap(collect) : [];
  }

  it("use English only for familiar finance words", () => {
    const texts = [getWealthSavingsLanguage("bn"), getInvestmentLanguage("bn")].flatMap(collect);
    expect(texts.length).toBeGreaterThan(150);
    const leftovers = texts.filter((text) => /[A-Za-z]/.test(text.replace(/\{\w+\}|DPS|FDR/g, "").replace(FAMILIAR_ENGLISH, "")));
    expect(leftovers).toEqual([]);
    expect(texts.filter((text) => text.includes("কর ") && /(^| )কর /.test(text))).toEqual([]);
  });
});

describe("compare pages", () => {
  it("lists only DPS vs FDR and sends the removed pages on for good", async () => {
    expect(listWealthSitemapPaths().filter((path) => path.startsWith("/wealth/compare"))).toEqual(["/wealth/compare/dps-vs-fdr"]);
    const compare = (await nextConfig.redirects!()).filter(({ source }) => source.startsWith("/wealth/compare/"));
    expect(compare.map(({ source, destination }) => [source, destination])).toEqual([
      ["/wealth/compare/inflation-impact", "/wealth/tools/fdr"],
      ["/wealth/compare/:slug(save-vs-spend|fdr-vs-stocks)", "/tools/invest"],
      ["/wealth/compare/loan-prepayment-vs-investing", "/wealth/tools/emi"],
    ]);
    expect(compare.every((redirect) => "permanent" in redirect && redirect.permanent)).toBe(true);
  });
});

describe("slider stops", () => {
  it("prints round years with both ends and never crowds them", () => {
    expect(yearStops(1, 20)).toEqual([1, 3, 5, 7, 10, 15, 20]);
    expect(yearStops(1, 30)).toEqual([1, 5, 10, 15, 20, 25, 30]);
    expect(yearStops(0, 10)).toEqual([0, 1, 3, 5, 7, 10]);
    expect(yearStops(0, 2)).toEqual([0, 1, 2]);
    expect(yearStops(0, 30)).toEqual([0, 3, 7, 10, 15, 20, 25, 30]);
  });
});

describe("milestone months", () => {
  it("counts from Bangladesh's month, already January while UTC is still in December", () => {
    const now = new Date("2026-12-31T23:13:00Z");
    expect(milestoneMonth(75, "en", now)).toBe("April 2033");
    expect(milestoneMonth(0, "bn", now)).toBe("জানুয়ারি ২০২৭");
    expect(milestoneMonth(null, "en", now)).toBeNull();
  });
});
