/**
 * Carries one example from page to page while the tab is open. Kept in memory only:
 * nothing is stored and nothing is added to the address.
 */
type Carried = { amount: number; delay?: number; years: number };
const carried: { fdr?: Carried; dps?: Carried; gold?: Carried } = {};

export function carryTo(page: keyof typeof carried, value: Carried) {
  carried[page] = value;
}

export function peekCarried(page: keyof typeof carried) {
  return carried[page];
}

export function clearCarried(page: keyof typeof carried) {
  delete carried[page];
}
