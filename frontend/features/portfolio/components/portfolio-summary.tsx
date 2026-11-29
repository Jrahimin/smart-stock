import { ChartNoAxesColumnIncreasing, Layers3 } from "lucide-react";
import Image from "next/image";
import type { ReactNode } from "react";

import { sectorName } from "@/features/market-dashboard/terminal-copy";
import { portfolioLanguage } from "@/features/portfolio/portfolio-language";
import { parseDecimal } from "@/features/portfolio/view-models/portfolio-view-model";
import type { BackendPortfolioWorkspaceDto } from "@/lib/api/backend-api-types";
import type { AppLocale } from "@/lib/locale/app-locale";
import { PortfolioWhatIf } from "./portfolio-what-if";

import "./portfolio-summary.css";

type Exposure = BackendPortfolioWorkspaceDto["shape"]["position_exposure"];

function topExposure(rows: Exposure) {
  return rows.flatMap(row => {
    const weight = parseDecimal(row.weight_percent);
    const amount = parseDecimal(row.current_value);
    return weight != null && weight >= 0 && weight <= 100 && amount != null && amount > 0
      ? [{ label: row.label, weight, amount }]
      : [];
  }).sort((a, b) => b.weight - a.weight || b.amount - a.amount || a.label.localeCompare(b.label)).slice(0, 4);
}

function AllocationCard({ kind, rows, locale, concentration, empty }: {
  kind: "sectors" | "positions";
  rows: ReturnType<typeof topExposure>;
  locale: AppLocale;
  concentration?: number | null;
  empty: boolean;
}) {
  const t = portfolioLanguage[locale].summary;
  const sector = kind === "sectors";
  const Icon = sector ? Layers3 : ChartNoAxesColumnIncreasing;
  const largest = rows[0]?.weight ?? 0;
  const titleId = `portfolio-allocation-${kind}`;

  return (
    <section className="portfolio-allocation-card" data-kind={kind} aria-labelledby={titleId}
      aria-describedby={rows.length > 0 ? "portfolio-allocation-basis" : undefined}>
      <header className="portfolio-allocation-heading">
        <h2 id={titleId}><Icon size={21} aria-hidden="true" />{t[kind]}</h2>
        {concentration != null && <span className="portfolio-allocation-top-three">{t.topThree} · {concentration.toFixed(2)}%</span>}
      </header>
      {rows.length ? (
        <div className="portfolio-allocation-body">
          <div className="portfolio-allocation-art">
            <Image
              alt=""
              src={sector ? "/images/portfolio-sector-bank.webp" : "/images/portfolio-share-certificates.webp"}
              width={120}
              height={120}
              unoptimized
            />
          </div>
          <ol className="portfolio-allocation-list">
            {rows.map(row => {
              const name = sector ? sectorName(row.label, locale) : row.label;
              return (
                <li key={row.label}>
                  <span className="portfolio-allocation-label">{sector ? t.sectorNames[name] ?? name : name}</span>
                  <span className="portfolio-allocation-track" aria-hidden="true">
                    <span style={{ width: `${largest > 0 ? row.weight / largest * 100 : 0}%` }} />
                  </span>
                  <strong>{row.weight.toFixed(2)}%</strong>
                </li>
              );
            })}
          </ol>
        </div>
      ) : (
        <p className="portfolio-allocation-empty">{empty ? t.emptyAllocation : t.unavailableAllocation}</p>
      )}
    </section>
  );
}

export function PortfolioSummary({ data, locale, children }: { data: BackendPortfolioWorkspaceDto; locale: AppLocale; children?: ReactNode }) {
  const { shape, pulse } = data;
  const t = portfolioLanguage[locale].summary;
  const sectors = topExposure(shape.sector_exposure);
  const positions = topExposure(shape.position_exposure);
  const denominator = parseDecimal(pulse.known_current_value);
  const empty = pulse.holding_count === 0;
  const topThreeValue = positions.slice(0, 3).reduce((sum, row) => sum + row.amount, 0);
  const topThree = pulse.current_value_is_complete && positions.length >= 3
    && denominator != null && denominator > 0 && topThreeValue <= denominator + 0.005
    ? Math.min(100, topThreeValue / denominator * 100)
    : null;
  const hasAllocation = sectors.length > 0 || positions.length > 0;

  return (
    <div className="portfolio-summary-rows" lang={locale}>
      <div className="portfolio-allocation-grid">
        <AllocationCard kind="sectors" rows={sectors} locale={locale} empty={empty} />
        <AllocationCard kind="positions" rows={positions} locale={locale} concentration={topThree}
          empty={empty} />
        {hasAllocation && <p className="portfolio-allocation-caption" id="portfolio-allocation-basis">
          {t.allocationScale}{!pulse.current_value_is_complete && <> {t.partialAllocation}</>}
        </p>}
      </div>
      <PortfolioWhatIf data={data} locale={locale} />
      {children}
    </div>
  );
}
