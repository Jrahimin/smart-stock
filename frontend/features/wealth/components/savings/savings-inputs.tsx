"use client";

import { ChevronDown, PencilLine } from "lucide-react";
import { Fragment, useState, type CSSProperties, type ReactNode, type Ref } from "react";

import { parseSavingsNumber } from "@/features/wealth/lib/savings-input";
import { formatLocalNumber, formatTaka, localizeDigits } from "@/features/wealth/lib/wealth-formatters";
import type { AppLocale } from "@/lib/locale/app-locale";

import styles from "./savings.module.css";

/** Puts inputs into a sentence. Words inside [square brackets] stay on one line together. */
export function fillSentence(template: string, parts: Record<string, ReactNode>): ReactNode[] {
  return template.split(/(\[[^\]]+\])/).filter((piece) => piece.trim()).map((piece, index) => (
    piece.startsWith("[")
      ? <span className={styles.phrase} key={index}>{fillPhrase(piece.slice(1, -1), parts)}</span>
      : <Fragment key={index}>{fillPhrase(piece, parts)}</Fragment>
  ));
}

function fillPhrase(template: string, parts: Record<string, ReactNode>) {
  return template.split(/(\{\w+\})/).map((piece, index) => {
    const key = /^\{(\w+)\}$/.exec(piece)?.[1];
    return <Fragment key={index}>{key ? parts[key] : piece}</Fragment>;
  });
}

type NumberInputProps = {
  invalid?: boolean;
  label: string;
  locale: AppLocale;
  onChange: (raw: string) => void;
  value: string;
  /** The largest amount its slider reaches. The box keeps that width, so dragging never rewraps the sentence. */
  holds?: number;
};

/** Accepts any amount in Bangla or English digits; groups the digits once the person leaves the box. */
export function MoneyInput({ holds, invalid, label, locale, onChange, value }: NumberInputProps) {
  const [editing, setEditing] = useState(false);
  const amount = parseSavingsNumber(value);
  const shown = editing || amount === null ? value : formatTaka(amount, locale);
  return (
    <label className={`${styles.pill} ${invalid ? styles.pillInvalid : ""}`}>
      {/* The hidden copy gives the box exactly the width of what is typed. */}
      <span className={styles.fit}>
        <span aria-hidden="true">{shown || "৳"}</span>
        {holds ? <span aria-hidden="true">{formatTaka(holds, locale)}</span> : null}
        <input
          aria-invalid={invalid || undefined}
          aria-label={label}
          autoComplete="off"
          inputMode="decimal"
          onBlur={() => setEditing(false)}
          onChange={(event) => onChange(event.target.value)}
          onFocus={(event) => {
            const input = event.currentTarget;
            setEditing(true);
            requestAnimationFrame(() => input.select());
          }}
          size={1}
          onKeyDown={(event) => { if (event.key === "Enter") event.currentTarget.blur(); }}
          type="text"
          value={shown}
        />
      </span>
      <PencilLine aria-hidden="true" size={14} />
    </label>
  );
}

export function PeriodSelect({ label, onChange, options, value }: {
  label: string;
  onChange: (value: number) => void;
  options: Array<{ label: string; value: number }>;
  value: number;
}) {
  return (
    <label className={styles.pill}>
      <select aria-label={label} onChange={(event) => onChange(Number(event.target.value))} value={value}>
        {options.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
      </select>
      <ChevronDown aria-hidden="true" size={14} />
    </label>
  );
}

/** A whole number of years, typed. Half-typed or out-of-range text leaves the figures on the last good value. */
export function YearsInput({ label, locale, max, onChange, unit, value }: {
  label: string;
  locale: AppLocale;
  max: number;
  onChange: (value: number) => void;
  unit: string;
  value: number;
}) {
  const [typed, setTyped] = useState<string | null>(null);
  const raw = typed ?? String(value);
  const read = (text: string) => {
    const next = parseSavingsNumber(text, { max, min: 1 });
    return next !== null && Number.isInteger(next) ? next : null;
  };
  return (
    <label className={`${styles.pill} ${read(raw) === null ? styles.pillInvalid : ""}`}>
      {/* The hidden digits size the box, so two digits fit in either script. */}
      <span className={`${styles.fit} ${styles.years}`}>
        <span aria-hidden="true">{localizeDigits("00", locale)}</span>
        <span aria-hidden="true">{localizeDigits(String(max), locale)}</span>
        <input
          aria-invalid={read(raw) === null || undefined}
          aria-label={label}
          autoComplete="off"
          inputMode="numeric"
          maxLength={2}
          onBlur={() => setTyped(null)}
          onChange={(event) => {
            setTyped(event.target.value);
            const next = read(event.target.value);
            if (next !== null) onChange(next);
          }}
          onFocus={(event) => event.target.select()}
          size={1}
          type="text"
          value={localizeDigits(raw, locale)}
        />
      </span>
      <span className={styles.unit}>{unit}</span>
    </label>
  );
}

export type SliderMark = { label: string; value: number };

/**
 * A slider with labelled stops. Every step can be chosen; the marks only show where the round values are,
 * and tapping one jumps there.
 */
export function MarkedSlider({ compact = false, exact = true, label, marks, max, min, now, onChange, step = 1, value, valueText }: {
  /** Sits directly under its amount box, edge to edge. */
  compact?: boolean;
  /** False when the real value lies between or beyond the steps, so no stop is highlighted. */
  exact?: boolean;
  label: string;
  marks: SliderMark[];
  max: number;
  min: number;
  /** Heading above the track, for example "কত বছর রাখবেন? ৩ বছর". */
  now?: ReactNode;
  onChange: (value: number) => void;
  step?: number;
  value: number;
  valueText: string;
}) {
  const place = (at: number) => `${((at - min) / Math.max(max - min, 1)) * 100}%`;
  const style = {
    "--fill": place(value),
  } as CSSProperties;
  return (
    <div className={`${styles.slider} ${compact ? styles.sliderCompact : ""}`} style={style}>
      {now ? <b aria-hidden="true">{now}</b> : null}
      <div className={styles.rail}>
        {marks.map((mark) => <i aria-hidden="true" data-passed={mark.value <= value} key={mark.value} style={{ left: place(mark.value) }} />)}
        <input
          aria-label={label}
          aria-valuetext={valueText}
          max={max}
          min={min}
          onChange={(event) => onChange(Number(event.target.value))}
          step={step}
          type="range"
          value={value}
        />
      </div>
      <div aria-hidden="true" className={styles.marks}>
        {marks.map((mark) => <span data-current={exact && mark.value === value} key={mark.value} onClick={() => onChange(mark.value)} style={{ left: place(mark.value) }}>{mark.label}</span>)}
      </div>
    </div>
  );
}

export type AmountRange = { marks: number[]; max: number; min: number; step: number };

/** Amounts the sliders cover. Anything else can still be typed in the box above. */
const AMOUNT_RANGES = {
  deposit: { marks: [50_000, 500_000, 1_000_000, 1_500_000, 2_000_000], max: 2_000_000, min: 50_000, step: 50_000 },
  monthly: { marks: [500, 10_000, 20_000, 30_000], max: 30_000, min: 500, step: 500 },
};

/** Sits under an amount box and changes the same value; the knob rests at an end when the typed amount is outside its range. */
export function AmountSlider({ field, label, locale, range, short }: {
  field: { set: (raw: string) => void; value: number };
  label: string;
  locale: AppLocale;
  range: keyof typeof AMOUNT_RANGES | AmountRange;
  /** Short wording for the stops, for example "৫ লাখ". */
  short: (value: number) => string;
}) {
  const { marks, max, min, step } = typeof range === "string" ? AMOUNT_RANGES[range] : range;
  const value = Math.min(Math.max(Math.round(field.value / step) * step, min), max);
  return (
    <MarkedSlider
      compact
      exact={value === field.value}
      label={label}
      marks={marks.map((mark) => ({ label: short(mark), value: mark }))}
      max={max}
      min={min}
      onChange={(next) => field.set(String(next))}
      step={step}
      value={value}
      valueText={formatTaka(value, locale)}
    />
  );
}

export function RateInput({ hint, inputRef, invalid, label, locale, onChange, value }: NumberInputProps & { hint?: string; inputRef?: Ref<HTMLInputElement> }) {
  return (
    <label className={styles.settingField}>
      <span>{label}{hint ? <small>{hint}</small> : null}</span>
      <span className={`${styles.pill} ${invalid ? styles.pillInvalid : ""}`}>
        <input
          aria-invalid={invalid || undefined}
          autoComplete="off"
          inputMode="decimal"
          onChange={(event) => onChange(event.target.value)}
          ref={inputRef}
          style={{ width: "3.2em" }}
          type="text"
          value={localizeDigits(value, locale)}
        />
        <b>%</b>
      </span>
    </label>
  );
}

/** A rate, or another short number with its unit, typed inside the sentence. */
export function RatePill({ invalid, label, locale, onChange, unit = "%", value }: NumberInputProps & { unit?: string }) {
  return (
    <label className={`${styles.pill} ${invalid ? styles.pillInvalid : ""}`}>
      <span className={`${styles.fit} ${styles.fitRate} ${unit === "%" ? "" : styles.fitUnit}`}>
        <span aria-hidden="true">{localizeDigits(value, locale) || "0"}</span>
        <input
          aria-invalid={invalid || undefined}
          aria-label={label}
          autoComplete="off"
          inputMode="decimal"
          onChange={(event) => onChange(event.target.value)}
          size={1}
          type="text"
          value={localizeDigits(value, locale)}
        />
      </span>
      <b>{unit}</b>
      <PencilLine aria-hidden="true" size={14} />
    </label>
  );
}

/** A plain labelled number for the detail sections. Bangla digits work here too. */
export function NumberField({ hint, label, locale, money = false, onChange, suffix, value }: {
  hint?: string;
  label: string;
  locale: AppLocale;
  money?: boolean;
  onChange: (value: string) => void;
  suffix?: string;
  value: string;
}) {
  if (money) {
    return (
      <div className={styles.settingField}>
        <span>{label}{hint ? <small>{hint}</small> : null}</span>
        <MoneyInput label={label} locale={locale} onChange={onChange} value={value} />
      </div>
    );
  }
  return (
    <label className={styles.settingField}>
      <span>{label}</span>
      <span className={styles.pill}>
        <input autoComplete="off" inputMode="decimal" onChange={(event) => onChange(event.target.value)} style={{ width: "3.6em" }} type="text" value={localizeDigits(value, locale)} />
        {suffix ? <b>{suffix}</b> : null}
      </span>
    </label>
  );
}

export function Segmented<Value extends string>({ label, onChange, options, small, value }: {
  label: string;
  onChange: (value: Value) => void;
  options: Array<{ label: string; value: Value }>;
  small?: boolean;
  value: Value;
}) {
  return (
    <div aria-label={label} className={`${styles.segmented} ${small ? styles.segmentedSmall : ""}`} role="group">
      {options.map((option) => (
        <button aria-pressed={option.value === value} key={option.value} onClick={() => onChange(option.value)} type="button">
          {option.label}
        </button>
      ))}
    </div>
  );
}

export function percentText(rate: number, locale: AppLocale) {
  return `${formatLocalNumber(rate, locale)}%`;
}

/** Keeps the last usable number while someone is part-way through typing, and says when the box needs fixing. */
export function useNumberField(initial: string, limits: { min?: number; max?: number } = {}) {
  const [field, setField] = useState(() => ({ raw: initial, value: parseSavingsNumber(initial, limits) ?? 0 }));
  const parsed = parseSavingsNumber(field.raw, limits);
  return {
    raw: field.raw,
    value: field.value,
    invalid: parsed === null,
    set: (raw: string) => setField((current) => ({ raw, value: parseSavingsNumber(raw, limits) ?? current.value })),
  };
}
