"use client";

import { X } from "lucide-react";
import { useState, type FormEvent, type ReactNode } from "react";

import { Answer, AskForm, useAskLine } from "./ask-box";
import { Chips } from "./form-parts";
import { Thing } from "./money-art";
import { ASKS, CERTIFICATES, clashOf, FIRST_CHIPS, firstFact, isSealed, withDetails, type AskKey, type Details } from "./money-asks";
import { isPaper, nameOf, useMoneyPage } from "./money-context";
import { DetailFields, Reveals } from "./money-details";
import { newHolding } from "./money-facts";
import s from "./money-home.module.css";
import { Tiles } from "./money-kinds";
import { Rich, usePaperById, usePaperLine } from "./money-pieces";
import { useTell } from "./money-stage";
import type { CertificateType, Holding, HoldingType } from "./money-types";
import { usePreview } from "./use-preview";

function Small({ children, lead, title, type }: { children: ReactNode; lead?: string; title: string; type?: HoldingType }) {
  const { open, t } = useMoneyPage();
  return (
    <div className={s.sheetOne}>
      <header>{type ? <Thing type={type} /> : null}<div><h2>{title}</h2>{lead ? <p>{lead}</p> : null}</div><button aria-label={t.close} onClick={() => open(null)} type="button"><X aria-hidden="true" size={21} /></button></header>
      <div className={s.smallIn}>{children}</div>
    </div>
  );
}

/** Any kind of money, from the "+" in the picture. */
export function PickSheet() {
  const { t } = useMoneyPage();
  return <Small lead={t.asks.pickLead} title={t.home.where.more}><Tiles look="plain" /></Small>;
}

/** Adding needs one answer. A few details can be given with it, and each opens a result right here. */
export function FirstSheet({ type }: { type: HoldingType }) {
  const { f, land, money, open, say, setSpend, spend, t, view } = useMoneyPage();
  const tell = useTell(view);
  const [value, setValue] = useState<number | null>(null);
  const [certificate, setCertificate] = useState<CertificateType | null>(null);
  const [given, setGiven] = useState<Details>(type === "gold" ? { purity: "22k" } : {});
  const [wrong, setWrong] = useState<ReturnType<typeof clashOf>>(null);
  const [draft] = useState(() => newHolding(type, view.today));
  const words = t.asks;
  const facts = withDetails({ ...draft, ...(value === null ? {} : firstFact(type, value)), certificate_type: certificate }, given, view.today);
  const ready = value !== null && (type !== "sanchayapatra" || certificate !== null);
  const seen = usePreview(ready ? facts : null);
  const shown = ready && seen ? seen : null;
  const monthly = type === "cash" ? Number(given.spend) || spend : null;
  const clash = wrong ?? clashOf(shown ?? undefined, view.today);
  const line = value === null ? "" : type === "dps" ? words.monthly(f.takaOpen(value), f.takaOpen(value * 12)) : type === "loan" ? words.split(f.takaOpen(value)) : type === "gold" && shown?.value ? tell(shown) : "";
  // The grey button says what it waits for.
  const lacks = type === "sanchayapatra" && value !== null && !certificate;
  async function save(event: FormEvent) {
    event.preventDefault();
    if (!ready || clash) return;
    // What is on the screen may still be a moment behind the typing.
    const found = Object.values(given).some(Boolean) ? clashOf(await money.preview(facts).catch(() => undefined), view.today) : null;
    setWrong(found);
    if (found) return;
    const holding = { ...facts, checked_at: isPaper(type) || type === "gold" ? null : new Date().toISOString() };
    const after = await money.change({ holdings: [holding] });
    const saved = after?.holdings.find((one) => one.id === holding.id);
    if (!after || !saved) return say(t.errors.save);
    if (given.spend) setSpend(Number(given.spend));
    // Nothing is asked twice, and nothing at all once every result is open.
    land(holding, after.totals.have - view.totals.have, isSealed(saved, monthly) ? ASKS[type].map((ask) => ask.key) : type === "gold" ? ["purity"] : []);
  }
  const whole = (more: Partial<Holding> = {}) => open({ given: { ...facts, ...more }, kind: "add", type, whole: true });
  const ask = t.adding.ask.amount[type];
  return (
    <Small lead={type === "cash" ? t.home.add.twice : undefined} title={t.types[type]} type={type}>
      <form className={s.askOne} onSubmit={(event) => void save(event)}>
        {type === "sanchayapatra" ? <><p className={s.ask}>{t.adding.ask.certificate}</p><Chips label={t.adding.ask.certificate} onPick={setCertificate} options={CERTIFICATES.map((key) => [key, t.certificates[key]] as const)} value={certificate} /><p className={s.gain}>{certificate ? t.adding.certificateHints[certificate] : " "}</p></> : null}
        <p className={s.ask}>{ask}</p>
        <Answer ask={{ box: "number", chips: FIRST_CHIPS[type], key: "cost", unit: type === "gold" ? "bhori" : undefined }} label={ask} onChange={(next) => { setWrong(null); setValue(next as number | null); }} value={value} />
        <DetailFields given={given} onChange={(key, next) => { setWrong(null); setGiven((before) => ({ ...before, [key]: next })); }} type={type} />
        <Reveals given={given} h={shown} spend={monthly} type={type} />
        <p aria-live="polite" className={`${s.gain} ${clash || lacks ? s.warn : s.won}`}>{lacks ? t.adding.ask.pickCertificate : clash ? words.clash[clash] : line ? <Rich text={line} /> : null}</p>
        <button className={s.button} disabled={!ready || Boolean(clash) || money.busy}>{words.put}</button>
        {ASKS[type].length > 2 || type === "sanchayapatra" ? <button className={s.link} onClick={() => whole()} type="button">{words.paper}</button> : null}
        {type === "stock" && !money.isGuest ? <button className={s.link} onClick={() => whole({ amount: null, from_portfolio: true })} type="button">{t.adding.ask.portfolio}</button> : null}
      </form>
    </Small>
  );
}

/** One question about one paper, opened from its dashed slot. */
export function AskSheet({ ask: key, id }: { ask: AskKey; id: string }) {
  const { open, say, spend, t } = useMoneyPage();
  const h = usePaperById()(id);
  const line = useAskLine();
  const paperLine = usePaperLine();
  const [ask] = useState(() => h && ASKS[h.type].find((item) => item.key === key));
  if (!h || !ask) return null;
  return (
    <Small lead={paperLine(h)} title={nameOf(t, h) || t.types[h.type]} type={h.type}>
      <AskForm ask={ask} focus h={h} onSaved={(saved, value) => {
        open(null);
        say((line(key, saved, key === "spend" ? Number(value) : spend, true) || t.saved).replaceAll("*", ""), key !== "spend");
      }} />
    </Small>
  );
}
