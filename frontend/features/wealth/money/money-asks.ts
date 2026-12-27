import { addMonths, dayParts, firstInstalment, instalmentsBefore, isoDay } from "./money-format";
import type { CertificateType, GoldPurity, Holding, HoldingType, HoldingView } from "./money-types";

export const CERTIFICATES: CertificateType[] = ["three-month-profit", "family-savings", "pensioner-savings", "five-year-bangladesh"];
export const PURITIES: GoldPurity[] = ["22k", "21k", "18k"];

export type AskKey = "bought" | "cost" | "day" | "emi" | "end" | "months" | "name" | "paid" | "purity" | "rate" | "spend" | "start" | "years";
export type AskUnit = "bhori" | "date" | "month" | "percent" | "time" | "year";
/** One question about one thing. Its words are in money-language.ts under the same key. */
export type Ask = {
  /** A typed number, a day from the calendar, or one of a few names. */
  box: "day" | "number" | "pick";
  chips?: number[];
  /** Whether an answer can show its owner something yet. */
  fits?: (h: HoldingView) => boolean;
  key: AskKey;
  known: (h: HoldingView) => boolean;
  max?: number;
  /** Asked only while the thing is being added: its answer cannot be told from the usual one. */
  once?: boolean;
  /** Only after the question before it was skipped. */
  after?: AskKey;
  put: (value: number | string, h: HoldingView, today: string) => Partial<Holding>;
  /** Days are behind us, or still to come. */
  tense?: "ahead" | "past";
  unit?: AskUnit;
};

/** The day of the month on or after tomorrow. */
export function nextOn(today: string, day: number) {
  const [year, month, now] = dayParts(today);
  const at = month + (day > now ? 0 : 1);
  return isoDay(year, at, Math.min(day, dayParts(isoDay(year, at + 1, 0))[2]));
}

const RATE = { box: "number", key: "rate", known: (h) => Boolean(h.annual_rate || h.promised_total), max: 60, put: (value) => ({ annual_rate: Number(value) }), unit: "percent" } satisfies Ask;
const COST: Ask = { box: "number", fits: (h) => !h.from_portfolio, key: "cost", known: (h) => Boolean(h.cost), put: (value) => ({ cost: Number(value) }) };
const NAME: Ask = { box: "pick", key: "name", known: (h) => Boolean(h.name), put: (value) => ({ name: String(value) }) };

/** What may be asked after the first answer, in order. Nothing here is ever needed. */
export const ASKS: Record<HoldingType, Ask[]> = {
  // The spending is not a fact about the money, so it stays on this device: see money-spend.ts.
  cash: [{ box: "number", chips: [15_000, 25_000, 40_000], key: "spend", known: () => false, put: () => ({}) }],
  dps: [
    { box: "number", chips: [6, 12, 24, 36], key: "paid", known: (h) => Boolean(h.start_on), max: 480, put: (value, _, today) => ({ start_approx: true, start_on: firstInstalment(today, Number(value), 1) }), unit: "time" },
    { after: "paid", box: "day", key: "start", known: (h) => Boolean(h.start_on), put: (value) => ({ start_approx: false, start_on: String(value) }), tense: "past" },
    { box: "number", chips: [3, 5, 10], fits: (h) => Boolean(h.start_on), key: "years", known: (h) => Boolean(h.months), max: 40, put: (value) => ({ months: Math.max(1, Math.round(Number(value) * 12)) }), unit: "year" },
    { ...RATE, chips: [8, 9, 10], fits: (h) => Boolean(h.start_on && h.months) },
    // The count already gives the month. The exact day comes last, because it only makes the dates sharper.
    { box: "number", chips: [1, 5, 7, 10, 15], fits: (h) => Boolean(h.start_on), key: "day", known: (h) => Boolean(h.start_on && !h.start_approx), max: 31, put: (value, h, today) => ({ start_approx: false, start_on: firstInstalment(today, instalmentsBefore(today, h.start_on!), Number(value)) }), unit: "date" },
  ],
  fdr: [
    { box: "number", chips: [3, 6, 12, 24], key: "months", known: (h) => Boolean(h.months), max: 480, put: (value) => ({ months: Math.max(1, Math.round(Number(value))) }), unit: "month" },
    // The start is what is kept, so the term has to be known first.
    { box: "day", fits: (h) => Boolean(h.months), key: "end", known: (h) => Boolean(h.start_on), put: (value, h) => ({ start_approx: false, start_on: addMonths(String(value), -h.months!) }), tense: "ahead" },
    { ...RATE, chips: [8, 9, 10, 11], fits: (h) => Boolean(h.start_on && h.months) },
  ],
  gold: [{ box: "pick", key: "purity", known: () => true, once: true, put: (value) => ({ gold_purity: value as GoldPurity }) }, COST],
  loan: [
    { box: "number", chips: [10_000, 20_000, 30_000], key: "emi", known: (h) => Boolean(h.amount), put: (value) => ({ amount: Number(value) }) },
    { box: "number", chips: [1, 5, 7, 10, 15], fits: (h) => Boolean(h.amount), key: "day", known: (h) => Boolean(h.start_on), max: 31, put: (value, _, today) => ({ start_on: nextOn(today, Number(value)) }), unit: "date" },
    { ...RATE, chips: [9, 11, 13], fits: (h) => Boolean(h.amount && h.start_on), known: (h) => h.rate !== null },
  ],
  other: [NAME], property: [NAME],
  sanchayapatra: [
    { box: "day", key: "bought", known: (h) => Boolean(h.start_on), put: (value) => ({ start_on: String(value) }), tense: "past" },
    // The published rate fills itself in. Only a purchase it does not cover is asked about.
    { ...RATE, fits: (h) => Boolean(h.start_on) && h.missing === "rate" },
  ],
  stock: [COST],
};

/** The details worth showing while something is added, in the order the figures need them. Only the amount has to be given. */
export const DETAILS: Record<HoldingType, AskKey[]> = {
  cash: ["spend"], dps: ["paid", "years", "rate"], fdr: ["months", "end", "rate"], gold: ["purity", "cost"], loan: ["emi", "day", "rate"],
  other: ["name"], property: ["name"], sanchayapatra: ["bought"], stock: ["cost"],
};
export type Details = Partial<Record<AskKey, number | string | null>>;
const askOf = (type: HoldingType, key: AskKey) => ASKS[type].find((ask) => ask.key === key)!;

/** The paper with the details given so far. An FDR's last day says nothing until its term is known. */
export function withDetails(h: Holding, given: Details, today: string): Holding {
  return DETAILS[h.type].reduce((paper, key) => {
    const [ask, value] = [askOf(h.type, key), given[key]];
    if (!value || (key === "end" && !paper.months)) return paper;
    return { ...paper, ...ask.put(typeof value === "number" && ["date", "month", "time"].includes(ask.unit ?? "") ? Math.round(value) : value, paper as HoldingView, today) };
  }, h);
}

/** What the details of a paper open, one result each. A result needs every detail before it too. */
export function revealsOf(h: HoldingView, spend: number | null) {
  if (h.from_portfolio) return [];
  const known = (key: AskKey) => (key === "spend" ? Boolean(spend) : key === "bought" ? Boolean(h.start_on) && h.missing !== "rate" : askOf(h.type, key).known(h));
  const keys = DETAILS[h.type];
  return keys.filter((key) => key !== "months" && key !== "purity").map((key) => ({ key, open: keys.slice(0, keys.indexOf(key) + 1).every(known) }));
}
/** Everything it can show is open, so it wears the gold seal. */
export const isSealed = (h: HoldingView, spend: number | null) => {
  const reveals = revealsOf(h, spend);
  return reveals.length > 0 && reveals.every((reveal) => reveal.open);
};

/** The first two answers that cannot both be right. */
export function clashOf(h: HoldingView | undefined, today: string) {
  for (const { key, open } of h ? revealsOf(h, null) : []) {
    const found = open ? clash(askOf(h!.type, key), h, today) : null;
    if (found) return found;
  }
  return null;
}

/** The next question worth asking: not known, not yet answered or skipped, and able to show something. */
export const nextAsk = (h: HoldingView, asked: AskKey[]) =>
  ASKS[h.type].find((ask) => !asked.includes(ask.key) && (ask.once || !ask.known(h)) && (!ask.after || asked.includes(ask.after)) && (ask.fits?.(h) ?? true));

/** The one thing My book asks about a paper, and nothing once it has its seal. `spend` is null until the owner said what a month costs. */
export const slotOf = (h: HoldingView, spend: number | null) =>
  h.closed_on || h.renewal_on || isSealed(h, spend) || (h.type === "cash" && (spend || !h.value)) || (h.type === "loan" && !h.value) ? undefined
    : ASKS[h.type].find((ask) => !ask.once && !ask.after && !ask.known(h) && (ask.fits?.(h) ?? true));

/** An answer that cannot be right together with what is already known. */
export function clash(ask: Ask, h: HoldingView | undefined, today: string): "early" | "interest" | "short" | null {
  if (!h) return null;
  if (ask.key === "years" && h.months && h.start_on && h.months < instalmentsBefore(today, h.start_on)) return "short";
  if (ask.key === "end" && h.start_on && h.start_on > today) return "early";
  if (ask.key === "rate" && h.type === "loan" && !h.ends_on) return "interest";
  return null;
}

/** The first question of each kind: the one figure it cannot do without. */
export const FIRST_CHIPS: Record<HoldingType, number[]> = {
  cash: [10_000, 50_000, 100_000], dps: [1000, 2000, 5000, 10_000], fdr: [50_000, 100_000, 300_000, 500_000], gold: [1, 2, 3, 5], loan: [100_000, 500_000, 1_000_000],
  other: [5000, 20_000, 50_000], property: [2_000_000, 5_000_000, 10_000_000], sanchayapatra: [100_000, 200_000, 500_000, 1_000_000], stock: [50_000, 100_000, 500_000],
};
export const firstFact = (type: HoldingType, value: number): Partial<Holding> =>
  type === "gold" ? { gold_ana: Math.round(value * 1600) / 100 } : type === "loan" ? { balance: value } : { amount: value };
