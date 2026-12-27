import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import { fitRates, slabLabel } from "@/features/wealth/components/sanchayapatra-admin";
import type { CertificateResult, PublicCertificate, RatePack } from "@/features/wealth/types/sanchayapatra-types";
import {
  certificateAmountRange,
  readCertificateResult,
} from "@/features/wealth/view-models/sanchayapatra-view-model";
import { formatDay, formatShortDay, getWealthSavingsLanguage } from "@/features/wealth/wealth-savings-language";

const family: CertificateResult = {
  certificate_type: "family-savings",
  principal: "500000",
  payout_months: 1,
  tenure_years: 5,
  annual_rate: "11.93",
  tax_rate: "10",
  payout: "4473.75",
  gross_payout: "4970.83",
  gross_profit: "298249.80",
  tax: "29824.80",
  net_profit: "268425.00",
  returned: "500000",
  is_minimum: false,
  by_year: [1, 2, 3, 4, 5].map((years) => ({ years, received: String(53685 * years), returned: years === 5 ? "500000" : "483050", profit: "0" })),
  maturity_date: "2031-12-24",
  limit_problem: null,
};

describe("reading the backend answer", () => {
  it("picks the figures for the chosen year and never past the term", () => {
    const early = readCertificateResult(family, 3);
    expect(early.now).toEqual({ years: 3, received: 161_055, returned: 483_050, profit: 0 });
    expect(early.full).toBe(false);
    expect([early.total, early.gain]).toEqual([644_105, 144_105]);
    expect(readCertificateResult(family, 9).kept).toBe(5);
    expect(early.payout).toBe(4473.75);
  });

  it("gives each certificate a slider that ends at its own limit", () => {
    const range = (single_limit: string, joint_limit: string | null, joint = false, minimum_amount = "10000") =>
      certificateAmountRange({ joint_limit, minimum_amount, single_limit } as PublicCertificate, joint).marks;
    const lakhs = (marks: number[]) => marks.map((mark) => mark / 100_000);
    expect(lakhs(range("4500000", null))).toEqual([1, 5, 10, 15, 20, 25, 30, 35, 40, 45]);
    expect(lakhs(range("3000000", "6000000", true))).toEqual([1, 5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55, 60]);
    expect(lakhs(range("1000000", null))).toEqual([1, 5, 10]);
  });
});

describe("admin rates", () => {
  const rules = {
    slab_limits: ["750000"],
    certificates: [{ key: "family-savings", tenure_years: 2, rates: [["9", "10"], ["8", "9"]] }],
  } as unknown as RatePack;

  it("names each amount step", () => {
    expect([0, 1].map((index) => slabLabel(["750000"], index))).toEqual(["Up to 7.5 lakh", "Above 7.5 lakh"]);
    expect(slabLabel(["1500000", "3000000"], 1)).toBe("15 lakh to 30 lakh");
    expect(slabLabel([], 0)).toBe("Any amount");
  });

  it("adds empty boxes for a new step and keeps what was typed", () => {
    expect(fitRates({ ...rules, slab_limits: ["750000", "1500000"] }).certificates[0].rates).toEqual([["9", "10"], ["8", "9"], [null, null]]);
    expect(fitRates({ ...rules, slab_limits: [] }).certificates[0].rates).toEqual([["9", "10"]]);
  });
});

describe("wording", () => {
  it("uses Bangla digits and months, and says ট্যাক্স", () => {
    const { sanchayapatra: bn } = getWealthSavingsLanguage("bn");
    expect(formatDay("2026-12-31", "bn")).toBe("৩১ ডিসেম্বর ২০২৬");
    expect(formatDay("2026-07-02", "en")).toBe("2 July 2026");
    expect(formatShortDay("2031-12-25", "en")).toBe("25 Dec 2031");
    expect(formatShortDay("2031-12-25", "bn")).toBe("২৫ ডিসেম্বর ২০৩১");
    expect(bn.answer(bn.when[1], true, false)).toBe("ট্যাক্স কেটে, প্রতি মাসে");
    expect(bn.answer(bn.when[1], false, true)).toBe("ট্যাক্স লাগবে না, প্রতি মাসে অন্তত");
  });

  it("holds no certificate rates in the frontend", () => {
    for (const file of ["catalog/sanchayapatra-catalog.ts", "catalog/wealth-catalog.ts", "components/sanchayapatra-tool-workspace.tsx", "money/money-language.ts", "wealth-savings-language.ts"]) {
      expect(readFileSync(`features/wealth/${file}`, "utf8")).not.toMatch(/10\.54|10\.59|10\.44|10\.48|11\.52|11\.93|11\.98|11\.8[23]/);
    }
  });
});
