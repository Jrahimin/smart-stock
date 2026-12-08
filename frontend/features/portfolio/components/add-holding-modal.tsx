"use client";

import { Loader2 } from "lucide-react";
import { useId, useLayoutEffect, useRef } from "react";
import { createPortal } from "react-dom";

import { HoldingCashFields } from "@/features/portfolio/components/portfolio-cash";
import { StockHoldingAutocomplete } from "@/features/portfolio/components/stock-holding-autocomplete";
import type { AddHoldingModalController } from "@/features/portfolio/hooks/use-add-holding-modal";
import { portfolioCashLanguage, portfolioLanguage } from "@/features/portfolio/portfolio-language";
import {
  financialTone,
  formatPortfolioMoney,
  formatSignedPercent,
} from "@/features/portfolio/view-models/portfolio-view-model";
import type { AppLocale } from "@/lib/locale/app-locale";
import "./add-holding-modal.css";

type AddHoldingModalProps = {
  locale: AppLocale;
  controller: AddHoldingModalController;
};

function primaryLabel(locale: AppLocale, mode: AddHoldingModalController["mode"]) {
  const t = portfolioLanguage[locale];
  return mode === "edit" ? t.updateHolding : t.addToPortfolio;
}

export function AddHoldingModal({ locale, controller }: AddHoldingModalProps) {
  const t = portfolioLanguage[locale];
  const cashCopy = portfolioCashLanguage[locale];
  const id = useId();
  const sheet = useRef<HTMLDialogElement>(null);
  const {
    isOpen,
    mode,
    close,
    quantity,
    setQuantity,
    averageBuyPrice,
    setAverageBuyPrice,
    note,
    setNote,
    noteExpanded,
    setNoteExpanded,
    showValidation,
    validation,
    preview,
    existingState,
    selectedStock,
    submit,
    isSaving,
    saveError,
    saveDetailsLater,
  } = controller;
  useLayoutEffect(() => {
    const dialog = sheet.current;
    if (!isOpen || !dialog) return;
    const trigger = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const viewport = window.visualViewport;
    function fit() {
      if (!viewport || !dialog) return;
      dialog.style.setProperty("--holding-sheet-height", `${viewport.height}px`);
      dialog.style.setProperty("--holding-sheet-bottom", `${Math.max(0, window.innerHeight - viewport.height - viewport.offsetTop)}px`);
    }
    if (typeof dialog.showModal === "function") dialog.showModal();
    else dialog.setAttribute("open", "");
    viewport?.addEventListener("resize", fit);
    viewport?.addEventListener("scroll", fit);
    fit();
    return () => {
      viewport?.removeEventListener("resize", fit);
      viewport?.removeEventListener("scroll", fit);
      if (dialog.open && typeof dialog.close === "function") dialog.close();
      trigger?.focus({ preventScroll: true });
    };
  }, [isOpen]);

  const showPreview =
    selectedStock != null
    && validation.quantity == null
    && validation.averageBuyPrice == null
    && quantity.trim() !== ""
    && averageBuyPrice.trim() !== "";

  const priceStatusMessage = (() => {
    if (!selectedStock) return null;
    if (preview.priceStatus === "SUSPICIOUS") return t.previewPriceSuspicious;
    return null;
  })();

  if (!isOpen) return null;
  return createPortal(
    <dialog ref={sheet} className="portfolio-holding-sheet" lang={locale} aria-labelledby={id}
      onCancel={event => { event.preventDefault(); if (!isSaving) close(); }}
      onClick={event => { if (event.target === event.currentTarget && !isSaving) close(); }}>
      <header>
        <h2 id={id}>{mode === "edit" ? t.updateHoldingTitle : t.addHoldingTitle}</h2>
        <button type="button" disabled={isSaving} onClick={close} aria-label={t.closeHolding}>×</button>
      </header>
      <form
        className="add-holding-modal"
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          submit();
        }}
      >
        <div className="portfolio-holding-sheet-body">
        <StockHoldingAutocomplete controller={controller} locale={locale} />

        {existingState.isWatched && !existingState.isHolding && selectedStock ? (
          <p className="add-holding-watchlist-hint">{t.alreadyOnWatchlist}</p>
        ) : null}

        <div className="add-holding-grid">
          <div className="add-holding-field">
            <label htmlFor={`${id}-quantity`} className="add-holding-label">{t.quantity}</label>
            <input
              id={`${id}-quantity`}
              aria-invalid={showValidation && Boolean(validation.quantity)}
              aria-describedby={showValidation && validation.quantity ? `${id}-quantity-error` : undefined}
              className={showValidation && validation.quantity ? "has-error" : ""}
              inputMode="numeric"
              min="1"
              onChange={(event) => setQuantity(event.target.value)}
              step="1"
              type="number"
              value={quantity}
            />
            {showValidation && validation.quantity ? (
              <small id={`${id}-quantity-error`} className="add-holding-field-error" role="alert">{t.quantityRequired}</small>
            ) : null}
          </div>

          <div className="add-holding-field">
            <label htmlFor={`${id}-average`} className="add-holding-label">{t.averagePrice}</label>
            <input
              id={`${id}-average`}
              aria-invalid={showValidation && Boolean(validation.averageBuyPrice)}
              aria-describedby={showValidation && validation.averageBuyPrice ? `${id}-average-error` : undefined}
              className={showValidation && validation.averageBuyPrice ? "has-error" : ""}
              inputMode="decimal"
              min="0.0001"
              onChange={(event) => setAverageBuyPrice(event.target.value)}
              step="0.0001"
              type="number"
              value={averageBuyPrice}
            />
            {showValidation && validation.averageBuyPrice ? (
              <small id={`${id}-average-error`} className="add-holding-field-error" role="alert">{t.averageBuyPriceRequired}</small>
            ) : null}
          </div>
        </div>

        {selectedStock && controller.cashDirection && (
          <HoldingCashFields locale={locale} direction={controller.cashDirection}
            enabled={controller.cashEnabled} amount={controller.cashAmount} quoteDate={controller.cashQuoteDate}
            onToggle={controller.setCashEnabled} onAmount={controller.setCashAmount} />
        )}
        {showValidation && controller.cashAmountInvalid && (
          <p className="add-holding-field-error" role="alert">{cashCopy.invalid}</p>
        )}

        <div className="add-holding-note-block">
          <button
            className="add-holding-note-toggle"
            onClick={() => setNoteExpanded((value) => !value)}
            type="button"
          >
            {noteExpanded ? t.hideNote : t.addNoteToggle}
          </button>
          {noteExpanded ? (
            <textarea
              maxLength={2000}
              onChange={(event) => setNote(event.target.value)}
              placeholder={t.note}
              rows={3}
              value={note}
            />
          ) : null}
        </div>

        {showPreview ? (
          <div className="add-holding-preview" aria-live="polite">
            <div>
              <span>{t.previewInvested}</span>
              <strong>{formatPortfolioMoney(preview.investedAmount, locale)}</strong>
            </div>
            <div>
              <span>{t.previewCurrentValue}</span>
              <strong>{formatPortfolioMoney(preview.currentValue, locale)}</strong>
            </div>
            <div>
              <span>{t.previewUnrealized}</span>
              <strong className={`is-${financialTone(preview.unrealizedGainAmount)}`}>
                {formatPortfolioMoney(preview.unrealizedGainAmount, locale)}
              </strong>
              <small className={`is-${financialTone(preview.unrealizedGainPercent)}`}>
                {formatSignedPercent(preview.unrealizedGainPercent)}
              </small>
            </div>
            {priceStatusMessage ? (
              <p className="add-holding-preview-status">{priceStatusMessage}</p>
            ) : null}
          </div>
        ) : null}

        {saveError ? (
          <p className="add-holding-field-error" role="alert">{controller.cashError ? cashCopy[controller.cashError] : t.error}</p>
        ) : null}
        </div>

        <footer className="portfolio-holding-sheet-actions">
          {mode === "complete" && <button className="add-holding-secondary holding-details-later" type="button"
            disabled={isSaving} onClick={saveDetailsLater}>{t.holdingDetailsLater}</button>}
          <button className="add-holding-secondary" disabled={isSaving} onClick={close} type="button">
            {t.cancel}
          </button>
          <button className="add-holding-primary" disabled={isSaving} type="submit">
            {isSaving ? (
              <>
                <Loader2 className="is-spinning" size={14} />
                {t.savingHolding}
              </>
            ) : (
              primaryLabel(locale, mode)
            )}
          </button>
        </footer>
      </form>
    </dialog>, document.body
  );
}
