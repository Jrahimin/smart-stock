"use client";

import { X } from "lucide-react";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

import { guideCharacterAssetByPose } from "@/features/guide/character/guide-character-assets";
import { OPEN_WEALTH_GUIDE_EVENT } from "@/features/guide/components/wealth-guide-launcher";
import { getWealthGuideCopy } from "@/features/guide/dialogs/wealth-dialogs";
import { savingsFont } from "@/features/wealth/components/savings/savings-font";
import { DEFAULT_LOCALE, type AppLocale } from "@/lib/locale/app-locale";

import styles from "./wealth-overview-guide.module.css";

const TARGETS = ["wealth-delay", "wealth-questions", "wealth-snapshot"] as const;
const POSES = ["point-right", "thinking", "farewell"] as const;
const EDGE = 12;

type Place = { spot: { height: number; left: number; top: number; width: number }; bubble: { arrow: number; left: number; top: number; under: boolean } };

/** Three short steps. Opens only from the mascot, and one tap on the cross, Escape or the page behind closes it. */
export function WealthOverviewGuide({ locale = DEFAULT_LOCALE }: { locale?: AppLocale }) {
  const [step, setStep] = useState<number | null>(null);
  const opener = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const open = () => {
      opener.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      // Fetch all three pictures now, so later steps never show an empty space.
      for (const pose of POSES) new Image().src = guideCharacterAssetByPose[pose];
      setStep(0);
    };
    window.addEventListener(OPEN_WEALTH_GUIDE_EVENT, open);
    return () => window.removeEventListener(OPEN_WEALTH_GUIDE_EVENT, open);
  }, []);

  const close = useCallback(() => {
    setStep(null);
    opener.current?.focus({ preventScroll: true });
  }, []);

  if (step === null) return null;
  return createPortal(<GuideStep key={step} locale={locale} onClose={close} onNext={() => (step === TARGETS.length - 1 ? close() : setStep(step + 1))} step={step} />, document.body);
}

function GuideStep({ locale, onClose, onNext, step }: { locale: AppLocale; onClose: () => void; onNext: () => void; step: number }) {
  const copy = getWealthGuideCopy(locale);
  const text = copy.steps[step];
  const bubble = useRef<HTMLDivElement>(null);
  const [place, setPlace] = useState<Place | null>(null);

  useLayoutEffect(() => {
    const target = document.querySelector<HTMLElement>(`[data-guide="${TARGETS[step]}"]`);
    const box = bubble.current;
    if (!target || !box) return;
    const measure = () => {
      const rect = target.getBoundingClientRect();
      const width = document.documentElement.clientWidth;
      const spot = { height: rect.height + 12, left: Math.max(4, rect.left - 6), top: rect.top - 6, width: Math.min(width - 8, rect.width + 12) };
      const middle = rect.left + Math.min(rect.width / 2, 220);
      const left = Math.min(Math.max(EDGE, middle - box.offsetWidth / 2), width - box.offsetWidth - EDGE);
      const below = spot.top + spot.height + 14;
      const under = below + box.offsetHeight + EDGE <= window.innerHeight;
      const above = spot.top - box.offsetHeight - 14;
      const top = under ? below : Math.max(EDGE, above >= EDGE ? above : window.innerHeight - box.offsetHeight - EDGE);
      setPlace({ bubble: { arrow: Math.min(Math.max(24, middle - left), box.offsetWidth - 24), left, top, under }, spot });
    };
    // Bring the highlighted part and the bubble under it into view together, moving as little as possible.
    const rect = target.getBoundingClientRect();
    const room = window.innerHeight - box.offsetHeight - 14 - 2 * EDGE;
    const header = document.querySelector(".mobile-app-header")?.getBoundingClientRect().bottom ?? 0;
    const shift = rect.bottom > room ? rect.bottom - room : rect.top < header + 10 ? rect.top - header - 10 : 0;
    if (shift) window.scrollBy({ behavior: "instant", top: shift });
    measure();
    box.focus({ preventScroll: true });
    const observer = new ResizeObserver(measure);
    observer.observe(document.body);
    window.addEventListener("scroll", measure, { passive: true });
    window.addEventListener("resize", measure);
    return () => {
      observer.disconnect();
      window.removeEventListener("scroll", measure);
      window.removeEventListener("resize", measure);
    };
  }, [step]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const spot = place?.spot;
  // The highlighted part keeps working: the page cover has a hole there.
  const hole = spot ? `path(evenodd, "M0 0H9999V9999H0Z M${spot.left} ${spot.top}h${spot.width}v${spot.height}h-${spot.width}Z")` : undefined;
  return (
    <div className={`${styles.guide} ${savingsFont.className}`} data-ready={place !== null}>
      <div aria-hidden="true" className={styles.cover} onClick={onClose} style={{ clipPath: hole }} />
      {spot ? <div aria-hidden="true" className={styles.spot} style={spot} /> : null}
      <div
        aria-describedby="wealth-guide-text"
        aria-labelledby="wealth-guide-title"
        className={styles.bubble}
        data-under={place?.bubble.under}
        ref={bubble}
        role="dialog"
        style={place ? { "--arrow": `${place.bubble.arrow}px`, left: place.bubble.left, top: place.bubble.top } as React.CSSProperties : undefined}
        tabIndex={-1}
      >
        <img alt="" src={guideCharacterAssetByPose[POSES[step]]} />
        <b id="wealth-guide-title">{text.title}</b>
        <p id="wealth-guide-text">{text.body}</p>
        <button aria-label={copy.close} className={styles.close} onClick={onClose} type="button"><X aria-hidden="true" size={20} /></button>
        <footer>
          <span aria-label={copy.progress(step + 1, TARGETS.length)} role="img">{TARGETS.map((name, index) => <i data-current={index === step} key={name} />)}</span>
          <button onClick={onNext} type="button">{step === TARGETS.length - 1 ? copy.finish : copy.next}</button>
        </footer>
      </div>
    </div>
  );
}
