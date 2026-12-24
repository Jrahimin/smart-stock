"use client";

import { useAuth } from "@/features/auth/context/auth-context";
import { appendLocalScenarioTitle } from "@/features/wealth/lib/local-money-snapshot";
import type { WealthToolSlug } from "@/features/wealth/types/wealth-types";
import { saveWealthScenario } from "@/lib/api/wealth-api";

/** Keeps a calculation: in the account when signed in, and always in this browser's list. */
export function useSaveScenario(slug: WealthToolSlug, title: string) {
  const { isAuthenticated } = useAuth();
  return async (input: Record<string, unknown>, output: Record<string, unknown>) => {
    if (isAuthenticated) {
      await saveWealthScenario({ scenario_type: "TOOL", slug, title, input_json: input, output_json: output });
    }
    appendLocalScenarioTitle(title);
  };
}
