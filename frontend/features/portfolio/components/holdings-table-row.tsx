"use client";

import {
  ArrowDownRight, ArrowRight, ArrowUpRight, BriefcaseBusiness, Info, MoreHorizontal, Pencil, StickyNote, Trash2,
} from "lucide-react";
import Link from "next/link";
import { useId, useState, type FormEvent } from "react";

import { InfoPanel } from "@/components/ui/info-panel";
import { usePortfolioMutations } from "@/features/portfolio/hooks/portfolio-mutations-context";
import { portfolioLanguage } from "@/features/portfolio/portfolio-language";
import { holdingQuoteMove } from "@/features/portfolio/view-models/holdings-table";
import { parsePositiveDecimal, parsePositiveInteger } from "@/features/portfolio/view-models/add-holding-preview";
import {
  financialTone, formatPortfolioMoney, formatPortfolioQuantity, formatSignedPercent,
  parseDecimal, portfolioHolderReason, portfolioRowAction, toQuantityInputValue,
} from "@/features/portfolio/view-models/portfolio-view-model";
import type { BackendPortfolioHoldingDto } from "@/lib/api/backend-api-types";
import type { UpdateWatchlistItemPayload } from "@/lib/api/watchlist-api";
import { shortTradeDate } from "@/lib/formatters/trader-formatters";
import type { AppLocale } from "@/lib/locale/app-locale";
import { controllingReasonLabel } from "@/lib/market/decision-presentation";
import { buildStockDetailPath } from "@/lib/seo/stock-page-seo";

type RowProps = {
  item: BackendPortfolioHoldingDto;
  locale: AppLocale;
};

const quoteAmountFormat = new Intl.NumberFormat("en-BD", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

function SessionMove({ item, locale }: RowProps) {
  const t = portfolioLanguage[locale];
  const { date, percent, amount, quality } = holdingQuoteMove(item);
  const tone = financialTone(percent);
  const Direction = tone === "positive" ? ArrowUpRight : tone === "negative" ? ArrowDownRight : ArrowRight;
  const quoteStatus = quality === "NON_COMPARABLE" ? t.table.noMove
    : quality === "UNAVAILABLE" ? t.table.missingMove
    : quality === "STALE_LAST_KNOWN" ? t.table.staleMove
    : quality ? t.priceStatus[quality] : null;
  const signedTaka = amount == null ? null
    : `${amount > 0 ? "+" : amount < 0 ? "−" : ""}৳${quoteAmountFormat.format(Math.abs(amount))}`;

  return (
    <div className="holdings-move" data-tone={tone} data-available={percent != null}>
      <strong>
        {percent != null && <Direction size={15} aria-hidden="true" />}
        {percent == null ? "—" : formatSignedPercent(String(percent)).replace("-", "−")}
      </strong>
      <div className="holdings-move-meta">
        {signedTaka && <span className="holdings-move-taka">{signedTaka}</span>}
        {quoteStatus && <span>{quoteStatus}</span>}
        {date && <small>{(quoteStatus || signedTaka) && <span aria-hidden="true" className="holdings-date-separator">· </span>}
          {t.table.quoteDate} <time dateTime={date}>{shortTradeDate(date, locale)}</time></small>}
      </div>
    </div>
  );
}

function HoldingSignal({ item, locale }: RowProps) {
  const t = portfolioLanguage[locale];
  const action = portfolioRowAction(item);
  const label = action ? portfolioLanguage.en.table.signalLabels[action] : t.table.noSignal;
  const date = item.decision_session_date;
  const reason = action && (item.is_holding
    ? portfolioHolderReason(item, locale)
    : controllingReasonLabel(item.primary_reason_code, "", locale));

  return (
    <div className="holdings-signal">
      <InfoPanel label={`${item.symbol} · ${t.table.signal} · ${label}`} title={`${item.symbol} · ${label}`}
        locale={locale} triggerClassName={`holdings-signal-pill signal-${action?.toLowerCase() ?? "unavailable"}`}
        triggerContent={<span className="holdings-signal-label" lang={action ? "en" : locale}>{label}<Info size={13} aria-hidden="true" /></span>}>
        <p>{t.table.signalDate} · {date ? <time dateTime={date}>{shortTradeDate(date, locale)}</time> : "—"}</p>
        <p className="holdings-signal-reason">{reason || t.table.noReason}</p>
        <Link className="holdings-detail-link" href={buildStockDetailPath(item.exchange, item.symbol)}>{t.stockDetails}</Link>
      </InfoPanel>
      {date && <time className="holdings-signal-date" dateTime={date}><span className="sr-only">{t.table.signalDate} </span>{shortTradeDate(date, locale)}</time>}
    </div>
  );
}

type RowAction = "menu" | "quantity" | "average" | "note" | "unhold" | "remove" | "details";

type EditableValue = "quantity" | "average";

function HoldingActionPanel({ item, locale, onDetails, onSaved, edit, close }: RowProps & {
  onDetails?: () => void;
  onSaved?: () => void;
  edit?: EditableValue;
  close: () => void;
}) {
  const t = portfolioLanguage[locale];
  const { update, remove, pendingStockIds } = usePortfolioMutations();
  const inputId = useId();
  const [action, setAction] = useState<RowAction>(edit ?? "menu");
  const [draft, setDraft] = useState(() => edit === "quantity" ? toQuantityInputValue(item.quantity)
    : edit === "average" ? item.average_buy_price ?? "" : "");
  const [saved, setSaved] = useState(false);
  const [invalid, setInvalid] = useState(false);
  const pending = pendingStockIds.has(item.stock_id);
  const failed = (update.isError && update.variables?.stockId === item.stock_id)
    || (remove.isError && remove.variables === item.stock_id);
  const labels = {
    quantity: t.table.editQuantity,
    average: t.table.editAverage,
    note: item.note ? t.table.editNote : t.table.addNote,
    unhold: t.table.moveToWatched,
    remove: t.table.remove,
    details: item.is_holding ? t.updateHoldingTitle : t.table.moveToOwned,
  };

  function begin(next: Exclude<RowAction, "menu">) {
    if (next === "details") {
      close();
      requestAnimationFrame(() => onDetails?.());
      return;
    }
    setInvalid(false);
    setSaved(false);
    setDraft(next === "quantity" ? toQuantityInputValue(item.quantity)
      : next === "average" ? item.average_buy_price ?? ""
      : next === "note" ? item.note ?? "" : "");
    setAction(next);
  }

  function save(payload: UpdateWatchlistItemPayload) {
    update.mutate({ stockId: item.stock_id, payload }, {
      onSuccess: () => {
        if (edit) close();
        else {
          setAction("menu");
          setSaved(true);
        }
        onSaved?.();
      },
    });
  }

  function saveEdit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    if (action === "note") {
      const note = draft.trim() || null;
      if (note === (item.note ?? null)) setAction("menu");
      else save({ note });
      return;
    }
    const next = action === "quantity" ? parsePositiveInteger(draft) : parsePositiveDecimal(draft);
    if (next == null) { setInvalid(true); return; }
    const initial = action === "quantity" ? item.quantity : item.average_buy_price;
    if (next === parseDecimal(initial)) {
      close();
      return;
    }
    save(action === "quantity" ? { quantity: next } : { buy_price: draft.trim() });
  }

  const rowActions = item.is_holding ? (["details", "note", "unhold", "remove"] as const)
    : (["details", "note", "remove"] as const);
  const isRemoval = action === "unhold" || action === "remove";
  const numeric = action === "quantity" || action === "average";

  return (
    <div className="holdings-action-panel">
      {action === "menu" ? (
        <div className="holdings-action-list">
          {rowActions.map((option) => {
            const Icon = option === "remove" ? Trash2 : option === "note" ? StickyNote : BriefcaseBusiness;
            return <button key={option} type="button" onClick={() => begin(option)} disabled={pending} data-destructive={option === "remove"}>
              <Icon size={15} aria-hidden="true" />{labels[option]}
            </button>;
          })}
        </div>
      ) : isRemoval ? (
        <div className="holdings-action-form">
          {isRemoval && <p>{action === "remove" ? t.removeWatchlistConfirm : t.removeHoldingConfirm}</p>}
          <div className="holdings-action-buttons">
            <button type="button" autoFocus onClick={() => setAction("menu")}>{t.cancel}</button>
            <button type="button" disabled={pending} data-destructive={isRemoval}
              onClick={() => {
                if (action === "remove") remove.mutate(item.stock_id);
                else save({ is_holding: false });
              }}>{labels[action]}</button>
          </div>
        </div>
      ) : (
        <form className="holdings-action-form" noValidate onSubmit={saveEdit}>
          {numeric ? (
            <div className="holdings-action-field">
              <label htmlFor={inputId}>{action === "quantity" ? t.quantity : t.averagePrice}</label>
              <input id={inputId} autoFocus value={draft} aria-invalid={invalid} aria-describedby={invalid ? `${inputId}-error` : undefined}
                onChange={(event) => { setDraft(event.target.value); setInvalid(false); }}
                type="number" required min={action === "quantity" ? "1" : "0.0001"}
                inputMode={action === "quantity" ? "numeric" : "decimal"} step={action === "quantity" ? "1" : "0.0001"} />
              {invalid && <small id={`${inputId}-error`} role="alert">{action === "quantity" ? t.quantityRequired : t.averageBuyPriceRequired}</small>}
            </div>
          ) : (
            <label>{t.note}<textarea autoFocus value={draft} onChange={(event) => setDraft(event.target.value)} maxLength={2000} rows={4} /></label>
          )}
          <div className="holdings-action-buttons">
            <button type="button" onClick={edit ? close : () => setAction("menu")}>{edit ? t.cancel : t.table.back}</button>
            <button type="submit" disabled={pending}>{t.table.save}</button>
          </div>
        </form>
      )}
      {saved && <p role="status">{t.table.saved}</p>}
      {pending && <p role="status">{t.pendingValues}</p>}
      {failed && <p role="alert">{t.editFailed}</p>}
    </div>
  );
}

function HoldingValueEditor({ item, locale, edit, onSaved }: RowProps & { edit: EditableValue; onSaved: () => void }) {
  const t = portfolioLanguage[locale];
  const label = edit === "quantity" ? t.table.editQuantity : t.table.editAverage;
  const pending = usePortfolioMutations().pendingStockIds.has(item.stock_id);
  const value = edit === "quantity"
    ? formatPortfolioQuantity(item.quantity)
    : item.average_buy_price == null ? t.addAveragePrice : `${t.table.average} ${formatPortfolioMoney(item.average_buy_price, locale)}`;
  return (
    <div className="holdings-editable-value">
      <InfoPanel label={`${item.symbol} · ${label}`} locale={locale} disabled={pending} triggerClassName="holdings-value-edit"
        triggerDescription={edit === "quantity" && item.quantity == null ? t.addQuantity : value}
        triggerContent={<><span>{value}</span><Pencil size={12} aria-hidden="true" /></>}>
        {close => <HoldingActionPanel item={item} locale={locale} edit={edit} close={close} onSaved={onSaved} />}
      </InfoPanel>
    </div>
  );
}

export function HoldingsTableRow({ item, locale, highlighted, onDetails }: RowProps & {
  highlighted: boolean;
  onDetails: () => void;
}) {
  const t = portfolioLanguage[locale];
  const { pendingStockIds } = usePortfolioMutations();
  const [saved, setSaved] = useState(false);
  const price = parseDecimal(item.current_price);
  const profit = formatPortfolioMoney(item.unrealized_gain_amount, locale).replace("-", "−");
  const profitTone = financialTone(item.unrealized_gain_amount);
  const profitLabel = profitTone === "positive" ? `+${profit}` : profit;

  return (
    <tr role="row" data-stock-id={item.stock_id} data-highlighted={highlighted} aria-busy={pendingStockIds.has(item.stock_id)}>
      <th role="rowheader" className="holdings-stock" scope="row">
        <Link title={item.name} href={buildStockDetailPath(item.exchange, item.symbol)}>{item.symbol}</Link>
        {saved && <small role="status">{t.table.saved}</small>}
        {!item.is_holding && <small>{item.name}</small>}
      </th>
      {item.is_holding && <td role="cell" className="holdings-quantity holdings-number">
        <HoldingValueEditor item={item} locale={locale} edit="quantity" onSaved={() => setSaved(true)} />
      </td>}
      <td role="cell" className="holdings-price holdings-number">
        <strong>{price == null ? "—" : `৳${quoteAmountFormat.format(price)}`}</strong>
        {item.is_holding && <HoldingValueEditor item={item} locale={locale} edit="average" onSaved={() => setSaved(true)} />}
      </td>
      <td role="cell" className="holdings-session holdings-number">
        <span className="holdings-mobile-label">{t.table.move}</span>
        <SessionMove item={item} locale={locale} />
      </td>
      {item.is_holding && <>
        <td role="cell" className="holdings-value holdings-number">
          <span className="holdings-mobile-label">{t.table.value}</span>
          <strong>{formatPortfolioMoney(item.current_value, locale)}</strong>
        </td>
        <td role="cell" className="holdings-profit holdings-number" data-tone={profitTone}>
          <span className="holdings-mobile-label">{t.table.mobileProfit}</span>
          <strong data-long={profitLabel.length > 11}>{profitLabel}</strong>
          {item.unrealized_gain_percent != null && <small>{formatSignedPercent(item.unrealized_gain_percent).replace("-", "−")}</small>}
        </td>
      </>}
      <td role="cell" className="holdings-signal-cell"><HoldingSignal item={item} locale={locale} /></td>
      <td role="cell" className="holdings-row-menu">
        <InfoPanel label={`${item.symbol} · ${t.table.actions}`} locale={locale} triggerClassName="holdings-menu-trigger"
          triggerContent={<MoreHorizontal size={20} aria-hidden="true" />}>
          {close => <HoldingActionPanel item={item} locale={locale} onDetails={onDetails} close={close} />}
        </InfoPanel>
      </td>
    </tr>
  );
}
