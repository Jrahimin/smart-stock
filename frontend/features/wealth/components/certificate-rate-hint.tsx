"use client";

import { useEffect, useEffectEvent } from "react";

import { useCertificateCalculation } from "@/features/wealth/hooks/use-certificate";
import type { SnapshotDraftAsset } from "@/features/wealth/lib/snapshot-entry-helpers";
import type { CertificateKey } from "@/features/wealth/types/sanchayapatra-types";
import { certificateMetadata } from "@/features/wealth/view-models/sanchayapatra-view-model";
import { getWealthSnapshotLanguage } from "@/features/wealth/wealth-snapshot-language";
import type { AppLocale } from "@/lib/locale/app-locale";

/** Drops a rate that was filled in for another certificate or date. A rate the person typed stays. */
export function clearOfficialRate(metadata: Record<string, unknown>) {
  if (!metadata.rate_revision_id) return metadata;
  const rest = { ...metadata };
  for (const key of ["interest_rate", "rate_revision_id", "source_tax_rate", "source_tax_preset", "maturity_date", "tenure_years"]) delete rest[key];
  return rest;
}

/** Finds the official rate for the purchase date. It fills an entry that has no rate yet, and only offers it to one that has. */
export function CertificateRateHint({ asset, locale, onChange }: {
  asset: SnapshotDraftAsset;
  locale: AppLocale;
  onChange: (asset: SnapshotDraftAsset) => void;
}) {
  const copy = getWealthSnapshotLanguage(locale).certificateRate;
  const { metadata } = asset;
  const principal = Number(asset.value);
  const purchaseDate = String(metadata.purchase_date ?? "");
  const ready = principal > 0 && /^\d{4}-\d{2}-\d{2}$/.test(purchaseDate);
  const { data, errorCode, settled } = useCertificateCalculation(ready
    ? { certificate_type: String(metadata.certificate_type || "family-savings") as CertificateKey, principal, purchase_date: purchaseDate }
    : null);
  const official = ready && settled && data ? data : null;
  const rate = official ? String(Number(official.annual_rate)) : null;
  const apply = () => { if (official) onChange({ ...asset, metadata: { ...metadata, ...certificateMetadata(official) } }); };
  const fillEmpty = useEffectEvent(() => { if (metadata.interest_rate === undefined) apply(); });
  useEffect(() => { if (rate) fillEmpty(); }, [rate, metadata.interest_rate]);

  if (!ready) return <div className="wealth-government-rate-chip-row"><small>{copy.needsDate}</small></div>;
  if (errorCode) return <div className="wealth-government-rate-chip-row"><small>{errorCode === "SANCHAYAPATRA_RATE_UNKNOWN" ? copy.unknown : copy.failed}</small></div>;
  if (!rate) return null;
  const same = Number(metadata.interest_rate) === Number(rate);
  return (
    <div className="wealth-government-rate-chip-row">
      <div className="wealth-government-rate-chip"><span>{copy.label}</span><strong>{rate}%</strong></div>
      {same ? <small>{copy.applied}</small> : <button className="wealth-chip" onClick={apply} type="button">{copy.use}</button>}
    </div>
  );
}
