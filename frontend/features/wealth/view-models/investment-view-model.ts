import { averageYearlyGrowth, heldIncome, netFdrPayout, netFdrValue, reinvestedIncome } from "@/features/wealth/lib/net-savings-math";

export type InvestmentInputs = {
  /** What it costs to buy or join. */
  price: number;
  /** One-time costs on top: registration, agent, setup. */
  startCosts: number;
  monthlyIncome: number;
  monthlyCosts: number;
  /** Yearly rise in percent. */
  incomeRise: number;
  costsRise: number;
  /** On what is left of the income after costs. */
  taxRate: number;
  years: number;
  /** What the thing itself brings back at the end. */
  salePrice: number;
  /** True when the profit goes back in every year, false when it is taken out. */
  reinvest?: boolean;
};

/** The three ways people state the same profit. */
export type ProfitMode = "yearly" | "monthly" | "taka";

export function profitToMonthlyTaka(mode: ProfitMode, value: number, price: number) {
  return mode === "taka" ? value : (price * value) / (mode === "yearly" ? 1200 : 100);
}

export function monthlyTakaToProfit(mode: ProfitMode, monthly: number, price: number) {
  return mode === "taka" ? monthly : (monthly / price) * (mode === "yearly" ? 1200 : 100);
}

type FdrTerms = { rate: number; taxRate: number };

export type InvestmentStory = ReturnType<typeof buildInvestmentStory>;

const FALL = 0.8;

/**
 * One investment from the first taka to the sale, next to the same money in an FDR.
 * `inflation` is the yearly price rise used for `keepUp`.
 * `yearly` spreads the whole return over the years, so it can be read beside an FDR rate.
 */
export function buildInvestmentStory(inputs: InvestmentInputs, fdr: FdrTerms, inflation = 0) {
  const { monthlyCosts, monthlyIncome, price, reinvest = false, salePrice, startCosts, taxRate, years } = inputs;
  const putIn = Math.round(price + startCosts);
  const income = Math.round(reinvest ? reinvestedIncome({ ...inputs, principal: price }) : heldIncome({ ...inputs, months: Math.round(years * 12) }));
  const back = income + Math.round(salePrice);
  const profit = back - putIn;
  const monthlyNet = (monthlyIncome - monthlyCosts) * (1 - taxRate / 100);
  const incomeMonths = monthlyNet > 0 && !reinvest ? Math.ceil(putIn / monthlyNet) : null;
  const inFdr = Math.round(netFdrValue(putIn, fdr.rate, years, fdr.taxRate));
  const growth = (total: number) => (putIn > 0 && total > 0 ? averageYearlyGrowth(putIn, total, years) : null);
  return {
    putIn,
    income,
    sale: Math.round(salePrice),
    back,
    profit,
    roi: putIn > 0 ? (profit / putIn) * 100 : 0,
    yearly: growth(back),
    /** Months until the income alone has paid the money back, the sale, or not at all. */
    recovered: incomeMonths !== null && incomeMonths <= years * 12 ? incomeMonths : back >= putIn ? ("sale" as const) : ("never" as const),
    fdr: { total: inFdr, profit: inFdr - putIn, yearly: growth(inFdr) ?? 0 },
    /** Above zero when this beats the FDR. */
    lead: back - inFdr,
    /** Profit needed just to buy the same things at the end. */
    keepUp: Math.round(putIn * ((1 + inflation / 100) ** years - 1)),
  };
}

const HIGHEST_RATE = 1_000;

/** Yearly profit rate that ends level with the FDR. Zero when the money back at the end is already enough, null when no rate is. */
export function rateToMatchFdr(inputs: InvestmentInputs, fdr: FdrTerms) {
  const leadAt = (rate: number) => buildInvestmentStory({ ...inputs, monthlyIncome: profitToMonthlyTaka("yearly", rate, inputs.price) }, fdr).lead;
  if (leadAt(0) >= 0) return 0;
  if (leadAt(HIGHEST_RATE) < 0) return null;
  let low = 0;
  let high = HIGHEST_RATE;
  for (let step = 0; step < 40; step += 1) {
    const middle = (low + high) / 2;
    if (leadAt(middle) >= 0) high = middle;
    else low = middle;
  }
  return high;
}

/** Income and sale price both 20% lower, with the same costs. */
export function weakerInvestment(inputs: InvestmentInputs): InvestmentInputs {
  return { ...inputs, monthlyIncome: inputs.monthlyIncome * FALL, salePrice: inputs.salePrice * FALL };
}

const LONGEST_WAIT = 100 * 12;

export type FlatInputs = {
  price: number;
  startCosts: number;
  rent: number;
  /** Yearly rise in percent. */
  rentRise: number;
  monthlyCosts: number;
  /** Months without a tenant in every year. */
  emptyMonths: number;
  years: number;
};

/** How long rent alone takes to return the price, before counting any sale. */
export function buildFlatStory(inputs: FlatInputs, fdr: FdrTerms) {
  const { emptyMonths, monthlyCosts, price, rent, rentRise, startCosts, years } = inputs;
  const putIn = Math.round(price + startCosts);
  // Empty months are spread over the year, so the first year does not depend on when they fall.
  const flow = { costsRise: 0, incomeRise: rentRise, monthlyCosts, monthlyIncome: (rent * (12 - emptyMonths)) / 12, taxRate: 0 };
  const rentOver = (months: number) => heldIncome({ ...flow, months });
  const income = Math.round(rentOver(years * 12));
  const perYear = Math.round(rentOver(12));
  let paybackMonths: number | null = null;
  if (putIn > 0 && rentOver(LONGEST_WAIT) >= putIn) {
    let low = 1;
    let high = LONGEST_WAIT;
    while (low < high) {
      const middle = Math.floor((low + high) / 2);
      if (rentOver(middle) >= putIn - 0.01) high = middle;
      else low = middle + 1;
    }
    paybackMonths = low;
  }
  const inFdr = Math.round(netFdrValue(putIn, fdr.rate, years, fdr.taxRate));
  return {
    putIn,
    income,
    perYear,
    paybackMonths,
    /** Of everything paid for the flat, in percent. */
    yieldRate: putIn > 0 ? (perYear / putIn) * 100 : 0,
    share: putIn > 0 ? (income / putIn) * 100 : 0,
    fdrProfit: inFdr - putIn,
    saleToMatchFdr: Math.max(inFdr - income, 0),
  };
}

/** The price one katha has to reach. */
export function buildLandStory({ katha, perKatha, startCosts, years }: { katha: number; perKatha: number; startCosts: number; years: number }, fdr: FdrTerms) {
  const putIn = Math.round(katha * perKatha + startCosts);
  const toMatchFdr = Math.round(netFdrValue(putIn, fdr.rate, years, fdr.taxRate) / katha);
  return {
    putIn,
    toRecover: Math.round(putIn / katha),
    toMatchFdr,
    rise: (toMatchFdr / perKatha - 1) * 100,
    yearlyRise: averageYearlyGrowth(perKatha, toMatchFdr, years),
  };
}

/** Jewellery bought today and sold back to a shop. The saved gold price already includes VAT. */
export function buildGoldStory({ bhori, makingRate, pricePerBhori, priceRise, shopCut }: {
  bhori: number;
  /** All four in percent. */
  makingRate: number;
  priceRise: number;
  shopCut: number;
  pricePerBhori: number;
}) {
  const metal = bhori * pricePerBhori;
  const paid = Math.round(metal * (1 + makingRate / 100));
  const received = Math.round(metal * (1 + priceRise / 100) * (1 - shopCut / 100));
  return {
    paid,
    received,
    gain: received - paid,
    /** How far the gold price must rise before a sale returns what was paid. */
    riseToRecover: ((1 + makingRate / 100) / (1 - shopCut / 100) - 1) * 100,
  };
}

/** Someone offers a fixed amount every month. `stopMonth` is when the payments end and the money is not returned. */
export function buildOfferStory({ amount, monthly, stopMonth }: { amount: number; monthly: number; stopMonth: number }, fdr: FdrTerms) {
  const yearly = ((monthly * 12) / amount) * 100;
  // The offer is money in hand, so it is read against what an FDR leaves after tax.
  const fdrYearly = fdr.rate * (1 - fdr.taxRate / 100);
  const timesFdr = fdrYearly > 0 ? yearly / fdrYearly : null;
  const received = Math.round(monthly * stopMonth);
  return {
    yearly,
    fdrYearly,
    timesFdr,
    /** A plain comparison with a bank rate, not a finding about the person making the offer. */
    care: timesFdr === null || timesFdr > 2 ? ("high" as const) : timesFdr > 1.25 ? ("some" as const) : ("near" as const),
    monthsToOwnMoney: monthly > 0 ? Math.ceil(amount / monthly) : null,
    fdrMonthly: Math.round(netFdrPayout(amount, fdr.rate, 1, fdr.taxRate)),
    received,
    /** Below zero is money lost. */
    ifStopped: received - Math.round(amount),
  };
}
