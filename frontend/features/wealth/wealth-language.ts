import type { AppLocale } from "@/lib/locale/app-locale";
import { DEFAULT_LOCALE } from "@/lib/locale/app-locale";

type WealthMenuLanguage = {
  ariaLabel: string;
  overview: string;
  globalMarkets: string;
  taxPlanner: string;
  snapshot: string;
  compare: string;
  calculators: string;
  localeSwitcherAria: string;
};

const wealthMenu: Record<AppLocale, WealthMenuLanguage> = {
  en: {
    ariaLabel: "Wealth workspace",
    globalMarkets: "Global Markets",
    overview: "Overview",
    taxPlanner: "Tax Planner",
    snapshot: "My Money",
    compare: "DPS vs FDR",
    calculators: "Calculators",
    localeSwitcherAria: "Wealth Workspace language",
  },
  bn: {
    ariaLabel: "Wealth Workspace",
    globalMarkets: "Global Markets",
    overview: "Overview",
    taxPlanner: "Tax Planner",
    snapshot: "My Money",
    compare: "DPS vs FDR",
    calculators: "Calculators",
    localeSwitcherAria: "Wealth Workspace-এর ভাষা",
  },
};

export function getWealthMenuLanguage(locale: AppLocale = DEFAULT_LOCALE): WealthMenuLanguage {
  return wealthMenu[locale] ?? wealthMenu[DEFAULT_LOCALE];
}

export type { WealthMenuLanguage };
