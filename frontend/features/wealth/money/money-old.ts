import { getSanchayapatraConfig } from "@/features/wealth/catalog/sanchayapatra-catalog";
import type { LocalMoneySnapshotDraft, MoneySnapshot } from "@/features/wealth/types/wealth-types";

import { daysBetween } from "./money-format";
import { newHolding } from "./money-facts";
import type { CertificateType, Holding } from "./money-types";

const GRAMS_PER_BHORI = 11.664;
const ANA_PER_UNIT: Record<string, number> = { ana: 1, bhori: 16, g: 16 / GRAMS_PER_BHORI, gram: 16 / GRAMS_PER_BHORI, grams: 16 / GRAMS_PER_BHORI, vori: 16 };
const PAYOUT: Record<string, 0 | 1 | 3 | 12> = { monthly: 1, quarterly: 3, yearly: 12 };

type OldAsset = { category: string; label: string; metadata?: Record<string, unknown>; metadata_json?: Record<string, unknown>; value: number | string };
type OldLoan = { balance: number | string; interest_rate?: number | string | null; label: string; monthly_emi?: number | string | null; remaining_months?: number | null };
type Old = Pick<LocalMoneySnapshotDraft | MoneySnapshot, "assets" | "liabilities">;

const positive = (value: unknown) => {
  const number = Number(value);
  return Number.isFinite(number) && number > 0 ? Math.round(number * 100) / 100 : null;
};
const day = (value: unknown) => (typeof value === "string" && /^\d{4}-\d{2}-\d{2}/.test(value) ? value.slice(0, 10) : null);

/**
 * Turns the old Money Snapshot into papers the owner can look over. Nothing is added by itself.
 * Old DPS rows held the money expected at the end, not today's, so they are only counted, never copied.
 */
export function papersFromOldSnapshot(old: Old, today: string): { again: number; holdings: Holding[] } {
  const holdings: Holding[] = [];
  let [again, cash, stock] = [0, 0, 0];
  for (const asset of old.assets as OldAsset[]) {
    const facts = asset.metadata ?? asset.metadata_json ?? {};
    const amount = positive(asset.value);
    if (!amount) continue;
    if (facts.deposit_type === "dps") { again += 1; continue; }
    if (facts.projected_maturity && positive(facts.projected_maturity) === amount) continue;
    const name = asset.label.trim().slice(0, 40);
    const checked = { amount, checked_at: `${today}T00:00:00Z`, name };
    const start_on = day(facts.start_date) ?? day(facts.purchase_date);
    const annual_rate = positive(facts.interest_rate);
    switch (asset.category) {
      case "CASH": cash += amount; break;
      case "STOCK": stock += amount; break;
      case "DEPOSIT": {
        const end = day(facts.maturity_date);
        const months = (positive(facts.tenure_years) ?? 0) * 12 || (start_on && end ? daysBetween(start_on, end) / 30.44 : 0);
        holdings.push(newHolding("fdr", today, { amount, annual_rate, months: Math.round(months) || null, payout_months: PAYOUT[String(facts.profit_distribution)] ?? 0, start_on }));
        break;
      }
      case "SANCHAYAPATRA":
        holdings.push(newHolding("sanchayapatra", today, { amount, annual_rate, certificate_type: getSanchayapatraConfig(String(facts.certificate_type ?? "")).internalKey as CertificateType, start_on }));
        break;
      case "GOLD": {
        const ana = (Number(facts.gold_weight) || 0) * (ANA_PER_UNIT[String(facts.gold_weight_unit ?? "g").toLowerCase()] ?? 0);
        holdings.push(ana > 0 ? newHolding("gold", today, { gold_ana: Math.round(ana * 100) / 100 }) : newHolding("other", today, checked));
        break;
      }
      case "PROPERTY": holdings.push(newHolding("property", today, checked)); break;
      default: holdings.push(newHolding("other", today, checked));
    }
  }
  if (stock) holdings.unshift(newHolding("stock", today, { amount: stock, checked_at: `${today}T00:00:00Z` }));
  if (cash) holdings.unshift(newHolding("cash", today, { amount: cash, checked_at: `${today}T00:00:00Z` }));
  for (const loan of old.liabilities as OldLoan[]) {
    const balance = positive(loan.balance);
    if (balance) holdings.push(newHolding("loan", today, { amount: positive(loan.monthly_emi), annual_rate: positive(loan.interest_rate), balance, months: loan.remaining_months || null, name: /^loan$/i.test(loan.label.trim()) ? "" : loan.label.trim().slice(0, 40) }));
  }
  return { again, holdings };
}

/** Papers that look like one the account already has start unticked. Cash and stocks are one paper each. */
export const looksLike = (paper: Holding, mine: Holding[]) => mine.some((item) => item.id === paper.id || (item.type === paper.type && (
  paper.type === "cash" || paper.type === "stock" || (item.amount === paper.amount && item.balance === paper.balance && item.gold_ana === paper.gold_ana)
)));
