import { datesAhead, staysIn, type Dated } from "./money-ahead";
import { daysBetween } from "./money-format";
import { aheadStops, thingsOf, type Stop, type Thing } from "./money-stops";
import type { HoldingView, MoneyView } from "./money-types";

/** One day ahead on the strip, with everything that moves on it. */
export type DayAhead = { big: boolean; items: Dated[]; on: string; stop: Stop };

/** The most telling thing of a day gives the day its mark. */
const rank = ({ day, item, state }: Stop) =>
  item?.kind === "mature" ? 0 : item?.last ? 1 : !item ? (day ? 3 : 2) : item.kind === "receive" ? 4 : state === "pay" ? 5 : 6;

export function daysOf(view: MoneyView): DayAhead[] {
  const days = new Map<string, Stop[]>();
  for (const stop of aheadStops(view)) days.set(stop.on, [...(days.get(stop.on) ?? []), stop]);
  return [...days].sort(([a], [b]) => a.localeCompare(b)).map(([on, stops]) => {
    const [stop] = stops.sort((a, b) => rank(a) - rank(b));
    return { big: rank(stop) < 4, items: stops.flatMap(({ holding, item }) => (holding && item ? [{ holding, item }] : [])), on, stop };
  });
}

/**
 * Where the money should be on a day ahead, adding up the dates the backend worked out.
 * Salary and spending are unknown. So cash never falls below zero: what it cannot pay is counted as `extra`, money still to be earned.
 */
export function moneyOn(view: MoneyView, day: string) {
  const held = new Map(view.holdings.map((holding) => [holding.id, holding.value]));
  const cash = view.holdings.find((holding) => holding.type === "cash");
  const known = cash?.value != null;
  const ended = new Set<string>();
  let [hand, extra, moved] = [cash?.value ?? 0, 0, false];
  for (const { holding, item } of datesAhead(view)) {
    if (item.on > day) break;
    moved = true;
    if (item.kind === "pay") {
      const short = known ? Math.min(item.amount, Math.max(0, item.amount - hand)) : 0;
      extra += short;
      hand -= item.amount - short;
      held.set(holding.id, item.after ?? (held.get(holding.id) ?? 0) + (holding.type === "loan" ? 0 : item.amount));
    } else {
      const stays = item.kind === "mature" && staysIn(holding);
      if (stays) held.set(holding.id, item.amount);
      else hand += item.amount;
      if (item.kind === "mature" && !stays) {
        held.set(holding.id, 0);
        ended.add(holding.id);
      }
    }
  }
  if (cash) held.set(cash.id, known || moved ? hand : null);
  const later = { ...view, holdings: view.holdings.map((holding) => ({ ...holding, value: held.get(holding.id) ?? null })) };
  const things: Array<Thing & { over: boolean }> = thingsOf(later).map((thing) => ({ ...thing, over: view.holdings.every((holding) => holding.type !== thing.type || ended.has(holding.id)) }));
  if (!cash && moved) things.unshift({ over: false, type: "cash", value: hand });
  return {
    /** False when nobody told us the cash, so only what moves in or out of it is known. */
    cashKnown: known, extra,
    have: things.reduce((sum, thing) => sum + (thing.value ?? 0), 0),
    owe: later.holdings.reduce((sum, holding) => sum + (holding.type === "loan" ? holding.value ?? 0 : 0), 0),
    things,
  };
}

/** What moves between two days, in the order it happens on the way there. */
export function crossed(view: MoneyView, from: string, to: string): Dated[] {
  const [first, last] = from < to ? [from, to] : [to, from];
  const found = datesAhead(view).filter(({ item }) => item.on > first && item.on <= last);
  return from < to ? found : found.reverse();
}

/** Instalments paid by a day, if every date goes to plan. */
export const paidBy = (holding: HoldingView, day: string) => holding.schedule.filter((item) => item.kind === "pay" && (item.status === "ok" || (item.status === "ahead" && item.on <= day))).length;

/** How much of a paper's way is done on a day. */
export function wayBy(holding: HoldingView, day: string) {
  if (holding.type === "dps" && holding.months) return Math.min(1, paidBy(holding, day) / holding.months);
  if (holding.type !== "fdr" || !holding.start_on || !holding.ends_on) return null;
  return Math.min(1, Math.max(0, daysBetween(holding.start_on, day) / daysBetween(holding.start_on, holding.ends_on)));
}

/* The strip: days behind stand side by side, days ahead keep their true distance. Far years are drawn closer together. */
const [NEAR, WIDE, NARROW] = [730, 5, 1.5];
export const PAST_GAP = 118;
export const placeOf = (days: number) => (days <= NEAR ? days * WIDE : NEAR * WIDE + (days - NEAR) * NARROW);
export const daysAt = (place: number) => Math.max(0, Math.round(place <= NEAR * WIDE ? place / WIDE : NEAR + (place - NEAR * WIDE) / NARROW));
export const isNear = (days: number) => days <= NEAR;
