"use client";

import { Check, ChevronRight, X } from "lucide-react";
import { useState, type FormEvent } from "react";

import { datesToConfirm, sumUntil, type Dated } from "./money-ahead";
import { c, cashOf, nameOf, useDay, useMoneyPage } from "./money-context";
import { addDays } from "./money-format";
import s from "./money-home.module.css";
import type { EventChange, HoldingView, MoneyView } from "./money-types";
import { typed } from "./sheet-parts";

type Answers = Record<string, "ok" | "no">;
const id = ({ holding, item }: Dated) => `${holding.id}/${item.key}`;

function AnswerRow({ answers, date, set }: { answers: Answers; date: Dated; set: (answers: Answers) => void }) {
  const { f, open, t } = useMoneyPage();
  const days = useDay();
  const { holding, item } = date;
  const [answer, key, pay] = [answers[id(date)], id(date), item.kind === "pay"];
  const words = t.today.answers;
  const choose = (value: "ok" | "no") => {
    const next = { ...answers };
    if (answer === value) delete next[key];
    else next[key] = value;
    set(next);
  };
  const said = answer === "no" ? (pay ? words.missed : words.notYet) : answer === "ok" ? (pay ? words.paid : words.gotIt) : "";
  return (
    <div className={c(`cr ${answer ?? ""}`)}>
      <span><b>{nameOf(t, holding) || t.itemName("", holding.type, item)}</b><i>{holding.name ? `${t.kind(holding.type, item)}, ` : ""}{days.date(item.on, holding)}{said ? `, ${said}` : ""}</i></span>
      <button aria-label={`${f.taka(item.amount)}, ${words.change}`} className={c("amt")} onClick={() => open({ id: holding.id, key: item.key, kind: "date" })} type="button">{pay ? "" : "+"}{f.taka(item.amount)}</button>
      <span className={c("yn")}>
        <button aria-label={pay ? words.missed : words.notYet} aria-pressed={answer === "no"} className={c("nay")} onClick={() => choose("no")} type="button"><X aria-hidden="true" size={20} /></button>
        <button aria-label={words.done} aria-pressed={answer === "ok"} className={c("yay")} onClick={() => choose("ok")} type="button"><Check aria-hidden="true" size={20} /></button>
      </span>
    </div>
  );
}

type Changed = { had: number; left: number; got: number; paid: number; rows: Array<{ bad?: boolean; from: number; name: string; to: number }> };

/** Passed dates wait here for a yes or a no. Nothing is counted before that. */
export function CheckIn() {
  const page = useMoneyPage();
  const days = useDay();
  const { cheer, f, money, t, view } = page;
  const words = t.today.answers;
  const dates = datesToConfirm(view);
  const [answers, setAnswers] = useState<Answers>({});
  const [month, setMonth] = useState<string | null>(null);
  const [changed, setChanged] = useState<Changed | null>(null);
  if (changed) return <Updated changed={changed} close={() => setChanged(null)} />;
  if (!dates.length) return null;

  const told = dates.filter((date) => answers[id(date)]).length;
  async function save(restIsYes: boolean, given = answers) {
    const now = new Date().toISOString();
    const events: EventChange[] = dates.flatMap((date): EventChange[] => {
      const answer = given[id(date)] ?? (restIsYes ? "ok" : undefined);
      if (!answer) return [];
      const { holding, item } = date;
      const same = { holding_id: holding.id, key: item.key, recorded_at: now };
      if (answer === "ok") return [{ ...same, amount: item.amount, happened_on: item.on, status: "ok" as const }];
      return [item.kind === "pay"
        ? { ...same, happened_on: item.on, status: "no" as const }
        // Money that has not come yet is asked about again in a week.
        : { ...same, happened_on: addDays(view.today, 7), status: "later" as const }];
    });
    const after = await money.change({ events });
    if (!after) return;
    navigator.vibrate?.(14);
    setAnswers({});
    setChanged(difference(view, after, events, t.today.updated));
    const done = dates.filter(({ holding, item }) => events.some((event) => event.status === "ok" && event.holding_id === holding.id && event.key === item.key));
    const first = done.find(({ holding }) => holding.type !== "loan") ?? done[0];
    if (first) cheer({ amount: done.filter(({ item }) => item.kind === first.item.kind).reduce((sum, { item }) => sum + item.amount, 0), kind: first.item.kind === "pay" ? "paid" : "got", type: first.holding.type });
  }

  if (dates.length === 1) {
    const [{ holding, item }] = dates;
    const pay = item.kind === "pay";
    const ask = t.home.ask;
    const say = (answer: "ok" | "no") => void save(false, { [id(dates[0])]: answer });
    return (
      <div className={s.card}>
        <small>{ask.one}</small>
        <p>{(pay ? ask.paid : ask.received)(t.itemName(nameOf(t, holding), holding.type, item), days.date(item.on, holding), f.taka(item.amount))}</p>
        <div>
          <button className={s.button} disabled={money.busy} onClick={() => say("ok")} type="button">{pay ? ask.yes : ask.yesGot}</button>
          <button className={s.quiet} disabled={money.busy} onClick={() => say("no")} type="button">{pay ? ask.no : ask.notYet}</button>
          <button className={s.link} onClick={() => page.open({ id: holding.id, key: item.key, kind: "date" })} type="button">{words.change}</button>
        </div>
      </div>
    );
  }

  const many = dates.length > 5;
  const months = [...new Set(dates.map(({ item }) => item.on.slice(0, 7)))];
  const row = (date: Dated) => <AnswerRow answers={answers} date={date} key={id(date)} set={setAnswers} />;
  return (
    <section className={c("chk")}>
      <h3>{words.title(f.digits(dates.length), dates.length === 1, many)}</h3>
      {many ? months.map((key) => {
        const group = dates.filter(({ item }) => item.on.startsWith(key));
        const sum = sumUntil(group, view.today);
        const [open, yes] = [month === key, group.every((date) => answers[id(date)] === "ok")];
        const name = f.monthYear(`${key}-01`);
        return (
          <div className={c(open ? "gm open" : "gm")} key={key}>
            <div className={c("gh")}>
              <button aria-expanded={open} className={c("gt")} onClick={() => setMonth(open ? null : key)} type="button">
                <b>{name}</b><i>{[sum.goes ? words.toPay(f.taka(sum.goes)) : "", sum.comes ? words.toReceive(f.taka(sum.comes)) : ""].filter(Boolean).join(", ")}</i><ChevronRight aria-hidden="true" size={17} />
              </button>
              <span className={c("yn")}>
                <button aria-label={`${name}, ${t.today.all}`} aria-pressed={yes} className={c("yay")} onClick={() => setAnswers(yes
                  ? Object.fromEntries(Object.entries(answers).filter(([key_]) => !group.some((date) => id(date) === key_)))
                  : { ...answers, ...Object.fromEntries(group.map((date) => [id(date), "ok" as const])) })} type="button"><Check aria-hidden="true" size={20} /></button>
              </span>
            </div>
            {open ? group.map(row) : null}
          </div>
        );
      }) : dates.map(row)}
      {told ? <button className={c("b w")} disabled={money.busy} onClick={() => void save(false)} type="button">{words.save(f.digits(told), told === 1)}</button> : null}
      {told < dates.length ? <button className={c(told ? "lk c" : "b w")} disabled={money.busy} onClick={() => void save(true)} type="button">{told ? words.rest : words.all}</button> : null}
      <p className={c("fine")}>{told && told < dates.length ? words.leftOut : words.hint}</p>
    </section>
  );
}

function difference(before: MoneyView, after: MoneyView, events: EventChange[], names: { dps: string; loan: string; profit: string }): Changed {
  const rows = after.holdings.flatMap((holding: HoldingView) => {
    const old = before.holdings.find((item) => item.id === holding.id)?.value ?? 0;
    if ((holding.type !== "dps" && holding.type !== "loan") || Math.round(old) === Math.round(holding.value ?? 0)) return [];
    return [{ bad: holding.type === "loan" && (holding.value ?? 0) > old, from: old, name: holding.name || names[holding.type], to: holding.value ?? 0 }];
  });
  const [profitBefore, profitAfter] = [before.journey?.profit ?? 0, after.journey?.profit ?? 0];
  if (profitAfter > profitBefore) rows.push({ bad: false, from: profitBefore, name: names.profit, to: profitAfter });
  const keys = new Set(events.map((event) => `${event.holding_id}/${event.key}`));
  const moved = after.holdings.flatMap((holding) => holding.schedule.filter((item) => keys.has(`${holding.id}/${item.key}`)).map((item) => item.cash));
  return {
    got: moved.filter((cash) => cash > 0).reduce((sum, cash) => sum + cash, 0),
    had: cashOf(before)?.value ?? 0,
    left: datesToConfirm(after).length,
    paid: -moved.filter((cash) => cash < 0).reduce((sum, cash) => sum + cash, 0),
    rows,
  };
}

/** Shows what the answers changed, then asks once whether the cash looks right. */
function Updated({ changed, close }: { changed: Changed; close: () => void }) {
  const { f, money, say, t, view } = useMoneyPage();
  const [different, setDifferent] = useState(false);
  // Something else saved since then would be taken back instead.
  const [mine] = useState(money.changes);
  const cash = cashOf(view);
  const words = t.today.cash;
  const moved = changed.got || changed.paid;
  const short = view.totals.cash_short;
  // A matured paper answered in the meantime can have brought money too.
  const got = short ? changed.got : Math.max(0, (cash?.value ?? 0) - changed.had + changed.paid);
  async function keep(amount: number, message?: string) {
    if (cash && !(await money.change({ holdings: [{ ...cash, amount, checked_at: new Date().toISOString() }] }))) return;
    close();
    if (message) say(message);
  }
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const amount = typed(new FormData(event.currentTarget).get("cash"));
    if (amount !== null) void keep(amount, words.matched);
  }
  const about = words.about(f.taka(cash?.value));
  return (
    <section className={c("chk done")}>
      <h3><Check aria-hidden="true" size={19} />{t.today.updated.title}{money.changes === mine ? <button className={c("lk un")} disabled={money.busy} onClick={() => void money.undo().then(close)} type="button">{t.undo}</button> : null}</h3>
      {changed.rows.map((row) => <p className={c("ba")} key={row.name}><span>{row.name}</span><span>{f.taka(row.from)}</span><ChevronRight aria-hidden="true" size={15} /><b className={c(row.bad ? "bad" : "")}>{f.taka(row.to)}</b></p>)}
      {changed.left ? <p className={c("fine")}>{t.today.stillLeft(f.digits(changed.left))}</p> : null}
      {cash && moved ? (
        <div className={c("cashq")}>
          <h3>{words.title}</h3>
          <div className={c("sumline")}><span>{words.had}<b>{f.taka(changed.had)}</b></span>{changed.paid ? <span>{words.paid}<b>−{f.taka(changed.paid)}</b></span> : null}{Math.round(got) ? <span>{words.got}<b>+{f.taka(got)}</b></span> : null}</div>
          <p>{short ? words.short : <>{about[0]}<b>{about[1]}</b>{about[2]}</>}</p>
          {different || short ? (
            <>
              <form className={c("typ")} onSubmit={submit}><input aria-label={words.now} autoFocus inputMode="decimal" name="cash" placeholder={words.now} /><button className={c("b")} disabled={money.busy}>{t.save}</button></form>
              <p className={c("fine")}>{words.why}</p>
            </>
          ) : (
            <div className={c("two2")}><button className={c("b")} disabled={money.busy} onClick={() => void keep(cash.value ?? 0)} type="button">{words.yes}</button><button className={c("b q")} onClick={() => setDifferent(true)} type="button">{words.different}</button></div>
          )}
        </div>
      ) : <button className={c("b q w")} onClick={close} type="button">{t.done}</button>}
    </section>
  );
}
