"use client";

import { useQuery } from "@tanstack/react-query";
import { ChevronRight, Ellipsis, Eye, EyeOff, X } from "lucide-react";
import { memo, useCallback, useEffect, useState, type FormEvent } from "react";

import { useCountUp } from "@/features/wealth/components/savings/savings-page";

import { addDays, dayParts, daysBetween } from "./money-format";
import { datesAhead, daysToVisit, maturedNow, needBeforeMoney, sumUntil, undated } from "./money-ahead";
import { previewMoney } from "./money-api";
import { CheckIn } from "./money-checkin";
import { c, cashOf, isPaper, nameOf, useDay, useMoneyPage } from "./money-context";
import { newHolding } from "./money-facts";
import s from "./money-home.module.css";
import { Tiles } from "./money-kinds";
import { Line } from "./money-line";
import { Marks } from "./money-details";
import { isSealed, revealsOf } from "./money-asks";
import { Begin, Follow, Know, Slot } from "./money-next";
import { FinishedPaper, Rich, usePaperLine } from "./money-pieces";
import { Stage, Title } from "./money-stage";
import { changeSince, SEEN, valuesOf, type Seen, type SeenDay } from "./money-since";
import { wayBy } from "./money-flow";
import { aheadStops, paidOf, type Stop } from "./money-stops";
import type { Holding, HoldingType, MoneyFacts, MoneyView } from "./money-types";
import { typed } from "./sheet-parts";
import { useCalendarFile } from "./use-calendar-file";
import { useWalk } from "./use-walk";

/** An invented person, worked out by the same backend as everyone else. */
function exampleFacts(today: string): MoneyFacts {
  const [year, month] = dayParts(today);
  const day = (back: number, on: number) => new Date(Date.UTC(year, month - 1 - back, on)).toISOString().slice(0, 10);
  const thing = (type: HoldingType, facts: Partial<Holding>) => newHolding(type, today, { checked_at: `${today}T00:00:00Z`, ...facts });
  return {
    events: [], places: [],
    holdings: [
      thing("cash", { amount: 85_000 }), thing("dps", { amount: 5000, annual_rate: 9, months: 60, start_on: day(23, 1) }),
      thing("fdr", { amount: 300_000, annual_rate: 9, months: 12, start_on: day(9, 20) }), thing("gold", { gold_ana: 16 }), thing("stock", { amount: 95_000 }),
    ],
  };
}

/** The first visit: the purpose, an example and one question, all on one screen. */
export function FirstVisit() {
  const { f, land, money, say, t, view } = useMoneyPage();
  const words = t.home.first;
  const [text, setText] = useState("");
  const { data: example } = useQuery({ queryFn: () => previewMoney(exampleFacts(view.today)), queryKey: ["my-money-example", view.today], staleTime: Infinity });
  const amount = typed(text) ?? 0;
  const shown = amount ? view : example ?? view;
  const walk = useWalk(shown, String(Boolean(amount)));
  async function start(value: number) {
    if (!value) return document.getElementById("my-first-amount")?.focus();
    const cash = newHolding("cash", view.today, { amount: value, checked_at: new Date().toISOString() });
    if (await money.change({ holdings: [cash] })) land(cash, value);
    else say(t.errors.save);
  }
  return (
    <>
      <section className={s.hero}>
        <div className={s.left}>
          <h1 className={s.title}>{words.title[0]} <em>{words.title[1]}</em></h1>
          <p className={s.lead}><Rich text={words.lead} /></p>
          <form onSubmit={(event: FormEvent) => { event.preventDefault(); void start(amount); }}>
            <label className={s.ask} htmlFor="my-first-amount">{words.ask}<small>{words.guess}</small></label>
            <div className={s.row}><span className={s.amount}>৳<input autoComplete="off" id="my-first-amount" inputMode="decimal" onChange={(event) => setText(event.target.value)} placeholder={t.adding.typeAmount} value={text} /></span><button className={s.button} disabled={money.busy}>{words.start}</button></div>
            <div className={s.chips}>{[10_000, 50_000, 100_000, 300_000].map((value) => <button disabled={money.busy} key={value} onClick={() => void start(value)} type="button">{words.quick(value, f.digits(value >= 100_000 ? value / 100_000 : value / 1000))}</button>)}</div>
          </form>
          <p className={s.fine}>{money.isGuest ? words.kept : words.keptAccount} <button className={s.link} onClick={toTiles} type="button">{words.other}</button></p>
        </div>
        {example || amount
          ? <Stage walk={walk} example={amount ? "typing" : "theirs"} things={amount ? [{ type: "cash", value: amount }] : undefined} view={shown} />
          : <div aria-busy="true" className={`${s.stage} ${s.empty}`} />}
      </section>
      <Line example view={shown} walk={walk} />
      <section className={s.low} id="my-money-kinds"><h2>{t.home.where.title}</h2><Tiles look="first" /></section>
    </>
  );
}

const toTiles = () => document.getElementById("my-money-kinds")?.scrollIntoView({ behavior: "smooth", block: "center" });

/** The page of someone who has something here. */
export function Home() {
  const { follow, open, play, t, view } = useMoneyPage();
  const walk = useWalk(view, String(play?.n ?? 0));
  const pick = useCallback(() => open({ kind: "pick" }), [open]);
  // With one thing there is nothing to compare or add up yet, so the rest of the page waits.
  const first = view.holdings.length < 2 && !view.finished.length;
  return (
    <>
      <section className={`${s.hero} ${s.mine} ${first ? s.alone : ""}`}>
        <Today first={first} go={walk.goRef} />
        <Stage onAdd={pick} play={play} view={view} walk={walk} />
      </section>
      {first && follow ? <section className={s.low}><h2>{t.home.where.more}</h2><Tiles look="few" /></section> : null}
      {walk.days.length || walk.done.length ? <Line view={view} walk={walk} /> : null}
      {first ? null : <><Trio go={walk.goRef} /><Rest /></>}
    </>
  );
}

type Go = { current: (stop: Stop) => void };
// The day on the strip changes many times a second while it is pulled. These parts are about today, so they stay as they are.
const Today = memo(function Today({ first, go }: { first: boolean; go: Go }) {
  return <div className={s.left}><Total /><Talk first={first} go={go} /></div>;
});

const Keep = () => {
  const { money, open, t } = useMoneyPage();
  return money.isGuest ? <p className={s.fine}>{t.today.keep[0]}<button className={s.link} onClick={() => open({ kind: "login" })} type="button">{t.today.keep[1]}</button></p> : null;
};

const Rest = memo(function Rest() {
  const { t } = useMoneyPage();
  return (
    <section className={`${s.low} ${s.two}`}>
      <Book />
      <div className={s.side}>
        <div><h2>{t.home.where.more}</h2><p className={s.dim}>{t.home.where.moreLead}</p><Tiles look="few" /></div>
        <OtherDays /><Years /><PhoneDates /><Keep />
      </div>
    </section>
  );
});

/** What was here on the last earlier day this page was open, kept on this device only. */
function useEarlier(view: MoneyView, owner: string) {
  const [earlier, setEarlier] = useState<SeenDay | null>(null);
  useEffect(() => {
    try {
      const saved = JSON.parse(window.localStorage.getItem(SEEN) ?? "null") as Seen | null;
      const mine = saved?.owner === owner && saved.values ? saved : null;
      const before = mine && mine.on < view.today ? { on: mine.on, values: mine.values } : mine?.earlier ?? null;
      window.localStorage.setItem(SEEN, JSON.stringify({ earlier: before, on: view.today, owner, values: valuesOf(view) } satisfies Seen));
      setEarlier(before);
    } catch {
      // A browser that keeps nothing simply shows no comparison.
    }
  }, [owner, view]);
  return earlier;
}

function Total() {
  const { f, hidden, money, open, setHidden, t, view } = useMoneyPage();
  const words = t.home;
  const { have, owe, waiting } = view.totals;
  const shown = useCountUp(have);
  const earlier = useEarlier(view, money.owner);
  const change = earlier ? Math.round(changeSince(earlier, view)) : 0;
  const onlyLoan = !have && owe > 0;
  // A DPS whose instalments are not known yet adds nothing to the total, so its monthly amount stands there.
  const monthly = have || owe ? 0 : view.holdings.reduce((sum, h) => sum + (h.type === "dps" && !h.start_on ? h.amount ?? 0 : 0), 0);
  const net = have - owe;
  return (
    <header>
      <div className={s.totalHead}>
        <h1 className={s.sum}>{onlyLoan ? words.loanOnly : monthly ? words.intoDps : words.have}<em className={onlyLoan ? s.owed : ""}>{f.taka(onlyLoan ? owe : monthly || shown)}</em></h1>
        <button aria-label={t.page.hide} aria-pressed={hidden} className={c("ib")} onClick={() => setHidden(!hidden)} type="button">{hidden ? <EyeOff aria-hidden="true" size={19} /> : <Eye aria-hidden="true" size={19} />}</button>
        <button aria-label={t.menu} className={c("ib")} onClick={() => open({ kind: "menu" })} type="button"><Ellipsis aria-hidden="true" size={19} /></button>
      </div>
      {owe && !onlyLoan ? <p className={s.net}><Rich text={words.net(f.taka(owe), `${net < 0 ? "−" : ""}${f.taka(Math.abs(net))}`)} /></p> : null}
      {earlier && change && !hidden ? <p className={s.net}><Rich text={words.since(f.date(earlier.on), f.taka(Math.abs(change)), change > 0)} /></p> : null}
      {waiting ? <p className={s.net}>{t.today.waiting(f.taka(waiting))}</p> : null}
    </header>
  );
}

/** One thing at a time: the thing just added, a day that has come, where else money is, or something worth knowing. */
function Talk({ first, go }: { first: boolean; go: Go }) {
  const { f, follow, money, open, t, view } = useMoneyPage();
  const days = useDay();
  const words = t.home;
  const matured = maturedNow(view);
  const added = follow ? view.holdings.find((holding) => holding.id === follow.id) : undefined;
  // The check-in keeps its place behind the questions, so half an answer there is not lost.
  return (
    <>
      {follow && added ? <Follow asked={follow.asked} h={added} last={follow.last} /> : null}
      <div hidden={Boolean(added)}>
        {matured.map(({ holding, item }) => (
          <div className={s.card} key={holding.id}>
            <small>{item.on === view.today && !holding.start_approx ? words.ask.early : holding.start_approx ? days.date(item.on, holding, true) : t.today.mature.ago(f.date(item.on, true), t.agoShort(daysBetween(item.on, view.today), f.digits))}</small>
            <p>{t.today.mature.title(nameOf(t, holding), holding.type)}{f.stop} {holding.rate ? words.ask.got(f.taka(item.amount)) : ""}</p>
            <div><button className={s.button} onClick={() => open({ id: holding.id, kind: "mature" })} type="button">{t.today.mature.ask}</button></div>
          </div>
        ))}
        <CheckIn />
        {first ? <><Begin /><Keep /></> : matured.length ? null : <Know go={go} key={money.changes} />}
        {money.failed ? <p className={s.fine}>{t.errors.load}</p> : null}
      </div>
    </>
  );
}

/** What moves in the next 30 days, what comes next, and how far the owner has come. */
const Trio = memo(function Trio({ go }: { go: Go }) {
  const { f, open, t, view } = useMoneyPage();
  const words = t.today.next;
  const days = useDay();
  const dates = datesAhead(view);
  const month = sumUntil(dates, addDays(view.today, 30));
  const next = aheadStops(view)[0];
  const far = view.holdings.map((holding) => ({ holding, way: wayBy(holding, view.today) })).find(({ holding, way }) => way && holding.ends_on! > view.today);
  const cash = cashOf(view);
  // Without a date nobody can say what falls before the next money.
  const unknown = undated(view);
  const need = cash && !unknown.amount ? needBeforeMoney(month.dates) : null;
  const sentence = need ? words.need(days.date(need.on, month.dates.find(({ item }) => item.on === need.on && item.kind !== "pay")?.holding), f.taka(need.amount)) : null;
  if (!dates.length && !far && !unknown.amount) return null;
  const percent = Math.round((far?.way ?? 0) * 100);
  return (
    <section className={s.trio}>
      {month.dates.length || unknown.amount ? (
        <div>
          <small>{words.title}</small>
          <p className={s.io}><span>{words.inn} <b className={month.comes ? s.up : ""}>{f.taka(month.comes)}</b></span><span>{words.out} <b>{f.taka(month.goes + unknown.amount)}</b></span></p>
          {unknown.amount ? <p>{words.undated(month.goes ? f.taka(unknown.amount) : null)} <button className={s.link} onClick={() => open({ ask: unknown.papers[0].type === "dps" ? "start" : "day", id: unknown.papers[0].id, kind: "ask" })} type="button">{words.addDate}</button></p> : null}
          {need && sentence && cash ? <p>{sentence[0]}{sentence[1]}{sentence[2]}{(cash.value ?? 0) >= need.amount ? words.covers : words.have(f.taka(cash.value))}</p> : month.own ? <p>{words.own(f.taka(month.own))}</p> : null}
        </div>
      ) : null}
      {next ? <button onClick={() => go.current(next)} type="button"><small>{t.home.trio.next}</small><b><Title stop={next} /></b><p>{days.date(next.on, next.holding, true)}{next.holding?.start_approx ? "" : `, ${t.inDays(daysBetween(view.today, next.on), f.digits)}`}</p></button> : null}
      {far ? (
        <button onClick={() => open({ id: far.holding.id, kind: "paper" })} type="button">
          <small>{t.home.trio.far}</small><b>{t.home.trio.way(nameOf(t, far.holding) || t.types[far.holding.type], f.digits(percent))}</b>
          <span className={s.bar}><i style={{ width: `${percent}%` }} /></span>
          <p>{far.holding.type === "dps" ? t.home.trio.instalments(f.digits(far.holding.months!), f.digits(paidOf(far.holding).length)) : days.about(t.today.card.daysLeft(f.digits(daysBetween(view.today, far.holding.ends_on!))), far.holding)}</p>
        </button>
      ) : null}
    </section>
  );
});

/** The exact figures: what is there, what is owed and what is only expected, never mixed. */
function Book() {
  const { f, open, spend, t, view } = useMoneyPage();
  const line = usePaperLine();
  const days = useDay();
  const words = t.home.book;
  const { have, owe } = view.totals;
  const mine = view.holdings.filter((holding) => holding.type !== "loan");
  const loans = view.holdings.filter((holding) => holding.type === "loan");
  const can = view.holdings.filter((holding) => revealsOf(holding, spend).length);
  const done = can.filter((holding) => isSealed(holding, spend)).length;
  const coming = view.holdings.filter((holding) => holding.expected_profit && holding.ends_on && holding.ends_on > view.today);
  const row = (holding: MoneyView["holdings"][number]) => {
    const unchecked = holding.schedule.some((item) => item.status === "unchecked");
    const matured = holding.schedule.some((item) => item.kind === "mature" && item.status === "due");
    const name = nameOf(t, holding) || t.types[holding.type];
    const known = holding.type !== "dps" || holding.start_on;
    return (
      <div className={s.entry} key={holding.id}>
        <button onClick={() => open({ id: holding.id, kind: matured ? "mature" : "paper" })} type="button">
          <span>{name}<Marks h={holding} /></span>
          <b className={known ? "" : s.per}>{unchecked && !holding.value ? t.today.card.toCheck : !known ? t.today.card.monthly(f.taka(holding.amount)) : holding.value === null ? "—" : `${holding.type === "loan" ? "−" : ""}${f.taka(holding.value)}`}</b>
        </button>
        <div><p>{known ? `${holding.type === "dps" && holding.value ? `${t.home.flow.paidIn}, ` : ""}${line(holding)}` : ""}</p><Slot className={s.slot} h={holding} /></div>
      </div>
    );
  };
  return (
    <div className={s.book}>
      <h2>{words.title}</h2>
      {can.length ? <p className={s.bookSeals}>{done === can.length ? t.asks.seal.all : t.asks.seal.some(f.digits(done), f.digits(can.length))}</p> : null}
      {mine.length ? <><h3>{words.have}</h3>{mine.map(row)}<p className={s.bookSum}>{words.total}<b>{f.taka(have)}</b></p></> : null}
      {loans.length ? <><h3>{words.owe}</h3><div className={s.bookOwe}>{loans.map(row)}</div>{have ? <p className={s.bookSum}>{words.left}<b>{have < owe ? "−" : ""}{f.taka(Math.abs(have - owe))}</b></p> : null}</> : null}
      {coming.length ? <><h3>{words.expected}</h3>{coming.map((holding) => <button className={s.bookYet} key={holding.id} onClick={() => open({ kind: "day", on: holding.ends_on! })} type="button"><span>{nameOf(t, holding) || t.types[holding.type]}<small>{days.date(holding.ends_on!, holding, true)}</small></span><b>+{f.taka(holding.expected_profit)}</b></button>)}</> : null}
    </div>
  );
}

/** Any day can be looked at, not only those on the line. */
function OtherDays() {
  const { f, open, t, view } = useMoneyPage();
  if (!datesAhead(view).length) return null;
  function look(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const on = String(new FormData(event.currentTarget).get("on") ?? "");
    if (on > view.today) open({ kind: "day", on });
  }
  return (
    <details className={s.more}>
      <summary>{t.ahead.title}<ChevronRight aria-hidden="true" size={16} /></summary>
      <div className={s.chips}>{daysToVisit(view).map((day) => <button key={day.kind} onClick={() => open({ kind: "day", on: day.on })} type="button">{day.kind === "eid" ? t.ahead.eid : t.ahead.yearEnd(f.digits(day.on.slice(0, 4)))}</button>)}</div>
      <form className={c("typ")} onSubmit={look}><input aria-label={t.ahead.date} min={addDays(view.today, 1)} name="on" required type="date" /><button className={c("b q")}>{t.ahead.look}</button></form>
    </details>
  );
}

function Years() {
  const { f, open, t, view } = useMoneyPage();
  const years = view.journey?.years ?? [];
  const finished = view.finished.filter((holding) => isPaper(holding.type));
  return (
    <>
      {years.length ? <section><h3>{t.journey.years}</h3><div className={c("shelf")}>{years.map((book, index) => <button className={c(index ? "yb" : "yb new")} key={book.year} onClick={() => open({ kind: "year", year: book.year })} type="button"><i>My Money</i><b>{f.digits(book.year)}</b><u>{book.stamps ? t.journey.stamps(f.digits(book.stamps)) : t.journey.before(f.digits(book.saved_count_before + book.payout_count_before))}</u></button>)}</div></section> : null}
      {finished.length ? <section><h3>{t.journey.finished}</h3>{finished.map((holding) => <FinishedPaper h={holding} key={holding.id} />)}</section> : null}
    </>
  );
}

/** The phone's own calendar can remind without an email or a login. */
function PhoneDates() {
  const { t, view } = useMoneyPage();
  const { save, taken } = useCalendarFile();
  const [closed, setClosed] = useState(false);
  if (closed || taken || view.emails || !datesAhead(view).length) return null;
  const words = t.today.phone;
  return <section className={s.phone}><span><b>{words.title}</b><i>{words.text}</i></span><button className={s.quiet} onClick={save} type="button">{words.save}</button><button aria-label={t.close} className={c("ib")} onClick={() => setClosed(true)} type="button"><X aria-hidden="true" size={17} /></button></section>;
}
