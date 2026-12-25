import { describe, expect, it } from "vitest";

import { getInvestmentLanguage } from "@/features/wealth/investment-language";
import { heldIncome } from "@/features/wealth/lib/net-savings-math";
import {
  buildFlatStory, buildGoldStory, buildInvestmentStory, buildLandStory, buildOfferStory, type InvestmentInputs,
  monthlyTakaToProfit, profitToMonthlyTaka, rateToMatchFdr, weakerInvestment,
} from "@/features/wealth/view-models/investment-view-model";
import { buildWealthToolPath, listWealthSitemapPaths } from "@/lib/seo/wealth-page-seo";

const FDR = { rate: 9, taxRate: 10 };
const shop: InvestmentInputs = {
  costsRise: 0, incomeRise: 0, monthlyCosts: 15_000, monthlyIncome: 40_000, price: 500_000, salePrice: 0, startCosts: 50_000, taxRate: 0, years: 5,
};
const land: InvestmentInputs = { ...shop, monthlyCosts: 0, monthlyIncome: 0, price: 2_000_000, salePrice: 3_500_000, startCosts: 200_000 };

describe("investment ROI", () => {
  // The same figures are asserted against the backend in backend/app/tests/test_wealth_calculations.py.
  it("matches the backend evaluation of a shop", () => {
    const story = buildInvestmentStory(shop, FDR);
    expect(story).toMatchObject({ putIn: 550_000, income: 1_500_000, profit: 950_000, recovered: 22 });
    expect(story.roi).toBeCloseTo(172.73, 2);
    expect(story.yearly).toBeCloseTo(22.22, 2);
    expect(heldIncome({ ...shop, incomeRise: 5, costsRise: 10, taxRate: 10, months: 60 })).toBeCloseTo(1_398_046.5, 2);
  });

  it("compares land with the same money in an FDR", () => {
    const story = buildInvestmentStory(land, FDR);
    expect(story).toMatchObject({ profit: 1_300_000, recovered: "sale", income: 0 });
    expect(story.lead).toBe(3_500_000 - story.fdr.total);
  });

  it("reads one deal the same way as a yearly rate, a monthly rate or taka", () => {
    for (const [mode, value] of [["yearly", 12], ["monthly", 1], ["taka", 10_000]] as const) {
      expect(profitToMonthlyTaka(mode, value, 1_000_000)).toBeCloseTo(10_000, 6);
      expect(monthlyTakaToProfit(mode, 10_000, 1_000_000)).toBeCloseTo(value, 6);
    }
  });

  it("grows the profit when it goes back in, and matches an FDR at the rate it names", () => {
    const deal = { ...shop, monthlyCosts: 0, monthlyIncome: 10_000, price: 1_000_000, salePrice: 1_000_000, startCosts: 0 };
    expect(buildInvestmentStory(deal, FDR, 8)).toMatchObject({ profit: 600_000, fdr: { profit: 484_762 }, keepUp: 469_328 });
    const kept = buildInvestmentStory({ ...deal, reinvest: true }, FDR);
    expect(kept).toMatchObject({ profit: 762_342, recovered: "sale" });
    expect(kept.yearly).toBeCloseTo(12, 3);
    for (const reinvest of [false, true]) {
      const rate = rateToMatchFdr({ ...deal, reinvest }, FDR)!;
      expect(rate).toBeCloseTo(reinvest ? 8.22 : 9.7, 1);
      expect(buildInvestmentStory({ ...deal, reinvest, monthlyIncome: profitToMonthlyTaka("yearly", rate, 1_000_000) }, FDR).lead).toBe(0);
    }
    expect(rateToMatchFdr({ ...deal, salePrice: 2_000_000 }, FDR)).toBe(0);
  });

  it("shows a weaker result and a loss honestly", () => {
    expect(buildInvestmentStory(weakerInvestment(land), FDR)).toMatchObject({ profit: 600_000, recovered: "sale" });
    const loss = buildInvestmentStory({ ...land, salePrice: 1_000_000 }, FDR);
    expect(loss).toMatchObject({ profit: -1_200_000, recovered: "never" });
    expect(loss.yearly).toBeLessThan(0);
    expect(buildInvestmentStory({ ...land, salePrice: 0 }, FDR).yearly).toBeNull();
  });

  it("names every card in both languages", () => {
    expect(getInvestmentLanguage("bn").cards.land.name).toBe("জমি");
    expect(Object.keys(getInvestmentLanguage("bn").cards)).toEqual(Object.keys(getInvestmentLanguage("en").cards));
  });

  it("uses the new public route and leaves the legacy route out of the sitemap", () => {
    expect(buildWealthToolPath("compound-growth")).toBe("/tools/invest");
    expect(listWealthSitemapPaths()).toContain("/tools/invest");
    expect(listWealthSitemapPaths()).not.toContain("/wealth/tools/compound-growth");
  });
});

describe("flat", () => {
  const flat = { emptyMonths: 1, monthlyCosts: 5_000, price: 6_000_000, rent: 25_000, rentRise: 0, startCosts: 500_000, years: 10 };

  it("counts empty months and costs before saying when the money is back", () => {
    const story = buildFlatStory(flat, FDR);
    expect(story).toMatchObject({ putIn: 6_500_000, perYear: 215_000, income: 2_150_000, paybackMonths: 363, fdrProfit: 7_999_077, saleToMatchFdr: 12_349_077 });
    expect(story.share).toBeCloseTo(33.08, 2);
    expect(story.yieldRate).toBeCloseTo(3.31, 2);
  });

  it("gets there sooner when rent rises, on the exact month, and never when costs eat the rent", () => {
    expect(buildFlatStory({ ...flat, rentRise: 5 }, FDR).paybackMonths).toBeLessThan(240);
    expect(buildFlatStory({ ...flat, emptyMonths: 0, monthlyCosts: 0, price: 300_000, startCosts: 0 }, FDR).paybackMonths).toBe(12);
    expect(buildFlatStory({ ...flat, monthlyCosts: 30_000 }, FDR).paybackMonths).toBeNull();
  });
});

describe("land, gold and offers", () => {
  it("gives the price per katha that equals an FDR", () => {
    const land = { katha: 5, perKatha: 400_000, startCosts: 200_000, years: 5 };
    const story = buildLandStory(land, FDR);
    expect(story).toMatchObject({ putIn: 2_200_000, toRecover: 440_000, toMatchFdr: 653_295 });
    expect(story.rise).toBeCloseTo(63.32, 2);
    expect(story.yearlyRise).toBeCloseTo(10.31, 2);
  });

  it("shows what jewellery loses on the way back to the shop", () => {
    const ring = { bhori: 1, makingRate: 6, pricePerBhori: 200_000, priceRise: 0, shopCut: 15 };
    const story = buildGoldStory(ring);
    expect(story).toMatchObject({ paid: 212_000, received: 170_000, gain: -42_000 });
    expect(story.riseToRecover).toBeCloseTo(24.71, 2);
    expect(buildGoldStory({ ...ring, priceRise: story.riseToRecover }).gain).toBe(0);
  });

  it("puts a monthly promise beside an FDR", () => {
    const offer = { amount: 100_000, monthly: 5_000, stopMonth: 6 };
    expect(buildOfferStory(offer, FDR)).toMatchObject({ yearly: 60, care: "high", monthsToOwnMoney: 20, fdrMonthly: 675, fdrYearly: 8.1, received: 30_000, ifStopped: -70_000 });
    // 60% against the 8.1% an FDR leaves after tax.
    expect(buildOfferStory(offer, FDR).timesFdr).toBeCloseTo(7.4, 1);
    expect(buildOfferStory({ ...offer, monthly: 750 }, FDR).care).toBe("near");
    expect(buildOfferStory({ ...offer, monthly: 1_200 }, FDR).care).toBe("some");
    expect(buildOfferStory({ ...offer, monthly: 0 }, FDR)).toMatchObject({ monthsToOwnMoney: null, yearly: 0 });
  });
});
