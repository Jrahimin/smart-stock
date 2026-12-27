"use client";

import Link from "next/link";
import { useState } from "react";

import { datesAhead } from "./money-ahead";
import { c, paperTitle, useMoneyPage } from "./money-context";
import { factsOf } from "./money-facts";
import { usePaperLine } from "./money-pieces";
import { looksLike } from "./money-old";
import type { Holding } from "./money-types";
import { SheetHead } from "./sheet-parts";
import { saveFile, useCalendarFile } from "./use-calendar-file";
import type { Moving } from "./use-moving";

const LOGIN = `redirect=${encodeURIComponent("/wealth/snapshot")}`;

export function LoginSheet() {
  const { f, t, view } = useMoneyPage();
  const words = t.account;
  return (
    <div className={c("ad")}>
      <SheetHead title={words.loginTitle} />
      <p className={c("say")}>{words.loginText(f.digits(view.holdings.length + view.finished.length))}</p>
      <ul className={c("pl")}>{words.loginPoints.map((point) => <li key={point}>{point}</li>)}</ul>
      <Link className={c("b w")} href={`/login?${LOGIN}`}>{words.login}</Link>
      <Link className={c("b q w")} href={`/register?${LOGIN}`}>{words.register}</Link>
    </div>
  );
}

export function MenuSheet() {
  const { money, open, say, setSpend, t, view } = useMoneyPage();
  const words = t.account;
  const [sure, setSure] = useState(false);
  const calendar = useCalendarFile();
  async function toggle(enabled: boolean) {
    try {
      await money.setEmails(enabled);
    } catch {
      say(t.errors.save);
    }
  }
  async function removeAll() {
    try {
      await money.removeAll();
      setSpend(null);
      open(null);
      say(t.edit.deleted);
    } catch {
      say(t.errors.save);
    }
  }
  return (
    <div className={c("ad")}>
      <SheetHead title={t.title} />
      {money.isGuest ? <button className={c("b w")} onClick={() => open({ kind: "login" })} type="button">{words.loginTitle}</button> : typeof view.emails === "boolean" ? (
        <label className={c("chkb")}><input checked={view.emails} onChange={(event) => void toggle(event.target.checked)} type="checkbox" /><span><b>{words.emails}</b><br />{words.emailsHint}</span></label>
      ) : null}
      <div className={c("rows")}>
        {datesAhead(view).length ? <button className={c("lk")} onClick={calendar.save} type="button">{words.calendar}</button> : null}
        <button className={c("lk")} onClick={() => saveFile("my-money.json", "application/json", JSON.stringify(factsOf(view), null, 2))} type="button">{words.download}</button>
        {sure ? <div className={c("askb")}><p>{words.deleteSure}</p><button className={c("b red")} onClick={() => void removeAll()} type="button">{words.deleteYes}</button></div> : <button className={c("lk r")} onClick={() => setSure(true)} type="button">{words.deleteAll}</button>}
      </div>
      <p className={c("fine")}>{words.privacy}</p>
    </div>
  );
}

/** Nothing moves in unseen: every paper is listed, and look-alikes start unticked. */
export function MoveSheet({ moving, source }: { moving: Moving; source: "browser" | "old" }) {
  const page = useMoneyPage();
  const { f, money, open, say, t, view } = page;
  const words = t.moving;
  const facts = source === "browser" ? moving.browser : { events: [], holdings: moving.old.holdings, places: [] };
  const [papers] = useState<Holding[]>(facts.holdings);
  const [chosen, setChosen] = useState<Set<string>>(() => new Set(papers.filter((paper) => !looksLike(paper, view.holdings)).map((paper) => paper.id)));
  const [sure, setSure] = useState(false);
  const line = usePaperLine();
  const amount = (paper: Holding) => (paper.type === "gold" ? "" : paper.type === "dps" ? t.today.card.monthly(f.taka(paper.amount)) : f.taka(paper.balance ?? paper.amount));
  const drop = () => {
    moving.close(source, papers.map((paper) => paper.id));
    open(null);
  };
  async function move() {
    const holdings = papers.filter((paper) => chosen.has(paper.id)).map((paper) => ({ ...paper, version: 0 }));
    const saved = await money.change({ events: facts.events.filter((event) => chosen.has(event.holding_id)), holdings, ...(facts.places.length && !view.places.length ? { places: facts.places } : {}) });
    if (!saved) return say(t.errors.save);
    moving.close(source, [...chosen]);
    open(null);
    say(words.moved);
  }
  return (
    <div className={c("ad")}>
      <SheetHead title={source === "browser" ? t.account.loginTitle : t.title} />
      <h2>{source === "browser" ? words.browser : words.old}</h2>
      {source === "old" ? <p className={c("say")}>{words.oldText}</p> : null}
      <div className={c("mv")}>
        {papers.map((paper) => (
          <label key={paper.id}>
            <input checked={chosen.has(paper.id)} onChange={(event) => { const next = new Set(chosen); if (event.target.checked) next.add(paper.id); else next.delete(paper.id); setChosen(next); }} type="checkbox" />
            <span><b>{paperTitle(page, paper)}</b><i>{looksLike(paper, view.holdings) ? words.similar : paper.type === "gold" ? line({ ...paper, schedule: [] } as never) : t.types[paper.type]}</i></span><strong>{amount(paper)}</strong>
          </label>
        ))}
      </div>
      {source === "old" && moving.old.again ? <p className={c("fine wn")}>{words.again}</p> : null}
      <button className={c("b w")} disabled={money.busy || !chosen.size} onClick={() => void move()} type="button">{words.move(f.digits(chosen.size))}</button>
      {source === "old" ? <button className={c("lk c")} onClick={drop} type="button">{words.notNeeded}</button>
        : sure ? <div className={c("askb")}><p>{words.dropSure(f.digits(papers.length))}</p><button className={c("b red")} onClick={drop} type="button">{t.delete}</button></div>
        : <button className={c("lk r c")} onClick={() => setSure(true)} type="button">{words.drop}</button>}
    </div>
  );
}
