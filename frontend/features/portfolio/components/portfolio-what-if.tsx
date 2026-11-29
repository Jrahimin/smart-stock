"use client";

import { ArrowRight, ChartNoAxesCombined } from "lucide-react";
import { useId, useMemo, useState, type CSSProperties } from "react";

import { sectorName } from "@/features/market-dashboard/terminal-copy";
import { portfolioLanguage } from "@/features/portfolio/portfolio-language";
import { formatPortfolioMoney, parseDecimal } from "@/features/portfolio/view-models/portfolio-view-model";
import type { BackendPortfolioWorkspaceDto } from "@/lib/api/backend-api-types";
import type { AppLocale } from "@/lib/locale/app-locale";
import { normalizeScenarioSearch, PortfolioScenarioPicker } from "./portfolio-scenario-picker";

import "./portfolio-what-if.css";

const minimumMove = -20;
const maximumMove = 20;
const tickSpacing = 5;
const tickMarks = Array.from({ length: (maximumMove - minimumMove) / tickSpacing + 1 }, (_, i) => minimumMove + i * tickSpacing);

function tickPosition(tick: number) {
  return `${(tick - minimumMove) / (maximumMove - minimumMove) * 100}%`;
}

function signedPercent(value: number, digits = 0) {
  const rounded = Number(value.toFixed(digits));
  const sign = rounded > 0 ? "+" : rounded < 0 ? "−" : "";
  return `${sign}${Math.abs(rounded).toFixed(digits)}%`;
}

export function PortfolioWhatIf({ data, locale }: { data: BackendPortfolioWorkspaceDto; locale: AppLocale }) {
  const id = useId();
  const copy = portfolioLanguage[locale];
  const t = copy.whatIf;
  const [selection, setSelection] = useState("");
  const [move, setMove] = useState(0);
  const before = parseDecimal(data.pulse.known_current_value);

  const { sector_exposure: sectors, position_exposure: stocks } = data.shape;
  const { holdings } = data;
  const { groups, options } = useMemo(() => {
    const names = new Map(holdings.map(holding => [holding.symbol, holding.name]));
    const groups = [
      { kind: "sectors", title: t.sectors, rows: sectors },
      { kind: "stocks", title: t.stocks, rows: stocks },
    ].map(({ kind, title, rows }) => ({
      kind,
      title,
      options: rows.flatMap(row => {
        const amount = parseDecimal(row.current_value);
        if (amount == null || amount <= 0) return [];
        const canonical = kind === "sectors" ? sectorName(row.label, locale) : row.label;
        const name = kind === "sectors" ? copy.summary.sectorNames[canonical] ?? canonical : canonical;
        const description = kind === "stocks" ? names.get(row.label) : undefined;
        return [{
          id: `${kind}:${row.label}`, name, description, amount,
          search: normalizeScenarioSearch([row.label, canonical, name, description].filter(Boolean).join(" ")),
        }];
      }),
    }));
    return { groups, options: groups.flatMap(group => group.options) };
  }, [copy, holdings, locale, sectors, stocks, t]);
  const option = options.find(item => item.id === selection) ?? options[0];
  const canSimulate = option != null && before != null && before > 0;
  const deltaCents = canSimulate ? Math.round(option.amount * 100) * move / 100 : 0;
  const weight = canSimulate ? option.amount / before * 100 : 0;
  const impact = canSimulate ? (deltaCents / 100) / before * 100 : 0;
  const displayDelta = Math.sign(deltaCents) * Math.round(Math.abs(deltaCents)) / 100;
  const impactTone = displayDelta > 0 ? "gain" : displayDelta < 0 ? "loss" : "flat";
  const impactMoney = `${displayDelta > 0 ? "+" : ""}${formatPortfolioMoney(displayDelta, locale).replace("-", "−")}`;
  const thumbPercent = (move - minimumMove) / (maximumMove - minimumMove) * 100;
  const rangeStyle = {
    "--what-if-start": `${Math.min(50, thumbPercent)}%`,
    "--what-if-end": `${Math.max(50, thumbPercent)}%`,
  } as CSSProperties;

  return (
    <section className="portfolio-what-if" aria-labelledby={`${id}-title`}>
      <header className="portfolio-what-if-heading">
        <h2 id={`${id}-title`}>
          <span className="portfolio-what-if-icon"><ChartNoAxesCombined size={20} strokeWidth={2.25} aria-hidden="true" /></span>
          What If?
        </h2>
        <p>{t.subtitle}</p>
      </header>
      {canSimulate ? (
        <div className="portfolio-what-if-body">
          <div className="portfolio-what-if-controls">
            <div className="portfolio-what-if-selection">
              <PortfolioScenarioPicker id={`${id}-selection`} groups={groups} selected={option} locale={locale} onSelect={setSelection} />
              <p>{t.weight} · <strong>{weight.toFixed(2)}%</strong></p>
            </div>
            <div className="portfolio-what-if-move">
              <label htmlFor={`${id}-move`}>{t.move}</label>
              <strong aria-hidden="true">{signedPercent(move)}</strong>
            </div>
            <div className="portfolio-what-if-range" style={rangeStyle} data-tone={impactTone}>
              <div className="portfolio-what-if-rail" aria-hidden="true">
                <div className="portfolio-what-if-fill" />
                {tickMarks.map(tick => <i key={tick} data-center={tick === 0} style={{ left: tickPosition(tick) }} />)}
              </div>
              <input id={`${id}-move`} type="range" min={minimumMove} max={maximumMove} step={1} value={move}
                aria-valuetext={signedPercent(move)} onChange={event => setMove(event.currentTarget.valueAsNumber)} />
            </div>
            <div className="portfolio-what-if-ticks" aria-hidden="true">
              {tickMarks.map(tick => (
                <span key={tick} data-active={tick === move}
                  style={{ left: tickPosition(tick) }}>
                  {signedPercent(tick)}
                </span>
              ))}
            </div>
            {!data.pulse.current_value_is_complete && <p className="portfolio-what-if-coverage">{t.partial}</p>}
          </div>
          <div className="portfolio-what-if-result">
            <h3>{t.impact}</h3>
            <div aria-live="polite" aria-atomic="true">
              <div className="portfolio-what-if-impact" data-tone={impactTone}>
                <strong>{impactMoney}</strong><span>{signedPercent(impact, 2)}</span>
              </div>
              <div className="portfolio-what-if-values">
                <div><span>{copy.knownValue}</span><strong>{formatPortfolioMoney(before, locale)}</strong></div>
                <ArrowRight size={17} aria-hidden="true" />
                <div><span>{t.after}</span><strong>{formatPortfolioMoney(before + displayDelta, locale)}</strong></div>
              </div>
            </div>
            <p>{t.assumption}</p>
          </div>
        </div>
      ) : <p className="portfolio-what-if-empty">{t.empty}</p>}
    </section>
  );
}
