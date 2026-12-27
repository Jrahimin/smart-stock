import { backendApiGet, backendApiPost } from "@/lib/api/backend-api-client";
import type {
  MoneySnapshot,
} from "@/features/wealth/types/wealth-types";
import type { ZakatInputs, ZakatResult } from "@/features/wealth/types/zakat-types";
const NO_STORE = { cache: "no-store" } as RequestInit;

export function calculateZakat(inputs: ZakatInputs) {
  return backendApiPost<ZakatResult>("/wealth/tools/zakat/calculate", inputs);
}

export function getMoneySnapshot() {
  return backendApiGet<MoneySnapshot>("/wealth/snapshot", undefined, NO_STORE);
}

export function saveWealthScenario(payload: Record<string, unknown>) {
  return backendApiPost<Record<string, unknown>>("/wealth/scenarios", payload);
}
