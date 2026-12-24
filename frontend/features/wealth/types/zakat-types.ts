export type ZakatBasis = "silver" | "gold";

export type GoldPurity = "22k" | "21k" | "18k" | "traditional";

export type ZakatInputs = {
  basis: ZakatBasis;
  cash: number;
  gold: number;
  investments: number;
  receivables: number;
  liabilities: number;
  gold_bhori?: number;
  gold_ana?: number;
  gold_purity: GoldPurity;
  price_per_bhori?: number;
};

export type ZakatResult = {
  status: "due" | "not_due" | "price_needed";
  wealth: string;
  zakat_amount: string | null;
  zakat_rate: string;
  gold_only: boolean;
  /** Wealth minus nisab: negative when below it. */
  nisab_gap: string | null;
  nisab: {
    basis: ZakatBasis;
    weight_bhori: string;
    purity: string;
    price_per_bhori: string | null;
    amount: string | null;
    price_from: "saved" | "user" | null;
    saved_price_status: "fresh" | "stale" | "missing";
    saved_price_per_bhori: string | null;
    saved_price_at: string | null;
    provider: string | null;
    source_url: string | null;
  };
  gold: {
    purity: GoldPurity;
    price_per_bhori: string | null;
    price_status: "fresh" | "stale" | "missing";
    price_at: string | null;
    provider: string | null;
    source_url: string | null;
    /** Worth of the gold given by weight. */
    value: string | null;
  };
};
