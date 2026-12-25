"use client";

import { guideCharacterAssetByPose } from "@/features/guide/character/guide-character-assets";
import { getWealthGuideCopy } from "@/features/guide/dialogs/wealth-dialogs";
import { DEFAULT_LOCALE, type AppLocale } from "@/lib/locale/app-locale";

export const OPEN_WEALTH_GUIDE_EVENT = "wealth-overview-guide:open";

export function WealthGuideLauncher({ className = "market-dashboard-guide-button", locale = DEFAULT_LOCALE }: { className?: string; locale?: AppLocale }) {
  const copy = getWealthGuideCopy(locale).launcher;
  return (
    <button aria-label={copy.ariaLabel} className={className} onClick={() => window.dispatchEvent(new Event(OPEN_WEALTH_GUIDE_EVENT))} title={copy.title} type="button">
      <span aria-hidden="true" className="market-dashboard-guide-button-avatar">
        <img alt="" className="market-dashboard-guide-button-mascot" src={guideCharacterAssetByPose.welcome} />
      </span>
    </button>
  );
}
