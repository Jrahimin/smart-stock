"use client";

import { Check, ChevronDown, Search } from "lucide-react";
import { memo, useMemo, useState, type KeyboardEvent } from "react";

import { portfolioLanguage } from "@/features/portfolio/portfolio-language";
import type { AppLocale } from "@/lib/locale/app-locale";

export type ScenarioOption = { id: string; name: string; description?: string; amount: number; search: string };
export type ScenarioGroup = { kind: string; title: string; options: ScenarioOption[] };

export function normalizeScenarioSearch(value: string) {
  return value.normalize("NFKC").toLowerCase().replace(/&/g, " and ").replace(/[^\p{L}\p{N}\p{M}]+/gu, " ").trim();
}

export const PortfolioScenarioPicker = memo(function PortfolioScenarioPicker({ id, groups, selected, locale, onSelect }: {
  id: string;
  groups: ScenarioGroup[];
  selected: ScenarioOption;
  locale: AppLocale;
  onSelect: (id: string) => void;
}) {
  const t = portfolioLanguage[locale].whatIf;
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState<string | null>(null);
  const results = useMemo(() => {
    const tokens = normalizeScenarioSearch(query).split(" ").filter(Boolean);
    return groups.map(group => ({
      ...group,
      options: group.options.filter(item => tokens.every(token => item.search.includes(token))),
    })).filter(group => group.options.length > 0);
  }, [groups, query]);
  const listId = `${id}-options`;
  const optionId = (key: string) => `${listId}-${encodeURIComponent(key)}`;

  function close() {
    setOpen(false);
    setQuery("");
    setActive(null);
  }

  function choose(key: string) {
    onSelect(key);
    close();
  }

  function navigate(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Escape" && open) {
      event.preventDefault();
      close();
      return;
    }
    if (!["ArrowDown", "ArrowUp", "Enter"].includes(event.key)) return;
    const matches = results.flatMap(group => group.options);
    if (event.key === "Enter") {
      if (!open) {
        event.preventDefault();
        setOpen(true);
      } else {
        const choice = matches.find(item => item.id === active) ?? (query ? matches[0] : undefined);
        if (choice) {
          event.preventDefault();
          choose(choice.id);
        }
      }
      return;
    }
    event.preventDefault();
    setOpen(true);
    if (!matches.length) return;
    const index = matches.findIndex(item => item.id === active);
    const nextIndex = event.key === "ArrowDown" ? (index + 1) % matches.length
      : index <= 0 ? matches.length - 1 : index - 1;
    const next = matches[nextIndex].id;
    setActive(next);
    document.getElementById(optionId(next))?.scrollIntoView?.({ block: "nearest" });
  }

  return (
    <div className="portfolio-what-if-select">
      <label htmlFor={id}>{t.select}</label>
      <div className="portfolio-what-if-picker">
        <Search size={15} aria-hidden="true" />
        <input
          id={id} role="combobox" type="text" autoComplete="off" spellCheck={false}
          aria-autocomplete="list" aria-expanded={open} aria-controls={open ? listId : undefined}
          aria-activedescendant={open && active ? optionId(active) : undefined}
          value={open ? query : selected.name} placeholder={t.searchPlaceholder}
          onFocus={() => setOpen(true)} onClick={() => setOpen(true)} onBlur={close}
          onChange={event => { setOpen(true); setQuery(event.currentTarget.value); setActive(null); }}
          onKeyDown={navigate}
        />
        <ChevronDown size={15} aria-hidden="true" className="portfolio-scenario-chevron" />
        {open && (
          <div className="portfolio-scenario-popup">
            {!results.length && <p role="status">{t.noMatches}</p>}
            <div id={listId} role="listbox" aria-label={t.select}>
              {results.map(group => (
                <div role="group" aria-label={group.title} key={group.kind}>
                  <div className="portfolio-scenario-group-label" aria-hidden="true">{group.title}</div>
                  {group.options.map(item => (
                    <div
                      key={item.id} id={optionId(item.id)} role="option" aria-selected={selected.id === item.id}
                      data-active={active === item.id} className="portfolio-scenario-option"
                      onMouseDown={event => event.preventDefault()} onClick={() => choose(item.id)}
                    >
                      <span><strong>{item.name}</strong>{item.description && <small>{item.description}</small>}</span>
                      {selected.id === item.id && <Check size={15} aria-hidden="true" />}
                    </div>
                  ))}
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
});
