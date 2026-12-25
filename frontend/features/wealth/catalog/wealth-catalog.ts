import type {
  WealthComparisonCardModel,
  WealthComparisonSlug,
  WealthToolSlug,
} from "@/features/wealth/types/wealth-types";

export const WEALTH_CALCULATOR_NAV_ITEMS = [
  { label: "FDR", href: "/wealth/tools/fdr", icon: "🏦" },
  { label: "DPS", href: "/wealth/tools/dps", icon: "📅" },
  { label: "Sanchayapatra", href: "/wealth/tools/sanchayapatra", icon: "🇧🇩" },
  { label: "Zakat", href: "/wealth/tools/zakat", icon: "🤲" },
  { label: "Loan / EMI", href: "/wealth/tools/emi", icon: "💳" },
  { label: "Invest", href: "/tools/invest", icon: "📈" },
  { label: "Retirement", href: "/wealth/tools/retirement", icon: "🌅" },
  { label: "CAGR", href: "/wealth/tools/cagr", icon: "📊" },
] as const;

/** Bangladesh-oriented default rates (user can override in each tool). */
/** One example rate per product. Keep in step with backend wealth_assumptions_service.py. */
export const WEALTH_DEFAULT_RATES = {
  fdr: "9",
  dps: "10",
  invest: "12",
  loan: "12",
  inflation: "8",
} as const;

export const WEALTH_COMPARISON_CARDS: WealthComparisonCardModel[] = [
  {
    slug: "dps-vs-fdr",
    title: "Two paths. Different futures.",
    description: "One path rewards consistency. One path rewards certainty. Visit your future and see where each decision leads.",
  },
];

export const WEALTH_TOOL_DETAILS_DEFAULTS = {
  title: "Better forecasts",
  hint: "Optional — sharpen timelines, purchasing power, and Snapshot.",
} as const;

export const WEALTH_TOOL_CONFIG: Record<
  WealthToolSlug,
  {
    title: string;
    prompt: string;
    detailsTitle?: string;
    detailsHint?: string;
    includeInflationAssumption?: boolean;
    fields: Array<{
      key: string;
      label: string;
      type?: "number" | "date" | "select" | "text";
      defaultValue?: string;
      optional?: boolean;
      group?: "tenure" | "details";
      options?: Array<{ value: string; label: string }>;
    }>;
  }
> = {
  "tax-planner": {
    title: "Tax Planner",
    prompt: "Estimate yearly tax and explore how tax saving investments may affect it.",
    fields: [],
  },
  fdr: {
    title: "FDR — lock money",
    prompt: "What could a lump-sum FDR grow into, and how much flexibility would you trade for it?",
    detailsHint: "Profit payout style and inflation shape how returns feel over time.",
    includeInflationAssumption: true,
    fields: [
      { key: "principal", label: "Deposit amount", defaultValue: "500000" },
      { key: "annual_rate", label: "FDR interest rate (%)", defaultValue: WEALTH_DEFAULT_RATES.fdr },
      { key: "tenure_value", label: "Duration", defaultValue: "3", group: "tenure" },
      {
        key: "tenure_unit",
        label: "Duration unit",
        type: "select",
        defaultValue: "years",
        group: "tenure",
        options: [
          { value: "months", label: "Months" },
          { value: "quarters", label: "Quarters" },
          { value: "years", label: "Years" },
        ],
      },
      {
        key: "profit_distribution_type",
        label: "Profit sharing",
        type: "select",
        defaultValue: "maturity",
        group: "details",
        options: [
          { value: "maturity", label: "Compound at maturity" },
          { value: "monthly", label: "Monthly profit payout" },
          { value: "quarterly", label: "Quarterly profit payout" },
          { value: "yearly", label: "Yearly profit payout" },
        ],
      },
    ],
  },
  dps: {
    title: "DPS — save monthly",
    prompt: "What happens if you keep saving every month into a DPS-style plan?",
    includeInflationAssumption: true,
    fields: [
      { key: "monthly_payment", label: "Monthly savings", defaultValue: "10000" },
      { key: "annual_rate", label: "DPS interest rate (%)", defaultValue: WEALTH_DEFAULT_RATES.dps },
      { key: "tenure_value", label: "Duration", defaultValue: "5", group: "tenure" },
      {
        key: "tenure_unit",
        label: "Duration unit",
        type: "select",
        defaultValue: "years",
        group: "tenure",
        options: [
          { value: "months", label: "Months" },
          { value: "quarters", label: "Quarters" },
          { value: "years", label: "Years" },
        ],
      },
    ],
  },
  sanchayapatra: {
    title: "Government Savings Planner",
    prompt: "Turn today's savings into years of predictable family income.",
    fields: [
      {
        key: "certificate_type",
        label: "Certificate type",
        type: "select",
        defaultValue: "family-savings",
        options: [
          { value: "family-savings", label: "Family Savings Certificate" },
          { value: "five-year-bangladesh", label: "5-Year Bangladesh Savings Certificate" },
          { value: "pensioner-savings", label: "Pensioner Savings Certificate" },
          { value: "three-month-profit", label: "3-Month Profit Based Savings Certificate" },
        ],
      },
      { key: "principal", label: "Investment amount", defaultValue: "1000000" },
      { key: "purchase_date", label: "Purchase date", type: "date", optional: true },
      {
        key: "profit_distribution_type",
        label: "Profit distribution",
        type: "select",
        defaultValue: "configured",
        optional: true,
        options: [
          { value: "configured", label: "Use certificate default" },
          { value: "monthly", label: "Monthly" },
          { value: "quarterly", label: "Quarterly" },
          { value: "yearly", label: "Yearly" },
          { value: "maturity", label: "At maturity" },
        ],
      },
      { key: "notes", label: "Optional notes", type: "text", optional: true },
    ],
  },
  "compound-growth": {
    title: "Investment ROI",
    prompt: "Check the profit, ROI and payback time of land, a flat, a business or shares, and compare it with an FDR.",
    includeInflationAssumption: true,
    fields: [
      { key: "principal", label: "Starting with", defaultValue: "100000" },
      { key: "monthly_contribution", label: "Monthly saving", defaultValue: "5000" },
      { key: "annual_rate", label: "Expected return (%)", defaultValue: WEALTH_DEFAULT_RATES.invest },
      { key: "tenure_value", label: "Time horizon", defaultValue: "10", group: "tenure" },
      {
        key: "tenure_unit",
        label: "Duration unit",
        type: "select",
        defaultValue: "years",
        group: "tenure",
        options: [
          { value: "months", label: "Months" },
          { value: "quarters", label: "Quarters" },
          { value: "years", label: "Years" },
        ],
      },
    ],
  },
  emi: {
    title: "Loan / EMI",
    prompt: "What might this loan ask from your monthly life?",
    detailsHint: "Add a start date or repayments made so far to unlock payoff timelines and progress.",
    includeInflationAssumption: true,
    fields: [
      { key: "principal", label: "Loan amount", defaultValue: "1000000" },
      { key: "annual_rate", label: "Loan interest rate (%)", defaultValue: WEALTH_DEFAULT_RATES.loan },
      { key: "tenure_months", label: "Tenure (months)", defaultValue: "60" },
      { key: "loan_start_date", label: "Loan start date", type: "date", group: "details", optional: true },
      { key: "amount_repaid", label: "Amount repaid so far", group: "details", optional: true },
    ],
  },
  cagr: {
    title: "Understand past growth",
    prompt: "What average growth rate connects these two values?",
    fields: [
      { key: "beginning_value", label: "Starting value", defaultValue: "100000" },
      { key: "ending_value", label: "Ending value", defaultValue: "180000" },
      { key: "years", label: "Years", defaultValue: "5" },
    ],
  },
  zakat: {
    title: "Zakat estimate",
    prompt: "A calm educational estimate of eligible wealth. Zakat is applied at 2.5% when wealth is above nisab.",
    fields: [],
  },
  retirement: {
    title: "Retirement goal",
    prompt: "How close could you be to your future goal?",
    includeInflationAssumption: true,
    fields: [
      { key: "target_amount", label: "Goal amount", defaultValue: "5000000" },
      { key: "current_amount", label: "Already saved", defaultValue: "500000" },
      { key: "monthly_contribution", label: "Monthly savings", defaultValue: "15000" },
      { key: "annual_rate", label: "Expected return (%)", defaultValue: WEALTH_DEFAULT_RATES.invest },
      { key: "tenure_value", label: "Duration", defaultValue: "15", group: "tenure" },
      {
        key: "tenure_unit",
        label: "Duration unit",
        type: "select",
        defaultValue: "years",
        group: "tenure",
        options: [
          { value: "months", label: "Months" },
          { value: "quarters", label: "Quarters" },
          { value: "years", label: "Years" },
        ],
      },
    ],
  },
};

export const WEALTH_COMPARISON_DEFAULTS: Record<WealthComparisonSlug, { left: Record<string, string>; right: Record<string, string> }> = {
  "dps-vs-fdr": {
    left: { monthly_payment: "10000", annual_rate: WEALTH_DEFAULT_RATES.dps, years: "5" },
    right: { principal: "600000", annual_rate: WEALTH_DEFAULT_RATES.fdr, years: "5" },
  },
};
