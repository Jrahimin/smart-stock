"use client";

import { useQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";

import { useAuth } from "@/features/auth/context/auth-context";
import { readLocalMoneySnapshot } from "@/features/wealth/lib/local-money-snapshot";
import { getMoneySnapshot } from "@/lib/api/wealth-api";

import { applyChange, readGuestFacts, writeGuestFacts } from "./money-facts";
import { papersFromOldSnapshot } from "./money-old";
import { forgetSeen } from "./money-since";
import type { MoneyFacts, MoneyView } from "./money-types";

const SEEN_KEY = "my-money-old-seen";
const EMPTY: MoneyFacts = { events: [], holdings: [], places: [] };

/** Papers waiting to be moved in: from this browser after a login, and from the old Money Snapshot. */
export function useMoving(view: MoneyView | undefined) {
  const { isLoading, user } = useAuth();
  const owner = user?.id ?? "guest";
  const [answered, setAnswered] = useState(0);
  const ready = !isLoading && Boolean(view);
  const seen = ready && window.localStorage.getItem(`${SEEN_KEY}:${owner}`) !== null;
  const account = useQuery({ enabled: ready && Boolean(user) && !seen, queryFn: getMoneySnapshot, queryKey: ["my-money-old", owner, answered], retry: false });

  const today = view?.today;
  // "answered" is listed so that the browser is read again after an answer.
  const old = useMemo(() => {
    if (!ready || seen || !today) return { again: 0, holdings: [] };
    const local = readLocalMoneySnapshot();
    const saved = account.data && (account.data.assets.length || account.data.liabilities.length) ? account.data : local;
    return papersFromOldSnapshot(saved, today);
  }, [ready, seen, today, account.data, answered]);
  const browser = ready && user ? readGuestFacts() : EMPTY;

  return {
    browser, old,
    /** The old list is offered once. From this browser only the papers dealt with go; the rest stay and are offered again. */
    close(source: "browser" | "old", done: string[]) {
      if (source === "browser") {
        writeGuestFacts({ ...applyChange(readGuestFacts(), { remove: done }), places: [] });
        forgetSeen("guest");
      } else window.localStorage.setItem(`${SEEN_KEY}:${owner}`, "1");
      setAnswered((count) => count + 1);
    },
  };
}
export type Moving = ReturnType<typeof useMoving>;
