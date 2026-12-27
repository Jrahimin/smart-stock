"use client";

import { useState, type ReactNode } from "react";

import { useMoneyPage } from "./money-context";
import { dayParts, isoDay } from "./money-format";
import s from "./money-home.module.css";
import { typed } from "./sheet-parts";

type BoxProps = { /** Why what was given cannot be used. */ bad?: string; children: ReactNode; /** More than one field inside, so tapping the name opens none of them. */ group?: boolean; label: string; /** Says where a figure came from, such as "worked out". */ tag?: string; wide?: boolean };

/** One labelled box of the form. */
export const Box = ({ bad, children, group, label, tag, wide }: BoxProps) => {
  const Name = group ? "div" : "label";
  return <Name className={`${s.box} ${wide ? s.boxWide : ""}`}><span>{label}{tag ? <u>{tag}</u> : null}</span><span className={s.boxIn}>{children}</span>{bad ? <em className={s.bad} role="alert">{bad}</em> : null}</Name>;
};

type NumberProps = Omit<BoxProps, "children"> & {
  after?: ReactNode; focus?: boolean; max?: number; onChange: (value: number | null) => void; placeholder?: string; taka?: boolean; value: number | null;
};
/**
 * Keeps what is being typed as it is; the tidy figure, with commas, shows once the box is left.
 * A figure that cannot be used stays there with the reason and holds back the save. It is never changed into another one.
 */
export function NumberBox({ after, focus, max = Infinity, onChange, placeholder, taka, value, ...box }: NumberProps) {
  const { f, t } = useMoneyPage();
  const [text, setText] = useState<string | null>(null);
  const read = (raw: string) => { const number = typed(raw); return number !== null && number <= max ? number : null; };
  const bad = text?.trim() && read(text) === null ? (Number.isFinite(max) ? t.form.atMost(f.number(max)) : t.form.checkFigure) : "";
  const tidy = value === null ? "" : value.toLocaleString("en-IN", { maximumFractionDigits: 4 });
  return (
    <Box {...box} bad={bad}>
      {taka ? <b>৳</b> : null}
      <input
        autoComplete="off" data-first={focus ? "" : undefined} inputMode="decimal" onBlur={() => { if (!bad) setText(null); }} onFocus={() => { if (!bad) setText(tidy); }} placeholder={placeholder} value={text ?? tidy}
        aria-invalid={Boolean(bad)} onChange={(event) => { setText(event.target.value); onChange(read(event.target.value)); }} ref={(node) => node?.setCustomValidity(bad)}
      />
      {after}
    </Box>
  );
}

type TextProps = Omit<BoxProps, "children"> & { banks?: boolean; focus?: boolean; max?: number; onChange: (value: string) => void; placeholder?: string; value: string };
export function TextBox({ banks, focus, max = 40, onChange, placeholder, value, ...box }: TextProps) {
  return <Box {...box}><input autoComplete="off" data-first={focus ? "" : undefined} list={banks ? "my-money-banks" : undefined} maxLength={max} onChange={(event) => onChange(event.target.value)} placeholder={placeholder} value={value} /></Box>;
}

type DayPickProps = { focus?: boolean; label: string; max?: string; min?: string; onChange: (value: string | null) => void; value: string | null };
/** Day, month and year in the page's own language. A browser's date box follows the computer's instead. */
export function DayPick({ focus, label, max, min = "1960-01-01", onChange, value }: DayPickProps) {
  const { f, t, view } = useMoneyPage();
  // Half a date is kept here until it is a whole one; a date given from outside goes first.
  const [half, setHalf] = useState<{ parts: number[]; value: string | null } | null>(null);
  const [year, month, day] = half && half.value === value ? half.parts : value ? dayParts(value) : [0, 0, 0];
  const choose = (at: number, next: number) => {
    const parts = [year, month, day].map((part, index) => (index === at ? next : part));
    const whole = parts.every(Boolean) ? isoDay(parts[0], parts[1], parts[2]) : null;
    // 31 February becomes a day in March, so it is not a day.
    const chosen = whole && dayParts(whole)[2] === parts[2] && whole >= min && (!max || whole <= max) ? whole : null;
    setHalf({ parts, value: chosen });
    onChange(chosen);
  };
  const bad = year && month && day && !value ? (dayParts(isoDay(year, month, day))[2] === day ? t.form.dayNotHere : t.form.noSuchDay) : "";
  const [first, last] = [dayParts(min)[0], max ? dayParts(max)[0] : dayParts(view.today)[0] + 30];
  const years = Array.from({ length: last - first + 1 }, (_, index) => (max ? last - index : first + index));
  if (year && !years.includes(year)) years.push(year);
  const box = (at: number, shown: number, options: number[], nameOf: (option: number) => string) => {
    const name = t.adding.dateParts[2 - at];
    return <select aria-invalid={Boolean(bad)} aria-label={`${label} ${name}`} data-first={focus && at === 2 ? "" : undefined} onChange={(event) => choose(at, Number(event.target.value))} ref={(node) => node?.setCustomValidity(at === 2 ? bad : "")} value={shown || ""}><option value="">{name}</option>{options.map((option) => <option key={option} value={option}>{nameOf(option)}</option>)}</select>;
  };
  const upTo = (count: number) => Array.from({ length: count }, (_, index) => index + 1);
  return <span className={s.dayPick}>{box(2, day, upTo(31), f.digits)}{box(1, month, upTo(12), f.shortMonth)}{box(0, year, years, f.digits)}{bad ? <em className={s.bad} role="alert">{bad}</em> : null}</span>;
}
export const DayBox = ({ focus, max, min, onChange, value, ...box }: Omit<BoxProps, "children"> & Omit<DayPickProps, "label">) => (
  <Box {...box} group><DayPick focus={focus} label={box.label} max={max} min={min} onChange={onChange} value={value} /></Box>
);

type PickProps<T extends string | number> = Omit<BoxProps, "children"> & { onChange: (value: T) => void; options: ReadonlyArray<readonly [T, string]>; value: T };
export function PickBox<T extends string | number>({ onChange, options, value, ...box }: PickProps<T>) {
  return <Box {...box}><select onChange={(event) => onChange(options[event.target.selectedIndex][0])} value={value}>{options.map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></Box>;
}

type ChipsProps<T extends string | number> = { label: string; onPick: (value: T) => void; options: ReadonlyArray<readonly [T, string]>; value: T | null };
/** Ready answers, one tap each. */
export function Chips<T extends string | number>({ label, onPick, options, value }: ChipsProps<T>) {
  return <div aria-label={label} className={`${s.chips} ${s.boxWide}`} role="group">{options.map(([key, name]) => <button aria-pressed={value === key} key={key} onClick={() => onPick(key)} type="button">{name}</button>)}</div>;
}

/** Only the end of a number is on the screen until its owner asks for all of it. */
export const lastFour = (number: string) => `•••• ${number.slice(-4)}`;

/** The number while it is edited. One already saved stays covered until it is tapped. */
export function NumberOfPaper({ onChange, value, ...box }: Pick<TextProps, "label" | "onChange" | "value">) {
  const { t } = useMoneyPage();
  const [open, setOpen] = useState(value.length <= 4);
  if (open) return <TextBox {...box} onChange={onChange} placeholder={t.form.lastFour} value={value} />;
  return <div className={s.box}><span>{box.label}</span><button className={s.covered} onClick={() => setOpen(true)} type="button">{lastFour(value)}<u>{t.form.showNumber}</u></button></div>;
}

/** The number on an opened paper: tap to see all of it, tap again to cover it. */
export function CoveredNumber({ value }: { value: string }) {
  const { hidden, t } = useMoneyPage();
  const [open, setOpen] = useState(false);
  if (hidden) return "••••";
  if (value.length <= 4) return value;
  return <button aria-expanded={open} className={s.number} onClick={() => setOpen(!open)} type="button">{open ? value : lastFour(value)}<u>{open ? t.form.hideNumber : t.form.showNumber}</u></button>;
}
