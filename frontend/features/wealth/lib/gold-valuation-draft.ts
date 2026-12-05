export type GoldValuationDraft = { amount: string; grams: number; note: string };

// Keep personal amounts out of URLs, analytics and saved balances.
let pending: (GoldValuationDraft & { target: "snapshot" | "zakat" }) | null = null;
export function offerGoldDraft(target: "snapshot" | "zakat", draft: GoldValuationDraft | null) {
  pending = draft && { ...draft, target };
}

export function takeGoldDraft(target: "snapshot" | "zakat") {
  const draft = pending;
  pending = null;
  return draft?.target === target ? draft : null;
}
