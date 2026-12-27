"use client";

import { useState, type FormEvent } from "react";

import { c, cashOf, nameOf, type Sheet, useDay, useMoneyPage } from "./money-context";
import { addDays, dhakaDay } from "./money-format";
import { EndSplit, Leaf, usePaperById } from "./money-pieces";
import { AmountField, Field, SheetHead, typed } from "./sheet-parts";

/** One date of one paper: say what happened, or change what was said. */
export function DateSheet({ back, id, itemKey }: { back?: Sheet; id: string; itemKey: string }) {
  const { f, money, open, say, t, view } = useMoneyPage();
  const h = usePaperById()(id);
  const days = useDay();
  const item = h?.schedule.find((date) => date.key === itemKey);
  const [day, setDay] = useState(() => (item?.status === "ok" ? item.happened_on! : item && item.status !== "no" && item.on <= view.today && !item.ask_again_on ? item.on : view.today));
  if (!h || !item) return null;
  const words = t.event;
  const [pay, ahead] = [item.kind === "pay", item.status === "ahead"];
  // A date only assumed can still be confirmed.
  const told = item.status === "ok" && !item.assumed;
  const cash = cashOf(view);
  const checked = cash?.checked_at ? dhakaDay(cash.checked_at) : null;
  const state = item.assumed ? t.paper.key.before : item.status === "ok" ? `${pay ? t.status.ok : words.received}, ${f.date(item.happened_on!, true)}`
    : item.status === "no" ? (pay ? t.status.no : words.receivedNo)
    : ahead ? `${t.status.ahead}, ${h.start_approx ? t.guessed : days.when(item.on, h)}` : t.status[item.status];
  // Dates from before the paper was added here were part of the cash already.
  const effect = !cash || item.on < h.added_on ? null : checked && day < checked ? words.cashSame(f.date(checked)) : pay ? words.cashDown(f.taka(item.amount)) : words.cashUp(f.taka(item.amount));

  async function tell(status: "ok" | "no" | "later" | undefined, message: string, amount = 0, on = item!.on) {
    if (!(await money.change({ events: [{ amount, happened_on: on, holding_id: id, key: itemKey, recorded_at: new Date().toISOString(), status }] }))) return say(t.errors.save);
    open(back ?? null);
    say(message, true);
  }
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    navigator.vibrate?.(14);
    void tell("ok", words.stamped, typed(new FormData(event.currentTarget).get("amount")) ?? item!.amount, day);
  }
  const no = () => void (pay ? tell("no", words.markedMissed) : tell("later", words.askAgain, 0, addDays(view.today, 7)));
  const action = ahead ? words.paidAlready : told ? words.saveChange : item.status === "no" || item.ask_again_on ? (pay ? words.paidLater : words.gotLater) : pay ? words.paidIt : words.gotIt;
  return (
    <div className={c("ad")}>
      <SheetHead title={t.itemName(nameOf(t, h), h.type, item)} />
      <div className={c("one")}><Leaf big on={item.on} /><b>{f.taka(item.amount)}</b><span className={c(`stt ${item.status}`)}>{state}</span></div>
      {item.kind === "mature" ? <>{h.rate ? <EndSplit own={item.own} profit={item.amount - item.own} tax={h.type === "sanchayapatra" ? undefined : h.tax_rate} /> : null}<p className={c("fine")}>{words.bankDiffers}</p></> : null}
      {item.kind !== "mature" && (!ahead || pay) ? (
        <form onSubmit={submit}>
          <div className={c("two")}>
            <AmountField defaultValue={Math.round(item.amount * 100) / 100} label={t.amount} name="amount" required />
            <Field label={t.when} max={view.today} onChange={(event) => { if (event.target.value) setDay(event.target.value < view.today ? event.target.value : view.today); }} type="date" value={day} />
          </div>
          {effect && item.status !== "ok" ? <p className={c("fine")}>{effect}</p> : null}
          <button className={c(ahead ? "b q w" : "b w")} disabled={money.busy}>{action}</button>
        </form>
      ) : null}
      {item.kind !== "mature" && (item.status === "due" || item.status === "unchecked") ? <button className={c("b q w")} disabled={money.busy} onClick={no} type="button">{pay ? words.missed : words.notYet}</button> : null}
      {item.kind !== "mature" && item.status === "ok" ? <button className={c("lk c r")} disabled={money.busy} onClick={() => item.on > view.today ? void tell(undefined, t.saved) : no()} type="button">{pay ? words.notPaid : words.notReceived}</button> : null}
    </div>
  );
}
