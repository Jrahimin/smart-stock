"use client";

import { useCountUp } from "@/features/wealth/components/savings/savings-page";

import { undated } from "./money-ahead";
import { useMoneyPage } from "./money-context";
import type { moneyOn } from "./money-flow";
import s from "./money-home.module.css";
import type { MoneyView } from "./money-types";

export type Later = ReturnType<typeof moneyOn>;

/** An amount that runs to its new value. */
export function Run({ sign = "", value }: { sign?: string; value: number }) {
  const { f } = useMoneyPage();
  return <>{sign}{f.taka(Math.round(useCountUp(value)))}</>;
}

/** The top of the picture on a day ahead. It always says that the amount is only expected. */
export function LaterHead({ day, example, now, then, view }: { day: string; example: boolean; now: Later; then: Later; view: MoneyView }) {
  const { f, hidden, t } = useMoneyPage();
  const words = t.home.flow;
  const change = Math.round(then.have - now.have);
  const onlyLoan = !now.have;
  return (
    <div className={s.head}><div>
      <p className={s.kick}>{example ? <span className={`${s.tag} ${s.tagSample}`}>{t.home.example}</span> : null}{words.then(f.date(day, true))}</p>
      <p className={s.big}>{onlyLoan ? (then.owe ? words.owe : words.over) : <Run value={then.have} />}{change && !hidden && !onlyLoan ? <small className={change < 0 ? s.less : ""}>{words.change(`${change > 0 ? "+" : "−"}${f.taka(Math.abs(change))}`)}</small> : null}</p>
      <p className={s.why}>{then.extra ? words.earn(f.taka(then.extra)) : undated(view).amount ? words.without : words.plain}</p>
    </div></div>
  );
}

/** A loan stands beside the picture, never among the things one has. Always there, so coins can find it. */
export function LoanChip({ now, shown, then }: { now: Later; shown: boolean; then: Later }) {
  const { t } = useMoneyPage();
  if (!now.owe) return null;
  return (
    <div aria-hidden={!shown} className={`${s.loan} ${shown ? s.loanOn : ""} ${then.owe ? "" : s.loanOver}`} data-thing="loan">
      {then.owe ? t.home.flow.owe : t.home.flow.over}<b><Run value={then.owe} /></b><u><i style={{ transform: `scaleX(${Math.min(1, then.owe / now.owe)})` }} /></u>
    </div>
  );
}
