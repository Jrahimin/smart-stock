import { useEffect, useRef, useState } from "react";

import { localizeDigits } from "@/features/wealth/lib/wealth-formatters";
import type { AppLocale } from "@/lib/locale/app-locale";

/** A compact, keyboard-accessible list of calendar years. */
export function YearPicker({ locale = "en", years, value, onChange }: {
  locale?: AppLocale;
  years: string[];
  value: string;
  onChange: (year: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const closeOnOutside = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") { setOpen(false); trigger.current?.focus(); }
    };
    document.addEventListener("pointerdown", closeOnOutside);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("pointerdown", closeOnOutside);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [open]);

  return (
    <div className="gm-year-picker" ref={root} onBlur={(event) => {
      if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setOpen(false);
    }}>
      <button ref={trigger} className="gm-year-trigger" type="button" aria-label={value ? `Calendar year: ${value}` : "Calendar year"} aria-expanded={open}
        aria-haspopup="listbox" onClick={() => setOpen(!open)} onKeyDown={(event) => {
          if (event.key === "ArrowDown") {
            event.preventDefault(); setOpen(true);
            requestAnimationFrame(() => root.current?.querySelector<HTMLButtonElement>('[role="option"]')?.focus());
          }
        }}>
        {value ? localizeDigits(value, locale) : locale === "bn" ? "বছর বেছে নিন" : "Choose year"}<span aria-hidden="true">▾</span>
      </button>
      {open && <ul className="gm-year-menu" role="listbox" aria-label="Calendar year" onKeyDown={(event) => {
        if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) return;
        event.preventDefault();
        const buttons = Array.from(root.current?.querySelectorAll<HTMLButtonElement>('[role="option"]') ?? []);
        const index = buttons.indexOf(document.activeElement as HTMLButtonElement);
        const next = event.key === "Home" ? 0 : event.key === "End" ? buttons.length - 1 :
          Math.max(0, Math.min(buttons.length - 1, index + (event.key === "ArrowDown" ? 1 : -1)));
        buttons[next]?.focus();
      }}>
        {years.map((year) => <li key={year}>
          <button type="button" role="option" aria-selected={value === year} onClick={() => {
            onChange(year); setOpen(false); trigger.current?.focus();
          }}>{localizeDigits(year, locale)}</button>
        </li>)}
      </ul>}
    </div>
  );
}
