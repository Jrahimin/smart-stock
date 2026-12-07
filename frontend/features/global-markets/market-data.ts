import type { AppLocale } from "@/lib/locale/app-locale";

export const TROY_OUNCE_GRAMS = 31.1034768;
export const MARKETS_PATH = "/wealth/global-markets";
export const LOCAL_GOLD_URL = "https://gold-price.bd/";
export type Currency = "USD" | "BDT";
export type Period = "1w" | "1m" | "3m" | "6m" | "1y" | "all" | "ytd";
export type Quote = {
  slug: string;
  symbol: string;
  category: string;
  currency: Currency;
  unit: string;
  provider: string;
  source_url: string;
  price: string | null;
  as_of: string | null;
  checked_at?: string | null;
  valid_until?: string | null;
  verified_at: string | null;
  freshness: "fresh" | "stale" | "notice" | "closed" | "awaiting_quote" | "unavailable";
  last_close?: string | null;
  close_date?: string | null;
  notice_pending?: boolean;
  detected_notice_url?: string | null;
  detected_notice_at?: string | null;
  change_per_gram?: string | null;
  change_from_date?: string | null;
  change_pct: number | null;
  quality: string | null;
  sparkline: number[];
  vat: "included" | "excluded" | "unspecified" | null;
};
export type GoldRate = {
  purity: string;
  per_gram: string | null;
  per_bhori: string | null;
  spot_per_gram: string | null;
  spot_per_bhori: string | null;
  difference_per_gram: string | null;
  official: Quote | null;
  friday_estimate?: { per_bhori: string; gold_date: string; fx_date: string } | null;
};
export type Overview = {
  jewellery_presets?: {
    kind: "making" | "exchange" | "buyback";
    percent: string | number;
    as_of: string;
    source_url: string;
  }[];
  assets: Quote[];
  gold_rates: GoldRate[];
  bhori_grams: string;
  bajus_public: boolean;
  generated_at: string;
};
export type Point = {
  fx_date?: string | null;
  date: string;
  time: string;
  notice_url?: string | null;
  value: number;
  quality: string;
  open: number | null;
  high: number | null;
  low: number | null;
  volume: number | null;
  sma20: number | null;
  sma50?: number | null;
  sma200?: number | null;
};
export type History = {
  asset: string;
  currency: Currency;
  period: Period;
  points: Point[];
  start_date?: string | null;
  carry_in: Point | null;
  fx_missing: number;
  indicators: {
    as_of: string | null;
    returns: Record<string, number | null>;
    low: number | null;
    high: number | null;
    sma20: number | null;
    rsi14: number | null;
    volatility_pct: number | null;
    support: number | null;
    resistance: number | null;
    trend: "above" | "below" | "flat" | null;
    pattern: "inside_bar" | "outside_bar" | null;
  };
};
export function numeral(locale: AppLocale, value: string | number | null | undefined, digits = 2) {
  if (value == null || value === "" || !Number.isFinite(Number(value))) return "—";
  return Number(value).toLocaleString(locale === "bn" ? "bn-BD" : "en-BD", {
    maximumFractionDigits: digits,
  });
}
export function money(
  locale: AppLocale,
  value: string | number | null | undefined,
  currency: Currency = "BDT",
) {
  if (value == null || value === "" || !Number.isFinite(Number(value))) return "—";
  const amount = Number(value);
  const formatted = Math.abs(amount).toLocaleString(
    locale === "bn" ? "bn-BD" : currency === "BDT" ? "en-IN" : "en-US",
    { minimumFractionDigits: Number.isInteger(amount) ? 0 : 2, maximumFractionDigits: 2 },
  );
  return (amount < 0 ? "−" : "") + (currency === "BDT" ? "৳" : "$") + formatted;
}
export function wholeTaka(locale: AppLocale, value: number | string | null | undefined) {
  return money(locale, value == null || value === "" ? null : Math.round(Number(value)));
}
export function percent(locale: AppLocale, value: number | null | undefined) {
  return value == null ? "—" : (value > 0 ? "+" : "") + numeral(locale, value) + "%";
}
export function localRateStatus(locale: AppLocale, quote?: Quote | null) {
  const bn = locale === "bn";
  if (!quote?.price) return bn ? "দর পাওয়া যায়নি" : "Rate unavailable";
  if (quote.freshness === "fresh" && quote.checked_at) {
    return (bn ? "দর দেখা হয়েছে " : "Checked ") + dateLabel(locale, quote.checked_at, true);
  }
  const date = quote.checked_at ?? quote.as_of;
  const label = bn ? "শেষ পাওয়া দর" : "Last available rate";
  return date ? label + " · " + dateLabel(locale, date) : label;
}

export function dateLabel(locale: AppLocale, value?: string | null, includeTime = false) {
  if (!value) return "—";
  return new Intl.DateTimeFormat(locale === "bn" ? "bn-BD" : "en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "Asia/Dhaka",
    ...(includeTime ? ({ hour: "2-digit", minute: "2-digit" } as const) : {}),
  }).format(new Date(value));
}
// A carried estimate can use older inputs than the latest provider timestamps.
export function carriedEstimateNote(locale: AppLocale, data: Overview | undefined, purity: string) {
  const rate = data?.gold_rates.find(row => row.purity === purity);
  const estimate = rate?.friday_estimate;
  const gold = data?.assets.find(asset => asset.slug === "gold");
  if (!estimate || (gold?.freshness === "fresh" && rate.spot_per_bhori)) return "";
  const fx = data?.assets.find(asset => asset.slug === "usd-bdt");
  if (estimate.gold_date === gold?.as_of?.slice(0, 10) && estimate.fx_date === fx?.as_of?.slice(0, 10)) return "";
  const goldDate = dateLabel(locale, estimate.gold_date);
  const fxDate = dateLabel(locale, estimate.fx_date);
  return locale === "bn"
    ? `শুক্রবারের হিসাব: সোনার দর ${goldDate}, ডলার রেট ${fxDate}।`
    : `Friday estimate uses gold from ${goldDate} and USD/BDT from ${fxDate}.`;
}

const assetLabels: Record<string, [string, string]> = {
  gold: ["Spot gold", "আন্তর্জাতিক সোনা"],
  silver: ["Silver", "রুপা"],
  "usd-bdt": ["US dollar", "মার্কিন ডলার"],
  platinum: ["Platinum", "প্লাটিনাম"],
  bitcoin: ["Bitcoin", "বিটকয়েন"],
  ethereum: ["Ethereum", "ইথেরিয়াম"],
};
export function assetLabel(locale: AppLocale, slug: string) {
  return assetLabels[slug]?.[locale === "bn" ? 1 : 0] ?? slug;
}
export function purityLabel(locale: AppLocale, purity: string) {
  if (purity === "traditional") return locale === "bn" ? "সনাতন" : "Traditional";
  return locale === "bn" ? numeral(locale, Number.parseInt(purity)) + " ক্যারেট" : purity.toUpperCase();
}
export function unitLabel(locale: AppLocale, unit: string) {
  const units: Record<string, [string, string]> = {
    troy_oz: ["troy oz", "ট্রয় আউন্স"],
    usd: ["USD", "ডলার"],
    coin: ["coin", "কয়েন"],
    gram: ["gram", "গ্রাম"],
  };
  return units[unit]?.[locale === "bn" ? 1 : 0] ?? unit;
}

export function compareSeries(
  first: Pick<Point, "date" | "value">[],
  second: Pick<Point, "date" | "value">[],
) {
  const other = new Map(second.map((p) => [p.date, p.value]));
  const shared = first.filter((p) => other.has(p.date));
  if (shared.length < 2) return [];
  const base = shared[0].value;
  const otherBase = other.get(shared[0].date)!;
  return shared.map((p) => ({
    time: p.date,
    first: (p.value / base - 1) * 100,
    second: (other.get(p.date)! / otherBase - 1) * 100,
  }));
}
