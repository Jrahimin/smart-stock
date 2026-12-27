export type GoldValuationDraft = { amount: string; grams: number; note: string };

// From the gold page to Zakat. Keeps personal amounts out of URLs, analytics and saved balances.
let pending: GoldValuationDraft | null = null;
export function offerGoldDraft(draft: GoldValuationDraft | null) {
  pending = draft;
}

export function takeGoldDraft() {
  const draft = pending;
  pending = null;
  return draft;
}
