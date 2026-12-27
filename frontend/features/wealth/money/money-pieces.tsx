"use client";

import { ChevronRight, Pencil, Plus } from "lucide-react";
import Image from "next/image";
import type { CSSProperties, ReactNode } from "react";

import { allPapers, c, isPaper, nameOf, paperTitle, type Sheet, useDay, useMoneyPage } from "./money-context";
import { dayParts, daysBetween, dhakaDay } from "./money-format";
import { lastsFor } from "./money-stops";
import type { HoldingView, ScheduleItem } from "./money-types";

const ART = {
  dps: [623, 473], fdr: [672, 473], gold: [496, 211], loan: [755, 684], "money-tree": [465, 640], sanchayapatra: [820, 748],
} as const;
export type Art = keyof typeof ART;
export function Picture({ art, className = "" }: { art: Art; className?: string }) {
  return <Image alt="" className={c(className)} height={ART[art][1]} sizes="280px" src={`/wealth/calculators/${art}.webp`} width={ART[art][0]} />;
}

/** A page torn from a calendar. */
export function Leaf({ big = false, on }: { big?: boolean; on: string }) {
  const { f } = useMoneyPage();
  const [year, month, day] = dayParts(on);
  return <span className={c(big ? "leaf big" : "leaf")}><i>{f.shortMonth(month)}</i><b>{f.digits(day)}</b><u>{f.digits(year)}</u></span>;
}

/** Each stamp leans its own way, always the same for the same date. */
export function Stamp({ before = false, index, sub, text }: { /** Taken as done, not confirmed. */ before?: boolean; index: number; sub?: string; text: string }) {
  return (
    <span className={c(before ? "ink before" : "ink")} style={{ "--d": `${(index % 12) * 45}ms`, "--r": before ? "0deg" : `${((index * 37) % 17) - 8}deg` } as CSSProperties}>
      <b>{text}</b>{sub ? <i>{sub}</i> : null}
    </span>
  );
}

export const Bar = ({ grow = false, part }: { grow?: boolean; part: number }) => (
  <span className={c(grow ? "run grow" : "run")}><i style={{ width: `${Math.min(100, Math.max(0, part * 100))}%` }} /></span>
);

export const Split = ({ gold = false, part }: { gold?: boolean; part: number }) => (
  <span className={c(gold ? "sb g" : "sb")}><i style={{ width: `${Math.min(100, Math.max(0, part * 100))}%` }} /></span>
);

/** One small mark for every payment of a paper. */
export function Dots({ className = "", items, limit = 180 }: { className?: string; items: ScheduleItem[]; limit?: number }) {
  const next = items.find((item) => item.status === "ahead");
  const look = (item: ScheduleItem) => ({ ahead: item === next ? "nx" : "", due: "du", no: "no", ok: "on", unchecked: "du" })[item.status];
  return (
    <span aria-hidden="true" className={c(`minis ${className}`)}>
      {items.slice(0, limit).map((item, index) => <i className={c(look(item))} key={item.key} style={{ "--i": index } as CSSProperties} />)}
    </span>
  );
}

export const payments = (holding: HoldingView) => holding.schedule.filter((item) => item.kind !== "mature");
const count = (items: ScheduleItem[], ...status: ScheduleItem["status"][]) => items.filter((item) => status.includes(item.status)).length;
const passed = (holding: HoldingView, today: string) =>
  holding.start_on && holding.ends_on ? daysBetween(holding.start_on, today) / daysBetween(holding.start_on, holding.ends_on) : 0;

export function useWeight() {
  const { f, t } = useMoneyPage();
  return (ana: number) => {
    const bhori = Math.floor(ana / 16);
    const rest = ana - bhori * 16;
    return [bhori || !rest ? `${f.number(bhori)} ${t.adding.bhori}` : "", rest ? `${f.number(rest)} ${t.adding.ana}` : ""].filter(Boolean).join(" ");
  };
}

/** The one line under a paper's name. */
export function usePaperLine() {
  const { f, spend, t, view } = useMoneyPage();
  const weight = useWeight();
  const days = useDay();
  const card = t.today.card;
  return (h: HoldingView): string => {
    const checked = h.checked_at ? dhakaDay(h.checked_at) : h.added_on;
    switch (h.type) {
      case "cash": {
        const last = spend && h.value ? lastsFor(h.value, spend) : null;
        return last ? t.home.spend.enough(t.home.spend.time(f.digits(last.count), last.unit, last.count === 1)) : t.today.asOf(f.date(checked));
      }
      case "dps": return `${card.monthly(f.taka(h.amount))}${h.ends_on ? `, ${card.left(f.digits(count(payments(h), "ahead")))}` : ""}`;
      case "fdr": return h.ends_on ? card.approxEnd(days.date(h.ends_on, h, true)) : h.months ? t.months(h.months, f.digits) : card.noEnd;
      case "sanchayapatra": return h.gap_months ? (h.payout ? card.payout(f.taka(h.payout), h.gap_months) : t.certificates[h.certificate_type!]) : card.profitAtEnd;
      case "loan": return h.amount ? `${card.monthly(f.taka(h.amount))}${h.ends_on ? `, ${card.ends(f.monthYear(h.ends_on))}` : ""}` : t.today.asOf(f.date(checked));
      case "gold": {
        const price = view.gold.find((item) => item.purity === h.gold_purity);
        return (price?.stale ? card.goldOld : card.gold)(weight(h.gold_ana ?? 0), f.digits(h.gold_purity.toUpperCase()));
      }
      case "stock": return h.from_portfolio ? card.portfolio : h.cost && h.value ? t.asks.cost(f.taka(Math.abs(h.value - h.cost)), h.value >= h.cost) : t.today.asOf(f.date(checked));
      case "property": return card.estimate(f.monthYear(checked));
      default: return t.today.asOf(f.date(checked));
    }
  };
}

function Foot({ h }: { h: HoldingView }) {
  const { f, t, view } = useMoneyPage();
  const card = t.today.card;
  const { about } = useDay();
  const items = payments(h);
  const [paid, missed, waiting, left] = [count(items, "ok"), count(items, "no"), count(items, "due", "unchecked"), count(items, "ahead")];
  const notes = [missed ? card.missed(f.digits(missed)) : "", waiting ? card.waiting(f.digits(waiting)) : ""].filter(Boolean).join(", ");
  const foot = (start: ReactNode, end: ReactNode) => <span className={c("ft")}><span>{start}{notes ? <>{start ? ", " : ""}<em>{notes}</em></> : null}</span><span>{end}</span></span>;
  if (h.type === "dps" && items.length) {
    return <><Dots className="foil" items={items} />{foot(card.paid(f.digits(paid)), h.months ? card.left(f.digits(left)) : "")}</>;
  }
  if (h.type === "fdr" && h.ends_on) {
    const days = daysBetween(view.today, h.ends_on);
    return (
      <>
        <Bar part={passed(h, view.today)} />
        {foot(
          h.gap_months ? card.payouts(f.digits(paid)) : card.daysDone(f.digits(Math.max(0, daysBetween(h.start_on!, view.today)))),
          days > 0 ? about(card.daysLeft(f.digits(days)), h) : days === 0 ? card.endsToday : card.daysAgo(f.digits(-days)),
        )}
      </>
    );
  }
  if (h.type === "sanchayapatra" && h.ends_on) {
    return (
      <>
        {items.length ? <Dots className="cut" items={items} /> : <Bar part={passed(h, view.today)} />}
        {foot(items.length ? card.payouts(f.digits(paid)) : "", card.moneyBack(f.digits(dayParts(h.ends_on)[0])))}
      </>
    );
  }
  if (h.type === "loan" && h.ends_on) return foot(card.emisLeft(f.digits(left)), card.ends(f.monthYear(h.ends_on)));
  return null;
}

/** A paper as it lies on the page. */
export function PaperCard({ h, still = false }: { h: HoldingView; /** Only to look at. */ still?: boolean }) {
  const page = useMoneyPage();
  const { f, open, t, view } = page;
  const line = usePaperLine();
  const day = useDay();
  const card = t.today.card;
  const unchecked = h.schedule.some((item) => item.status === "unchecked");
  const days = h.type === "cash" && h.checked_at ? daysBetween(dhakaDay(h.checked_at), view.today) : 0;
  const value = unchecked && !h.value ? card.toCheck
    : h.type === "dps" && !h.start_on ? card.noDate
    : h.value === null ? "—" : f.taka(h.value);
  const matured = h.schedule.some((item) => item.kind === "mature" && item.status === "due");
  const inside = (
    <span className={c("pin")}>
      <span className={c("hd")}>
        <span><b>{paperTitle(page, h)}</b><i>{h.name && isPaper(h.type) ? `${t.types[h.type]}, ` : ""}{line(h)}</i></span>
        <strong>{value}</strong>
      </span>
      <Foot h={h} />
      {h.expected_profit && !matured ? <span className={c("atend")}>{card.atEnd(day.date(h.ends_on!, h, true))}<b>{f.taka((h.expected_own ?? 0) + h.expected_profit)}</b></span> : null}
      {h.missing ? <span className={c("lack")}><Plus aria-hidden="true" size={16} />{card.missing[h.missing]}</span> : null}
      {days > 40 ? <span className={c("lack")}><Pencil aria-hidden="true" size={15} />{card.old(f.digits(days))}</span> : null}
    </span>
  );
  if (still) return <div className={c(`pp ${h.type}`)}>{inside}</div>;
  return <button className={c(`pp ${h.type}`)} onClick={() => open({ id: h.id, kind: matured ? "mature" : "paper" })} type="button">{inside}</button>;
}

/** A finished paper keeps its place in the story, with a seal on it. */
export function FinishedPaper({ h }: { h: HoldingView }) {
  const page = useMoneyPage();
  const { f, t } = page;
  const profit = h.profit ?? 0;
  const own = h.type === "dps" ? payments(h).filter((item) => item.status === "ok").reduce((sum, item) => sum + item.amount, 0) : h.amount;
  return (
    <div className={c(`pp old ${h.type}`)}>
      <span className={c("pin")}>
        <span className={c("hd")}>
          <span><b>{paperTitle(page, h)}</b><i>{h.name ? `${t.types[h.type]}, ` : ""}{h.start_on ? `${f.monthYear(h.start_on)} – ` : ""}{f.monthYear(h.closed_on!)}</i></span>
          <strong>{f.taka(own)}</strong>
        </span>
        <span className={c("ft")}><span>{profit < 0 ? t.journey.less : t.journey.profit} <b>{profit < 0 ? "" : "+"}{f.taka(Math.abs(profit))}</b></span></span>
      </span>
      <span className={c("seal")}>{t.complete}</span>
    </div>
  );
}

/** What is expected at the end: own money and profit are never mixed. */
export function EndSplit({ own, profit, tax }: { own: number; profit: number; /** In percent, already taken off. Unknown for a certificate, which has its own. */ tax?: number }) {
  const { f, t } = useMoneyPage();
  return (
    <div className={c("split2")}>
      <p>{t.paper.expected} <b>{f.taka(own + profit)}</b></p>
      <Split gold part={own / (own + profit || 1)} />
      <div><span>{t.paper.ownMoney} <b>{f.taka(own)}</b></span><span className={c("gd")}>{t.paper.profitTaxed(tax ? f.number(tax) : "")} <b>{f.taka(profit)}</b></span></div>
    </div>
  );
}

/** A row on the road ahead. */
export function DateRow({ back, h, item }: { back: Sheet; h: HoldingView; item: ScheduleItem }) {
  const { f, open, t } = useMoneyPage();
  const days = useDay();
  return (
    <li className={c(`${h.type} ${item.kind}`)}>
      <button onClick={() => open({ back, id: h.id, key: item.key, kind: "date" })} type="button">
        <i>{days.date(item.on, h)}</i><b>{t.itemName(nameOf(t, h), h.type, item)}</b><strong>{item.kind === "pay" ? "" : "+"}{f.taka(item.amount)}</strong>
      </button>
    </li>
  );
}

export const More = ({ children }: { children: ReactNode }) => <summary>{children}<ChevronRight aria-hidden="true" size={16} /></summary>;

/** Text with *bold* and _owed_ words. */
export const Rich = ({ text }: { text: string }) => text.split(/(\*[^*]+\*|_[^_]+_)/).map((part, index) => part.length < 2 ? part : part[0] === "*" ? <b key={index}>{part.slice(1, -1)}</b> : part[0] === "_" ? <em key={index}>{part.slice(1, -1)}</em> : part);

export const usePaperById = () => {
  const { view } = useMoneyPage();
  return (id: string) => allPapers(view).find((holding) => holding.id === id);
};
