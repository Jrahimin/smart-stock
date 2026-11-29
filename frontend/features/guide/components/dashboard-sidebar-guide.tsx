"use client";

import { ArrowRight, LineChart, PieChart, Check, Pause, Play, ScanSearch, X } from "lucide-react";
import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";

import { guideCharacterAssetByPose } from "@/features/guide/character/guide-character-assets";
import { getDashboardTourCopy } from "@/features/guide/dialogs/dashboard-dialogs";
import { WealthArtwork } from "@/features/market-dashboard/components/wealth-artwork";
import type { AppLocale } from "@/lib/locale/app-locale";
import "./dashboard-sidebar-guide.css";

export const DASHBOARD_GUIDE_TITLE_ID = "dashboard-guide-title";
type Step = "dashboard" | "menu";
const motionQuery = "(prefers-reduced-motion: reduce)";
function subscribeMotion(update: () => void) {
  const query = window.matchMedia(motionQuery);
  query.addEventListener("change", update);
  return () => query.removeEventListener("change", update);
}
const getMotion = () => window.matchMedia(motionQuery).matches;
const journeyIcons = [LineChart, ScanSearch, PieChart];
const destinations = ["/market-pulse", "/scanner", "/portfolio"];
const stops = [".sw-hero-main", ".sw-map", ".sw-signals"] as const;

export function DashboardSidebarGuide({ locale, step, mobile = false, onNext, onFinish, onClose, onNavigate }: {
  onNavigate?: () => void;
  locale: AppLocale; step: Step; mobile?: boolean; onNext: () => void; onFinish: () => void; onClose: () => void;
}) {
  const copy = getDashboardTourCopy(locale);
  const menu = step === "menu";
  const [stop, setStop] = useState(menu ? 3 : 0);
  const [paused, setPaused] = useState(false);
  const [welcoming, setWelcoming] = useState(!menu);
  const reduced = useSyncExternalStore(subscribeMotion, getMotion, () => false);
  const manual = mobile;
  const [artworkSlot, setArtworkSlot] = useState<Element | null>(null);
  const remaining = useRef(menu ? 7400 : 5400);
  const card = useRef<HTMLElement>(null);
  const figure = useRef<HTMLImageElement>(null);
  const guideGroup = useRef<HTMLDivElement>(null);
  const accent = useRef<HTMLDivElement>(null);
  const shortcut = useRef<HTMLButtonElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const pauseButton = useRef<HTMLButtonElement>(null);
  const primaryButton = useRef<HTMLButtonElement>(null);
  const [stageDone, setStageDone] = useState(false);
  const handoffDuration = menu ? 10 : 5;
  const [seconds, setSeconds] = useState(handoffDuration);
  const [keepOpen, setKeepOpen] = useState(false);
  const leftStage = useRef(false);
  const handoff = useRef(menu ? onFinish : onNext);
  useLayoutEffect(() => { handoff.current = menu ? onFinish : onNext; }, [menu, onNext, onFinish]);
  function leave(action: () => void) {
    if (leftStage.current) return;
    leftStage.current = true;
    action();
  }
  useEffect(() => {
    if (!stageDone || manual || paused || keepOpen) return;
    let remainingMs = handoffDuration * 1000;
    let previous = performance.now();
    const timer = window.setInterval(() => {
      const now = performance.now();
      const interacting = card.current?.querySelector("a:hover, button:enabled:hover, a:focus-visible, button:enabled:focus-visible");
      if (!document.hidden && !interacting) remainingMs -= now - previous;
      previous = now;
      setSeconds(Math.max(0, Math.ceil(remainingMs / 1000)));
      if (remainingMs <= 0) leave(handoff.current);
    }, 80);
    const cancel = () => { clearInterval(timer); setKeepOpen(true); };
    const motion = window.matchMedia(motionQuery);
    motion.addEventListener("change", cancel);
    window.addEventListener("resize", cancel);
    return () => {
      clearInterval(timer);
      motion.removeEventListener("change", cancel);
      window.removeEventListener("resize", cancel);
    };
  }, [stageDone, manual, paused, keepOpen, handoffDuration]);
  const last = stageDone || (manual && stop === (menu ? 4 : 2));
  const finishAvailable = stop === 4;
  const bn = locale === "bn";
  const status = last ? (menu ? (bn ? "ট্যুর শেষ" : "Tour complete") : (bn ? "মেনু দেখতে এগিয়ে যান" : "Ready to explore the menu"))
    : paused ? (bn ? "বিরতিতে" : "Paused") : (bn ? "ট্যুর চলছে" : "Tour playing");
  const duration = stop === 3 ? 6500 : stop === 4 ? 4300 : 5400;
  const advanceLabel = bn ? "পরেরটি দেখুন" : "Next";
  const primaryAdvances = stop === 3 || (mobile && stop < 2);
  function advance() {
    if (stop === 1 && document.activeElement === shortcut.current) primaryButton.current?.focus({ preventScroll: true });
    setWelcoming(false);
    setStop(stop + 1);
  }

  useLayoutEffect(() => { heading.current?.focus({ preventScroll: true }); }, []);
  useEffect(() => {
    if (!welcoming || reduced || paused) return;
    const timer = window.setTimeout(() => setWelcoming(false), 950);
    return () => clearTimeout(timer);
  }, [paused, reduced, welcoming]);
  useEffect(() => { remaining.current = duration; }, [stop, duration]);
  useEffect(() => {
    if (paused || manual || last) return;
    const start = performance.now();
    const timer = window.setTimeout(() => {
      if (stop === 1 && document.activeElement === shortcut.current) primaryButton.current?.focus({ preventScroll: true });
      if (stop === (menu ? 4 : 2) && document.activeElement === pauseButton.current) {
        primaryButton.current?.focus({ preventScroll: true });
      }
      if (stop === 2 || stop === 4) setStageDone(true);
      else setStop(stop + 1);
    }, remaining.current);
    return () => {
      clearTimeout(timer);
      remaining.current = Math.max(0, remaining.current - (performance.now() - start));
    };
  }, [stop, menu, paused, manual, last]);

  useLayoutEffect(() => {
    const caption = card.current;
    const mascot = figure.current;
    const drawer = caption?.closest(".mobile-nav-drawer-panel");
    setArtworkSlot(drawer?.querySelector("[data-tour-wealth-artwork]") ?? null);
    const sidebar = drawer ?? document.querySelector(".terminal-sidebar-desktop");
    const group = stop === 3 ? "wealth" : "stock";
    const target = menu ? sidebar?.querySelector<HTMLElement>(`[data-dashboard-guide-group="${group}"]`)
      : document.querySelector<HTMLElement>(stops[stop]);
    if (!caption || !target) return;
    const mobileHeader = document.querySelector(".mobile-app-header");
    const marginTop = Math.max(14, (mobileHeader?.getBoundingClientRect().bottom ?? 0) + 10);
    const findAnchor = () => target.querySelector(stop === 1 ? ".sw-sector-grid, .sw-state" : "#sw-signal-example, .sw-state") ?? target;
    if (menu && drawer) target.dataset.tourMenuTarget = "";
    if (!menu) {
      const rect = target.getBoundingClientRect();
      const bottom = findAnchor().getBoundingClientRect().bottom;
      const usableBottom = mobile ? caption.getBoundingClientRect().top - 8 : innerHeight - 14;
      const delta = rect.top < marginTop || bottom > usableBottom ? rect.top - marginTop : 0;
      if (delta) window.scrollBy({ top: delta, behavior: "instant" });
    }
    if (menu && drawer) {
      const nav = target.closest("nav");
      if (nav) nav.scrollTop += target.getBoundingClientRect().top - nav.getBoundingClientRect().top - 5;
    }

    function align() {
      if (!target || !caption) return;
      const anchor = findAnchor();
      const bounds = anchor.getBoundingClientRect();
      const condition = anchor.querySelector(".setup-trigger-line")?.getBoundingClientRect();
      const risk = anchor.querySelector(".setup-risk-cell")?.getBoundingClientRect();
      const focusLeft = condition && risk ? Math.min(condition.left, risk.left) - 4 : bounds.left;
      const focusRight = condition && risk ? Math.max(condition.right, risk.right) + 4 : bounds.right;
      // Short phones can show the section title and one complete row of stocks.
      const firstTile = mobile && stop === 1 && bounds.bottom > caption.getBoundingClientRect().top
        ? anchor.querySelector(".sw-tile") : null;
      if (accent.current) Object.assign(accent.current.style, {
        left: focusLeft + "px", top: bounds.top + "px", width: (focusRight - focusLeft) + "px",
        height: (firstTile?.getBoundingClientRect().height ?? bounds.height) + "px",
      });
      if (mobile || !mascot) return;
      const width = mascot.offsetWidth;
      const height = width * 511 / 403;
      const edge = drawer ? bounds.right : sidebar?.getBoundingClientRect().right ?? bounds.right;
      const aim = bounds.top + Math.min(bounds.height / 2, 130);
      const x = edge - width * .08;
      const y = Math.max(4, Math.min(innerHeight - height, aim - height * .49));
      if (!menu && guideGroup.current) {
        const group = guideGroup.current;
        const vw = document.documentElement.clientWidth;
        if (stop > 0 && vw - bounds.right >= 340) {
          group.style.width = Math.min(455, vw - bounds.right - 8) + "px";
        } else group.style.removeProperty("width");
        const beside = vw - bounds.right >= group.offsetWidth - 20;
        const left = Math.max(6, Math.min(vw - group.offsetWidth - 6, beside ? bounds.right + 2 : bounds.left + bounds.width * .4));
        const top = Math.max(marginTop, Math.min(innerHeight - group.offsetHeight - 8,
          beside ? aim - height * .49 : bounds.bottom + 9));
        group.style.left = left + "px";
        group.style.top = top + "px";
        mascot.style.translate = stop === 0 ? "0 " + Math.min(0, aim - height * .49 - top) + "px" : "";
        group.dataset.side = "right";
        return;
      }
      mascot.style.left = (x - (drawer?.getBoundingClientRect().left ?? 0)) + "px";
      mascot.style.top = (y - (drawer?.getBoundingClientRect().top ?? 0)) + "px";
    }
    const observer = new ResizeObserver(align);
    const contentObserver = new MutationObserver(align);
    if (stop === 1 || stop === 2) contentObserver.observe(target, { childList: true, subtree: true });
    for (const node of [target, caption, mascot, sidebar]) if (node) observer.observe(node);
    window.addEventListener("scroll", align, true);
    window.addEventListener("resize", align);
    sidebar?.addEventListener("transitionend", align);
    sidebar?.addEventListener("animationend", align);
    align();
    return () => {
      delete target.dataset.tourMenuTarget;
      contentObserver.disconnect();
      observer.disconnect();
      window.removeEventListener("scroll", align, true);
      window.removeEventListener("resize", align);
      sidebar?.removeEventListener("transitionend", align);
      sidebar?.removeEventListener("animationend", align);
    };
  }, [menu, mobile, stop]);

  return <div ref={guideGroup} data-mobile={mobile || undefined} className={menu ? "tour-menu-group" : "tour-dashboard-group"}>
    {!(mobile && menu) && <div aria-hidden="true" className="tour-accent" key={stop} ref={accent} />}
    {!mobile && <img alt="" aria-hidden="true" className="tour-character" ref={figure}
      src={stop === 0 && (!welcoming || reduced) ? "/maskot/present-right.webp" : guideCharacterAssetByPose[welcoming && !reduced ? "welcome" : menu ? "point-left" : "point-right"]} />}
    <section data-step={step} data-final={finishAvailable || undefined} data-waiting={last || undefined} className="tour-speech" role="region" aria-labelledby={DASHBOARD_GUIDE_TITLE_ID} ref={card}>
      <header>
        {mobile && <img className="tour-portrait" data-welcome={stop === 0 || undefined} alt="" src={guideCharacterAssetByPose.welcome} />}
        <h2 id={DASHBOARD_GUIDE_TITLE_ID} ref={heading} tabIndex={-1}>
          {finishAvailable ? copy.launchTitle : copy.headings[stop]}
        </h2>
        {manual && <small className="tour-count">{(stop + 1).toLocaleString(locale)} / {(5).toLocaleString(locale)}</small>}
        {!manual && <button ref={pauseButton} disabled={last} type="button" className="tour-pause" onClick={() => setPaused(value => !value)}>
          {paused ? <Play size={14} /> : <Pause size={14} />}{paused ? copy.resume : copy.pause}
        </button>}
        <button type="button" aria-label={copy.close} onClick={() => leave(onClose)}><X size={17} /></button>
      </header>
      {!manual && <div className="tour-playback">
        <div className="tour-segments" aria-label={copy.progress[menu ? 1 : 0]} role="group">
          {(menu ? [3, 4] : [0, 1, 2]).map(i => <span key={i} data-state={i < stop || last ? "done" : i === stop ? "active" : "pending"}
            aria-current={i === stop ? "step" : undefined} aria-label={copy.headings[i]}>
            {menu && <small>{i === 3 ? (bn ? "সম্পদ" : "Wealth") : "Smart Stock"}</small>}
            <i><b style={{ animationDuration: duration + "ms", animationPlayState: paused ? "paused" : "running" }} /></i>
          </span>)}
        </div>
        <span className="tour-state" role="status">{status}</span>
      </div>}
      {manual && last && <span className="tour-state" role="status">{status}</span>}
      <div className="tour-content" aria-live="polite" aria-atomic="true">
        <div key={stop}>
          {!finishAvailable && <p>{mobile ? copy.shortCaptions[stop] : copy.captions[stop]}</p>}
          {stop === 3 && (mobile ? artworkSlot && createPortal(<WealthArtwork locale={locale} />, artworkSlot) : <WealthArtwork locale={locale} />)}
          {finishAvailable && <div className="tour-destinations">
            {copy.destinations.map(([label, detail], i) => {
              const Icon = journeyIcons[i];
              return <Link key={label} href={destinations[i]} onNavigate={() => leave(onNavigate ?? onClose)}><Icon size={19} /><span><strong>{label}</strong><small>{detail}</small></span><ArrowRight size={15} /></Link>;
            })}
          </div>}
        </div>
      </div>
      <footer>
        {!manual && stop === (menu ? 4 : 2) && <div className="tour-handoff" style={{ visibility: stageDone ? "visible" : "hidden" }}>
          <span role="timer">{keepOpen ? copy.waiting : copy.countdown(seconds, menu)}</span>
          {!keepOpen && <button type="button" onClick={() => {
            setKeepOpen(true);
            primaryButton.current?.focus({ preventScroll: true });
          }}>{copy.keepOpen}</button>}
        </div>}
        {!mobile && stop < 2 && <button type="button" ref={shortcut} onClick={advance}>{advanceLabel} <ArrowRight size={14} /></button>}
        <button ref={primaryButton} type="button" className="tour-action" onClick={primaryAdvances ? advance : () => leave(finishAvailable ? onFinish : onNext)}>
          {primaryAdvances ? advanceLabel : finishAvailable ? copy.finish : copy.next}{finishAvailable ? <Check size={16} /> : <ArrowRight size={16} />}
        </button>
      </footer>
    </section>
  </div>;
}
