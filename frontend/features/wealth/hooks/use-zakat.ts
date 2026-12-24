"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";

import type { ZakatInputs } from "@/features/wealth/types/zakat-types";
import { calculateZakat } from "@/lib/api/wealth-api";

/**
 * The nisab and the answer both come from the backend. Null inputs mean something typed cannot be read.
 * `example` travels with the answer, so an example is never shown as the visitor's own.
 */
export function useZakat(inputs: ZakatInputs | null, example: boolean) {
  return useQuery({
    queryKey: ["wealth", "zakat", inputs, example],
    queryFn: async () => ({ ...(await calculateZakat(inputs!)), example }),
    enabled: inputs !== null,
    placeholderData: keepPreviousData,
    staleTime: 30_000,
  });
}
