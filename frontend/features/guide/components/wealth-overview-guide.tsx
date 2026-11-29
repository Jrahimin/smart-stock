"use client";

import { useEffect, useState } from "react";

import { WorkspaceDesktopGuide } from "@/features/guide/components/workspace-desktop-guide";
import { WorkspaceMobileGuide } from "@/features/guide/components/workspace-mobile-guide";
import type { AppLocale } from "@/lib/locale/app-locale";
import { DEFAULT_LOCALE } from "@/lib/locale/app-locale";

function useIsMobileViewport() {
  const [isMobile, setIsMobile] = useState(false);
  useEffect(() => {
    const media = window.matchMedia("(max-width: 1023px)");
    const update = () => setIsMobile(media.matches);
    update();
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);
  return isMobile;
}

export function WealthOverviewGuide({ locale = DEFAULT_LOCALE }: { locale?: AppLocale }) {
  const isMobile = useIsMobileViewport();
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  if (!mounted) return null;
  if (isMobile) return <WorkspaceMobileGuide journey="wealth" locale={locale} />;
  return <WorkspaceDesktopGuide journey="wealth" locale={locale} />;
}
