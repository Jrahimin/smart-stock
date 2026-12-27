"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";

import { useAuth } from "@/features/auth/context/auth-context";
import { BackendApiError } from "@/lib/api/backend-api-client";

import { changeMoney, chooseMoneyEmails, deleteMoney, getMoney, previewMoney } from "./money-api";
import { applyChange, factsOf, readGuestFacts, reverseChange, withoutPrivate, withPrivate, withVersions, writeGuestFacts } from "./money-facts";
import { forgetSeen } from "./money-since";
import type { Holding, MoneyChange, MoneyEvent, MoneyFacts, MoneyView } from "./money-types";

const viewOf = async (facts: MoneyFacts) => withPrivate(await previewMoney(withoutPrivate(facts)), facts);
const moneyKey = (userId?: string) => ["my-money", userId ?? "guest"];

/** My Money of the account, or of this browser when nobody is logged in. */
export function useMoneyView(enabled = true) {
  const { isLoading, user } = useAuth();
  return useQuery({
    enabled: enabled && !isLoading,
    queryFn: () => (user ? getMoney() : viewOf(readGuestFacts())),
    queryKey: moneyKey(user?.id),
    // Dates pass and other devices change things, so a page left open looks again when it is opened.
    refetchOnWindowFocus: true,
    staleTime: 60_000,
  });
}

/** Reading and changing My Money. A guest and an account work the same way. */
export function useMoney() {
  const { user } = useAuth();
  const client = useQueryClient();
  const queryKey = moneyKey(user?.id);
  const query = useMoneyView();
  const [reverse, setReverse] = useState<MoneyChange | null>(null);
  const [changes, setChanges] = useState(0);

  const save = useMutation({
    mutationFn: async (change: MoneyChange) => {
      if (user) return changeMoney(withVersions(change, client.getQueryData<MoneyView>(queryKey)));
      const facts = applyChange(readGuestFacts(), change);
      const view = await viewOf(facts);
      writeGuestFacts(facts);
      return view;
    },
    onError: (error) => {
      // Someone changed it on another device: show that first.
      if (error instanceof BackendApiError && error.status === 409) void query.refetch();
    },
    onSuccess: (view) => client.setQueryData(queryKey, view),
  });

  /** Gives back the new view, or null when saving failed. */
  async function change(next: MoneyChange): Promise<MoneyView | null> {
    const before = query.data && factsOf(query.data);
    try {
      const view = await save.mutateAsync(next);
      setReverse(before ? reverseChange(before, next) : null);
      setChanges((count) => count + 1);
      return view;
    } catch {
      return null;
    }
  }

  async function undo() {
    if (!reverse) return null;
    const view = await change(reverse);
    setReverse(null);
    return view;
  }

  async function removeAll() {
    if (user) await deleteMoney();
    else writeGuestFacts({ events: [], holdings: [], places: [] });
    setReverse(null);
    await query.refetch();
    forgetSeen(user?.id ?? "guest");
  }

  async function setEmails(enabled: boolean) {
    await chooseMoneyEmails(enabled);
    client.setQueryData<MoneyView>(queryKey, (view) => view && { ...view, emails: enabled });
  }

  /** How a paper would look before it is saved. */
  const preview = async (holding: Holding, events: MoneyEvent[] = []) => (await previewMoney({ events, holdings: [holding], places: [] })).holdings[0];

  return {
    busy: save.isPending, change, /** How many were saved, to know whether something is still the latest. */ changes, failed: query.isError, isGuest: !user, owner: user?.id ?? "guest", preview, removeAll,
    retry: query.refetch, setEmails, undo, view: query.data,
  };
}
export type Money = ReturnType<typeof useMoney>;
