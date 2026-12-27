import { useCallback, useEffect, useState } from "react";

const KEY = "my-money-spend";

/** What a month costs its owner. It counts in no total, so it is kept on this device only. */
export function useSpend(owner: string) {
  const [spend, setSpend] = useState<number | null>(null);
  useEffect(() => {
    try {
      const saved = JSON.parse(window.localStorage.getItem(KEY) ?? "null") as { amount: number; owner: string } | null;
      setSpend(saved?.owner === owner && saved.amount > 0 ? saved.amount : null);
    } catch {
      // A browser that keeps nothing asks again next time.
    }
  }, [owner]);
  const keep = useCallback((amount: number | null) => {
    setSpend(amount);
    try {
      if (amount) window.localStorage.setItem(KEY, JSON.stringify({ amount, owner }));
      else window.localStorage.removeItem(KEY);
    } catch {
      // Shown until the page is closed.
    }
  }, [owner]);
  return [spend, keep] as const;
}
