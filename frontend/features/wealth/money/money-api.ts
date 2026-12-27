import { backendApiDelete, backendApiGetFresh, backendApiPost, backendApiPut } from "@/lib/api/backend-api-client";

import type { MoneyChange, MoneyFacts, MoneyView } from "./money-types";

// Never kept in the browser cache: this is private.
export const getMoney = () => backendApiGetFresh<MoneyView>("/wealth/money");
/** Works out a visitor's papers. The backend stores nothing. */
export const previewMoney = (facts: MoneyFacts) => backendApiPost<MoneyView>("/wealth/money/preview", facts);
export const changeMoney = (change: MoneyChange) => backendApiPost<MoneyView>("/wealth/money/changes", change);
export const deleteMoney = () => backendApiDelete<null>("/wealth/money");
export const chooseMoneyEmails = (enabled: boolean) => backendApiPut<{ enabled: boolean }>("/wealth/money/emails", { enabled });
export const stopMoneyEmails = (token: string) => backendApiPost<{ enabled: boolean }>("/wealth/money/emails/stop", { token });
