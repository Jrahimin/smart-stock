import { normalizeMoneyInput } from "@/features/wealth/lib/normalize-money-input";

export const MAX_SAVINGS_AMOUNT = 1_000_000_000_000;

/** Reads what a person typed, in Bangla or English digits. Returns null for anything that is not a usable number. */
export function parseSavingsNumber(raw: string, { min = 0, max = MAX_SAVINGS_AMOUNT }: { min?: number; max?: number } = {}) {
  const text = normalizeMoneyInput(raw).replace(/[৳%]/g, "").replace(/^[−–]/, "-");
  if (!/^-?(\d+\.?\d*|\.\d+)$/.test(text)) return null;
  const value = Number(text);
  return Number.isFinite(value) && value >= min && value <= max ? value : null;
}

/** Keeps the saved format unchanged: a preset for 10 and 15, otherwise a custom rate. */
export function savedTax(taxRate: number) {
  return taxRate === 10 || taxRate === 15
    ? { source_tax_preset: String(taxRate) }
    : { source_tax_preset: "custom", source_tax_rate: String(taxRate) };
}

const YEAR_STOPS = [1, 3, 5, 7, 10, 15, 20, 25, 30];

/** Round years to print under a slider, always with both ends, leaving out any that would crowd a neighbour. */
export function yearStops(min: number, max: number) {
  const room = (max - min) * 0.08;
  return YEAR_STOPS.reduce<number[]>((stops, year) => (
    year - stops[stops.length - 1] >= room && max - year >= room ? [...stops, year] : stops
  ), [min]).concat(max > min ? max : []);
}
