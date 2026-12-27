"use client";

import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { useState, type FormEvent } from "react";

import { c, cashOf, paperTitle, useDay, useMoneyPage } from "./money-context";
import { daysBetween } from "./money-format";
import { newHolding, newId } from "./money-facts";
import { FinishedPaper, PaperCard, Picture, Split, usePaperById, type Art } from "./money-pieces";
import type { HoldingView, MoneyChange, ScheduleItem } from "./money-types";
import { AmountField, Field, SheetHead, typed } from "./sheet-parts";

const monthsBetween = (from: string, to: string) => Math.max(1, Math.round(daysBetween(from, to) / 30.44));

/** Money that came to hand goes into the cash. Without a cash paper, one is started with it. */
function toHand(cash: HoldingView | undefined, amount: number, today: string): MoneyChange["holdings"] {
  return cash || !amount ? [] : [newHolding("cash", today, { amount, checked_at: new Date().toISOString() })];
}

/** The last day of a paper. Banks renew many FDRs by themselves, so an FDR is asked about that first. */
export function MatureSheet({ id }: { id: string }) {
  const page = useMoneyPage();
  const { f, open, t } = page;
  const h = usePaperById()(id);
  const days = useDay();
  const [how, setHow] = useState<"renewed" | "taken" | null>(null);
  const item = h?.schedule.find((date) => date.kind === "mature");
  if (!h) return null;
  if (h.closed_on) return <Finished h={h} />;
  if (!item) return null;
  if (how === "renewed") return <Renewed h={h} item={item} />;
  if (how === "taken" || !h.renewal_on) return <Taken h={h} item={item} />;
  const words = t.mature;
  return (
    <div className={c("ad")}>
      <SheetHead title={paperTitle(page, h)} />
      <Hero h={h} item={item} />
      <h2>{words.what(days.date(item.on, h, true))}</h2>
      <div className={c("ch col")}>
        <button onClick={() => setHow("renewed")} type="button">{words.byBank}</button>
        <button onClick={() => setHow("taken")} type="button">{words.byMe}</button>
        <button onClick={() => open(null)} type="button">{words.notYet}</button>
      </div>
      <Compare />
    </div>
  );
}

function Hero({ h, item }: { h: HoldingView; item: ScheduleItem }) {
  const { f, t, view } = useMoneyPage();
  return <div className={c("mhero")}><Picture art={h.type as Art} /><p>{t.mature.ago(t.agoShort(daysBetween(h.start_on!, view.today), f.digits), f.taka(item.own))}</p></div>;
}

/** Put back in the same place. A new paper gets a new number, so only its owner can give that. */
const sameBank = ({ institution, note }: HoldingView) => ({ institution, note });

/** The bank carried on by itself: the new term began on its own day, not today. */
function Renewed({ h, item }: { h: HoldingView; item: ScheduleItem }) {
  const page = useMoneyPage();
  const { f, money, say, t, view } = page;
  const days = useDay();
  const words = t.mature;
  // After one term the amount is known. After several, only the owner can say what is there.
  const once = h.renewal_on === item.on;
  const [all, own] = [Math.round(item.amount), Math.round(item.own)];
  const [kept, setKept] = useState(once ? String(all) : "");
  const [rate, setRate] = useState(String(h.annual_rate ?? ""));
  const keep = typed(kept) ?? 0;
  async function stamp() {
    const now = new Date().toISOString();
    const day = h.renewal_on!;
    const renewed = newHolding("fdr", view.today, { ...sameBank(h), auto_renew: h.auto_renew, amount: keep, annual_rate: typed(rate) || null, months: h.months, name: h.name, payout_months: h.payout_months, renewed_from_id: h.id, start_approx: h.start_approx, start_on: day, tax_rate: h.tax_rate });
    const came = once ? Math.max(all, keep) : keep;
    navigator.vibrate?.(25);
    const saved = await money.change({
      events: [
        { amount: came, happened_on: day, holding_id: h.id, key: "mature", recorded_at: now, status: "ok" },
        { amount: keep, happened_on: day, holding_id: renewed.id, key: "open", recorded_at: now, status: "ok" },
      ],
      holdings: [renewed, ...toHand(cashOf(view), came - keep, view.today)!],
    });
    if (!saved) say(t.errors.save);
  }
  return (
    <div className={c("ad")}>
      <SheetHead title={paperTitle(page, h)} />
      <h2>{t.adding.ask.nowHolds}</h2>
      <p className={c("say")}>{words.newTerm(days.date(h.renewal_on!, h, true), t.months(h.months!, f.digits))}</p>
      <div className={c("ch")}>
        {once && all > own ? <button aria-pressed={keep === all} onClick={() => setKept(String(all))} type="button">{words.withProfit(f.taka(all))}</button> : null}
        <button aria-pressed={keep === own} onClick={() => setKept(String(own))} type="button">{words.onlyOwn(f.taka(own))}</button>
      </div>
      <div className={c("two")}><AmountField label={t.amount} onChange={(event) => setKept(event.target.value)} value={kept} /><AmountField label={words.newRate} onChange={(event) => setRate(event.target.value)} value={rate} /></div>
      {once && keep < all ? <p className={c("fine")}>{words.outside(f.taka(all - keep))}</p> : null}
      <button className={c("b w")} disabled={money.busy || !keep} onClick={() => void stamp()} type="button">{t.save}</button>
    </div>
  );
}

/** The money came: how much, when, and how much went back in. */
function Taken({ h, item }: { h: HoldingView; item: ScheduleItem }) {
  const page = useMoneyPage();
  const { f, money, open, say, t, view } = page;
  const id = h.id;
  const [came, setCame] = useState(String(Math.round(item.amount)));
  const [day, setDay] = useState(view.today);
  const [kept, setKept] = useState(String(Math.round(item.own)));
  const [rate, setRate] = useState(String(h.annual_rate ?? ""));
  const [months, setMonths] = useState(String((h.type === "fdr" && h.months) || 12));

  const words = t.mature;
  const total = typed(came) ?? 0;
  const own = Math.min(total, Math.round(item.own));
  const keep = Math.min(total, typed(kept) ?? 0);
  const certificate = h.type === "sanchayapatra";
  const step = total > 20_000 ? 1000 : 100;
  function changeTotal(value: string) {
    // "Only my own money" stays exactly that when the bank's figure is corrected.
    if (keep === own) setKept(String(Math.min(typed(value) ?? 0, Math.round(item.own))));
    setCame(value);
  }
  async function stamp() {
    const now = new Date().toISOString();
    const renewed = keep ? newHolding(certificate ? "sanchayapatra" : "fdr", view.today, {
      ...sameBank(h), amount: keep, name: h.name, renewed_from_id: id, start_on: day, tax_rate: h.tax_rate,
      ...(certificate ? { certificate_type: h.certificate_type } : { annual_rate: typed(rate) || null, months: Math.min(480, Math.max(1, Math.round(typed(months) ?? 12))), payout_months: h.payout_months }),
    }) : null;
    const cash = cashOf(view);
    navigator.vibrate?.(25);
    const saved = await money.change({
      events: [
        { amount: total, happened_on: day, holding_id: id, key: "mature", recorded_at: now, status: "ok" },
        ...(renewed ? [{ amount: keep, happened_on: day, holding_id: renewed.id, key: "open", recorded_at: now, status: "ok" as const }] : []),
      ],
      holdings: [...(renewed ? [renewed] : []), ...toHand(cash, total - keep, view.today)!],
    });
    if (!saved) say(t.errors.save);
  }
  return (
    <div className={c("ad")}>
      <SheetHead title={paperTitle(page, h)} />
      <Hero h={h} item={item} />
      <div className={c("two")}>
        <AmountField label={words.howMuch} onChange={(event) => changeTotal(event.target.value)} value={came} />
        <Field label={t.when} max={view.today} min={item.on} onChange={(event) => { if (event.target.value) setDay(event.target.value); }} type="date" value={day} />
      </div>
      <h3>{words.keepAsk}</h3>
      <div className={c("seg2")} role="group">
        <button aria-pressed={!keep} onClick={() => setKept("0")} type="button">{words.none}</button>
        <button aria-pressed={keep > 0 && keep === own && keep < total} onClick={() => setKept(String(own))} type="button">{words.ownOnly}</button>
        <button aria-pressed={keep > 0 && keep === total} onClick={() => setKept(String(total))} type="button">{words.all}</button>
      </div>
      <div className={c("keepr")}>
        <input aria-label={words.keepValue} max="1000" onChange={(event) => { const part = Number(event.target.value); setKept(String(part >= 995 ? total : Math.round((total * part) / 1000 / step) * step)); }} type="range" value={total ? (keep / total) * 1000 : 0} />
        <input aria-label={words.keepValue} inputMode="decimal" onChange={(event) => setKept(event.target.value)} value={kept} />
      </div>
      <div className={c("split2")}><Split gold part={total ? keep / total : 0} /><div><span>{certificate ? words.into.sanchayapatra : words.into.fdr} <b>{f.taka(keep)}</b></span><span className={c("gd")}>{words.toHand} <b>{f.taka(total - keep)}</b></span></div></div>
      <p className={c("fine")}>{total >= item.own ? words.profitIn(f.taka(total - item.own)) : words.less(f.taka(item.own - total))}</p>
      {keep && !certificate ? <div className={c("two")}><AmountField label={words.newRate} onChange={(event) => setRate(event.target.value)} value={rate} /><AmountField label={words.newMonths} onChange={(event) => setMonths(event.target.value)} value={months} /></div> : null}
      <button className={c("b w")} disabled={money.busy || typed(came) === null} onClick={() => void stamp()} type="button">{words.complete}</button>
      <button className={c("lk c")} onClick={() => open(null)} type="button">{words.notYet}</button>
    </div>
  );
}

/** The site's own calculators, for someone still deciding. They compare; they do not advise. */
export function Compare() {
  const { t } = useMoneyPage();
  const words = t.mature.compare;
  return <p className={c("cmp")}>{words.ask}<Link href="/wealth/tools/fdr">{words.fdr}<ArrowRight aria-hidden="true" size={15} /></Link><Link href="/wealth/tools/sanchayapatra">{words.sanchayapatra}<ArrowRight aria-hidden="true" size={15} /></Link></p>;
}

export function EarlySheet({ id }: { id: string }) {
  const { money, say, t, view } = useMoneyPage();
  const h = usePaperById()(id);
  if (!h) return null;
  if (h.closed_on) return <Finished h={h} />;
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const amount = typed(form.get("amount"));
    const on = String(form.get("on") || view.today);
    if (amount === null) return;
    const saved = await money.change({
      events: [{ amount, happened_on: on, holding_id: id, key: "closed", recorded_at: new Date().toISOString(), status: "ok" }],
      holdings: toHand(cashOf(view), amount, view.today),
    });
    if (!saved) say(t.errors.save);
  }
  return (
    <div className={c("ad")}>
      <SheetHead title={t.paper.closeEarly} />
      <p className={c("say")}>{t.paper.earlyAsk} {t.paper.earlyLess}</p>
      <form onSubmit={(event) => void save(event)}>
        <div className={c("two")}><AmountField defaultValue={Math.round(h.value ?? 0)} label={t.mature.howMuch} name="amount" required /><Field defaultValue={view.today} label={t.when} max={view.today} min={h.start_on ?? undefined} name="on" type="date" /></div>
        <button className={c("b w")} disabled={money.busy}>{t.save}</button>
      </form>
    </div>
  );
}

/** The old paper gets its seal, the new one slides in, and the money left asks where it went. */
function Finished({ h }: { h: HoldingView }) {
  const { f, money, open, say, t, view } = useMoneyPage();
  const [using, setUsing] = useState<"loan" | "spent" | null>(null);
  const [used, setUsed] = useState<Array<{ amount: number; name: string }>>([]);
  const words = t.mature;
  const renewed = view.holdings.find((holding) => holding.renewed_from_id === h.id);
  const closing = view.events.find((event) => event.holding_id === h.id && (event.key === "mature" || event.key === "closed"));
  const cash = cashOf(view);
  const loan = view.holdings.find((holding) => holding.type === "loan" && (holding.value ?? 0) > 0);
  const left = Math.max(0, Math.round((closing?.amount ?? 0) - (renewed?.amount ?? 0) - used.reduce((sum, use) => sum + use.amount, 0)));
  const profit = h.profit ?? 0;
  async function use(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const amount = Math.min(left, typed(new FormData(event.currentTarget).get("used")) ?? 0);
    if (!amount || !using) return;
    const now = new Date().toISOString();
    const saved = await money.change(using === "loan"
      ? { events: [{ amount, happened_on: view.today, holding_id: loan!.id, key: `extra:${newId().slice(0, 8)}`, recorded_at: now, status: "ok" }] }
      : { holdings: cash ? [{ ...cash, amount: Math.max(0, (cash.value ?? 0) - amount), checked_at: now }] : [] });
    if (!saved) return say(t.errors.save);
    setUsed([...used, { amount, name: using === "loan" ? words.use.loanDone : words.use.spentDone }]);
    setUsing(null);
  }
  return (
    <div className={c("ad rv")}>
      <SheetHead />
      <div className={c("handover")}><FinishedPaper h={h} />{renewed ? <div className={c("slide")}><PaperCard h={renewed} still /></div> : null}</div>
      <h2 className={c("cen")}>{profit > 0 && h.start_on ? words.earned(t.months(monthsBetween(h.start_on, h.closed_on!), f.digits), f.taka(profit)) : words.finished}</h2>
      <p className={c("cen")}>{words.stays}</p>
      {left > 0 ? (
        <div className={c("alloc")}>
          <h3>{words.use.ask(f.taka(left))}</h3>
          {used.map((item, index) => <p className={c("ba")} key={index}><span>{item.name}</span><b>−{f.taka(item.amount)}</b></p>)}
          {using ? (
            <form className={c("typ")} onSubmit={(event) => void use(event)}><input aria-label={t.amount} autoFocus defaultValue={Math.round(using === "loan" ? Math.min(left, loan?.value ?? left) : left)} inputMode="decimal" name="used" /><button className={c("b")} disabled={money.busy}>{using === "loan" ? words.use.loanSave : words.use.spentSave}</button></form>
          ) : (
            <div className={c("ch")}>
              {loan ? <button onClick={() => setUsing("loan")} type="button">{words.use.loan}</button> : null}
              <button onClick={() => open({ from: left, kind: "add", type: "sanchayapatra" })} type="button">{words.use.sanchayapatra}</button>
              <button onClick={() => open({ from: left, kind: "add", type: "fdr" })} type="button">{words.use.fdr}</button>
              <button onClick={() => setUsing("spent")} type="button">{words.use.spent}</button>
            </div>
          )}
        </div>
      ) : null}
      <button className={c("b w")} onClick={() => open(null)} type="button">{left > 0 ? words.use.rest : t.done}</button>
    </div>
  );
}
