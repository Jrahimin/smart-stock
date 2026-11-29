import { backendApiGet, backendApiPut } from "@/lib/api/backend-api-client";

type ServerGuideState = "COMPLETED" | "DISMISSED";

type WealthDesktopGuidePreferenceResponse = { key: "wealth_overview_desktop_guide"; state: ServerGuideState | null; updated_at: string | null };
type WealthMobileGuidePreferenceResponse = { key: "wealth_overview_mobile_guide"; state: ServerGuideState | null; updated_at: string | null };
type TaxPlannerDesktopGuidePreferenceResponse = { key: "tax_planner_desktop_guide"; state: ServerGuideState | null; updated_at: string | null };
type TaxPlannerMobileGuidePreferenceResponse = { key: "tax_planner_mobile_guide"; state: ServerGuideState | null; updated_at: string | null };

const WEALTH_DESKTOP_GUIDE_PREFERENCE_PATH = "/preferences/wealth-overview-desktop-guide";
const WEALTH_MOBILE_GUIDE_PREFERENCE_PATH = "/preferences/wealth-overview-mobile-guide";
const TAX_PLANNER_DESKTOP_GUIDE_PREFERENCE_PATH = "/preferences/tax-planner-desktop-guide";
const TAX_PLANNER_MOBILE_GUIDE_PREFERENCE_PATH = "/preferences/tax-planner-mobile-guide";

export function getWealthDesktopGuidePreference() {
  return backendApiGet<WealthDesktopGuidePreferenceResponse>(WEALTH_DESKTOP_GUIDE_PREFERENCE_PATH, undefined, { cache: "no-store" });
}
export function saveWealthDesktopGuidePreference(state: ServerGuideState) {
  return backendApiPut<WealthDesktopGuidePreferenceResponse>(WEALTH_DESKTOP_GUIDE_PREFERENCE_PATH, { state });
}
export function getWealthMobileGuidePreference() {
  return backendApiGet<WealthMobileGuidePreferenceResponse>(WEALTH_MOBILE_GUIDE_PREFERENCE_PATH, undefined, { cache: "no-store" });
}
export function saveWealthMobileGuidePreference(state: ServerGuideState) {
  return backendApiPut<WealthMobileGuidePreferenceResponse>(WEALTH_MOBILE_GUIDE_PREFERENCE_PATH, { state });
}

export function getTaxPlannerDesktopGuidePreference() {
  return backendApiGet<TaxPlannerDesktopGuidePreferenceResponse>(TAX_PLANNER_DESKTOP_GUIDE_PREFERENCE_PATH, undefined, {
    cache: "no-store",
  });
}

export function saveTaxPlannerDesktopGuidePreference(state: ServerGuideState) {
  return backendApiPut<TaxPlannerDesktopGuidePreferenceResponse>(TAX_PLANNER_DESKTOP_GUIDE_PREFERENCE_PATH, { state });
}

export function getTaxPlannerMobileGuidePreference() {
  return backendApiGet<TaxPlannerMobileGuidePreferenceResponse>(TAX_PLANNER_MOBILE_GUIDE_PREFERENCE_PATH, undefined, {
    cache: "no-store",
  });
}

export function saveTaxPlannerMobileGuidePreference(state: ServerGuideState) {
  return backendApiPut<TaxPlannerMobileGuidePreferenceResponse>(TAX_PLANNER_MOBILE_GUIDE_PREFERENCE_PATH, { state });
}
