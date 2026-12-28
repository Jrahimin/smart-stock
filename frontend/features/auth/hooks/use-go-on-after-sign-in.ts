"use client";

import { useRouter, useSearchParams } from "next/navigation";

import { readGuestFacts } from "@/features/wealth/money/money-facts";

function getSafeRedirect(value: string | null) {
  if (!value || !value.startsWith("/") || value.startsWith("//")) {
    return "/";
  }
  if (value === "/dashboard") {
    return "/";
  }
  return value;
}

/** Sends a signed-in person back to the page that asked for an account. */
export function useGoOnAfterSignIn() {
  const router = useRouter();
  const searchParams = useSearchParams();

  // A new account comes here from its email, without a return address: papers waiting in this browser say where to go.
  return () => router.push(getSafeRedirect(searchParams.get("redirect") ?? (readGuestFacts().holdings.length ? "/wealth/snapshot" : null)));
}
