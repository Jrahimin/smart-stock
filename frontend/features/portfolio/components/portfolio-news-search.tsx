"use client";

import { Search, X } from "lucide-react";
import { useId, useRef, useState, type KeyboardEvent } from "react";

import { newsTimelineCopy } from "@/features/news-timeline/news-timeline-language";
import type { BackendPortfolioWorkspaceDto } from "@/lib/api/backend-api-types";
import type { AppLocale } from "@/lib/locale/app-locale";

export function PortfolioNewsSearch({ holdings, locale, value, ticker, showInlineTicker = true, onChange, onClear, onTicker }: {
  holdings: BackendPortfolioWorkspaceDto["holdings"];
  locale: AppLocale;
  value: string;
  ticker: string | undefined;
  showInlineTicker?: boolean;
  onChange: (value: string) => void;
  onClear: () => void;
  onTicker: (ticker: string | undefined) => void;
}) {
  const t = newsTimelineCopy[locale];
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const [suggest, setSuggest] = useState(false);
  const [highlight, setHighlight] = useState(-1);
  const term = value.trim().toLowerCase();
  const matches = term && suggest ? holdings.filter(item => item.symbol !== ticker && (
    item.symbol.toLowerCase().includes(term) || item.name.toLowerCase().includes(term)
  )).sort((a, b) => Number(b.symbol.toLowerCase().startsWith(term)) - Number(a.symbol.toLowerCase().startsWith(term))
    || a.symbol.localeCompare(b.symbol)).slice(0, 5) : [];
  const active = matches[highlight];
  const open = matches.length > 0;

  function choose(symbol: string | undefined, fromPointer = false) {
    if (!showInlineTicker && fromPointer) input.current?.blur();
    else input.current?.focus();
    setSuggest(false);
    setHighlight(-1);
    onTicker(symbol);
  }

  function keyboard(event: KeyboardEvent<HTMLInputElement>) {
    if (event.nativeEvent.isComposing) return;
    if (event.key === "Escape" && open) {
      event.preventDefault();
      setSuggest(false);
    } else if (open && (event.key === "ArrowDown" || event.key === "ArrowUp")) {
      event.preventDefault();
      const next = event.key === "ArrowDown" ? (highlight + 1) % matches.length
        : highlight <= 0 ? matches.length - 1 : highlight - 1;
      setHighlight(next);
    } else if (event.key === "Enter" && open) {
      event.preventDefault();
      const choice = active ?? (matches.length === 1 ? matches[0] : undefined);
      if (choice) choose(choice.symbol);
      else setSuggest(false);
    }
  }

  return (
    <div className="portfolio-news-search-area">
      <div className="portfolio-news-search">
        <Search size={16} aria-hidden="true" />
        {ticker && showInlineTicker && <button type="button" className="portfolio-news-ticker" aria-label={t.removeTicker(ticker)}
          onClick={() => choose(undefined)}>{ticker}<X size={13} aria-hidden="true" /></button>}
        <input ref={input} type="search" role="combobox" aria-label={t.search} aria-autocomplete="list"
          aria-expanded={open} aria-controls={id} aria-activedescendant={open && active ? `${id}-${highlight}` : undefined}
          value={value} placeholder={ticker ? t.searchWithin : t.search}
          maxLength={80} onFocus={() => setSuggest(true)} onBlur={() => setSuggest(false)} onKeyDown={keyboard}
          onChange={event => { onChange(event.currentTarget.value); setSuggest(true); setHighlight(-1); }} />
        {value && <button type="button" aria-label={t.clearSearch} onClick={() => {
          onClear();
          setHighlight(-1);
          input.current?.focus();
        }}><X size={15} aria-hidden="true" /></button>}
      </div>
      <div className="portfolio-news-suggestions" hidden={!open}>
        <p>{t.owned}</p>
        <ul id={id} role="listbox" aria-label={t.owned}>
          {matches.map((item, index) => <li key={item.stock_id} id={`${id}-${index}`} role="option"
            aria-selected={highlight === index} onPointerDown={event => {
              if (event.isPrimary && event.button === 0) event.preventDefault();
            }}
            onClick={() => choose(item.symbol, true)}>
            <strong>{item.symbol}</strong><span>{item.name}</span>
          </li>)}
        </ul>
      </div>
    </div>
  );
}
