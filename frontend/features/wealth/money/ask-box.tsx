"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";

import { clash, PURITIES, type Ask, type AskKey } from "./money-asks";
import { useDay, useMoneyPage } from "./money-context";
import { factsOfHolding } from "./money-facts";
import { wayBy } from "./money-flow";
import { daysBetween, instalmentsBefore } from "./money-format";
import s from "./money-home.module.css";
import { payments, Rich } from "./money-pieces";
import { useTell } from "./money-stage";
import { lastsFor } from "./money-stops";
import type { Holding, HoldingView } from "./money-types";
import { DayPick } from "./form-parts";
import { typed } from "./sheet-parts";
import { usePreview } from "./use-preview";

type Value = number | string;

/** What an answer shows its owner. Every figure in it comes from the paper the backend worked out. */
export function useAskLine() {
  const { f, t, view } = useMoneyPage();
  const tell = useTell(view);
  const days = useDay();
  const words = t.asks;
  /** `saved`: the answer is on the page, not only typed. */
  return (key: AskKey, h: HoldingView, spend: number | null, saved = false): string => {
    switch (key) {
      case "spend": {
        const last = spend && h.value ? lastsFor(h.value, spend) : null;
        return last ? t.home.spend.lasts(f.taka(spend), t.home.spend.time(f.digits(last.count), last.unit, last.count === 1)) : "";
      }
      case "paid":
      case "start": {
        const count = f.digits(instalmentsBefore(view.today, h.start_on ?? view.today));
        return saved ? t.home.tell.own(count, f.taka(h.value)) : words.paid(count, f.taka(h.amount), f.taka(h.value));
      }
      case "day": {
        const next = h.schedule.find((item) => item.status === "ahead");
        return next ? words.next(h.type, days.date(next.on, h)) : "";
      }
      case "years": {
        const all = payments(h);
        return words.term(f.digits(all.length), f.digits(all.filter((item) => item.status === "ahead").length));
      }
      case "end": {
        const way = Math.round((wayBy(h, view.today) ?? 0) * 100);
        return h.ends_on ? words.fdr(t.today.card.daysLeft(f.digits(daysBetween(view.today, h.ends_on))), way ? f.digits(way) : null) : "";
      }
      case "rate": return saved && h.type === "loan" && h.ends_on ? t.tips.free(f.longMonth(h.ends_on), f.taka(h.amount)) : tell(h);
      case "months": return h.months ? t.months(h.months, f.digits) : "";
      case "cost": return h.cost && h.value !== null ? words.cost(f.taka(Math.abs(h.value - h.cost)), h.value >= h.cost) : "";
      case "emi": return t.today.card.monthly(f.taka(h.amount));
      case "name": return words.named(h.name);
      default: return tell(h);
    }
  };
}

/** "5 lakh", "12 months": a ready answer. */
export function useChipName() {
  const { f, t } = useMoneyPage();
  return (value: number, unit?: Ask["unit"]) => {
    if (!unit) return value >= 10_000_000 ? t.home.first.crore(f.number(value / 10_000_000)) : t.home.first.quick(value, f.number(value >= 100_000 ? value / 100_000 : value / 1000));
    if (unit === "time" || unit === "percent") return `${f.digits(value)}${unit === "percent" ? "%" : t.asks.times}`;
    return unit === "date" ? f.digits(value) : `${f.digits(value)} ${t.asks.unit[unit]}`;
  };
}

type AnswerProps = {
  ask: Pick<Ask, "box" | "chips" | "key" | "max" | "tense" | "unit">;
  focus?: boolean;
  label: string;
  onChange: (value: Value | null) => void;
  /** A chip that answers at once. Without it, a chip only fills the box. */
  onPick?: (value: Value) => void;
  picks?: ReadonlyArray<readonly [string, string]>;
  /** Next to the box. */
  set?: React.ReactNode;
  value: Value | null;
};
/** The box of one question, the same everywhere. */
export function Answer({ ask, focus, label, onChange, onPick, picks, set, value }: AnswerProps) {
  const { f, t, view } = useMoneyPage();
  const chipName = useChipName();
  const [text, setText] = useState("");
  const box = useRef<HTMLInputElement>(null);
  useEffect(() => {
    // On a phone the keyboard would cover the page, so the box waits for a tap.
    if (focus && window.matchMedia("(hover: hover) and (pointer: fine)").matches) box.current?.focus({ preventScroll: true });
  }, [focus]);
  if (ask.box === "pick") return <div aria-label={label} className={s.chips} role="group">{picks?.map(([key, name]) => <button aria-pressed={value === key} key={key} onClick={() => (onPick ?? onChange)(key)} type="button">{name}</button>)}</div>;
  if (ask.box === "day") return <div className={s.row}><span className={s.amount}><DayPick label={label} max={ask.tense === "past" ? view.today : undefined} min={ask.tense === "ahead" ? view.today : undefined} onChange={onChange} value={value as string | null} /></span>{set}</div>;
  const read = (raw: string) => {
    const number = typed(raw);
    return number && number <= (ask.max ?? Infinity) && (!["date", "month", "time"].includes(ask.unit ?? "") || Number.isInteger(number)) ? number : null;
  };
  const write = ({ selectionStart, value: raw }: HTMLInputElement) => {
    const number = read(raw);
    // Commas come while typing an amount, but never move the cursor away from the middle.
    setText(number && !ask.unit && Number.isInteger(number) && !raw.includes(".") && selectionStart === raw.length ? f.number(number) : raw);
    onChange(number);
  };
  const choose = (chip: number) => {
    setText(f.number(chip));
    onChange(chip);
    onPick?.(chip);
  };
  return (
    <>
      <div className={s.row}>
        <label className={s.amount}>{ask.unit ? null : "৳"}<input aria-invalid={Boolean(text.trim()) && value === null} aria-label={label} autoComplete="off" data-first="" inputMode="decimal" onBlur={() => { if (typeof value === "number") setText(f.number(value)); }} onChange={(event) => write(event.target)} placeholder={t.asks.type} ref={box} value={text} />{ask.unit ? <small>{t.asks.unit[ask.unit]}</small> : null}</label>
        {set}
      </div>
      {ask.chips?.length ? <div className={s.chips}>{ask.chips.map((chip) => <button aria-pressed={value === chip} key={chip} onClick={() => choose(chip)} type="button">{chipName(chip, ask.unit)}</button>)}</div> : null}
    </>
  );
}

/** Saves one answer. Gives back the paper as it is then, or null when that failed. */
export function useSaveAnswer() {
  const { cheer, money, say, setSpend, t, view } = useMoneyPage();
  return async (ask: Ask, h: HoldingView, value: Value): Promise<HoldingView | null> => {
    if (ask.key === "spend") {
      setSpend(Number(value));
      return h;
    }
    const after = await money.change({ holdings: [{ ...factsOfHolding(h), ...ask.put(value, h, view.today) }] });
    const saved = after?.holdings.find((holding) => holding.id === h.id);
    if (!after || !saved) {
      say(t.errors.save);
      return null;
    }
    cheer({ amount: Math.max(0, after.totals.have - view.totals.have) || undefined, id: h.id, kind: "told", type: h.type });
    return saved;
  };
}

type FormProps = { ask: Ask; focus?: boolean; h: HoldingView; onSaved: (h: HoldingView, value: Value) => void };
/** One question with what it gives, which turns into the result while typing. */
export function AskForm({ ask, focus, h, onSaved }: FormProps) {
  const { money, t, view } = useMoneyPage();
  const line = useAskLine();
  const save = useSaveAnswer();
  const [value, setValue] = useState<Value | null>(null);
  const [wrong, setWrong] = useState<ReturnType<typeof clash>>(null);
  const words = t.asks.of(ask.key, h.type);
  const mine = view.events.filter((event) => event.holding_id === h.id);
  const draftOf = (given: Value): Holding => ({ ...factsOfHolding(h), ...ask.put(given, h, view.today) });
  const shown = usePreview(value === null || ask.box === "pick" || ask.key === "spend" ? null : draftOf(value), mine);
  const spend = ask.key === "spend" ? Number(value) : null;
  const seen = value === null ? undefined : ask.key === "spend" ? h : shown;
  const bad = wrong ?? clash(ask, seen, view.today);
  const result = bad ? t.asks.clash[bad] : seen ? line(ask.key, seen, spend) : "";

  async function answer(given: Value) {
    // A loan's end is only known once it is worked out, so that is looked at first.
    const looked = ask.key === "rate" && h.type === "loan" ? await money.preview(draftOf(given), mine).catch(() => undefined) : { ...h, ...draftOf(given) };
    const found = ask.key === "spend" ? null : clash(ask, looked, view.today);
    setWrong(found);
    if (found) return;
    const saved = await save(ask, h, given);
    if (saved) onSaved(saved, given);
  }
  const picks = ask.key === "purity" ? PURITIES.map((key) => [key, t.asks.carat(key)] as const) : (h.type === "other" ? t.adding.others : t.asks.properties).map((name) => [name, name] as const);
  return (
    <form className={s.askOne} onSubmit={(event: FormEvent) => { event.preventDefault(); if (value !== null && !bad) void answer(value); }}>
      <p className={s.ask}>{words.ask}</p>
      <p aria-live="polite" className={`${s.gain} ${bad ? s.warn : result ? s.won : ""}`}>{result ? <Rich text={result} /> : words.gain}</p>
      <Answer ask={ask} focus={focus} label={words.ask} onChange={(next) => { setWrong(null); setValue(next); }} onPick={ask.box === "day" ? undefined : (given) => void answer(given)} picks={picks} set={<button className={s.button} disabled={value === null || Boolean(bad) || money.busy}>{t.asks.set}</button>} value={value} />
    </form>
  );
}
