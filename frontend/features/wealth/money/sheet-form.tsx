"use client";

import { ChevronDown, Plus } from "lucide-react";
import { useState, type FormEvent, type ReactNode } from "react";

import { Chips, DayBox, lastFour, NumberBox, NumberOfPaper, PickBox, TextBox } from "./form-parts";
import { Thing } from "./money-art";
import { CERTIFICATES, FIRST_CHIPS, PURITIES } from "./money-asks";
import { c, cashOf, isPaper, useDay, useMoneyPage } from "./money-context";
import { factsOfHolding, newHolding, newId } from "./money-facts";
import { dayParts, firstInstalment } from "./money-format";
import s from "./money-home.module.css";
import { payments, usePaperById } from "./money-pieces";
import type { EventChange, Holding, HoldingType, HoldingView, ScheduleItem } from "./money-types";
import { CloseButton } from "./sheet-parts";
import { usePreview } from "./use-preview";

/** The kinds whose usual amounts stand ready as chips. */
const QUICK: HoldingType[] = ["dps", "fdr", "sanchayapatra"];
const BANKS = [
  "Agrani Bank", "Al-Arafah Islami Bank", "Bank Asia", "BRAC Bank", "City Bank", "Dhaka Bank", "Dutch-Bangla Bank", "Eastern Bank", "IDLC Finance", "IFIC Bank", "Islami Bank Bangladesh", "Janata Bank",
  "Mercantile Bank", "Mutual Trust Bank", "NCC Bank", "One Bank", "Post Office", "Prime Bank", "Pubali Bank", "Rupali Bank", "Shahjalal Islami Bank", "Sonali Bank", "Southeast Bank", "Standard Chartered", "Trust Bank", "UCB",
];
const PRICED: HoldingType[] = ["cash", "other", "property", "stock"];
const isPast = (item: ScheduleItem, today: string) => item.kind !== "mature" && item.on < today;

export function EditForm({ focus, id }: { focus?: string; id: string }) {
  const h = usePaperById()(id);
  // Changed on another device: start again from the latest figures instead of writing over them.
  return h ? <PaperForm focus={focus} h={h} key={h.version} type={h.type} /> : null;
}

/** The one form for every kind of thing, for adding and for changing: what is needed, what the paper says, how to recognise it, and the rest folded away. */
export function PaperForm({ focus, from, given = {}, h, type }: { focus?: string; /** Matured money it is bought with. */ from?: number; given?: Partial<Holding>; /** The paper being changed. */ h?: HoldingView; type: HoldingType }) {
  const { f, land, money, open, say, t, view } = useMoneyPage();
  const days = useDay();
  const { ask } = t.adding;
  const words = t.form;
  const labels = words.labels;
  // Cash and a loan move with every answer, so the figure to correct is today's, not the one first typed.
  const nowFigure = h && (type === "cash" || type === "loan") ? Math.round(h.value ?? 0) : null;
  const [draft, setDraft] = useState<Holding>(() => {
    if (!h) return newHolding(type, view.today, given);
    return { ...factsOfHolding(h), ...(type === "cash" ? { amount: nowFigure } : type === "loan" ? { balance: nowFigure } : {}) };
  });
  const set = (patch: Partial<Holding>) => setDraft((before) => ({ ...before, ...patch }));
  const [count, setCount] = useState<number | null>(null);
  const [holds, setHolds] = useState<number | null>(null);
  const [paid, setPaid] = useState<"all" | "some" | "unsure">("all");
  const [missed, setMissed] = useState<string[]>([]);
  const [fromNow, setFromNow] = useState(false);
  const [more, setMore] = useState(Boolean(h && (h.note || h.size || (h.name && !["other", "property"].includes(type)))));

  const said = h ? view.events.filter((event) => event.holding_id === h.id) : [];
  const answered = said.some((event) => event.status === "ok");
  const own = type === "dps" ? (draft.amount ?? 0) * (draft.months ?? 0) : draft.amount ?? 0;
  const asksTotal = type === "dps" || (type === "fdr" && !draft.payout_months);
  const low = asksTotal && Boolean(draft.promised_total) && own > 0 && draft.promised_total! <= own;
  const facts: Holding = {
    ...draft,
    ...(low || !asksTotal ? { promised_total: null } : {}),
    // The loan's story starts from its first figure; today's is kept as a correction below.
    ...(type === "loan" && h && (answered || draft.balance === nowFigure) ? { balance: h.balance } : {}),
  };
  const ready = type === "gold" ? Boolean(facts.gold_ana)
    : type === "loan" ? (h ? draft.balance !== null : Boolean(draft.balance))
    : type === "cash" ? (h ? draft.amount !== null : Boolean(draft.amount))
    : type === "sanchayapatra" ? Boolean(facts.amount && facts.certificate_type)
    : Boolean(facts.amount || facts.from_portfolio);

  const implied = h ? payments(h).filter((item) => item.status === "ok" && !said.some((event) => event.key === item.key)) : [];
  const newAmount = Boolean(h && type === "dps" && implied.length && draft.amount !== h.amount);
  const answerOf = (key: string, happened_on: string, amount: number, status: "ok" | "no" = "ok") => ({ amount, happened_on, holding_id: draft.id, key, recorded_at: new Date().toISOString(), status });
  // Instalments already paid keep the old amount.
  const kept = newAmount && fromNow ? implied.map((item) => answerOf(item.key, item.on, item.amount)) : [];

  const answers = [...said, ...kept];
  const seen = usePreview(ready && (isPaper(type) || type === "gold") ? facts : null, answers);
  // An FDR whose first term is over either ended or renewed itself.
  const renewal = !h && type === "fdr" && ready && facts.start_on && facts.months ? seen?.renewal_on : null;
  const running: Holding | null = renewal && draft.auto_renew ? { ...facts, amount: holds ?? facts.amount, promised_total: null, start_on: renewal } : null;
  const now = usePreview(running, answers);
  const shown = ready ? (running ? now : seen) : undefined;
  const past = h ? [] : (seen?.schedule ?? []).filter((item) => isPast(item, view.today));
  const asksPaid = ready && past.length > 0 && (type === "sanchayapatra" || (type === "dps" && count === null));

  async function save(event: FormEvent) {
    event.preventDefault();
    if (!ready || low) return;
    const stamp = new Date().toISOString();
    const holding: Holding = { ...(running ?? facts), name: facts.name.trim() };
    const events: EventChange[] = [...kept];
    const answer = (...told: Parameters<typeof answerOf>) => events.push(answerOf(...told));
    if (PRICED.includes(type) && (!h || draft.amount !== (nowFigure ?? h.amount))) holding.checked_at = stamp;
    else if (h && type === "cash") holding.amount = h.amount;
    if (!h) {
      holding.past_unchecked = asksPaid && paid === "unsure";
      if (asksPaid && paid === "some") past.filter((item) => missed.includes(item.key)).forEach((item) => answer(item.key, item.on, 0, "no"));
      // Bought with money that just came to hand, so that money leaves the cash.
      if (from && cashOf(view) && holding.amount) answer("open", view.today, Math.min(holding.amount, from));
      const after = await money.change({ events, holdings: [holding] });
      return after ? land(holding, after.totals.have - view.totals.have) : say(t.errors.save);
    }
    // Opened to give the right date: then the one shown is right, changed or not.
    if (focus === "start_on" && draft.start_on === h.start_on) holding.start_approx = false;
    // After the first payment, a new figure is the lender's correction, not a new start.
    if (type === "loan" && answered && draft.balance !== nowFigure) answer(`adjust:${newId().slice(0, 8)}`, view.today, draft.balance ?? 0);
    if (!(await money.change({ events, holdings: [holding] }))) return say(t.errors.save);
    open({ id: h.id, kind: "paper" });
    say(t.saved, true);
  }

  /** Where the cursor starts: the box asked for, or the amount of something new. */
  const at = focus ?? (h ? undefined : "amount");
  /* The boxes. Each kind below only picks its own and their order. */
  const amountOf = (label: string, wide = true) => <NumberBox focus={at === "amount"} label={label} onChange={(amount) => set({ amount })} placeholder={t.adding.typeAmount} taka value={draft.amount} wide={wide} />;
  const quick = h || !QUICK.includes(type) ? null : from ? [from, ...FIRST_CHIPS[type].filter((value) => value < from)].slice(0, 4) : FIRST_CHIPS[type];
  const chips = quick ? <Chips label={t.adding.typeAmount} onPick={(amount) => set({ amount })} options={quick.map((value) => [value, value % 1000 ? f.takaOpen(value) : t.home.first.quick(value, f.number(value >= 100_000 ? value / 100_000 : value / 1000))] as const)} value={draft.amount} /> : null;
  // A saved date may have passed, so while editing the list of years begins with it.
  const soon = h ? `${Number([h.start_on ?? view.today, h.noted_on ?? view.today, view.today].sort()[0].slice(0, 4)) - 1}-01-01` : view.today;
  const start = (label: string, coming = false) => (
    <DayBox focus={focus === "start_on"} label={label} max={coming ? undefined : view.today} min={coming ? soon : undefined} onChange={(start_on) => { setCount(null); set({ start_approx: false, start_on }); }} tag={draft.start_approx && draft.start_on ? words.about : undefined} value={draft.start_on} />
  );
  const noted = (label: string, coming = false) => <DayBox label={label} max={coming ? undefined : view.today} min={coming ? soon : undefined} onChange={(noted_on) => set({ noted_on })} value={draft.noted_on} />;
  const rate = (tag?: string, placeholder: string = words.such.rate) => <NumberBox after={<b>%</b>} focus={focus === "annual_rate"} label={labels.rate} max={60} onChange={(value) => set({ annual_rate: value || null })} placeholder={placeholder} tag={tag} value={draft.annual_rate} />;
  const unknownPaid = !h || !h.start_on || h.start_approx;
  const term = <TermBox focus={focus === "months"} months={draft.months} onChange={(months) => set({ months })} years={type === "dps"} />;
  const workedOut = !draft.promised_total && shown?.expected_total ? f.number(Math.round(shown.expected_total)) : null;
  const total = asksTotal ? <NumberBox label={labels.total} onChange={(value) => set({ promised_total: value || null })} placeholder={workedOut ?? t.adding.typeAmount} tag={workedOut ? words.beforeTax : undefined} taka value={draft.promised_total} wide={type === "dps" && unknownPaid} /> : null;
  const totalNote = asksTotal && draft.promised_total && !low ? <p className={`${s.fine} ${s.boxWide}`}>{t.adding.totalNote}</p> : null;
  const cost = (label: string, wide = false) => <NumberBox label={label} onChange={(value) => set({ cost: value || null })} placeholder={t.adding.typeAmount} taka value={draft.cost} wide={wide} />;
  const [placeLabel, placeHint] = words.place[type] ?? ["", ""];
  const place = <TextBox banks={isPaper(type)} focus={focus === "institution"} label={placeLabel} max={60} onChange={(institution) => set({ institution })} placeholder={placeHint} value={draft.institution} />;
  const number = <NumberOfPaper label={words.number[type] ?? ""} onChange={(account_no) => set({ account_no })} value={draft.account_no} />;
  const identity = <>{place}{number}</>;
  const name = (label: string, placeholder: string, wide = false) => <TextBox label={label} onChange={(value) => set({ name: value })} placeholder={placeholder} value={draft.name} wide={wide} />;
  const note = <TextBox label={labels.note} max={200} onChange={(value) => set({ note: value })} placeholder={words.such.note} value={draft.note} wide />;
  const tax = <PickBox label={labels.tax} onChange={(tax_rate) => set({ tax_rate })} options={t.edit.taxes} value={draft.tax_rate} />;
  const paidSoFar = seen && draft.start_on ? payments(seen).filter((item) => item.on < view.today).length : null;
  const [bhori, ana] = [Math.floor((draft.gold_ana ?? 0) / 16), Math.round(((draft.gold_ana ?? 0) % 16) * 100) / 100];
  const weigh = (nextBhori: number, nextAna: number) => set({ gold_ana: Math.round((Math.floor(nextBhori) * 16 + (nextBhori % 1) * 16 + nextAna) * 100) / 100 || null });
  const picked = t.adding.others.includes(draft.name);
  const loanDates = !answered || !h?.start_on;

  type Parts = { key?: ReactNode; main: ReactNode; more?: { fields: ReactNode; names: string[] }; note?: string; title?: string; who?: ReactNode };
  const parts: Record<HoldingType, () => Parts> = {
    cash: () => ({ main: <>{amountOf(ask.amount.cash)}<p className={`${s.fine} ${s.boxWide}`}>{t.home.add.twice}</p></> }),
    dps: () => ({
      key: <>{start(labels.first)}{unknownPaid ? <NumberBox label={labels.paid} max={480} onChange={(value) => { const paidCount = value ? Math.max(1, Math.round(value)) : null; setCount(paidCount); set({ start_approx: Boolean(paidCount), start_on: paidCount ? firstInstalment(view.today, paidCount, 1) : null }); }} placeholder={paidSoFar ? f.digits(paidSoFar) : words.such.count} tag={paidSoFar && count === null ? words.workedOut : undefined} value={count} /> : null}{term}{rate()}{total}{totalNote}</>,
      main: <>{amountOf(ask.amount.dps)}{chips}</>, more: { fields: <>{tax}{name(labels.ownName, words.such.dps)}{note}</>, names: [labels.tax, labels.ownName, labels.note] },
      note: unknownPaid ? words.either : undefined, title: words.paper, who: identity,
    }),
    fdr: () => ({
      key: <>{start(labels.opened)}{term}{rate()}{total}{totalNote}</>, main: <>{amountOf(ask.amount.fdr)}{chips}</>,
      more: {
        fields: <><PickBox label={labels.payout} onChange={(payout_months) => set({ payout_months })} options={t.edit.payouts} value={draft.payout_months} /><PickBox label={labels.atEnd} onChange={(value) => set({ auto_renew: value === "" ? null : value === "yes" })} options={words.renews} value={draft.auto_renew === null ? "" : draft.auto_renew ? "yes" : "no"} />{tax}{name(labels.ownName, words.such.fdr)}{note}</>,
        names: [labels.payout, labels.atEnd, labels.tax, labels.ownName, labels.note],
      },
      title: words.paper, who: identity,
    }),
    gold: () => ({
      key: <>{cost(labels.paidFor)}{noted(labels.boughtWhen)}</>,
      main: <><NumberBox focus={at === "amount"} label={labels.bhori} max={10_000} onChange={(value) => weigh(value ?? 0, ana)} placeholder="0" value={bhori || null} /><NumberBox label={labels.ana} max={15.99} onChange={(value) => weigh(bhori, value ?? 0)} placeholder="0" value={ana || null} /><Chips label={t.adding.rows.purity} onPick={(gold_purity) => set({ gold_purity })} options={PURITIES.map((key) => [key, key.toUpperCase()] as const)} value={draft.gold_purity} /><p className={`${s.fine} ${s.boxWide}`}>{t.adding.goldNote}</p></>,
      more: { fields: <>{name(labels.thing, words.such.gold, true)}{note}</>, names: [labels.thing, labels.note] }, title: words.ifKnown,
    }),
    loan: () => ({
      key: <><NumberBox label={labels.emi} onChange={(value) => set({ amount: value || null })} placeholder={t.adding.typeAmount} taka value={draft.amount} />{loanDates ? <><NumberBox focus={focus === "months"} label={labels.emisLeft} max={480} onChange={(value) => set({ months: value ? Math.max(1, Math.round(value)) : null })} placeholder={words.such.count} value={draft.months} />{start(labels.nextEmi, true)}</> : null}{loanDates || h?.rate === null ? rate(!draft.annual_rate && shown?.rate ? words.workedOut : undefined, !draft.annual_rate && shown?.rate ? f.number(shown.rate) : undefined) : null}</>,
      main: <NumberBox focus={at === "amount"} label={ask.amount.loan} onChange={(balance) => set({ balance })} placeholder={t.adding.typeAmount} taka value={draft.balance} wide />,
      more: { fields: <>{name(labels.loanFor, words.such.loan)}{cost(labels.borrowed)}{note}</>, names: [labels.loanFor, labels.borrowed, labels.note] },
      title: words.paper, who: identity,
    }),
    other: () => ({
      key: <>{place}{noted(labels.back, true)}</>,
      main: <><Chips label={ask.name} onPick={(value) => set({ name: value })} options={t.adding.others.map((value) => [value, value] as const)} value={draft.name} /><TextBox label={ask.name} onChange={(value) => set({ name: value })} placeholder={t.adding.typeName} value={picked ? "" : draft.name} wide />{amountOf(ask.amount.other)}</>,
      more: { fields: note, names: [labels.note] }, title: words.ifKnown,
    }),
    property: () => ({
      key: <>{cost(labels.paidFor)}{noted(labels.boughtWhen)}</>, main: <>{name(labels.which, words.such.property, true)}{amountOf(ask.amount.property)}</>,
      more: { fields: <><TextBox label={labels.size} onChange={(size) => set({ size })} placeholder={words.such.size} value={draft.size} />{number}{note}</>, names: [labels.size, words.number.property!, labels.note] }, title: words.ifKnown,
    }),
    sanchayapatra: () => {
      const official = !draft.annual_rate && shown?.rate ? f.number(shown.rate) : null;
      const unknown = Boolean(ready && facts.start_on && seen && !seen.rate);
      return {
        key: <>{start(labels.bought)}{rate(official ? words.official : undefined, official ?? (unknown ? words.such.rate : words.such.official))}{unknown ? <p className={`${s.fine} ${s.boxWide}`}>{t.adding.rateNote}</p> : null}</>,
        main: <><Chips label={ask.certificate} onPick={(certificate_type) => set({ certificate_type })} options={CERTIFICATES.map((key) => [key, t.certificates[key]] as const)} value={draft.certificate_type} />{draft.certificate_type ? <p className={`${s.fine} ${s.boxWide}`}>{t.adding.certificateHints[draft.certificate_type]}</p> : null}{amountOf(ask.amount.sanchayapatra)}{chips}</>,
        more: { fields: <>{name(labels.owner, words.such.owner, true)}{note}</>, names: [labels.owner, labels.note] },
        title: words.paper, who: identity,
      };
    },
    stock: () => ({
      key: draft.from_portfolio ? null : cost(labels.costAll, true),
      main: <>{money.isGuest ? null : <><p className={`${s.ask} ${s.boxWide}`}>{ask.portfolio}</p><Chips label={ask.portfolio} onPick={(value) => set(value === "yes" ? { amount: null, from_portfolio: true } : { from_portfolio: false })} options={[["yes", t.adding.linkYes], ["no", t.adding.linkNo]] as const} value={draft.from_portfolio ? "yes" : "no"} /><p className={`${s.fine} ${s.boxWide}`}>{t.adding.linkNote}</p></>}{draft.from_portfolio ? null : amountOf(ask.amount.stock)}</>,
      more: { fields: <>{name(labels.ownName, words.such.stock, true)}{note}</>, names: [labels.ownName, labels.note] }, title: words.ifKnown,
      who: identity,
    }),
  };
  const part = parts[type]();

  // One thing at a time: what is wrong, what is needed, or what would show the most next.
  const hint = low ? t.adding.totalLow(f.takaOpen(own))
    : !ready ? words.hint.needed(type)
    : shown?.missing && shown.missing !== "price" ? (shown.missing === "rate" && type !== "sanchayapatra" ? words.hint.rate : words.hint[shown.missing])
    : type === "loan" && !draft.amount ? words.hint.emi
    : part.who && !draft.account_no ? words.hint.number : "";

  const lines: Array<[string, string]> = [];
  const row = (label: string, value: string | null | undefined) => lines.push([label, value ?? ""]);
  const dayOf = (on: string | null, about = false) => (on ? (about ? days.date(on, facts, true) : f.date(on, true)) : "");
  const takaOf = (value: number | null) => (value ? f.takaOpen(value) : "");
  if (type === "dps" || type === "fdr" || type === "sanchayapatra") {
    row(type === "dps" ? t.adding.rows.monthly : t.adding.rows.amount, takaOf((running ?? draft).amount));
    row({ dps: labels.first, fdr: labels.opened, sanchayapatra: labels.bought }[type], dayOf((running ?? facts).start_on, true));
    if (type !== "sanchayapatra") row(labels.term, draft.months ? t.months(draft.months, f.digits) : "");
    row(labels.rate, shown?.rate || draft.annual_rate ? `${f.number(shown?.rate ?? draft.annual_rate!)}%` : "");
  }
  if (type === "loan") {
    row(labels.emi, takaOf(draft.amount));
    row(labels.emisLeft, draft.months && loanDates ? t.adding.times(f.digits(draft.months)) : shown?.ends_on ? t.adding.times(f.digits(shown.schedule.filter((item) => item.status === "ahead").length)) : "");
    row(labels.nextEmi, dayOf(loanDates ? facts.start_on : shown?.schedule.find((item) => item.status === "ahead")?.on ?? null));
  }
  if (type === "gold") row(labels.weight, draft.gold_ana ? [bhori ? `${f.number(bhori)} ${t.adding.bhori}` : "", ana ? `${f.number(ana)} ${t.adding.ana}` : ""].filter(Boolean).join(" ") + `, ${draft.gold_purity.toUpperCase()}` : "");
  if (type === "gold" || type === "property" || type === "stock") row(words.facts.cost, takaOf(draft.cost));
  if (type === "gold" || type === "property") row(words.facts.bought, dayOf(draft.noted_on));
  if (type === "other") row(words.facts.back, dayOf(draft.noted_on));
  if (part.who) row(words.number[type]!, draft.account_no.trim() ? lastFour(draft.account_no.trim()) : "");

  return (
    <div className={s.add}>
      <div className={s.addArt}>
        <Thing type={type} />
        <div className={s.slip}>
          <h3>{draft.name.trim() || (type === "sanchayapatra" && draft.certificate_type ? `${t.types[type]}, ${t.certificates[draft.certificate_type]}` : t.types[type])}<small>{draft.institution.trim() || " "}</small></h3>
          <dl>{lines.map(([label, value]) => <div key={label}><dt>{label}</dt><dd className={value ? "" : s.blank}>{value}</dd></div>)}</dl>
          <SlipEnd facts={draft} shown={low ? undefined : shown} />
        </div>
      </div>
      <form className={s.addForm} onSubmit={(event) => void save(event)}>
        <header><h2>{h ? t.edit.title : t.home.add.title(t.types[type])}</h2><CloseButton /></header>
        <div className={`${s.boxes} ${s.boxesMain}`}>{part.main}</div>
        {part.key ? <><h4>{part.title}{part.note ? <small>{part.note}</small> : null}</h4><div className={s.boxes}>{part.key}</div></> : null}
        {renewal ? (
          <div className={s.asked}>
            <p className={s.ask}>{ask.renewed(seen?.ends_on ? days.date(seen.ends_on, facts, true) : "")}</p>
            <Chips label={words.labels.atEnd} onPick={(value) => set({ auto_renew: value === "yes" })} options={[["yes", t.adding.renewedYes], ["no", t.adding.renewedNo]] as const} value={draft.auto_renew === null ? null : draft.auto_renew ? "yes" : "no"} />
            {draft.auto_renew ? <div className={s.boxes}><NumberBox label={ask.nowHolds} onChange={setHolds} taka value={holds ?? draft.amount} wide /><p className={`${s.fine} ${s.boxWide}`}>{t.adding.renewedNote(days.date(renewal, facts, true))}</p></div> : null}
          </div>
        ) : null}
        {asksPaid ? (
          <div className={s.asked}>
            <p className={s.ask}>{(type === "dps" ? ask.paid : ask.taken)(f.digits(past.length))}</p>
            <Chips label={t.adding.all} onPick={setPaid} options={[["all", t.adding.all], ["some", t.adding.missedSome], ["unsure", t.adding.unsure]] as const} value={paid} />
            {paid === "some" ? <MissedPicker items={past} missed={missed} set={setMissed} /> : null}
          </div>
        ) : null}
        {part.who ? <><h4>{words.recognise}</h4><div className={s.boxes}>{part.who}</div></> : null}
        {part.more ? (more
          ? <><h4>{words.more}</h4><div className={s.boxes}>{part.more.fields}</div></>
          : <button className={s.fold} onClick={() => setMore(true)} type="button"><b><Plus aria-hidden="true" size={15} />{words.more}</b><span>{part.more.names.join(", ").replaceAll("?", "")}</span><ChevronDown aria-hidden="true" size={16} /></button>) : null}
        {newAmount ? <label className={c("chkb")}><input checked={fromNow} onChange={(event) => setFromNow(event.target.checked)} type="checkbox" /><span>{t.edit.fromNow}</span></label> : null}
        <div className={s.foot}>
          {hint ? <p aria-live="polite" className={`${s.fine} ${low ? s.warn : ""}`}>{hint}</p> : null}
          <button className={s.button} disabled={!ready || low || money.busy}>{h ? t.save : t.home.add.put}</button>
        </div>
        {h ? <Remove h={h} /> : null}
        <datalist id="my-money-banks">{BANKS.map((bank) => <option key={bank} value={bank} />)}</datalist>
      </form>
    </div>
  );
}

/** What it comes to, at the foot of the slip. Every figure is the backend's. */
function SlipEnd({ facts, shown }: { facts: Holding; shown?: HoldingView }) {
  const { f, t } = useMoneyPage();
  const days = useDay();
  const words = t.form.end;
  const end = (label: string, value: string, ...notes: string[]) => <p aria-live="polite" className={s.slipEnd}><span>{label}</span><b>{value}</b>{notes.filter(Boolean).map((note) => <small key={note}>{note}</small>)}</p>;
  if (shown?.expected_profit) return end(facts.auto_renew ? words.renewed : words.yours, f.takaOpen(Math.round((shown.expected_own ?? 0) + shown.expected_profit)), days.date(shown.ends_on!, shown, true), words.profit(f.takaOpen(Math.round(shown.expected_profit))));
  if (shown?.payout && shown.ends_on) return end(t.today.card.payout("", shown.gap_months).trim(), f.takaOpen(Math.round(shown.payout)), words.ownBack(days.date(shown.ends_on, shown, true)));
  if (facts.type === "loan") return end(shown?.ends_on ? words.lastEmi : t.paper.stillOwe, shown?.ends_on ? f.monthYear(shown.ends_on) : facts.balance ? f.takaOpen(facts.balance) : "৳ …");
  if (shown?.ends_on) return end(t.paper.lastDay, days.date(shown.ends_on, shown, true));
  if (facts.type === "gold") return end(words.goldToday, shown?.value ? f.takaOpen(shown.value) : "৳ …");
  if (facts.from_portfolio) return end("", t.today.card.portfolio);
  // The end is not known yet, so the question stays open instead of showing what is paid in.
  if (isPaper(facts.type)) return end(t.home.wonder[facts.type], "৳ …");
  return end(words.now, facts.amount ? f.takaOpen(facts.amount) : "৳ …");
}

/** A term the way the paper says it: 6 months or 5 years. */
function TermBox({ focus, months, onChange, years }: { focus?: boolean; months: number | null; onChange: (months: number | null) => void; years: boolean }) {
  const { t } = useMoneyPage();
  const { labels, months: monthWord, such, years: yearWord } = t.form;
  const [unit, setUnit] = useState<1 | 12>(months ? (months % 12 ? 1 : 12) : years ? 12 : 1);
  const shown = months === null ? null : Math.round((months / unit) * 100) / 100;
  const set = (value: number | null, by: 1 | 12) => onChange(value ? Math.min(480, Math.max(1, Math.round(value * by))) : null);
  return (
    <NumberBox
      after={<select aria-label={`${monthWord} / ${yearWord}`} onChange={(event) => { const next = event.target.value === "12" ? 12 : 1; setUnit(next); set(shown, next); }} value={unit}><option value={1}>{monthWord}</option><option value={12}>{yearWord}</option></select>}
      focus={focus} label={labels.term} max={480 / unit} onChange={(value) => set(value, unit)} placeholder={unit === 12 ? such.years : such.months} value={shown}
    />
  );
}

function Remove({ h }: { h: HoldingView }) {
  const { money, open, say, t } = useMoneyPage();
  const [sure, setSure] = useState(false);
  async function remove() {
    if (!(await money.change({ remove: [h.id] }))) return say(t.errors.save);
    open(null);
    say(t.edit.deleted, true);
  }
  return (
    <>
      {isPaper(h.type) ? <p className={s.fine}>{t.edit.answersStay}</p> : null}
      {sure ? <div className={c("askb")}><p>{t.edit.deleteAsk}</p><button className={c("b red")} disabled={money.busy} onClick={() => void remove()} type="button">{t.delete}</button></div> : <button className={c("lk r c")} onClick={() => setSure(true)} type="button">{t.edit.deletePaper}</button>}
    </>
  );
}

function MissedPicker({ items, missed, set }: { items: ScheduleItem[]; missed: string[]; set: (keys: string[]) => void }) {
  const { f, t } = useMoneyPage();
  const years = [...new Set(items.map((item) => dayParts(item.on)[0]))];
  const [chosen, setYear] = useState(years[years.length - 1]);
  const year = years.includes(chosen) ? chosen : years[years.length - 1];
  return (
    <>
      <p className={s.fine}>{t.adding.missedTap}</p>
      {years.length > 1 ? <div className={s.chips}>{years.map((item) => <button aria-pressed={item === year} key={item} onClick={() => setYear(item)} type="button">{f.digits(item)}</button>)}</div> : null}
      <div className={c("mg")}>{items.filter((item) => dayParts(item.on)[0] === year).map((item) => {
        const off = missed.includes(item.key);
        return <button aria-pressed={off} className={c(off ? "mis" : "")} key={item.key} onClick={() => set(off ? missed.filter((key) => key !== item.key) : [...missed, item.key])} type="button">{f.shortMonth(dayParts(item.on)[1])}</button>;
      })}</div>
    </>
  );
}
