export type WealthToolSlug =
  | "fdr"
  | "dps"
  | "sanchayapatra"
  | "compound-growth"
  | "emi"
  | "cagr"
  | "zakat"
  | "retirement"
  | "tax-planner";

export type WealthComparisonSlug = "dps-vs-fdr";

export type MoneySnapshotAsset = {
  id: string;
  category: string;
  label: string;
  value: string | number;
  currency: string;
  liquidity_tier: string;
  metadata_json?: Record<string, unknown>;
};

export type MoneySnapshotLiability = {
  id: string;
  category: string;
  label: string;
  balance: string | number;
  interest_rate?: string | number | null;
  monthly_emi?: string | number | null;
  remaining_months?: number | null;
  metadata_json?: Record<string, unknown>;
};

export type MoneySnapshot = {
  id: string;
  country_code: string;
  currency: string;
  monthly_savings?: string | number | null;
  primary_goal?: string | null;
  assets: MoneySnapshotAsset[];
  liabilities: MoneySnapshotLiability[];
};

export type WealthComparisonCardModel = {
  slug: WealthComparisonSlug;
  title: string;
  description: string;
};

export type LocalMoneySnapshotDraft = {
  monthly_savings?: number;
  assets: Array<{ category: string; label: string; value: number; metadata?: Record<string, unknown> }>;
  liabilities: Array<{
    category: string;
    label: string;
    balance: number;
    interest_rate?: number;
    monthly_emi?: number;
    remaining_months?: number;
    metadata?: Record<string, unknown>;
  }>;
  savedScenarioTitles: string[];
};
