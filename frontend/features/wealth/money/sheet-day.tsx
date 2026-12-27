"use client";

import { ChevronRight, X } from "lucide-react";
import type { FormEvent } from "react";

import { datesAhead, datesToConfirm, sumUntil, undated, valueOn, type Dated } from "./money-ahead";
import { c, nameOf, useMoneyPage } from "./money-context";
import { addDays, daysBetween } from "./money-format";
import { Bar, DateRow, Leaf, More, Picture, type Art } from "./money-pieces";
import { SheetHead } from "./sheet-parts";

/** One day ahead: what should have come and gone by then. */
export function DaySheet({ on }: { on: string }) {
  const { f, money, t, view } = useMoneyPage();
  const dates = datesAhead(view);
  const unanswered = datesToConfirm(view).length;
  const unknown = undated(view).amount;
  const own = view.places.find((place) => place.on === on);
  function nameDay(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const name = String(new FormData(event.currentTarget).get("name") ?? "").trim();
    if (name) void money.change({ places: [...view.places, { name, on }] });
  }
  return (
    <div className={c("ad")}>
      <SheetHead title={own?.name ?? f.date(on, true)} />
      <Scene dates={dates} day={on} />
      <Changes dates={dates} day={on} />
      {own ? <button className={c("lk")} disabled={money.busy} onClick={() => void money.change({ places: view.places.filter((place) => place !== own) })} type="button"><X aria-hidden="true" size={16} />{t.ahead.removeDay}</button>
        : view.places.length < 12 ? <form className={c("typ")} onSubmit={nameDay}><input aria-label={t.ahead.keepDay} maxLength={24} name="name" placeholder={t.ahead.keepDay} /><button className={c("b q")} disabled={money.busy}>{t.save}</button></form> : null}
      <DatesUntil dates={dates} day={on} />
      <details className={c("how")}><More>{t.ahead.how}</More><p>{t.ahead.assumptions}</p></details>
      {unknown ? <p className={c("fine")}>{t.ahead.undated(f.taka(unknown))}</p> : null}
      {unanswered ? <p className={c("fine")}>{t.ahead.unanswered(f.digits(unanswered))}</p> : null}
    </div>
  );
}

function Scene({ dates, day }: { dates: Dated[]; day: string }) {
  const { f, t, view } = useMoneyPage();
  const sum = sumUntil(dates, day);
  const special = dates.find(({ item }) => item.on === day && (item.kind === "mature" || item.last));
  const [line, amount] = special?.item.last ? [t.ahead.loanOver, special.holding.amount ?? 0]
    : special ? [t.ahead.from(nameOf(t, special.holding) || t.types[special.holding.type]), special.item.amount]
    : sum.comes ? [t.ahead.byThen, sum.comes] : sum.goes ? [t.ahead.payByThen, sum.goes] : [t.ahead.none, 0];
  return (
    <div className={c(special ? "scene has" : "scene")}>
      <Leaf big on={day} />
      <div><p>{t.inDays(daysBetween(view.today, day), f.digits)}</p><h3>{line}</h3>{amount ? <strong>{f.taka(amount)}</strong> : null}</div>
      {special ? <Picture art={special.holding.type as Art} /> : null}
    </div>
  );
}

function Changes({ dates, day }: { dates: Dated[]; day: string }) {
  const { f, t, view } = useMoneyPage();
  const sum = sumUntil(dates, day);
  const row = (id: string, type: string, name: string, from: number, to: number, part: number) => (
    <div className={c(`cg ${type}`)} key={id}><span>{name}</span><span className={c("v")}>{f.taka(from)}<ChevronRight aria-hidden="true" size={15} /><b>{to ? f.taka(to) : t.ahead.endsWord}</b></span><Bar part={part} /></div>
  );
  return (
    <div className={c("chg")}>
      <div className={c("trio")}>
        <div className={c("a")}><span>{t.ahead.comes}</span><b className={c(sum.comes ? "" : "zero")}>{f.taka(sum.comes)}</b>{sum.own ? <i>{t.ahead.yourOwn(f.taka(sum.own))}</i> : null}{sum.profit ? <i><em>{t.ahead.profit(f.taka(sum.profit))}</em></i> : null}</div>
        <div><span>{t.ahead.youPay}</span><b>{f.taka(sum.goes)}</b>{sum.dps ? <i>DPS {f.taka(sum.dps)}</i> : null}{sum.emi ? <i>EMI {f.taka(sum.emi)}</i> : null}</div>
      </div>
      {view.holdings.filter((holding) => (holding.type === "dps" || holding.type === "loan") && holding.schedule.some((item) => item.after !== null)).map((holding) => {
        const [from, to] = [holding.value ?? 0, valueOn(holding, day)];
        return holding.type === "dps"
          ? row(holding.id, "dps", nameOf(t, holding) || t.ahead.dpsOwn, from, to, holding.expected_own ? to / holding.expected_own : 0.5)
          : row(holding.id, "loan", t.ahead.loanLeft(nameOf(t, holding)), from, to, to / (holding.balance || 1));
      })}
    </div>
  );
}

/** The next weeks and the big days stand alone; the regular dates of a year fold into one line. */
function DatesUntil({ dates, day }: { dates: Dated[]; day: string }) {
  const { f, t, view } = useMoneyPage();
  const found = sumUntil(dates, day).dates;
  if (!found.length) return null;
  const soon = addDays(view.today, 45);
  const alone = ({ item }: Dated) => item.on <= soon || item.kind === "mature" || item.last;
  const years = [...new Set(found.filter((date) => !alone(date)).map(({ item }) => item.on.slice(0, 4)))];
  const row = ({ holding, item }: Dated) => <DateRow back={{ kind: "day", on: day }} h={holding} item={item} key={`${holding.id}${item.key}`} />;
  const lines = [
    ...found.filter(alone).map((date) => ({ node: row(date), on: date.item.on })),
    ...years.map((year) => {
      const group = found.filter((date) => !alone(date) && date.item.on.startsWith(year));
      const counts = { emi: 0, pay: 0, receive: 0 };
      for (const { holding, item } of group) counts[item.kind === "receive" ? "receive" : holding.type === "loan" ? "emi" : "pay"] += 1;
      const what = (["pay", "receive", "emi"] as const).filter((key) => counts[key]).map((key) => t.ahead.counts[key](f.digits(counts[key]), counts[key] === 1)).join(", ");
      return {
        node: <li className={c("bun")} key={year}><details><More>{t.ahead.bundle(f.digits(year), what)}</More><ol>{group.map(row)}</ol></details></li>,
        on: `${group.at(-1)!.item.on}~`,
      };
    }),
  ].sort((a, b) => a.on.localeCompare(b.on));
  return <><h3 className={c("rh3")}>{t.ahead.road(f.date(day, true), f.digits(found.length), found.length === 1)}</h3><ol className={c("road")}>{lines.map((line) => line.node)}</ol></>;
}
