/** Mirrors backend money_schemas.py. Every value and date here was worked out by the backend. */
export type HoldingType = "dps" | "fdr" | "sanchayapatra" | "loan" | "cash" | "gold" | "stock" | "property" | "other";
export type CertificateType = "family-savings" | "pensioner-savings" | "three-month-profit" | "five-year-bangladesh";
export type GoldPurity = "22k" | "21k" | "18k";
export type EventStatus = "ok" | "no" | "later";
export type ItemStatus = "ok" | "no" | "due" | "unchecked" | "ahead";

/** What the owner told us about one paper. Dates are ISO days. */
export type Holding = {
  id: string;
  type: HoldingType;
  name: string;
  amount: number | null;
  balance: number | null;
  start_on: string | null;
  start_approx: boolean;
  months: number | null;
  annual_rate: number | null;
  /** DPS and FDR: the final amount written on the paper, before tax. It goes before the rate. */
  promised_total: number | null;
  tax_rate: number;
  payout_months: 0 | 1 | 3 | 12;
  certificate_type: CertificateType | null;
  gold_ana: number | null;
  gold_purity: GoldPurity;
  from_portfolio: boolean;
  /** Who holds it: a bank, a broker, a lender or a person. */
  institution: string;
  /** Account, registration, loan, BO or deed number. Private: shown as its last four until tapped. */
  account_no: string;
  note: string;
  size: string;
  /** What was paid for it. Loan: how much was borrowed. */
  cost: number | null;
  /** FDR: null when the owner is not sure. */
  auto_renew: boolean | null;
  /** A date that changes no figure: bought (gold, property) or due back (other). */
  noted_on: string | null;
  checked_at: string | null;
  added_on: string;
  past_unchecked: boolean;
  renewed_from_id: string | null;
  version: number;
};

export type MoneyEvent = {
  holding_id: string;
  key: string;
  status: EventStatus;
  happened_on: string;
  amount: number;
  recorded_at: string;
};
/** Without a status, the earlier answer is taken back. */
export type EventChange = Pick<MoneyEvent, "holding_id" | "key"> & Partial<MoneyEvent>;
export type Place = { on: string; name: string };
export type MoneyFacts = { holdings: Holding[]; events: MoneyEvent[]; places: Place[] };
export type MoneyChange = { holdings?: Holding[]; events?: EventChange[]; remove?: string[]; places?: Place[] };

export type ScheduleItem = {
  key: string;
  kind: "pay" | "receive" | "mature";
  on: string;
  amount: number;
  own: number;
  status: ItemStatus;
  /** Older than the paper's entry here, so taken as done without an answer of its own. */
  assumed: boolean;
  happened_on: string | null;
  ask_again_on: string | null;
  cash: number;
  last: boolean;
  after: number | null;
};
export type HoldingView = Holding & {
  value: number | null;
  rate: number | null;
  gap_months: number;
  ends_on: string | null;
  /** An FDR past its end: when the latest term began, if the bank renewed it each time. */
  renewal_on: string | null;
  payout: number | null;
  expected_own: number | null;
  expected_profit: number | null;
  /** Before tax, the way a bank prints it. */
  expected_total: number | null;
  missing: "start" | "months" | "rate" | "price" | null;
  schedule: ScheduleItem[];
  closed_on: string | null;
  profit: number | null;
};
export type Milestone = {
  on: string;
  kind: "first" | "lakh" | "half" | "opened" | "renewed" | "half_loan" | "extra" | "finished";
  holding_id: string;
  value: number;
};
export type YearBook = {
  year: number;
  /** Amounts hold every date taken as done; "before" is the assumed part of them. Counts keep the two apart. */
  saved: number;
  saved_before: number;
  payouts: number;
  payouts_before: number;
  saved_count: number;
  saved_count_before: number;
  saved_months: number[];
  saved_months_before: number[];
  payout_count: number;
  payout_count_before: number;
  matured_profit: number;
  finished: string[];
  emi: number;
  emi_count: number;
  loan_start: number | null;
  loan_end: number | null;
  /** Confirmed dates only. */
  stamps: number;
};
export type Journey = {
  since: string;
  profit: number;
  next: (Milestone & { payments_left: number }) | null;
  days: Milestone[];
  years: YearBook[];
};
export type AssetPart = "cash" | "put_away" | "gold" | "stock" | "property" | "other";
export type MoneyView = {
  today: string;
  holdings: HoldingView[];
  finished: HoldingView[];
  events: MoneyEvent[];
  places: Place[];
  totals: { have: number; owe: number; parts: Partial<Record<AssetPart, number>>; waiting: number; cash_short: boolean };
  journey: Journey | null;
  gold: Array<{ purity: GoldPurity; per_bhori: number; at: string | null; stale: boolean }>;
  /** Accounts only: whether reminder emails are on. Null while the server sends none. */
  emails?: boolean | null;
};
