"use client";

import { guideCharacterAssetByPose } from "@/features/guide/character/guide-character-assets";
import { getGuideLauncherCopy } from "@/features/guide/dialogs/dashboard-dialogs";
import type { AppLocale } from "@/lib/locale/app-locale";
import { DEFAULT_LOCALE } from "@/lib/locale/app-locale";

export const DASHBOARD_GUIDE_OPEN_EVENT = "dashboard-sidebar-guide:open";

type DashboardGuideLauncherProps = {
  className?: string;
  locale?: AppLocale;
};

export function DashboardGuideLauncher({
  className = "market-dashboard-guide-button",
  locale = DEFAULT_LOCALE,
}: DashboardGuideLauncherProps) {
  const copy = getGuideLauncherCopy(locale);

  return (
    <button
      aria-label={copy.ariaLabel}
      className={className}
      data-dashboard-guide-launcher
      onClick={(event) => window.dispatchEvent(new CustomEvent(DASHBOARD_GUIDE_OPEN_EVENT, { detail: event.currentTarget }))}
      title={copy.title}
      type="button"
    >
      <span aria-hidden="true" className="market-dashboard-guide-button-avatar">
        <img alt="" className="market-dashboard-guide-button-mascot" src={guideCharacterAssetByPose.welcome} />
      </span>
    </button>
  );
}
