import { describe, expect, it } from "vitest";

import { getMoneyLanguage } from "@/features/wealth/money/money-language";
import { getWealthToolsLanguage } from "@/features/wealth/wealth-tools-language";
import { getTaxPlannerDesktopGuideSteps, getTaxPlannerMobileGuideSteps } from "@/features/guide/config/tax-planner-guide";

describe("wealth landing language", () => {
  it("keeps familiar product terms while localizing tool and My Money guidance", () => {
    const tools = getWealthToolsLanguage("bn");
    const money = getMoneyLanguage("bn");

    expect(tools.fdr.title).toContain("FDR");
    expect(tools.zakat.learnMore).toContain("যাকাত");
    expect(tools.dps.milestone10Lakh).toContain("10");
    expect(money.title).toBe("My Money");
  });

  it("covers active rules, annual estimates, comparison and conditional filing scope in both tours", () => {
    const desktop = getTaxPlannerDesktopGuideSteps("en");
    const mobile = getTaxPlannerMobileGuideSteps("bn");
    expect(desktop.map((step) => step.id)).toEqual(["welcome", "quick", "detailed", "rebate", "finish"]);
    expect(desktop.map((step) => step.target)).toEqual([
      '[data-guide="tax-planner-year"]', '[data-guide="tax-planner-quick"]',
      '[data-guide="tax-planner-detailed"]', '[data-guide="tax-planner-result"]',
      '[data-guide="tax-planner-help"]',
    ]);
    expect(mobile.map((step) => step.target)).toEqual(desktop.map((step) => step.target));
    expect(desktop[1]?.dialog.message).toContain("Quick uses three yearly amounts");
    expect(desktop[3]?.dialog.message).toContain("it has not been deducted again");
    expect(desktop[2]?.dialog.message).toContain("only when the active rules support filing balances");
    expect(mobile[2]?.dialog.message).toContain("সক্রিয় নিয়মে দাখিলের হিসাব থাকলেই");
    expect(mobile[0]?.dialog.message).toContain("সক্রিয় নিয়ম");
    expect(mobile[3]?.dialog.message).toContain("স্লাইডার সরান");
    expect(mobile[4]?.dialog.message).toContain("সরকারি ই-রিটার্ন");
  });
});
