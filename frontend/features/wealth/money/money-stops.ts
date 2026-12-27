import { datesAhead, datesToConfirm, maturedNow, type Dated } from "./money-ahead";
import type { HoldingType, HoldingView, Milestone, MoneyView, Place, ScheduleItem } from "./money-types";

/** What a day on the line means. Only "past" has been confirmed; "put" moves the owner's own money, "pay" goes to a lender. */
export type StopState = "past" | "today" | "ask" | "put" | "pay" | "in" | "mark";
/** How the picture tells that day. */
export type Scene = "all" | "coins" | "flow" | "free" | "one" | "ring" | "stacks";
export type Stop = {
  day?: Milestone;
  holding?: HoldingView;
  id: string;
  item?: ScheduleItem;
  on: string;
  place?: Place;
  scene: Scene;
  state: StopState;
};
export type Thing = { type: HoldingType; value: number | null };

const ORDER: HoldingType[] = ["cash", "dps", "fdr", "sanchayapatra", "gold", "stock", "property", "other"];
const DAY_SCENE: Record<Milestone["kind"], Scene> = {
  extra: "one", finished: "stacks", first: "coins", half: "ring", half_loan: "ring", lakh: "coins", opened: "one", renewed: "one",
};

/** Everything the owner has, one object for each kind. A loan is not something one has, so it is never here. */
export function thingsOf(view: MoneyView): Thing[] {
  return ORDER.flatMap((type) => {
    const mine = view.holdings.filter((holding) => holding.type === type);
    if (!mine.length) return [];
    const known = mine.filter((holding) => holding.value !== null);
    return [{ type, value: known.length ? known.reduce((sum, holding) => sum + holding.value!, 0) : null }];
  });
}

const milestone = (view: MoneyView, day: Milestone, state: StopState): Stop => ({
  day, holding: [...view.holdings, ...view.finished].find((holding) => holding.id === day.holding_id),
  id: `${day.holding_id}/${day.kind}/${day.on}/${day.value}`, on: day.on, scene: DAY_SCENE[day.kind], state,
});

function dated({ holding, item }: Dated, state?: StopState): Stop {
  const end = item.kind === "mature";
  return {
    holding, id: `${holding.id}/${item.key}`, item, on: item.on,
    scene: end ? (holding.rate ? "stacks" : "one") : item.last ? "free" : "flow",
    state: state ?? (item.kind !== "pay" ? "in" : item.last ? "mark" : holding.type === "loan" ? "pay" : "put"),
  };
}

const byDay = (a: Stop, b: Stop) => a.on.localeCompare(b.on);

/** What happened and what still waits for an answer, oldest first. */
export const doneStops = (view: MoneyView): Stop[] => [
  ...(view.journey?.days ?? []).map((day) => milestone(view, day, "past")),
  ...[...datesToConfirm(view), ...maturedNow(view)].map((date) => dated(date, "ask")),
].sort(byDay);

export const todayStop = (view: MoneyView): Stop => ({ id: "today", on: view.today, scene: "all", state: "today" });

/** Every day ahead, soonest first. Dates and amounts all come from the backend. */
export function aheadStops(view: MoneyView): Stop[] {
  const next = view.journey?.next;
  return [
    ...datesAhead(view).map((date) => dated(date)),
    ...(next ? [milestone(view, next, "mark")] : []),
    ...view.places.filter((place) => place.on > view.today).map((place): Stop => ({ id: `place/${place.on}/${place.name}`, on: place.on, place, scene: "all", state: "mark" })),
  ].sort(byDay);
}

export const paidOf = (holding: HoldingView) => holding.schedule.filter((item) => item.kind === "pay" && item.status === "ok");

/** The two stacks of a day money comes back: the owner's own, and the profit that is new. */
export function stacksOf({ day, holding, item }: Stop) {
  if (item) return { gain: item.amount - item.own, own: item.own };
  const own = holding?.type === "dps" ? paidOf(holding).reduce((sum, paid) => sum + paid.amount, 0) : holding?.amount ?? 0;
  return { gain: Math.max(0, day?.value ?? 0), own };
}

/** One coin for one instalment. */
export const coinsOf = ({ day, holding }: Stop) => (day?.kind === "lakh" && holding?.amount ? Math.max(1, Math.ceil(day.value / holding.amount)) : 1);

/** How long money in hand lasts at this spending: days when short, then months, then years. */
export function lastsFor(cash: number, monthly: number) {
  const months = cash / monthly;
  if (months < 2) return { count: Math.round(months * 30), unit: "day" as const };
  if (months < 24) return { count: Math.floor(months), unit: "month" as const };
  return { count: Math.floor(months / 12), unit: "year" as const };
}
