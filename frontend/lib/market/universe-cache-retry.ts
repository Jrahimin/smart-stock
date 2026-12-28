import { BackendApiError } from "@/lib/api/backend-api-client";

export const UNIVERSE_CACHE_WARM_RETRY_DELAY_MS = 20_000;

export function isUniverseCacheWarming(error: unknown): boolean {
  return error instanceof BackendApiError && error.status === 503;
}

export function shouldRetryUniverseCache(failureCount: number, error: Error): boolean {
  if (isUniverseCacheWarming(error)) {
    return failureCount < 1;
  }
  return false;
}

export const PULSE_BLIP_RETRY_DELAY_MS = 1_500;

/** Pulse also retries once, quickly, after a dropped connection or server error. */
export function shouldRetryPulse(failureCount: number, error: Error): boolean {
  if (isUniverseCacheWarming(error)) {
    return shouldRetryUniverseCache(failureCount, error);
  }
  const clientError = error instanceof BackendApiError && error.status < 500;
  return !clientError && failureCount < 1;
}

export function pulseRetryDelayMs(_failureCount: number, error: Error): number {
  return isUniverseCacheWarming(error) ? UNIVERSE_CACHE_WARM_RETRY_DELAY_MS : PULSE_BLIP_RETRY_DELAY_MS;
}
