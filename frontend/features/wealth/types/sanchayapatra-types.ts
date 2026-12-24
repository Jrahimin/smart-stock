export const CERTIFICATE_KEYS = ["family-savings", "pensioner-savings", "three-month-profit", "five-year-bangladesh"] as const;
export type CertificateKey = (typeof CERTIFICATE_KEYS)[number];
export type PayoutMonths = 1 | 3 | 12 | null;

/** The API sends money and rates as text, so nothing is lost on the way. */
type Decimal = string;

export type LimitProblem = {
  code: "below_minimum" | "above_limit" | "above_combined_limit" | "joint_not_allowed";
  allowed: Decimal | null;
};

export type CertificateResult = {
  certificate_type: CertificateKey;
  principal: Decimal;
  payout_months: PayoutMonths;
  tenure_years: number;
  annual_rate: Decimal;
  tax_rate: Decimal;
  payout: Decimal | null;
  gross_payout: Decimal | null;
  gross_profit: Decimal;
  tax: Decimal;
  net_profit: Decimal;
  returned: Decimal;
  is_minimum: boolean;
  by_year: Array<{ years: number; received: Decimal; returned: Decimal; profit: Decimal }>;
  maturity_date: string;
  limit_problem: LimitProblem | null;
};

export type CertificateCalculation = CertificateResult & {
  revision_id: string;
  rate_state: "current" | "expired" | "past";
  effective_from: string;
  effective_to: string;
  purchase_date: string;
};

export type RateSource = { notice_number: string; notice_date: string | null; url: string; checked_on: string | null };

export type PublicCertificate = {
  key: CertificateKey;
  name_bn: string;
  name_en: string;
  audience_bn: string;
  audience_en: string;
  buyers_bn: string;
  buyers_en: string;
  tenure_years: number;
  payout_months: PayoutMonths;
  card_rate: Decimal;
  minimum_amount: Decimal;
  single_limit: Decimal;
  joint_limit: Decimal | null;
  example: CertificateResult | null;
};

export type RateState = "current" | "expired" | "outdated" | "missing";

export type CertificateRates = {
  state: RateState;
  as_of: string;
  revision_id: string | null;
  effective_from: string | null;
  effective_to: string | null;
  source: RateSource | null;
  first_slab_limit: Decimal | null;
  combined_limit_single: Decimal | null;
  combined_limit_joint: Decimal | null;
  earliest_purchase_date: string | null;
  example_principal: Decimal;
  certificates: PublicCertificate[];
};

export type CalculateCertificateRequest = {
  certificate_type: CertificateKey;
  principal: number;
  purchase_date?: string;
  joint?: boolean;
  held_total?: number;
  held_same?: number;
};

/* Admin */

export type CertificateRules = {
  key: CertificateKey;
  enabled: boolean;
  name_bn: string;
  name_en: string;
  audience_bn: string;
  audience_en: string;
  buyers_bn: string;
  buyers_en: string;
  tenure_years: number;
  payout_months: PayoutMonths;
  rates: Array<Array<Decimal | null>>;
  minimum_amount: Decimal;
  single_limit: Decimal;
  joint_limit: Decimal | null;
  counts_toward_combined_limit: boolean;
  tax_rate: Decimal;
  tax_free_total: Decimal | null;
};

export type RatePack = {
  schema_version: number;
  effective_from: string;
  effective_to: string;
  source: RateSource;
  slab_limits: Decimal[];
  slab_method: "whole" | "excess" | "unconfirmed";
  combined_limit_single: Decimal;
  combined_limit_joint: Decimal;
  certificates: CertificateRules[];
};

export type RateRevisionSummary = {
  id: string;
  revision_number: number;
  status: "draft" | "published" | "superseded" | "discarded";
  effective_from: string;
  effective_to: string;
  edit_version: number;
  content_hash: string;
  created_at: string;
  updated_at: string;
  published_at: string | null;
  change_reason: string | null;
  discard_reason: string | null;
  copied_from_revision_id: string | null;
  replaces_revision_id: string | null;
};
export type RateRevision = RateRevisionSummary & { rules: RatePack | null };
export type RateRevisionOverview = {
  today: string;
  state: RateState;
  active_revision_id: string | null;
  days_left: number | null;
  revisions: RateRevisionSummary[];
};
export type RateIssue = { code: string; section: "rates" | "limits" | "tax" | "source"; message: string; certificate: CertificateKey | null };
export type RatePreview = {
  revision_id: string;
  edit_version: number;
  content_hash: string;
  principal: Decimal;
  blockers: RateIssue[];
  warnings: RateIssue[];
  rows: Array<{ certificate_type: CertificateKey; name: string; before: CertificateResult | null; after: CertificateResult | null }>;
};
