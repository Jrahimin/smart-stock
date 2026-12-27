import type { GoldPurity, Holding, HoldingType, MoneyChange, MoneyEvent, MoneyFacts, MoneyView } from "./money-types";

const STORAGE_KEY = "my-money-v1";
const EMPTY: MoneyFacts = { events: [], holdings: [], places: [] };

const FACTS = [
  "id", "type", "name", "amount", "balance", "start_on", "start_approx", "months", "annual_rate", "promised_total", "tax_rate",
  "payout_months", "certificate_type", "gold_ana", "gold_purity", "from_portfolio", "institution", "account_no", "note", "size", "cost", "auto_renew", "noted_on", "checked_at", "added_on",
  "past_unchecked", "renewed_from_id", "version",
] as const satisfies ReadonlyArray<keyof Holding>;

/** A holding without the figures worked out from it, ready to be sent back. */
export function factsOfHolding(holding: Holding): Holding {
  return Object.fromEntries(FACTS.map((key) => [key, holding[key]])) as Holding;
}

export function factsOf(view: MoneyView): MoneyFacts {
  return { events: view.events, holdings: [...view.holdings, ...view.finished].map(factsOfHolding), places: view.places };
}

export function newId() {
  // crypto.randomUUID is missing on some older phones.
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = [...bytes].map((byte) => byte.toString(16).padStart(2, "0")).join("");
  return [hex.slice(0, 8), hex.slice(8, 12), hex.slice(12, 16), hex.slice(16, 20), hex.slice(20)].join("-");
}

export function newHolding(type: HoldingType, today: string, facts: Partial<Holding> = {}): Holding {
  return {
    account_no: "", added_on: today, amount: null, annual_rate: null, auto_renew: null, balance: null, cost: null, certificate_type: null, checked_at: null,
    from_portfolio: false, gold_ana: null, gold_purity: "22k", id: newId(), institution: "", months: null, name: "", note: "", noted_on: null,
    past_unchecked: false, payout_months: 0, promised_total: null, renewed_from_id: null, size: "", start_approx: false, start_on: null,
    tax_rate: 10, type, version: 0, ...facts,
  };
}

const PRIVATE = ["account_no", "institution", "note"] as const;
/** A visitor's numbers and notes stay in this browser: the backend works out the figures without them. */
export const withoutPrivate = (facts: MoneyFacts): MoneyFacts => ({ ...facts, holdings: facts.holdings.map((holding) => ({ ...holding, account_no: "", institution: "", note: "" })) });
export function withPrivate(view: MoneyView, facts: MoneyFacts): MoneyView {
  const kept = new Map(facts.holdings.map((holding) => [holding.id, Object.fromEntries(PRIVATE.map((key) => [key, holding[key] ?? ""]))]));
  const back = (holdings: MoneyView["holdings"]) => holdings.map((holding) => ({ ...holding, ...kept.get(holding.id) }));
  return { ...view, finished: back(view.finished), holdings: back(view.holdings) };
}

export const isGoldPurity = (value: string): value is GoldPurity => value === "22k" || value === "21k" || value === "18k";

const eventId = (event: { holding_id: string; key: string }) => `${event.holding_id}/${event.key}`;

/** The same change the backend makes for an account, on the facts kept in this browser. */
export function applyChange(facts: MoneyFacts, change: MoneyChange): MoneyFacts {
  const removed = new Set(change.remove);
  const holdings = new Map(facts.holdings.filter((item) => !removed.has(item.id)).map((item) => [item.id, item]));
  for (const holding of change.holdings ?? []) holdings.set(holding.id, { ...factsOfHolding(holding), version: 0 });
  const events = new Map(facts.events.filter((event) => holdings.has(event.holding_id)).map((event) => [eventId(event), event]));
  for (const event of change.events ?? []) {
    if (event.status) events.set(eventId(event), { amount: 0, ...event } as MoneyEvent);
    else events.delete(eventId(event));
  }
  return { events: [...events.values()], holdings: [...holdings.values()], places: change.places ?? facts.places };
}

/** The change that brings back exactly what was there before. */
export function reverseChange(before: MoneyFacts, change: MoneyChange): MoneyChange {
  const holdings = new Map(before.holdings.map((item) => [item.id, item]));
  const events = new Map(before.events.map((event) => [eventId(event), event]));
  const removed = new Set(change.remove);
  const touched = (change.holdings ?? []).map((item) => item.id);
  const added = new Set(touched.filter((id) => !holdings.has(id)));
  return {
    events: [
      ...(change.events ?? []).filter((event) => !added.has(event.holding_id)).map((event) => events.get(eventId(event)) ?? { holding_id: event.holding_id, key: event.key }),
      ...before.events.filter((event) => removed.has(event.holding_id)),
    ],
    holdings: [...touched, ...removed].flatMap((id) => holdings.get(id) ?? []),
    remove: [...added],
    ...(change.places ? { places: before.places } : {}),
  };
}

/** The backend refuses a change made from an outdated copy, so every paper carries the version last seen. */
export function withVersions(change: MoneyChange, view: MoneyView | undefined): MoneyChange {
  const versions = new Map([...(view?.holdings ?? []), ...(view?.finished ?? [])].map((item) => [item.id, item.version]));
  return { ...change, holdings: change.holdings?.map((item) => ({ ...item, version: versions.get(item.id) ?? 0 })) };
}

export function readGuestFacts(): MoneyFacts {
  try {
    const saved = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? "null") as Partial<MoneyFacts> | null;
    return saved && Array.isArray(saved.holdings) ? { ...EMPTY, ...saved } : EMPTY;
  } catch {
    return EMPTY;
  }
}

export function writeGuestFacts(facts: MoneyFacts) {
  if (facts.holdings.length || facts.places.length) window.localStorage.setItem(STORAGE_KEY, JSON.stringify(facts));
  else window.localStorage.removeItem(STORAGE_KEY);
}
