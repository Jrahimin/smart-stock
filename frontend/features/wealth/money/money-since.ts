import type { MoneyView } from "./money-types";

/** What each thing was worth on a day this page was open. */
export type SeenDay = { on: string; values: Record<string, number> };
export type Seen = SeenDay & { earlier: SeenDay | null; owner: string };
export const SEEN = "my-money-seen";

/** Takes away what this browser remembers about an owner's amounts. */
export function forgetSeen(owner: string) {
  try {
    if ((JSON.parse(window.localStorage.getItem(SEEN) ?? "null") as Seen | null)?.owner === owner) window.localStorage.removeItem(SEEN);
  } catch {
    // Nothing is kept in a browser that keeps nothing.
  }
}

/** A loan is not something one has, and nothing is known of a paper whose dates are still to be checked. */
const known = (view: MoneyView) =>
  view.holdings.filter((holding) => holding.type !== "loan" && holding.value !== null && !holding.schedule.some((item) => item.status === "unchecked"));

export const valuesOf = (view: MoneyView): SeenDay["values"] => Object.fromEntries(known(view).map((holding) => [holding.id, holding.value!]));

/**
 * How much more there is than on that day. Adding a thing one already had, or deleting one, makes nobody richer or poorer,
 * so only what was here then counts, with whatever its money has turned into.
 */
export function changeSince({ on, values }: SeenDay, view: MoneyView) {
  const paidOut = view.finished.some((holding) => holding.closed_on && holding.closed_on >= on && holding.id in values);
  const bought = new Set(view.events.filter((event) => event.key === "open").map((event) => event.holding_id));
  const now = known(view).reduce((sum, holding) => {
    if (holding.id in values) return sum + holding.value! - values[holding.id];
    // Bought or renewed with money that was here, or the first cash of a paper that ended.
    return bought.has(holding.id) || (holding.type === "cash" && paidOut) ? sum + holding.value! : sum;
  }, 0);
  return view.finished.reduce((sum, holding) => sum - (values[holding.id] ?? 0), now);
}
