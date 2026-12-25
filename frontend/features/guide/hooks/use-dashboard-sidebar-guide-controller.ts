"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";

import {
  TAX_PLANNER_DESKTOP_GUIDE_VERSION,
  TAX_PLANNER_MOBILE_GUIDE_VERSION,
} from "@/features/guide/config/tax-planner-guide";
import {
  getGuidePreferenceStorageKey,
  isGuideLauncherProminent,
  type GuidePreferenceScope,
} from "@/features/guide/lib/guide-preference-storage";
import { isTaxPlannerGuideRoute } from "@/features/guide/lib/guide-route";

const TAX_PLANNER_DESKTOP_GUIDE_SCOPE: GuidePreferenceScope = {
  journey: "tax-planner",
  surface: "desktop",
  version: TAX_PLANNER_DESKTOP_GUIDE_VERSION,
};
const TAX_PLANNER_MOBILE_GUIDE_SCOPE: GuidePreferenceScope = {
  journey: "tax-planner",
  surface: "mobile",
  version: TAX_PLANNER_MOBILE_GUIDE_VERSION,
};

function useIsMobileViewport() {
  const [isMobile, setIsMobile] = useState(() => {
    if (typeof window === "undefined") {
      return false;
    }

    return window.matchMedia("(max-width: 1023px)").matches;
  });

  useEffect(() => {
    const media = window.matchMedia("(max-width: 1023px)");
    const update = () => setIsMobile(media.matches);
    update();
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);

  return isMobile;
}

export function useTaxPlannerGuideLauncherProminent() {
  const pathname = usePathname();
  const isMobile = useIsMobileViewport();
  const scope = isMobile ? TAX_PLANNER_MOBILE_GUIDE_SCOPE : TAX_PLANNER_DESKTOP_GUIDE_SCOPE;
  const [prominent, setProminent] = useState(false);
  const storageKey = getGuidePreferenceStorageKey(scope);

  useEffect(() => {
    if (!isTaxPlannerGuideRoute(pathname)) {
      setProminent(false);
      return;
    }
    setProminent(isGuideLauncherProminent(scope));
  }, [pathname, scope]);

  useEffect(() => {
    const refresh = () => {
      if (isTaxPlannerGuideRoute(pathname)) {
        setProminent(isGuideLauncherProminent(scope));
      }
    };
    const onStorage = (event: StorageEvent) => {
      if (event.key === storageKey) {
        refresh();
      }
    };

    window.addEventListener("tax-planner-guide:preference-changed", refresh);
    window.addEventListener("storage", onStorage);
    return () => {
      window.removeEventListener("tax-planner-guide:preference-changed", refresh);
      window.removeEventListener("storage", onStorage);
    };
  }, [pathname, scope, storageKey]);

  return prominent;
}
