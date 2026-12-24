import { getSanchayapatraConfig } from "@/features/wealth/catalog/sanchayapatra-catalog";

type SavedAsset = { metadata: Record<string, unknown>; value: number | string };

const MONTHS: Record<string, number> = { monthly: 1, quarterly: 3, yearly: 12, maturity: 0 };
const number = (value: unknown) => {
  const parsed = Number(value ?? "");
  return Number.isFinite(parsed) ? parsed : 0;
};

/**
 * What a saved Sanchayapatra pays, from the rate and tax kept with that purchase.
 * Returns null when no rate was saved: today's rate must never stand in for an old purchase.
 */
export function savedCertificateMoney(asset: SavedAsset) {
  const { metadata } = asset;
  const principal = number(asset.value);
  const rate = number(metadata.interest_rate);
  if (principal <= 0 || rate <= 0) return null;
  const config = getSanchayapatraConfig(metadata.certificate_type as string | undefined);
  const tax = number(metadata.source_tax_rate || (metadata.source_tax_preset === "custom" ? 0 : metadata.source_tax_preset));
  const months = MONTHS[String(metadata.profit_distribution || config.profitDistribution)] ?? 1;
  const yearly = (principal * rate * (1 - tax / 100)) / 100;
  return {
    /** 0 when all profit comes at the end. */
    months,
    monthly: months ? yearly / 12 : 0,
    payout: months ? (yearly * months) / 12 : 0,
    // Profit already paid out is not added again.
    returned: months ? principal : principal + yearly * (number(metadata.tenure_years) || config.durationYears),
  };
}
