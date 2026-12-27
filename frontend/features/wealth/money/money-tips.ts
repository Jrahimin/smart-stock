import { datesAhead, staysIn } from "./money-ahead";
import { slotOf, type Ask } from "./money-asks";
import { moneyOn } from "./money-flow";
import { addDays, daysBetween } from "./money-format";
import { lastsFor, thingsOf } from "./money-stops";
import type { HoldingType, HoldingView, MoneyView, ScheduleItem } from "./money-types";

/** Something true and useful, found by adding up what the backend worked out. Never advice, never a guess about income. */
export type Tip =
  | { amount: number; help?: { days: number; holding: HoldingView }; kind: "short"; on: string }
  | { days: number; holding: HoldingView; item: ScheduleItem; kind: "ends" }
  | { count: number; holding: HoldingView; kind: "free" | "grows" }
  | { kind: "most"; percent: number; type: HoldingType }
  | { kind: "lasts"; lasts: ReturnType<typeof lastsFor>; spend: number }
  | { ask: Ask; holding: HoldingView; kind: "ask" };

const LOOK = 180;

/** The first day in the next months when cash would not cover what falls due, if no new income came. */
export function shortfall(view: MoneyView): Extract<Tip, { kind: "short" }> | null {
  const dates = datesAhead(view).filter(({ item }) => item.on <= addDays(view.today, LOOK));
  for (const on of new Set(dates.filter(({ item }) => item.kind === "pay").map(({ item }) => item.on))) {
    const { extra } = moneyOn(view, on);
    if (extra <= 0) continue;
    const help = datesAhead(view).find(({ holding, item }) => item.on > on && item.kind !== "pay" && !(item.kind === "mature" && staysIn(holding)) && daysBetween(on, item.on) <= 60);
    return { amount: extra, help: help && { days: daysBetween(on, help.item.on), holding: help.holding }, kind: "short", on };
  }
  return null;
}

/** Facts first, then what one more answer would show. */
export function tipsOf(view: MoneyView, spend: number | null): Tip[] {
  const tips: Tip[] = [];
  const short = shortfall(view);
  if (short) tips.push(short);
  const left = (holding: HoldingView) => holding.schedule.filter((item) => item.kind === "pay" && item.status === "ahead").length;
  for (const { holding, item } of datesAhead(view)) {
    const days = daysBetween(view.today, item.on);
    if (item.kind === "mature" && holding.type !== "dps" && days <= 90) tips.push({ days, holding, item, kind: "ends" });
  }
  for (const holding of view.holdings) if (holding.type === "loan" && holding.ends_on && left(holding)) tips.push({ count: left(holding), holding, kind: "free" });
  const things = thingsOf(view);
  const most = [...things].sort((a, b) => (b.value ?? 0) - (a.value ?? 0))[0];
  if (things.length > 2 && most.value && most.value >= view.totals.have / 2) tips.push({ kind: "most", percent: Math.round((most.value / view.totals.have) * 100), type: most.type });
  for (const holding of view.holdings) if (holding.type === "dps" && holding.expected_profit && left(holding)) tips.push({ count: left(holding), holding, kind: "grows" });
  const cash = view.holdings.find((holding) => holding.type === "cash");
  if (cash?.value && spend) tips.push({ kind: "lasts", lasts: lastsFor(cash.value, spend), spend });
  for (const holding of view.holdings) {
    const ask = slotOf(holding, spend);
    if (ask) tips.push({ ask, holding, kind: "ask" });
  }
  return tips;
}
