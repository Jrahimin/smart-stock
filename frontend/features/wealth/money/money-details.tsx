"use client";

import { Lock, Star } from "lucide-react";

import { PURITIES, DETAILS, isSealed, revealsOf, type AskKey, type Details } from "./money-asks";
import { Chips, DayBox, NumberBox } from "./form-parts";
import { useDay, useMoneyPage } from "./money-context";
import { daysBetween } from "./money-format";
import s from "./money-home.module.css";
import { lastsFor } from "./money-stops";
import type { HoldingType, HoldingView } from "./money-types";

/** The gold seal of a thing whose every result is open. */
export function Seal({ words }: { words?: boolean }) {
  const { t } = useMoneyPage();
  const done = t.asks.seal.done;
  return <span aria-label={words ? undefined : done} className={`${s.seal} ${words ? s.sealWords : ""}`} role={words ? undefined : "img"}><Star aria-hidden="true" />{words ? done : null}</span>;
}

/** One dot for each result, and the seal when all are open. */
export function Marks({ h }: { h: HoldingView }) {
  const { f, spend, t } = useMoneyPage();
  const reveals = revealsOf(h, spend);
  if (!reveals.length) return null;
  if (isSealed(h, spend)) return <Seal />;
  return <span aria-label={t.asks.dots(f.digits(reveals.filter((one) => one.open).length), f.digits(reveals.length))} className={s.dots} role="img">{reveals.map((one) => <i className={one.open ? s.dotGot : ""} key={one.key} />)}</span>;
}

type FieldsProps = { given: Details; onChange: (key: AskKey, value: number | string | null) => void; type: HoldingType };
/** The few details worth giving at once. None of them is needed. */
export function DetailFields({ given, onChange, type }: FieldsProps) {
  const { t, view } = useMoneyPage();
  const words = t.asks;
  const after: Partial<Record<AskKey, string>> = { months: words.unit.month, paid: words.times, rate: "%", years: words.unit.year };
  const most: Partial<Record<AskKey, number>> = { day: 31, months: 480, paid: 480, rate: 60, years: 40 };
  const keys = DETAILS[type];
  // An FDR's last day only means something together with its term.
  const shown = type === "fdr" ? (["months", "rate", "end"] as const).filter((key) => key !== "end" || given.months) : keys;
  return (
    <div className={s.details}>
      <p><b>{words.details.title}</b> {words.details.note}</p>
      <div className={keys.length === 3 && type !== "fdr" ? s.three : ""}>
        {shown.map((key) => {
          const label = words.details.label(key, type);
          const set = (value: number | string | null) => onChange(key, value || null);
          if (key === "end" || key === "bought") return <DayBox key={key} label={label} max={key === "bought" ? view.today : undefined} min={key === "end" ? view.today : undefined} onChange={set} value={(given[key] as string) ?? null} wide />;
          if (key === "name" || key === "purity") {
            const names = type === "gold" ? PURITIES.map((carat) => [carat, words.carat(carat)] as const) : (type === "other" ? t.adding.others : words.properties).map((name) => [name, name] as const);
            return <Chips key={key} label={label || words.of(key, type).ask} onPick={set} options={names} value={(given[key] as string) ?? null} />;
          }
          return <NumberBox after={after[key] ? <b>{after[key]}</b> : undefined} key={key} label={label} max={most[key]} onChange={set} taka={["cost", "emi", "spend"].includes(key)} value={(given[key] as number) ?? null} wide={keys.length < 3} />;
        })}
      </div>
    </div>
  );
}

/** The short answer to each question, or "" while it cannot be told. */
function useResult() {
  const { f, t, view } = useMoneyPage();
  const days = useDay();
  return (key: AskKey, h: HoldingView, spend: number | null): string => {
    const total = (h.expected_own ?? 0) + (h.expected_profit ?? 0);
    switch (key) {
      case "bought": return h.payout && h.gap_months ? t.today.card.payout(f.taka(h.payout), h.gap_months) : h.expected_profit ? f.taka(total) : "";
      case "cost": return h.cost && h.value !== null ? t.asks.cost(f.taka(Math.abs(h.value - h.cost)), h.value >= h.cost) : "";
      case "day": { const next = h.schedule.find((item) => item.status === "ahead"); return next ? f.date(next.on) : ""; }
      case "emi": return h.amount ? f.taka(h.amount * 12) : "";
      case "end": return h.ends_on && h.ends_on > view.today ? t.today.card.daysLeft(f.digits(daysBetween(view.today, h.ends_on))) : "";
      case "years": return h.ends_on && h.ends_on > view.today ? days.about(f.monthYear(h.ends_on), h) : "";
      case "paid": return h.value ? f.taka(h.value) : "";
      case "rate": return h.type === "loan" ? (h.ends_on ? f.monthYear(h.ends_on) : "") : h.expected_profit ? f.taka(total) : "";
      case "spend": { const last = spend && h.value ? lastsFor(h.value, spend) : null; return last ? t.home.spend.time(f.digits(last.count), last.unit, last.count === 1) : ""; }
      default: return "";
    }
  };
}

/** What the page can tell already, and what would open the rest. `h` is null until there is an amount. */
export function Reveals({ given, h, spend, type }: { given: Details; h: HoldingView | null; spend: number | null; type: HoldingType }) {
  const { t } = useMoneyPage();
  const result = useResult();
  const words = t.asks;
  const keys = DETAILS[type].filter((key) => key !== "months" && key !== "name" && key !== "purity");
  if (!keys.length) return null;
  return (
    <ul className={s.reveals}>
      {keys.map((key) => {
        // Its own detail first. An FDR's last day has no box until the term is there.
        const lacks = !given[key] && key !== "end" ? key : DETAILS[type].slice(0, DETAILS[type].indexOf(key) + 1).find((need) => need !== "purity" && !given[need]);
        const told = h && !lacks ? result(key, h, spend) : "";
        return <li className={told ? s.opened : ""} key={key}><small>{told ? null : <Lock aria-hidden="true" />}{key === "emi" ? words.details.yearly : words.of(key, type).slot}</small>{told ? <b>{told}</b> : lacks ? <i>+ {words.details.label(lacks, type)}</i> : null}</li>;
      })}
    </ul>
  );
}
