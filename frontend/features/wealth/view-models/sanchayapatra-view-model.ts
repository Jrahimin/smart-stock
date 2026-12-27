import type { AmountRange } from "@/features/wealth/components/savings/savings-inputs";
import type { CertificateResult, PublicCertificate } from "@/features/wealth/types/sanchayapatra-types";

const STEP = 50_000;
const LAKH = 100_000;

/** A stop every 5 lakh, from the smallest amount up to the certificate's own limit. */
export function certificateAmountRange(certificate: PublicCertificate, joint: boolean): AmountRange {
  const max = Number((joint && certificate.joint_limit) || certificate.single_limit);
  const min = Math.min(Math.max(LAKH, Number(certificate.minimum_amount)), max);
  const between = Array.from({ length: Math.max(Math.ceil(max / (5 * LAKH)) - 1, 0) }, (_, index) => (index + 1) * 5 * LAKH);
  return { marks: [min, ...between.filter((mark) => mark > min), max], max, min, step: STEP };
}

/** The backend's answer as numbers, with the parts for the chosen number of years picked out. Only the total in hand is added up here. */
export function readCertificateResult(result: CertificateResult, keep: number) {
  const kept = Math.min(Math.max(keep, 1), result.tenure_years);
  const years = result.by_year.map((row) => ({
    years: row.years,
    received: Number(row.received),
    returned: Number(row.returned),
    profit: Number(row.profit),
  }));
  const paidOut = result.payout !== null;
  const now = years[kept - 1];
  const principal = Number(result.principal);
  const total = now.received + now.returned;
  return {
    kept,
    full: kept === result.tenure_years,
    paidOut,
    payout: result.payout === null ? null : Number(result.payout),
    principal,
    rate: Number(result.annual_rate),
    taxRate: Number(result.tax_rate),
    taxed: Number(result.tax_rate) > 0,
    grossProfit: Number(result.gross_profit),
    tax: Number(result.tax),
    netProfit: Number(result.net_profit),
    years,
    now,
    /** Profit received along the way plus what comes back. */
    total,
    gain: total - principal,
  };
}
