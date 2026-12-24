/** Names and terms for saved certificates. Rates, tax and limits come only from the backend. */

export type SanchayapatraCatalogEntry = {
  internalKey: string;
  displayName: string;
  shortLabel: string;
  durationYears: number;
  profitDistribution: "monthly" | "quarterly" | "yearly" | "maturity";
};

export const SANCHAYAPATRA_CATALOG: Record<string, SanchayapatraCatalogEntry> = {
  "family-savings": {
    internalKey: "family-savings",
    displayName: "Family Savings Certificate",
    shortLabel: "Family",
    durationYears: 5,
    profitDistribution: "monthly",
  },
  "pensioner-savings": {
    internalKey: "pensioner-savings",
    displayName: "Pensioner Savings Certificate",
    shortLabel: "Pensioner",
    durationYears: 5,
    profitDistribution: "monthly",
  },
  "five-year-bangladesh": {
    internalKey: "five-year-bangladesh",
    displayName: "5-Year Bangladesh Savings Certificate",
    shortLabel: "5-Year BD",
    durationYears: 5,
    profitDistribution: "maturity",
  },
  "three-month-profit": {
    internalKey: "three-month-profit",
    displayName: "3-Month Profit Based Savings Certificate",
    shortLabel: "3-Month",
    durationYears: 3,
    profitDistribution: "quarterly",
  },
};

export const SANCHAYAPATRA_CERTIFICATE_OPTIONS = Object.values(SANCHAYAPATRA_CATALOG).map((entry) => ({
  value: entry.internalKey,
  label: entry.displayName,
  shortLabel: entry.shortLabel,
}));

export function getSanchayapatraConfig(certificateType: string | undefined) {
  return SANCHAYAPATRA_CATALOG[certificateType ?? "family-savings"] ?? SANCHAYAPATRA_CATALOG["family-savings"];
}

/** A new entry starts without a rate, so the official one for its purchase date can be filled in. */
export function buildSanchayapatraMetadata(certificateType: string) {
  const config = getSanchayapatraConfig(certificateType);
  return { certificate_type: config.internalKey, profit_distribution: config.profitDistribution };
}
