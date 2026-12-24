import { getWealthToolsLanguage } from "@/features/wealth/wealth-tools-language";
import type { AppLocale } from "@/lib/locale/app-locale";
import { DEFAULT_LOCALE } from "@/lib/locale/app-locale";

export function getCalculatorAccountIdentifierLabel(
  toolSlug: string,
  locale: AppLocale = DEFAULT_LOCALE,
): string | null {
  const labels = getWealthToolsLanguage(locale).common.accountIdentifiers;
  return labels[toolSlug] ?? null;
}
