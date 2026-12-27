"use client";

import { Check, Lightbulb, Plus } from "lucide-react";
import { useState } from "react";

import { AskForm, useAskLine } from "./ask-box";
import { isSealed, nextAsk, slotOf, type AskKey } from "./money-asks";
import { Marks, Seal } from "./money-details";
import { nameOf, useDay, useMoneyPage } from "./money-context";
import { daysOf } from "./money-flow";
import s from "./money-home.module.css";
import { Tiles } from "./money-kinds";
import { Rich } from "./money-pieces";
import { useTell } from "./money-stage";
import { staysIn } from "./money-ahead";
import type { Stop } from "./money-stops";
import { tipsOf } from "./money-tips";
import type { HoldingView } from "./money-types";
import { Compare } from "./sheet-mature";

/** The one dashed question of a paper, worded as what its owner wants to know. */
export function Slot({ className, h }: { className?: string; h: HoldingView }) {
  const { open, spend, t } = useMoneyPage();
  const ask = slotOf(h, spend);
  return ask ? <button className={className} onClick={() => open({ ask: ask.key, id: h.id, kind: "ask" })} type="button"><Plus aria-hidden="true" size={15} />{t.asks.of(ask.key, h.type).slot}</button> : null;
}

/** After something is added: one question at a time, each with what its answer gives. Any of them can be left. */
export function Follow({ asked, h, last }: { asked: AskKey[]; h: HoldingView; last: AskKey | "added" | null }) {
  const { f, open, setFollow, spend, t, view } = useMoneyPage();
  const line = useAskLine();
  const tell = useTell(view);
  const words = t.asks;
  const ask = nextAsk(h, h.type === "cash" && spend ? [...asked, "spend"] : asked);
  const told = Boolean(h.start_on || h.expected_profit);
  const good = last === "added" ? (told ? tell(h) : words.added(h.type, f.taka(h.amount))) : last ? line(last, h, spend, true) : "";
  if (!ask) {
    return (
      <div className={`${s.askCard} ${s.askDone}`}>
        {isSealed(h, spend) ? <Seal words /> : <Check aria-hidden="true" className={s.tick} />}
        <p aria-live="polite" className={s.ask}><Rich text={good || tell(h)} /></p>
        {slotOf(h, spend) ? <p className={s.gain}>{words.restLater}</p> : null}
        <div className={s.askEnd}><button className={s.button} onClick={() => { setFollow(null); open({ kind: "pick" }); }} type="button">{words.another}</button><button className={s.link} onClick={() => setFollow(null)} type="button">{words.enough}</button></div>
      </div>
    );
  }
  const go = (key: AskKey, next: AskKey | null) => setFollow({ asked: [...asked, key], id: h.id, last: next });
  return (
    <div className={s.askCard}>
      {good ? <p className={s.good}><Check aria-hidden="true" className={s.tick} /><span><Rich text={good} /></span></p> : null}
      <AskForm ask={ask} focus h={h} key={ask.key} onSaved={() => go(ask.key, ask.key)} />
      <div className={s.askEnd}>
        <button className={s.link} onClick={() => go(ask.key, null)} type="button">{words.skip}</button>
        <Marks h={h} />
        <button className={s.link} onClick={() => setFollow(null)} type="button">{words.later}</button>
      </div>
    </div>
  );
}

/** With only one thing here, the page asks just one more: where else? */
export function Begin() {
  const { t } = useMoneyPage();
  return <div className={s.begin}><p className={s.ask}>{t.home.where.more}</p><Tiles look="plain" others /></div>;
}

type Said = { act?: { name: string; run: () => void }; compare?: boolean; text: string; why?: string };
/** One true thing at a time about this person's own money. */
export function Know({ go }: { go: { current: (stop: Stop) => void } }) {
  const { f, open, spend, t, view } = useMoneyPage();
  const days = useDay();
  const [at, setAt] = useState(0);
  const tips = tipsOf(view, spend);
  if (!tips.length) return null;
  const tip = tips[at % tips.length];
  const words = t.tips;
  const name = (h: HoldingView) => nameOf(t, h) || t.types[h.type];
  const total = (h: HoldingView) => f.taka((h.expected_own ?? 0) + (h.expected_profit ?? 0));
  const said = ((): Said => {
    switch (tip.kind) {
      case "short": return {
        act: { name: words.look, run: () => { const day = daysOf(view).find(({ on }) => on === tip.on); if (day) go.current(day.stop); } },
        text: words.short(f.date(tip.on), f.taka(tip.amount)), why: `${tip.help ? `${words.help(name(tip.help.holding), f.digits(tip.help.days))} ` : ""}${words.noIncome}`,
      };
      case "ends": return { compare: true, text: words.ends(name(tip.holding), f.digits(tip.days), tip.holding.rate ? f.taka(tip.item.amount) : null, staysIn(tip.holding)) };
      case "free": return { text: words.free(f.longMonth(tip.holding.ends_on!), f.taka(tip.holding.amount)), why: words.freeWhy(f.digits(tip.count)) };
      case "most": return { text: words.most(tip.type, f.digits(tip.percent)), why: tip.type === "gold" || tip.type === "stock" ? words.mostWhy : undefined };
      case "grows": return { text: words.grows(name(tip.holding), total(tip.holding)), why: words.growsWhy(days.about(f.longMonth(tip.holding.ends_on!), tip.holding), f.digits(tip.count)) };
      case "lasts": return { text: t.home.spend.lasts(f.taka(tip.spend), t.home.spend.time(f.digits(tip.lasts.count), tip.lasts.unit, tip.lasts.count === 1)) };
      case "ask": {
        const ask = t.asks.of(tip.ask.key, tip.holding.type);
        return { act: { name: words.act, run: () => open({ ask: tip.ask.key, id: tip.holding.id, kind: "ask" }) }, text: `${name(tip.holding)}: ${ask.ask}`, why: ask.gain };
      }
    }
  })();
  return (
    <section className={s.know}>
      <small><Lightbulb aria-hidden="true" size={16} />{tip.kind === "ask" ? words.more : words.know}</small>
      <div aria-live="polite"><p><Rich text={said.text} /></p>{said.why ? <p className={s.fine}>{said.why}</p> : null}{said.compare ? <Compare /> : null}</div>
      <div className={s.knowEnd}>
        {said.act ? <button className={s.link} onClick={said.act.run} type="button">{said.act.name}</button> : null}
        {tips.length > 1 ? <button className={`${s.link} ${s.another}`} onClick={() => setAt((at + 1) % tips.length)} type="button">{words.another}</button> : null}
      </div>
    </section>
  );
}
