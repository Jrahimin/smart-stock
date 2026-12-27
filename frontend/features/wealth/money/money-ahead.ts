import { addDays, dayParts, daysBetween } from "./money-format";
import type { HoldingView, MoneyView, ScheduleItem } from "./money-types";

/** Sorting and adding up dates the backend already worked out. No new dates or amounts are made here. */
export type Dated = { holding: HoldingView; item: ScheduleItem };

/** An FDR that renews itself: nothing comes to hand on its last day. */
export const staysIn = (holding: Pick<HoldingView, "auto_renew">) => holding.auto_renew === true;

/** All dates still ahead, soonest first. A maturity comes after a payment on the same day. */
export const datesAhead = (view: MoneyView): Dated[] =>
  view.holdings
    .flatMap((holding) => holding.schedule.filter((item) => item.status === "ahead").map((item) => ({ holding, item })))
    .sort((a, b) => a.item.on.localeCompare(b.item.on) || Number(a.item.kind === "mature") - Number(b.item.kind === "mature"));

/** Passed dates that need an answer today. Maturities ask in their own card. */
export const datesToConfirm = (view: MoneyView): Dated[] =>
  view.holdings
    .flatMap((holding) => holding.schedule
      .filter((item) => item.status === "due" && item.kind !== "mature" && !(item.ask_again_on && item.ask_again_on > view.today))
      .map((item) => ({ holding, item })))
    .sort((a, b) => a.item.on.localeCompare(b.item.on));

export const maturedNow = (view: MoneyView): Dated[] =>
  view.holdings.flatMap((holding) => holding.schedule.filter((item) => item.kind === "mature" && item.status === "due").map((item) => ({ holding, item })));

export function sumUntil(dates: Dated[], until: string) {
  const found = { comes: 0, dates: dates.filter(({ item }) => item.on <= until), dps: 0, emi: 0, goes: 0, own: 0, profit: 0 };
  for (const { holding, item } of found.dates) {
    if (item.kind === "pay") {
      found[holding.type === "loan" ? "emi" : "dps"] += item.amount;
      found.goes += item.amount;
    } else if (item.kind !== "mature" || !staysIn(holding)) {
      found.own += item.own;
      found.profit += item.amount - item.own;
      found.comes += item.amount;
    }
  }
  return found;
}

/** Monthly payments without a date. One falls in any month, but nobody told us which day. */
export function undated(view: MoneyView) {
  const papers = view.holdings.filter((holding) => (holding.type === "dps" || holding.type === "loan") && holding.amount && !holding.start_on);
  const monthly = (holding: HoldingView) => holding.type === "loan" ? Math.min(holding.amount!, holding.value ?? holding.amount!) : holding.amount!;
  return { amount: papers.reduce((sum, holding) => sum + monthly(holding), 0), papers };
}

/** Money needed before the next money arrives, or null when nothing is due before that. */
export function needBeforeMoney(dates: Dated[]) {
  const first = dates.find(({ holding, item }) => item.kind !== "pay" && !(item.kind === "mature" && staysIn(holding)));
  if (!first) return null;
  const amount = dates.filter(({ item }) => item.kind === "pay" && item.on < first.item.on).reduce((sum, { item }) => sum + item.amount, 0);
  return amount ? { amount, on: first.item.on } : null;
}

/** What a DPS holds or a loan still owes on a day ahead, if every date goes to plan. */
export function valueOn(holding: HoldingView, day: string) {
  const reached = holding.schedule.filter((item) => item.kind === "pay" && item.status === "ahead" && item.on <= day).at(-1);
  return reached?.after ?? holding.value ?? 0;
}

/** Eid al-Adha in Bangladesh, by calculation. The moon decides, so the page says "approx.". */
const EID_AL_ADHA = ["2027-05-17", "2028-05-06", "2029-04-25"];

/** Two days many people plan for, when there is still something on the way then. */
export function daysToVisit(view: MoneyView): Array<{ kind: "eid" | "yearEnd"; on: string }> {
  const [year] = dayParts(view.today);
  const eid = EID_AL_ADHA.find((day) => day > view.today);
  // In the last weeks of a year its end is too near to be worth a visit.
  const yearEnd = daysBetween(view.today, `${year}-12-31`) < 45 ? `${year + 1}-12-31` : `${year}-12-31`;
  return [...(eid ? [{ kind: "eid" as const, on: eid }] : []), { kind: "yearEnd" as const, on: yearEnd }];
}

/** Alarms count from midnight of the day: 9 AM a day before a payment; a week before a maturity and on the day. */
const alarms = (item: ScheduleItem) => (item.kind === "pay" ? ["-PT15H"] : item.kind === "mature" ? ["-P6DT15H", "PT9H"] : ["PT9H"]);

/** A calendar file any phone can open, with every date still ahead. */
export function calendarFile(dates: Dated[], title: (date: Dated) => string) {
  const compact = (iso: string) => iso.replaceAll("-", "");
  const escape = (text: string) => text.replace(/([\\;,])/g, "\\$1");
  return [
    "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//StockWealth BD//My Money//EN",
    ...dates.flatMap((date) => [
      "BEGIN:VEVENT", `UID:${date.holding.id}-${date.item.key.replace(":", "-")}@stockwealthbd.com`, `DTSTAMP:${compact(date.holding.added_on)}T000000Z`,
      `DTSTART;VALUE=DATE:${compact(date.item.on)}`, `DTEND;VALUE=DATE:${compact(addDays(date.item.on, 1))}`, `SUMMARY:${escape(title(date))}`,
      ...alarms(date.item).flatMap((trigger) => ["BEGIN:VALARM", "ACTION:DISPLAY", `DESCRIPTION:${escape(title(date))}`, `TRIGGER:${trigger}`, "END:VALARM"]), "END:VEVENT",
    ]),
    "END:VCALENDAR", "",
  ].join("\r\n");
}
