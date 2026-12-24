"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";

import { useDebouncedValue } from "@/features/wealth/hooks/use-debounced-value";
import type { CalculateCertificateRequest, CertificateRates } from "@/features/wealth/types/sanchayapatra-types";
import { BackendApiError } from "@/lib/api/backend-api-client";
import { calculateCertificate, getCertificateRates } from "@/lib/api/sanchayapatra-api";

export function useCertificateRates(initial: CertificateRates | null) {
  return useQuery({
    queryKey: ["wealth", "sanchayapatra", "rates"],
    queryFn: getCertificateRates,
    initialData: initial ?? undefined,
    staleTime: 5 * 60_000,
  });
}

/** Asks for one purchase. Pass null when the answer is already known, so nothing is sent. */
export function useCertificateCalculation(request: CalculateCertificateRequest | null) {
  const settled = useDebouncedValue(request ? JSON.stringify(request) : null, 180);
  const query = useQuery({
    queryKey: ["wealth", "sanchayapatra", "calculate", settled],
    queryFn: ({ signal }) => calculateCertificate(JSON.parse(settled!) as CalculateCertificateRequest, signal),
    enabled: settled !== null,
    placeholderData: keepPreviousData,
    retry: (count, error) => !(error instanceof BackendApiError) && count < 1,
    staleTime: 5 * 60_000,
  });
  const current = request !== null && settled === JSON.stringify(request);
  return {
    data: query.data,
    /** True once the answer belongs to what is on screen now. */
    settled: current && query.isSuccess && !query.isPlaceholderData,
    errorCode: current && query.isError ? (query.error instanceof BackendApiError ? query.error.code ?? "FAILED" : "FAILED") : null,
    refetch: query.refetch,
  };
}
