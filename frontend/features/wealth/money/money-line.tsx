"use client";

import { staysIn } from "./money-ahead";
import { ChevronLeft, ChevronRight, Pause, Play, RotateCcw } from "lucide-react";
import { memo, useEffect, type CSSProperties, type KeyboardEvent } from "react";

import { nameOf, useDay, useMoneyPage } from "./money-context";
import { crossed, isNear, moneyOn, PAST_GAP, placeOf, type DayAhead } from "./money-flow";
import { addDays, dayParts, daysBetween, isoDay } from "./money-format";
import s from "./money-home.module.css";
import { Title } from "./money-stage";
import type { Stop, StopState } from "./money-stops";
import type { HoldingType, MoneyView } from "./money-types";
import type { Walk } from "./use-walk";

/** A tick is only for what has happened. */
const SIGN: Record<StopState, string> = { ask: "?", in: "+", mark: "◆", past: "✓", pay: "−", put: "→", today: "" };
const GHOSTS: HoldingType[] = ["dps", "fdr", "loan"];
const at = (place: number) => ({ "--at": `${place}px` }) as CSSProperties;

/** The strip of days under the picture. The day under the needle is the one the picture shows. */
export function Line({ example = false, view, walk }: { example?: boolean; view: MoneyView; walk: Walk }) {
  const { f, t } = useMoneyPage();
  const words = t.home.line;
  const { day, days, done, end, playing, start, step, stop } = walk;
  const behind = stop.state !== "today";
  const { reel, onScroll, drag } = walk;

  // Dates already passed on the way are filled in.
  useEffect(() => {
    reel.current?.querySelectorAll<HTMLElement>("[data-day]").forEach((node) => node.toggleAttribute("data-gone", node.dataset.day! <= day));
  }, [day, days, reel]);

  if (!days.length && !done.length) {
    return (
      <section aria-label={words.empty} className={`${s.time} ${s.bare}`}>
        <h2>{words.empty}</h2>
        <div>{GHOSTS.map((type) => <p key={type}><u aria-hidden="true">+</u><span><b>{t.types[type]}</b>{t.home.wonder[type]}</span></p>)}</div>
      </section>
    );
  }

  function onKey(event: KeyboardEvent) {
    const by = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
    if (!by) return;
    event.preventDefault();
    step(by);
  }
  const now = behind ? f.date(stop.on, true) : day === view.today ? words.today : f.date(day, true);
  const Icon = playing ? Pause : walk.atEnd ? RotateCcw : Play;
  return (
    <section aria-label={words.title} className={s.time}>
      <div className={s.timeHead}>
        <p aria-live={playing ? "off" : "polite"} className={s.say}>{example ? <span className={`${s.tag} ${s.tagSample}`}>{t.home.example}</span> : null} {behind || !days.length ? words.title : playing && walk.leg ? <Between days={days} from={walk.leg.from} to={walk.leg.to} view={view} /> : <Say day={day} days={days} example={example} view={view} />}</p>
        <div className={s.steps}>
          <button aria-label={t.home.earlier} disabled={walk.atStart} onClick={() => step(-1)} type="button"><ChevronLeft aria-hidden="true" /></button>
          {days.length ? <button className={s.play} onClick={walk.play} type="button"><Icon aria-hidden="true" style={{ "--fill": Icon === RotateCcw ? "none" : "currentColor" } as CSSProperties} />{playing ? words.stop : walk.atEnd ? words.again : words.play}</button> : null}
          <button aria-label={t.home.later} disabled={walk.atEnd} onClick={() => step(1)} type="button"><ChevronRight aria-hidden="true" /></button>
          <button disabled={!behind && day === view.today} onClick={() => walk.onLook(null)} type="button">{words.today}</button>
        </div>
      </div>
      <div className={s.track}>
        <div {...drag} aria-label={words.strip} aria-valuemax={days.length ? daysBetween(view.today, days[days.length - 1].on) : 0} aria-valuemin={-done.length} aria-valuenow={behind ? done.findIndex((item) => item.id === stop.id) - done.length : daysBetween(view.today, day)} aria-valuetext={now} className={s.reel} onKeyDown={onKey} onScroll={onScroll} ref={reel} role="slider" tabIndex={0}>
          <Strip days={days} done={done} end={end} go={walk.goRef} start={start} today={view.today} />
        </div>
        <span aria-hidden="true" className={s.needle}><b>{now}</b></span>
      </div>
    </section>
  );
}

/** Drawn once: moving along it never draws it again. */
const Strip = memo(function Strip({ days, done, end, go, start, today }: { days: DayAhead[]; done: Stop[]; end: number; go: Walk["goRef"]; start: number; today: string }) {
  const { f, t } = useMoneyPage();
  const about = useDay();
  const [year, month] = dayParts(today);
  const months: Array<{ far: boolean; on: string }> = [];
  for (let i = 1; days.length; i += 1) {
    const on = isoDay(year, month + i, 1);
    if (start + placeOf(daysBetween(today, on)) > end) break;
    const far = !isNear(daysBetween(today, on));
    if (!far || dayParts(on)[1] === 1) months.push({ far, on });
  }
  // Names of big days that stand close take turns on two lines.
  let [last, low] = [-999, false];
  // A regular date that would touch its neighbour, or today, becomes a plain small dot.
  const places = days.map(({ on }) => start + placeOf(daysBetween(today, on)));
  let kept = start;
  const small = days.map(({ big }, index) => {
    const tight = !big && (places[index] - kept < 21 || (days[index + 1]?.big && places[index + 1] - places[index] < 25));
    if (!tight) kept = places[index] + (big ? 4 : 0);
    return tight;
  });
  return (
    <div className={s.strip} style={{ "--end": `${end}px`, "--start": `${start}px` } as CSSProperties}>
      {done.map((stop, index) => (
        <button className={`${s.behind} ${stop.state === "ask" ? s.asking : ""}`} key={stop.id} onClick={() => go.current(stop)} style={at(index * PAST_GAP)} tabIndex={-1} type="button">
          <span>{stop.holding?.start_approx ? t.guess(f.monthYear(stop.on)) : f.date(stop.on)}</span><u aria-hidden="true">{SIGN[stop.state]}</u><b><Title stop={stop} /></b>
        </button>
      ))}
      <i className={s.now} style={at(start)} />
      {months.map(({ far, on }) => <span className={dayParts(on)[1] === 1 ? `${s.month} ${s.year}` : s.month} key={on} style={at(start + placeOf(daysBetween(today, on)))}>{far ? f.digits(dayParts(on)[0]) : dayParts(on)[1] === 1 ? f.monthYear(on) : f.shortMonth(dayParts(on)[1])}</span>)}
      {days.map(({ big, on, stop }, index) => {
        const place = places[index];
        const close = big && place - last < 28;
        if (big) {
          low = place - last < 130 && !low;
          last = place;
        }
        return (
          <button aria-label={about.date(on, stop.holding, true)} className={`${s.date} ${s[`date_${stop.state}`]} ${big ? `${s.great} ${close ? s.close : ""}` : small[index] ? s.small : ""} ${big && low ? s.lower : ""}`} data-day={on} key={on} onClick={() => go.current(stop)} style={at(place)} tabIndex={-1} type="button">
            <u aria-hidden="true">{SIGN[stop.state]}</u>{big ? <b><Title stop={stop} /></b> : null}
          </button>
        );
      })}
    </div>
  );
});

/** What regular dates move: into a DPS, to a lender, and in as profit. */
function moved(items: DayAhead["items"]) {
  const sum = (kind: "pay" | "receive", loan?: boolean) => items.filter(({ holding, item }) => item.kind === kind && !item.last && (loan === undefined || (holding.type === "loan") === loan)).reduce((total, { item }) => total + item.amount, 0);
  return { received: sum("receive"), repaid: sum("pay", true), saved: sum("pay", false) };
}

/** While playing: the regular dates on the way to the next big day, added up. */
function Between({ days, from, to, view }: { days: DayAhead[]; from: string; to: string; view: MoneyView }) {
  const { f, t } = useMoneyPage();
  const words = t.home.flow.between;
  const { received, repaid, saved } = moved(days.filter(({ on }) => on > from && on < to).flatMap(({ items }) => items));
  const extra = moneyOn(view, addDays(to, -1)).extra - moneyOn(view, from).extra;
  const parts = [saved ? words.saved(f.taka(saved)) : "", repaid ? words.repaid(f.taka(repaid)) : "", received ? words.received(f.taka(received)) : ""].filter(Boolean);
  return <><b>{words.span(from <= view.today ? t.home.line.today : f.date(from), f.date(to))}</b> {parts.length ? `${parts.join(", ")}${f.stop}` : words.nothing} {extra ? t.home.flow.extra(f.taka(extra)) : ""}</>;
}

/** What the last date did to the money, in one or two plain sentences. */
function Say({ day, days, example, view }: { day: string; days: DayAhead[]; example: boolean; view: MoneyView }) {
  const { f, open, t } = useMoneyPage();
  const words = t.home.flow;
  const last = days.findLast(({ on }) => on <= day);
  if (!last || day <= view.today) return words.hint;
  const { items, on, stop } = last;
  const { received, repaid, saved } = moved(items);
  const extra = moneyOn(view, on).extra - moneyOn(view, addDays(on, -1)).extra;
  const guessed = crossed(view, addDays(on, -1), on).some(({ holding }) => holding.start_approx);
  const lines = [
    stop.item ? "" : null,
    ...items.filter(({ item }) => item.kind === "mature").map(({ holding, item }) => {
      const profit = item.amount - item.own;
      if (staysIn(holding)) return words.renews(nameOf(t, holding) || t.types[holding.type], f.taka(item.amount));
      return words.mature(nameOf(t, holding) || t.types[holding.type], f.taka(item.own), profit > 0 ? f.taka(profit) : null);
    }),
    ...items.filter(({ item }) => item.last).map(({ holding }) => words.last(f.taka(holding.amount))),
    received ? words.receive(f.taka(received)) : null,
    saved ? words.save(f.taka(saved), !extra) : null,
    repaid ? words.repay(f.taka(repaid), !extra) : null,
    extra ? words.extra(f.taka(extra)) : null,
  ].filter(Boolean);
  return (
    <>
      {on === day ? null : `${f.date(on, true)}: `}{stop.item ? null : <><Title stop={stop} />{f.stop} </>}
      {lines.join(" ")}{guessed ? ` (${t.guessed})` : ""}{" "}
      {example ? null : <button className={s.link} onClick={() => open({ kind: "day", on: day })} type="button">{t.home.details}</button>}
    </>
  );
}
