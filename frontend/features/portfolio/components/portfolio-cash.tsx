"use client";

import { Pencil } from "lucide-react";
import { useId, useState, type FormEvent } from "react";

import { InfoPanel } from "@/components/ui/info-panel";
import { portfolioCashLanguage, portfolioLanguage } from "@/features/portfolio/portfolio-language";
import { parseCashAmount, portfolioCashError } from "@/features/portfolio/view-models/portfolio-cash";
import { formatPortfolioMoney } from "@/features/portfolio/view-models/portfolio-view-model";
import { useAccountMutation } from "@/features/watchlist/hooks/use-account-mutation";
import { savePortfolioCash } from "@/lib/api/portfolio-api";
import { shortTradeDate } from "@/lib/formatters/trader-formatters";
import type { AppLocale } from "@/lib/locale/app-locale";

import "./portfolio-cash.css";

export function PortfolioCashEditor({ balance, locale }: { balance: string; locale: AppLocale }) {
  const copy = portfolioCashLanguage[locale];
  return (
    <dd className="portfolio-cash-summary">
      <span>{copy.cash} <strong>{formatPortfolioMoney(balance, locale)}</strong></span>
      <InfoPanel label={copy.edit} locale={locale} triggerClassName="portfolio-cash-edit"
        triggerContent={<><Pencil size={13} aria-hidden="true" />{copy.edit}</>}>
        {(close) => <CashForm balance={balance} locale={locale} close={close} />}
      </InfoPanel>
    </dd>
  );
}

function CashForm({ balance, locale, close }: { balance: string; locale: AppLocale; close: () => void }) {
  const copy = portfolioCashLanguage[locale];
  const t = portfolioLanguage[locale];
  const id = useId();
  const [initial] = useState(balance);
  const [draft, setDraft] = useState(initial);
  const [invalid, setInvalid] = useState(false);
  const mutation = useAccountMutation("portfolio-cash", savePortfolioCash);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const amount = parseCashAmount(draft);
    if (amount == null) {
      setInvalid(true);
      return;
    }
    try {
      await mutation.mutateAsync({ portfolio_cash_bdt: amount, expected_portfolio_cash_bdt: initial });
      close();
    } catch {
      // The form displays the mutation error and keeps the entered value.
    }
  }

  return (
    <form className="holdings-action-form" onSubmit={save}>
      <p>{copy.editHint}</p>
      <div className="holdings-action-field">
        <label htmlFor={id}>{copy.cash} (৳)</label>
        <input id={id} inputMode="decimal" value={draft} aria-invalid={invalid} aria-describedby={invalid ? id + "-error" : undefined}
          autoFocus onChange={(event) => { setDraft(event.target.value); setInvalid(false); }} />
        {invalid && <small id={id + "-error"} role="alert">{copy.invalid}</small>}
      </div>
      {mutation.isError && <p role="alert">{portfolioCashError(mutation.error) ? copy.stale : t.editFailed}</p>}
      <div className="holdings-action-buttons">
        <button type="button" onClick={close} disabled={mutation.isPending}>{t.cancel}</button>
        <button type="submit" disabled={mutation.isPending}>{copy.save}</button>
      </div>
    </form>
  );
}

export function HoldingCashFields({ locale, direction, enabled, amount, quoteDate, onToggle, onAmount }: {
  locale: AppLocale;
  direction: "sale" | "purchase";
  enabled: boolean;
  amount: string;
  quoteDate?: string | null;
  onToggle: (value: boolean) => void;
  onAmount: (value: string) => void;
}) {
  const copy = portfolioCashLanguage[locale];
  const id = useId();
  const sale = direction === "sale";
  return (
    <div className="portfolio-trade-cash">
      {sale && <strong>{copy.saleQuestion}</strong>}
      <label className="portfolio-trade-choice">
        <input type="checkbox" checked={enabled} onChange={(event) => onToggle(event.target.checked)} />
        <span>{sale ? copy.recordProceeds : copy.useCash}</span>
      </label>
      {enabled && (
        <div className="holdings-action-field">
          <label htmlFor={id}>{sale ? copy.proceeds : copy.cost}</label>
          <input id={id} inputMode="decimal" value={amount} aria-describedby={sale ? id + "-hint" : undefined}
            onChange={(event) => onAmount(event.target.value)} />
          {sale && <small id={id + "-hint"}>
            {copy.proceedsHint}{quoteDate ? ` ${copy.quoteDate} ${shortTradeDate(quoteDate, locale)}.` : ""}
          </small>}
        </div>
      )}
    </div>
  );
}
