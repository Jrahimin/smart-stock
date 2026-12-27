"use client";

import { Pencil, Plus } from "lucide-react";
import { useState, type FormEvent, type ReactNode } from "react";

import { CoveredNumber } from "./form-parts";
import { datesToConfirm } from "./money-ahead";
import { c, isPaper, paperTitle, useDay, useMoneyPage } from "./money-context";
import s from "./money-home.module.css";
import { dayParts, daysBetween, dhakaDay } from "./money-format";
import { slotOf } from "./money-asks";
import { newId } from "./money-facts";
import { Slot } from "./money-next";
import { Bar, Dots, EndSplit, Leaf, payments, Picture, Split, Stamp, usePaperById, usePaperLine } from "./money-pieces";
import type { Holding, HoldingView, ScheduleItem } from "./money-types";
import { SheetHead, typed } from "./sheet-parts";

const canClose = (h: Holding) => h.type === "dps" || h.type === "fdr" || h.type === "sanchayapatra";

/** A paper, opened. */
export function PaperSheet({ id }: { id: string }) {
  const page = useMoneyPage();
  const { open, spend, t } = page;
  const h = usePaperById()(id);
  if (!h) return null;
  const inside = {
    cash: () => <CashInside h={h} />, dps: () => <DpsInside h={h} />, fdr: () => <FdrInside h={h} />, gold: () => <GoldInside h={h} />, loan: () => <LoanInside h={h} />,
    other: () => <PlainInside h={h} />, property: () => <PlainInside h={h} />, sanchayapatra: () => <CertificateInside h={h} />, stock: () => <PlainInside h={h} />,
  }[h.type]();
  return (
    <div className={c("ad op")}>
      <SheetHead title={paperTitle(page, h)} />
      <Slot className={c("lack big")} h={h} />
      {h.start_approx && !h.closed_on && slotOf(h, spend)?.key !== "day" ? <button className={c("lack big")} onClick={() => open({ focus: "start_on", id, kind: "edit" })} type="button"><Pencil aria-hidden="true" size={16} />{t.guessFix}</button> : null}
      {inside}
      <Details h={h} />
      <div className={c("more")}>
        <button className={c("lk")} onClick={() => open({ id, kind: "edit" })} type="button"><Pencil aria-hidden="true" size={16} />{t.paper.change}</button>
        {canClose(h) ? <button className={c("lk")} onClick={() => open({ id, kind: "early" })} type="button">{t.paper.closeEarly}</button> : null}
      </div>
    </div>
  );
}

/** Where it is kept, its number and whatever else its owner wrote down. */
function Details({ h }: { h: HoldingView }) {
  const { f, open, t } = useMoneyPage();
  const { atEnd, note, size } = t.form.labels;
  const words = t.form.facts;
  const items: Array<[string, ReactNode]> = [
    [words.holder, h.institution],
    [t.form.number[h.type] ?? "", h.account_no ? <CoveredNumber value={h.account_no} /> : ""],
    [h.type === "loan" ? words.borrowed : words.cost, h.cost ? f.taka(h.cost) : ""],
    [h.type === "other" ? words.back : words.bought, h.noted_on ? f.date(h.noted_on, true) : ""],
    [size, h.size],
    [atEnd, h.type === "fdr" && h.auto_renew !== null ? t.form.renews[h.auto_renew ? 1 : 2][1] : ""],
    [note, h.note],
  ];
  const told = items.filter(([, value]) => value);
  return (
    <>
      {told.length ? <dl className={s.told}>{told.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl> : null}
      {isPaper(h.type) && !h.closed_on && !h.institution && !h.account_no ? <button className={c("lack big apart")} onClick={() => open({ focus: "institution", id: h.id, kind: "edit" })} type="button"><Plus aria-hidden="true" size={17} />{t.form.addNumber}</button> : null}
    </>
  );
}

/** Older dates that were added without checking: one tap confirms them all. */
function Unchecked({ h }: { h: HoldingView }) {
  const { f, money, say, t, view } = useMoneyPage();
  const items = h.schedule.filter((item) => item.status === "unchecked");
  if (!items.length) return null;
  const dps = h.type === "dps";
  const confirm = async () => {
    const now = new Date().toISOString();
    if (await money.change({ events: items.map((item) => ({ amount: item.amount, happened_on: item.on < view.today ? item.on : view.today, holding_id: h.id, key: item.key, recorded_at: now, status: "ok" })) })) say(t.paper.allStamped, true);
  };
  return <div className={c("askb")}><p>{(dps ? t.paper.uncheckedPaid : t.paper.uncheckedTaken)(f.digits(items.length))}</p><button className={c("b")} disabled={money.busy} onClick={() => void confirm()} type="button">{dps ? t.paper.allPaid : t.paper.allTaken}</button></div>;
}

const Facts = ({ items }: { items: Array<[string, ReactNode]> }) => <div className={c("facts")}>{items.map(([label, value]) => <div key={label}><span>{label}</span><b>{value}</b></div>)}</div>;
const Expected = ({ h }: { h: HoldingView }) => (h.expected_profit ? <EndSplit own={h.expected_own ?? 0} profit={h.expected_profit} tax={h.type === "sanchayapatra" ? undefined : h.tax_rate} /> : null);

function DpsInside({ h }: { h: HoldingView }) {
  const { f, open, t } = useMoneyPage();
  const days = useDay();
  const items = payments(h);
  const next = items.find((item) => item.status === "ahead");
  // The year with the latest stamps, not an empty one ahead.
  const focus = items.find((item) => item.status === "due" || item.status === "unchecked") ?? items.findLast((item) => item.status !== "ahead") ?? next;
  const [chosen, setChosen] = useState<number | null>(null);
  if (!items.length || !focus) return <PlainInside h={h} />;
  const year = chosen ?? dayParts(focus.on)[0];
  const years = [...new Set(items.map((item) => dayParts(item.on)[0]))];
  const words = t.paper.stamp;
  const cell = (item: ScheduleItem): ReactNode => {
    if (item.status === "ok") return <Stamp before={item.assumed} index={items.indexOf(item)} sub={item.assumed ? words.before : words.paid} text={f.taka(item.amount).replace("৳", "")} />;
    if (item.status === "no") return <span className={c("nope")}>{words.no}</span>;
    if (item.status !== "ahead") return <span className={c("wait")}>{words.ask}</span>;
    return item === next ? <span className={c("soon1")}>{days.when(item.on, h)}</span> : null;
  };
  return (
    <>
      <div className={c(chosen ? "bookw" : "bookw opening")}>
        <div aria-hidden="true" className={c("cover")}><b>DPS</b></div>
        <div className={c("page")}>
          <div className={c("ytabs")}>{years.map((item) => <button aria-pressed={item === year} key={item} onClick={() => setChosen(item)} type="button">{f.digits(item)}</button>)}</div>
          <div className={c("cells")}>{items.filter((item) => dayParts(item.on)[0] === year).map((item) => <button aria-label={`${f.date(item.on, true)}, ${item.assumed ? t.paper.key.before : t.status[item.status]}`} className={c(`cell ${item.status} ${item === next ? "nxt" : ""}`)} key={item.key} onClick={() => open({ back: { id: h.id, kind: "paper" }, id: h.id, key: item.key, kind: "date" })} type="button"><i>{f.shortMonth(dayParts(item.on)[1])}</i>{cell(item)}</button>)}</div>
          <div className={c("key")}><span><i className={c("on")} />{t.paper.key.ok}</span>{items.some((item) => item.assumed) ? <span><i className={c("be")} />{t.paper.key.before}</span> : null}<span><i className={c("du")} />{t.paper.key.due}</span><span><i className={c("no")} />{t.paper.key.no}</span><span><i className={c("up")} />{t.paper.key.ahead}</span></div>
        </div>
      </div>
      <Unchecked h={h} />
      <Facts items={[[t.paper.ownIn, f.taka(h.value)], ...(h.ends_on ? [[t.paper.lastDay, days.date(h.ends_on, h, true)] as [string, string]] : [])]} />
      <Expected h={h} />
    </>
  );
}

function FdrInside({ h }: { h: HoldingView }) {
  const { f, t, view } = useMoneyPage();
  const { about, date } = useDay();
  if (!h.ends_on || !h.start_on) return <PlainInside h={h} />;
  const days = daysBetween(view.today, h.ends_on);
  const rows = t.adding.rows;
  const lines: Array<[string, string]> = [
    [rows.amount, f.taka(h.amount)], [rows.opened, date(h.start_on, h, true)], [rows.term, t.months(h.months ?? 0, f.digits)], [rows.rate, h.rate ? `${f.number(h.rate)}%` : "—"],
    ...(h.payout ? [[t.journey.profit, t.today.card.payout(f.taka(h.payout), h.gap_months)] as [string, string]] : []),
  ];
  return (
    <>
      <div className={c("bigr")}>
        <div className={c("rh")}><b>FDR</b><Leaf on={h.ends_on} /></div>
        {lines.map(([label, value]) => <p key={label}><span>{label}</span><b>{value}</b></p>)}
        <Bar grow part={daysBetween(h.start_on, view.today) / daysBetween(h.start_on, h.ends_on)} />
        <p className={c("dl")}>{days > 0 ? about(t.today.card.daysLeft(f.digits(days)), h) : t.paper.finished}</p>
      </div>
      <Expected h={h} />
      {days > 0 ? <p className={c("tip")}>{t.paper.earlyLess}</p> : null}
    </>
  );
}

function CertificateInside({ h }: { h: HoldingView }) {
  const { f, open, t } = useMoneyPage();
  const days = useDay();
  const items = payments(h);
  const next = items.find((item) => item.status === "ahead");
  const words = t.paper.stamp;
  const taken = items.filter((item) => item.status === "ok").reduce((sum, item) => sum + item.amount, 0);
  return (
    <>
      <div className={c("cert")}>
        <div className={c("ci")}>
          <b>{t.types.sanchayapatra}</b><i>{t.certificates[h.certificate_type!]}{h.rate ? `, ${f.number(h.rate)}%` : ""}</i><strong>{f.taka(h.amount)}</strong>
          {items.length ? <div className={c("coup")}>{items.map((item) => {
            const [year, month] = dayParts(item.on);
            const text = { ahead: h.payout ? f.taka(item.amount) : "", due: words.askGot, no: words.noGot, ok: item.assumed ? words.before : words.taken, unchecked: words.askGot }[item.status];
            return <button aria-label={`${f.date(item.on, true)}, ${text}`} className={c(`${item.status} ${item.assumed ? "before" : ""} ${item === next ? "nxt" : ""}`)} key={item.key} onClick={() => open({ back: { id: h.id, kind: "paper" }, id: h.id, key: item.key, kind: "date" })} type="button"><i>{f.shortMonth(month)} {f.digits(String(year).slice(2))}</i><b>{text}</b></button>;
          })}</div> : null}
        </div>
      </div>
      <Unchecked h={h} />
      <Facts items={[...(items.length ? [[t.paper.profitTaken, f.taka(taken)] as [string, string]] : []), ...(h.ends_on ? [[t.paper.moneyBack, days.date(h.ends_on, h, true)] as [string, string]] : [])]} />
      <Expected h={h} />
    </>
  );
}

function LoanInside({ h }: { h: HoldingView }) {
  const { f, money, say, t, view } = useMoneyPage();
  const items = h.ends_on ? payments(h) : [];
  const [paid, left] = [items.filter((item) => item.status === "ok").length, items.filter((item) => item.status === "ahead").length];
  const owed = h.value ?? 0;
  const interest = (owed * (h.rate ?? 0)) / 1200;
  async function extra(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const amount = Math.min(owed, typed(new FormData(form).get("extra")) ?? 0);
    if (!amount) return;
    const saved = await money.change({ events: [{ amount, happened_on: view.today, holding_id: h.id, key: `extra:${newId().slice(0, 8)}`, recorded_at: new Date().toISOString(), status: "ok" }] });
    if (!saved) return say(t.errors.save);
    form.reset();
    say(t.paper.extraDone, true);
  }
  return (
    <>
      <div className={c("slips")}>
        <b>{f.taka(owed)}</b><i>{t.paper.stillOwe}</i>
        {items.length ? <><Dots className="slipm" items={items} /><p>{paid ? t.paper.tornOff(f.digits(paid), f.digits(left)) : t.today.card.emisLeft(f.digits(left))}</p></> : null}
      </div>
      {owed && h.amount && h.ends_on && interest ? (
        <div className={c("split2")}><p>{t.paper.nextEmi(f.taka(h.amount))}</p><Split part={1 - interest / h.amount} /><div><span>{t.paper.cutsLoan} <b>{f.taka(h.amount - interest)}</b></span><span>{t.paper.interest} <b>{f.taka(interest)}</b></span></div></div>
      ) : null}
      {owed ? <form className={c("typ")} onSubmit={(event) => void extra(event)}><input aria-label={t.paper.extraAsk} inputMode="decimal" name="extra" placeholder={t.paper.extraAsk} /><button className={c("b q")} disabled={money.busy}>{t.add}</button></form> : null}
    </>
  );
}

function CashInside({ h }: { h: HoldingView }) {
  const { f, money, open, say, t, view } = useMoneyPage();
  const waiting = datesToConfirm(view).length;
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const amount = typed(new FormData(event.currentTarget).get("cash"));
    if (amount === null) return;
    if (!(await money.change({ holdings: [{ ...h, amount, checked_at: new Date().toISOString() }] }))) return say(t.errors.save);
    open(null);
    say(t.saved, true);
  }
  return (
    <>
      <p className={c("say")}>{t.paper.cashAsk}</p>
      {waiting ? <p className={c("fine wn")}>{t.paper.cashWait(f.digits(waiting))}</p> : null}
      <form className={c("typ")} onSubmit={(event) => void save(event)}><input aria-label={t.types.cash} defaultValue={Math.round(h.value ?? 0)} inputMode="decimal" name="cash" /><button className={c("b")} disabled={money.busy}>{t.save}</button></form>
      <p className={c("fine")}>{t.paper.cashNote}</p>
    </>
  );
}

function GoldInside({ h }: { h: HoldingView }) {
  const { f, t, view } = useMoneyPage();
  const line = usePaperLine();
  const price = view.gold.find((item) => item.purity === h.gold_purity);
  return (
    <>
      <div className={c("velvet")}><Picture art="gold" /><b>{h.value === null ? "—" : f.taka(h.value)}</b><i>{line(h)}</i></div>
      <p className={c("tip")}>{price ? t.paper.goldPrice(f.takaOpen(price.per_bhori), price.at ? f.date(dhakaDay(price.at)) : "") : t.today.card.missing.price}</p>
    </>
  );
}

function PlainInside({ h }: { h: HoldingView }) {
  const page = useMoneyPage();
  const line = usePaperLine();
  return <div className={c(`bp ${isPaper(h.type) ? h.type : ""}`)}><h3>{paperTitle(page, h)}</h3><strong className={c("rvn")}>{page.f.taka(h.type === "dps" ? h.amount : h.value)}</strong><p>{line(h)}</p></div>;
}
