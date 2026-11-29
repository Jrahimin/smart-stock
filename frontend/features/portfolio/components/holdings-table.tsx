"use client";

import { ArrowDown, ArrowUp, BriefcaseBusiness, ChevronsUpDown, Eye, Info, Plus, Search, X } from "lucide-react";
import { useDeferredValue, useId, useMemo, useState, type KeyboardEvent, type RefObject } from "react";

import { InfoPanel } from "@/components/ui/info-panel";
import { HoldingsTableRow } from "./holdings-table-row";
import { HoldingsScroll } from "./holdings-scroll";
import { HoldingsLiquidityTable } from "./holdings-liquidity-table";
import { PortfolioMutationsProvider } from "@/features/portfolio/hooks/portfolio-mutations-context";
import { portfolioLanguage } from "@/features/portfolio/portfolio-language";
import {
  sortHoldingsTable, type HoldingsShortcut, type HoldingsSort, type HoldingsSortKey, type HoldingsTab,
} from "@/features/portfolio/view-models/holdings-table";
import { filterPortfolioHoldings, portfolioRowAction } from "@/features/portfolio/view-models/portfolio-view-model";
import type { BackendPortfolioHoldingDto, BackendPortfolioWorkspaceDto } from "@/lib/api/backend-api-types";
import { shortTradeDate } from "@/lib/formatters/trader-formatters";
import type { AppLocale } from "@/lib/locale/app-locale";
import { formatTrendLabel, normalizeTrendDirection } from "@/lib/market/trend-display";

import "./holdings-table.css";

type HoldingsTableProps = {
  items: BackendPortfolioHoldingDto[];
  locale: AppLocale;
  shortcut: HoldingsShortcut | null;
  decisionDate?: string | null;
  market: BackendPortfolioWorkspaceDto["meta"];
  highlightedStockId: string | null;
  onAddHolding: () => void;
  onEditHolding: (item: BackendPortfolioHoldingDto) => void;
  onClearShortcut: () => void;
  sectionRef: RefObject<HTMLElement | null>;
};

type Controls = {
  search: string;
  tab: HoldingsTab | null;
  action: NonNullable<ReturnType<typeof portfolioRowAction>> | "ALL";
  trend: string;
  sort: HoldingsSort;
  view: "holdings" | "liquidity";
  liquidityDescending: boolean;
};

const defaultFilters = { action: "ALL", trend: "ALL" } as const;
const defaultSort: HoldingsSort = { key: "stock", direction: "asc" };
const initialControls: Controls = { ...defaultFilters, search: "", tab: null, sort: defaultSort, view: "holdings", liquidityDescending: true };
const ownedColumns: HoldingsSortKey[] = ["stock", "quantity", "price", "move", "value", "profit", "signal"];
const watchedColumns: HoldingsSortKey[] = ["stock", "price", "move", "signal"];
const tabs = ["owned", "watched"] as const;

export function HoldingsTable({
  items, locale, shortcut, decisionDate, market, highlightedStockId, onAddHolding, onEditHolding, onClearShortcut, sectionRef,
}: HoldingsTableProps) {
  const t = portfolioLanguage[locale];
  const copy = t.table;
  const id = useId();
  const [controls, setControls] = useState(initialControls);
  const [lastNavigation, setLastNavigation] = useState({ shortcut, highlightedStockId });
  if (lastNavigation.shortcut !== shortcut || lastNavigation.highlightedStockId !== highlightedStockId) {
    const shouldReset = (shortcut && lastNavigation.shortcut !== shortcut)
      || (highlightedStockId && lastNavigation.highlightedStockId !== highlightedStockId);
    setLastNavigation({ shortcut, highlightedStockId });
    if (shouldReset) setControls(highlightedStockId && !shortcut ? { ...initialControls, tab: "owned" } : initialControls);
  }
  const search = useDeferredValue(controls.search);

  const ownership = useMemo(() => {
    const scoped = shortcut?.kind === "alert" ? items.filter(item => shortcut.ids.has(item.stock_id)) : items;
    return {
      owned: scoped.filter(item => item.is_holding),
      watched: scoped.filter(item => !item.is_holding),
    };
  }, [items, shortcut]);
  const defaultTab = shortcut?.kind !== "incomplete" && !ownership.owned.length && ownership.watched.length ? "watched" : "owned";
  const tab = controls.tab ?? defaultTab;
  const owned = tab === "owned";
  const liquidity = owned && controls.view === "liquidity";
  const tabItems = ownership[tab];
  const ownedIds = useMemo(() => items.filter(item => item.is_holding).map(item => item.stock_id).sort().join(","), [items]);
  const columns = owned ? ownedColumns : watchedColumns;
  const filter = shortcut?.kind === "incomplete" && owned ? "INCOMPLETE" : "ALL";
  const shown = useMemo(() => {
    const rows = filterPortfolioHoldings(tabItems, {
      search, filter, action: controls.action, trend: controls.trend,
      selectedStockIds: null,
    });
    return sortHoldingsTable(rows, controls.sort);
  }, [tabItems, search, filter, controls.action, controls.trend, controls.sort, shortcut]);
  const actions = [...new Set(tabItems.map(portfolioRowAction).filter(action => action !== null))];
  const trends = [...new Set(tabItems.map(item => item.trend))];
  const signalLabel = (action: typeof actions[number]) => portfolioLanguage.en.table.signalLabels[action];
  const trendLabel = (trend: string) => {
    const direction = normalizeTrendDirection(trend);
    return locale === "bn" ? copy.trendLabels[direction] : formatTrendLabel(direction);
  };
  const activeFilters = Number(controls.action !== "ALL") + Number(controls.trend !== "ALL") + Number(Boolean(shortcut));
  const filtered = Boolean(search.trim() || activeFilters || shortcut);
  const unfilteredCount = shortcut ? items.filter(item => item.is_holding === owned).length : tabItems.length;

  function update(patch: Partial<Controls>) {
    setControls(current => ({ ...current, ...patch }));
  }

  function selectTab(next: HoldingsTab) {
    if (next === tab) return;
    if (shortcut?.kind === "incomplete") onClearShortcut();
    update({
      ...defaultFilters, tab: next,
      sort: (next === "owned" ? ownedColumns : watchedColumns).includes(controls.sort.key) ? controls.sort : defaultSort,
    });
  }

  function navigateTabs(event: KeyboardEvent<HTMLButtonElement>) {
    if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
    event.preventDefault();
    const next = event.key === "Home" ? "owned" : event.key === "End" ? "watched" : owned ? "watched" : "owned";
    selectTab(next);
    document.getElementById(`${id}-${next}`)?.focus();
  }

  function sortBy(key: HoldingsSortKey) {
    update({ sort: { key, direction: controls.sort.key === key && controls.sort.direction === "asc" ? "desc" : "asc" } });
  }

  return (
    <PortfolioMutationsProvider>
      <section ref={sectionRef} className="holdings-workspace" aria-labelledby="portfolio-holdings-title" lang={locale}>
        <h2 id="portfolio-holdings-title" className="sr-only">{t.holdings}</h2>
        <div className="holdings-toolbar" data-owned={owned}>
          <div className="holdings-tabs" role="tablist" aria-label={t.holdings}>
            {tabs.map(value => {
              const Icon = value === "owned" ? BriefcaseBusiness : Eye;
              return (
                <button key={value} type="button" role="tab" id={`${id}-${value}`} aria-selected={tab === value}
                  aria-controls={`${id}-panel`} tabIndex={tab === value ? 0 : -1} onKeyDown={navigateTabs} onClick={() => selectTab(value)}>
                  <Icon size={17} aria-hidden="true" />{copy[value]}
                  <span>{ownership[value].length}</span>
                </button>
              );
            })}
          </div>
          <div className="holdings-tools">
            <label className="holdings-search">
              <Search size={15} aria-hidden="true" />
              <input type="search" aria-label={copy.search} placeholder={copy.search} value={controls.search}
                onChange={event => update({ search: event.target.value })} />
            </label>
            <div className="holdings-inline-filters" role="group" aria-label={copy.filters}>
              <select id={`${id}-signal-filter`} aria-label={copy.signal} value={controls.action}
                onChange={event => update({ action: actions.find(action => action === event.target.value) ?? "ALL" })}>
                <option value="ALL">{copy.allSignals}</option>
                {actions.map(action => <option key={action} value={action}>{signalLabel(action)}</option>)}
              </select>
              <select id={`${id}-trend-filter`} aria-label={copy.trend} value={controls.trend} onChange={event => update({ trend: event.target.value })}>
                <option value="ALL">{copy.allTrends}</option>
                {trends.map(trend => <option key={trend} value={trend}>{trendLabel(trend)}</option>)}
              </select>
            </div>
            <button type="button" className="holdings-add" aria-label={copy.add} onClick={onAddHolding}>
              <Plus size={16} aria-hidden="true" />
              <span className="holdings-add-label">{copy.add}</span>
              <span className="holdings-add-label-short">{copy.mobileAdd}</span>
            </button>
            {owned && <div className="holdings-view-switch" role="group" aria-label={copy.liquidity.view}>
              <button type="button" aria-pressed={!liquidity} aria-controls={`${id}-panel`} onClick={() => update({ view: "holdings" })}>
                {copy.liquidity.holdings}
              </button>
              <button type="button" aria-pressed={liquidity} aria-controls={`${id}-panel`} onClick={() => update({ view: "liquidity" })}>
                {copy.liquidity.check}
              </button>
            </div>}
          </div>
        </div>
        <div className="holdings-save-status" role="status">{highlightedStockId ? copy.saved : ""}</div>
        {activeFilters > 0 && (
          <div className="holdings-shortcut">
            <span>{copy.filters} ({activeFilters.toLocaleString(locale === "bn" ? "bn-BD" : "en-GB")})</span>
            {controls.action !== "ALL" && (
              <button type="button" aria-label={copy.removeFilter(signalLabel(controls.action))} onClick={() => {
                update({ action: "ALL" });
                document.getElementById(`${id}-signal-filter`)?.focus();
              }}>{signalLabel(controls.action)}<X size={14} aria-hidden="true" /></button>
            )}
            {controls.trend !== "ALL" && <button type="button" aria-label={copy.removeFilter(trendLabel(controls.trend))} onClick={() => {
              update({ trend: "ALL" });
              document.getElementById(`${id}-trend-filter`)?.focus();
            }}>{trendLabel(controls.trend)}<X size={14} aria-hidden="true" /></button>}
            {shortcut && <button type="button" aria-label={copy.removeAlert} onClick={onClearShortcut}>
              {shortcut.kind === "alert" ? t.attentionLabels[shortcut.code] : t.incomplete}<X size={14} aria-hidden="true" />
            </button>}
            <button type="button" className="holdings-reset-filters" onClick={() => {
              onClearShortcut();
              update(defaultFilters);
              document.getElementById(`${id}-signal-filter`)?.focus();
            }}>{copy.clear}</button>
          </div>
        )}
        <div className="holdings-filter-results" role="status">{filtered ? copy.resultCount(shown.length, unfilteredCount, owned) : ""}</div>
        <div role="tabpanel" id={`${id}-panel`} aria-labelledby={`${id}-${tab}`}>
          {shown.length && liquidity ? (
            <HoldingsLiquidityTable items={shown} market={market} ownedIds={ownedIds} locale={locale}
              descending={controls.liquidityDescending} onSort={() => update({ liquidityDescending: !controls.liquidityDescending })} />
          ) : shown.length ? (
            <>
            <div className="holdings-mobile-sort">
              <select aria-label={copy.sort} value={`${controls.sort.key}:${controls.sort.direction}`} onChange={event => {
                const [key, direction] = event.target.value.split(":") as [HoldingsSortKey, HoldingsSort["direction"]];
                update({ sort: { key, direction } });
              }}>
                {columns.flatMap(key => (["asc", "desc"] as const).map(direction =>
                  <option key={`${key}:${direction}`} value={`${key}:${direction}`}>{copy[key]} · {direction === "asc" ? copy.ascending : copy.descending}</option>,
                ))}
              </select>
            </div>
            <HoldingsScroll key={`${tab}:${search}`} count={shown.length} label={copy[tab]}>
            <table role="table" className="holdings-table" data-owned={owned}>
              <colgroup>{columns.map(key => <col key={key} className={`holdings-col-${key}`} />)}<col className="holdings-col-menu" /></colgroup>
              <thead role="rowgroup"><tr role="row">
                {columns.map(key => {
                  const active = controls.sort.key === key;
                  const Icon = active ? (controls.sort.direction === "asc" ? ArrowUp : ArrowDown) : ChevronsUpDown;
                  return (
                    <th key={key} scope="col" role="columnheader" className={key === "stock" || key === "signal" ? undefined : "holdings-number"}
                      aria-sort={active ? controls.sort.direction === "asc" ? "ascending" : "descending" : undefined}>
                      <div className="holdings-column-heading">
                        <button type="button" onClick={() => sortBy(key)}>
                          {copy[key]}<Icon size={13} aria-hidden="true" />
                        </button>
                        {key === "move" && <InfoPanel label={copy.quoteHelpTitle} locale={locale} triggerClassName="holdings-move-help"
                          triggerContent={<Info size={14} aria-hidden="true" />}><p>{copy.quoteHelp}</p></InfoPanel>}
                      </div>
                    </th>
                  );
                })}
                <th role="columnheader" scope="col" className="holdings-actions-heading">{copy.actions}</th>
              </tr></thead>
              <tbody role="rowgroup">
                {shown.map(item => <HoldingsTableRow key={item.stock_id} item={item} locale={locale}
                  highlighted={highlightedStockId === item.stock_id} onDetails={() => onEditHolding(item)} />)}
              </tbody>
            </table>
            </HoldingsScroll>
            </>
          ) : (
            <div className="holdings-empty">
              <strong>{filtered ? copy.noMatches : owned ? copy.noOwned : copy.noWatched}</strong>
              {search.trim() && <button type="button" onClick={() => update({ search: "" })}>{copy.clearSearch}</button>}
              {!filtered && owned && <button type="button" onClick={onAddHolding}>{copy.add}</button>}
            </div>
          )}
        </div>
        <footer className="holdings-footer">
          {decisionDate && !liquidity && <span>{copy.signal} · <time dateTime={decisionDate}>{shortTradeDate(decisionDate, locale)}</time></span>}
          {!filtered && <span role="status">{t.filtersAnnouncement(shown.length)}</span>}
        </footer>
      </section>
    </PortfolioMutationsProvider>
  );
}
