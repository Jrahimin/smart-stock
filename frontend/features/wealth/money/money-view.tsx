"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { SavingsPage } from "@/features/wealth/components/savings/savings-page";
import type { AppLocale } from "@/lib/locale/app-locale";

import { stopMoneyEmails } from "./money-api";
import { dropPaper, peekPaper } from "./money-carry";
import { c, MoneyPageProvider, type FollowUp, type MoneyPage, type Play, type Sheet } from "./money-context";
import { moneyFormat } from "./money-format";
import { FirstVisit, Home } from "./money-home";
import { getMoneyLanguage } from "./money-language";
import { useSpend } from "./money-spend";
import { LoginSheet, MenuSheet, MoveSheet } from "./sheet-account";
import { AskSheet, FirstSheet, PickSheet } from "./sheet-ask";
import { DateSheet } from "./sheet-date";
import { DaySheet } from "./sheet-day";
import { EarlySheet, MatureSheet } from "./sheet-mature";
import { EditForm, PaperForm } from "./sheet-form";
import { PaperSheet } from "./sheet-paper";
import { SheetFrame } from "./sheet-parts";
import { YearSheet } from "./sheet-year";
import { useMoney } from "./use-money";
import { useMoving, type Moving } from "./use-moving";

export function MyMoneyView({ locale }: { locale: AppLocale }) {
  const money = useMoney();
  const moving = useMoving(money.view);
  const t = getMoneyLanguage(locale);
  const [hidden, setHidden] = useState(false);
  const [play, setPlay] = useState<Play | null>(null);
  const [follow, setFollow] = useState<FollowUp | null>(null);
  const [spend, setSpend] = useSpend(money.owner);
  const [sheet, setSheet] = useState<Sheet | null>(null);
  const [toast, setToast] = useState<{ message: string; undo: boolean } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const top = useRef<HTMLDivElement>(null);
  const view = money.view;
  const f = useMemo(() => moneyFormat(locale, hidden, view?.today ?? "2000-01-01"), [locale, hidden, view?.today]);

  const say = useCallback((message: string, undo = false) => {
    clearTimeout(timer.current);
    setToast({ message, undo });
    timer.current = setTimeout(() => setToast(null), undo ? 7000 : 4000);
  }, []);
  useEffect(() => () => clearTimeout(timer.current), []);

  // A calculator may have handed over a paper to add.
  const loaded = Boolean(view);
  useEffect(() => {
    const paper = loaded ? peekPaper() : null;
    if (!paper) return;
    dropPaper();
    setSheet({ kind: "add", ...paper });
  }, [loaded]);

  // Just logged in, with papers still in this browser: they come first, not the example.
  const has = Boolean(view?.holdings.length || view?.finished.length);
  const bring = loaded && !has && moving.browser.holdings.length > 0;
  useEffect(() => {
    if (bring) setSheet((opened) => opened ?? { kind: "move", source: "browser" });
  }, [bring]);

  // The link at the end of an email. It works without a login.
  useEffect(() => {
    const token = /^#stop=(.+)$/.exec(window.location.hash)?.[1];
    if (!token) return;
    window.history.replaceState(null, "", window.location.pathname);
    stopMoneyEmails(token).then(() => say(getMoneyLanguage(locale).account.emailsStopped), () => say(getMoneyLanguage(locale).account.emailsStopFailed));
  }, [locale, say]);

  const cheer = useCallback((next: Omit<Play, "n">) => setPlay((before) => ({ ...next, n: (before?.n ?? 0) + 1 })), []);
  const land = useCallback((holding: { id: string; type: Play["type"] }, gain = 0, asked: FollowUp["asked"] = []) => {
    setSheet(null);
    setFollow({ asked, id: holding.id, last: "added" });
    cheer({ amount: gain > 0 ? gain : undefined, id: holding.id, kind: "land", type: holding.type });
    top.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [cheer]);

  const page: MoneyPage | null = view ? { cheer, f, follow, hidden, land, locale, money, open: setSheet, play, say, setFollow, setHidden, setSpend, spend, t, view } : null;
  return (
    <SavingsPage locale={locale}>
      <div className={c("money")} ref={top}>
        {page ? (
          <MoneyPageProvider value={page}>
            <MovingCards moving={moving} open={setSheet} page={page} />
            {has ? <Home /> : <FirstVisit />}
            {sheet ? <SheetFrame className={oneQuestion(sheet) ? "ask" : sheet.kind} key={sheetKey(sheet)} label={t.title} onClose={() => setSheet(null)}><SheetBody moving={moving} sheet={sheet} /><Toast close={() => setToast(null)} page={page} toast={toast} /></SheetFrame> : <Toast close={() => setToast(null)} page={page} toast={toast} />}
          </MoneyPageProvider>
        ) : money.failed ? (
          <div className={c("none")}><h2>{t.errors.load}</h2><button className={c("b")} onClick={() => void money.retry()} type="button">{t.errors.retry}</button></div>
        ) : <div aria-busy="true" className={c("wait0")} />}
      </div>
    </SavingsPage>
  );
}

/** Something new starts with one question, unless a calculator or matured money already answers some. */
const oneQuestion = (sheet: Sheet) => sheet.kind === "ask" || sheet.kind === "pick" || (sheet.kind === "add" && !sheet.whole && !sheet.given && !sheet.from);

const sheetKey = (sheet: Sheet) => ["kind", "type", "id", "key", "year", "source", "on", "ask", "whole"].map((name) => (sheet as Record<string, unknown>)[name] ?? "").join("|");

function SheetBody({ moving, sheet }: { moving: Moving; sheet: Sheet }) {
  switch (sheet.kind) {
    case "add": return oneQuestion(sheet) ? <FirstSheet type={sheet.type} /> : <PaperForm from={sheet.from} given={sheet.given} type={sheet.type} />;
    case "ask": return <AskSheet ask={sheet.ask} id={sheet.id} />;
    case "date": return <DateSheet back={sheet.back} id={sheet.id} itemKey={sheet.key} />;
    case "day": return <DaySheet on={sheet.on} />;
    case "early": return <EarlySheet id={sheet.id} />;
    case "edit": return <EditForm focus={sheet.focus} id={sheet.id} />;
    case "login": return <LoginSheet />;
    case "mature": return <MatureSheet id={sheet.id} />;
    case "menu": return <MenuSheet />;
    case "move": return <MoveSheet moving={moving} source={sheet.source} />;
    case "paper": return <PaperSheet id={sheet.id} />;
    case "pick": return <PickSheet />;
    case "year": return <YearSheet year={sheet.year} />;
  }
}

/** Shown inside an open sheet too, because a dialog covers everything behind it. */
function Toast({ close, page, toast }: { close: () => void; page: MoneyPage; toast: { message: string; undo: boolean } | null }) {
  if (!toast) return null;
  return (
    <div className={c("toast")} role="status">
      <span>{toast.message}</span>
      {toast.undo ? <button disabled={page.money.busy} onClick={() => { close(); void page.money.undo().then((view) => view || page.say(page.t.errors.save)); }} type="button">{page.t.undo}</button> : null}
    </div>
  );
}

function MovingCards({ moving, open, page }: { moving: Moving; open: (sheet: Sheet) => void; page: MoneyPage }) {
  const { t } = page;
  const sources = [
    { count: moving.browser.holdings.length, key: "browser" as const, text: t.moving.browser },
    { count: moving.old.holdings.length + moving.old.again, key: "old" as const, text: t.moving.old },
  ].filter((source) => source.count);
  return <>{sources.map((source) => <div className={c("askb")} key={source.key}><p>{source.text}</p><button className={c("b")} onClick={() => open({ kind: "move", source: source.key })} type="button">{t.moving.show}</button></div>)}</>;
}
