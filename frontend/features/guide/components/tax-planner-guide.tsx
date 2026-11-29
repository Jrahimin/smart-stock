"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ArrowRight, Check, Pause, Play, X } from "lucide-react";
import { guideCharacterAssetByPose } from "../character/guide-character-assets";
import type { AppLocale } from "@/lib/locale/app-locale";
import type { TaxBreakdown, TaxRequest } from "@/features/wealth/tax-v2/contracts";
import { bdt, translator } from "@/features/wealth/tax-v2/fields";
import { readGuidePreference, writeGuidePreference } from "../lib/guide-preference-storage";
import { TaxGuideExample } from "@/features/wealth/tax-v2/tax-guide-example";
import "./dashboard-sidebar-guide.css";
import "./tax-planner-guide.css";

type Props = {
  locale: AppLocale; detailed?: boolean; example?: boolean; unavailable?: boolean;
  retryRules?: () => void; retrying?: boolean;
  date?: string; base?: TaxBreakdown; request?: TaxRequest | null; onEstimate?: () => void;
};
const stopEnds = [6000, 14000, 21000] as const;
const totalDuration = stopEnds[2];
const captions = [
  ["Enter your yearly salary, including bonuses. Add any other income and eligible investments.", "বোনাসসহ বছরে মোট বেতন কত? এখানে লিখুন। অন্য আয় বা রেয়াতযোগ্য বিনিয়োগ থাকলে সেটাও যোগ করুন।"],
  ["What changes if you invest more? Move the slider to see the difference in tax.", "আরও বিনিয়োগ করলে কী বদলায়? স্লাইডার সরিয়ে করের পার্থক্য দেখুন।"],
  ["Follow your income, tax-free threshold and rebate to the final annual tax.", "আয়ের ছাড়, করমুক্ত সীমা আর রেয়াতের পর দেখুন আপনার বার্ষিক কর।"],
] as const;
const titles = [["Quick estimate", "দ্রুত হিসাব"], ["Investment simulator", "বিনিয়োগের তুলনা"], ["Tax Journey", "করের হিসাব"], ] as const;

function reducedMotion() {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function visibleLauncher() {
  return Array.from(document.querySelectorAll<HTMLElement>("[data-tax-guide-launcher]"))
    .find(el => el.getClientRects().length && el.getBoundingClientRect().bottom > 0 && el.getBoundingClientRect().top < innerHeight)
    ?? null;
}

function scrollGuideTo(y: number, frame: (progress: number) => void, done: () => void) {
  const start = window.scrollY;
  const destination = Math.max(0, Math.min(y, document.documentElement.scrollHeight - innerHeight));
  const distance = destination - start;
  const duration = reducedMotion() || Math.abs(distance) < 4 ? 0 : Math.min(1100, 700 + Math.max(0, Math.abs(distance) - 280) * .6);
  const started = performance.now();
  let id = 0;
  function move(now: number) {
    const t = duration ? Math.min(1, Math.max(0, (now - started) / duration)) : 1;
    const eased = t * t * (3 - 2 * t);
    window.scrollTo({ top: start + distance * eased, behavior: "instant" });
    frame(eased);
    if (t < 1) id = requestAnimationFrame(move);
    else done();
  }
  move(started);
  return () => cancelAnimationFrame(id);
}

export function useTaxPlannerGuide() {
  const [run, setRun] = useState(0);
  const origin = useRef({ y: 0, field: null as HTMLElement | null });
  const cancelReturn = useRef<() => void>(() => {});
  useEffect(() => {
    const launch = () => {
      cancelReturn.current();
      const focused = document.activeElement as HTMLElement | null;
      const field = focused?.matches("[data-tax-guide-launcher]") ? focused : visibleLauncher() ?? focused;
      origin.current = { y: window.scrollY, field };
      setRun(n => n + 1);
    };
    window.addEventListener("tax-planner-guide:open", launch);
    return () => { window.removeEventListener("tax-planner-guide:open", launch); cancelReturn.current(); };
  }, []);
  const close = useCallback((restore = true, completed = false, timeout = false) => {
    const scope = { journey: "tax-planner" as const, surface: window.matchMedia("(max-width:1023px)").matches ? "mobile" as const : "desktop" as const, version: 1 };
    const previous = readGuidePreference(scope);
    if (previous?.status !== "dismissed" && (completed || previous?.status !== "completed")) {
      writeGuidePreference(scope, { status: completed ? "completed" : "skipped", suppressContextualPrompts: previous?.suppressContextualPrompts ?? false });
    }
    const selector = window.innerWidth > 760 ? ".tax-walk .tour-character" : ".tax-walk .tour-portrait";
    const source = document.querySelector<HTMLImageElement>(selector);
    const from = source?.getBoundingClientRect();
    setRun(0);
    if (!restore) return;
    const { y, field } = origin.current;
    const launcher = () => field?.isConnected && field.getClientRects().length ? field : visibleLauncher();
    const focus = () => (launcher() ?? field)?.focus({ preventScroll: true });
    if (!timeout || reducedMotion()) {
      window.scrollTo({ top: y, behavior: "instant" });
      focus();
      return;
    }
    const sprite = source && from?.width ? document.createElement("img") : null;
    if (sprite && source && from) {
      sprite.src = source.src;
      sprite.alt = "";
      sprite.className = "tax-guide-return";
      Object.assign(sprite.style, { left: from.left + "px", top: from.top + "px", width: from.width + "px" });
      document.body.append(sprite);
    }
    cancelReturn.current = scrollGuideTo(y, fraction => {
      const end = launcher()?.getBoundingClientRect();
      if (!sprite || !from || !end) return;
      const x = end.left + end.width / 2 - from.left - from.width / 2;
      const dy = end.top + end.height / 2 - from.top - from.height / 2;
      sprite.style.transform = `translate(${x * fraction}px, ${dy * fraction}px) scale(${1 - .77 * fraction})`;
    }, () => { sprite?.remove(); focus(); });
    const cancel = cancelReturn.current;
    cancelReturn.current = () => { cancel(); sprite?.remove(); };
  }, []);
  return { run, close };
}

export function TaxPlannerGuide({ controller, ...props }: Props & { controller: ReturnType<typeof useTaxPlannerGuide> }) {
  const { run, close } = controller;
  return run ? <Walkthrough key={run} {...props} close={close} /> : null;
}

function Walkthrough({ locale, detailed, example, unavailable, onEstimate, retryRules, retrying, close, base, request, date }: Props & { close: (restore?: boolean, completed?: boolean, timeout?: boolean) => void }) {
  const t = translator(locale);
  const [elapsed, setElapsed] = useState(0);
  const [paused, setPaused] = useState(false);
  const lastStop = stopEnds.length - 1;
  const requested = Math.min(lastStop, stopEnds.filter(end => elapsed >= end).length);
  const [stop, setStop] = useState(0);
  const [arrived, setArrived] = useState(false);
  const [pointLeft, setPointLeft] = useState(false);
  const interruptTravel = useRef<() => void>(() => {});
  useLayoutEffect(() => {
    if (requested === stop) return;
    if (reducedMotion() || !arrived) {
      setStop(requested);
      return;
    }
    const id = window.setTimeout(() => setStop(requested), 140);
    return () => clearTimeout(id);
  }, [requested, stop, arrived]);
  const group = useRef<HTMLDivElement>(null), ring = useRef<HTMLDivElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const pointerInside = useRef(false);
  const keyboardInside = useRef(false);
  const pointerPosition = useRef<{x:number; y:number} | null>(null);
  const previewSlot = detailed && stop === 0 ? document.getElementById("tax-guide-quick-preview") : null;
  const finalStop = stop === lastStop;
  const finish = finalStop && elapsed >= totalDuration;
  const [left, setLeft] = useState(10000);
  const [countdownHeld, setCountdownHeld] = useState(false);
  const [keepOpen, setKeepOpen] = useState(false);
  const [usingSlider, setUsingSlider] = useState(false);
  const [loadingComparison, setLoadingComparison] = useState(false);
  const readUntil = useRef(0);
  const comparisonRevealed = useCallback(() => { readUntil.current = performance.now() + 3000; }, []);


  const character = stop !== 1 ? "/maskot/present-right.webp" : guideCharacterAssetByPose[pointLeft ? "point-left" : "point-right"];
  const title = titles[stop];
  const caption = captions[stop];
  useEffect(() => {
    if (!arrived || requested !== stop || paused || finish || unavailable || (stop === 1 && loadingComparison)) return;
    let previous = performance.now();
    const timer = window.setInterval(() => {
      const now = performance.now();
      if (!document.hidden) {
        const delta = now - previous;
        setElapsed(time => Math.min(stop === 1 && now < readUntil.current ? stopEnds[1] - 1 : stopEnds[stop], time + delta));
      }
      previous = now;
    }, 80);
    return () => clearInterval(timer);
  }, [arrived, requested, paused, finish, unavailable, stop, loadingComparison]);
  useEffect(() => {
    const pause = () => {
      interruptTravel.current();
      setPaused(true);
      if (finish) setKeepOpen(true);
    };
    const yieldInput = (event: Event) => {
      if (!(event.target instanceof Element)) return;
      if (stop === 1 && event.target.matches("[data-tax-tour-slider] input")) {
        setUsingSlider(true);
        pause();
      } else if (event.target.closest("input,select,textarea,[contenteditable=true]")) close(false);
    };
    const keys = (event: KeyboardEvent) => {
      if (event.key === "Escape") { event.preventDefault(); close(); }
      else if (stop === 1 && event.target instanceof Element && event.target.matches("[data-tax-tour-slider] input")) { if (event.key !== "Tab") yieldInput(event); }
      else if (event.target instanceof Element && event.target.matches("input,select,textarea") && !["Tab", "Shift", "Control", "Alt", "Meta"].includes(event.key)) close(false);
      else if (["PageDown", "PageUp", "Home", "End", "ArrowDown", "ArrowUp"].includes(event.key)) pause();
      else if (event.key === " " && event.target === heading.current && !finish) { event.preventDefault(); setPaused(v => !v); }
    };
    window.addEventListener("wheel", pause, { passive: true });
    window.addEventListener("touchmove", pause, { passive: true });
    window.addEventListener("keydown", keys);
    window.addEventListener("input", yieldInput, true);
    window.addEventListener("pointerdown", yieldInput, true);
    return () => {
      window.removeEventListener("wheel", pause);
      window.removeEventListener("touchmove", pause);
      window.removeEventListener("keydown", keys);
      window.removeEventListener("input", yieldInput, true); window.removeEventListener("pointerdown", yieldInput, true);
    };
  }, [close, finish, stop]);

  useEffect(() => {
    if (!finish) return;
    let previous = performance.now();
    const timer = window.setInterval(() => {
      const now = performance.now(), delta = now - previous;
      previous = now;
      if (!document.hidden && !keepOpen && !countdownHeld) setLeft(ms => Math.max(0, ms - delta));
    }, 100);
    return () => clearInterval(timer);
  }, [finish, keepOpen, countdownHeld]);
  useEffect(() => {
    if (!finish || left > 0) return;
    close(true, true, true);
  }, [finish, left, close]);
  const advance = () => setElapsed(stopEnds[requested]);
  useLayoutEffect(() => { heading.current?.focus({ preventScroll: true }); }, []);
  useLayoutEffect(() => {
    const shell = group.current, outline = ring.current;
    if (!shell || !outline) return;
    const page = document.querySelector(".wealth-tax-planner-workspace");

    const findTargets = () => Array.from(page?.querySelectorAll<HTMLElement>(
      unavailable ? ".wealth-tax-story-pay, .wealth-tax-story-save" : stop === 0 ? detailed ? ".tax-quick-sample" : ".wealth-tax-quick"
        : stop >= 2 ? "#tax-journey > header, #tax-journey [role=region]" : usingSlider ? "[data-tax-tour-slider], [data-tax-tour-example] + [role=status]" : "[data-tax-tour-slider], [data-tax-tour-example]:not(:empty)") ?? []);
    let targets = findTargets();
    if (!targets.length && page) targets.push(page.querySelector<HTMLElement>("#tax-planner-play-explore") ?? page as HTMLElement);
    const bounds = () => {
      const rects = targets.map(el => el.getBoundingClientRect());
      return { top: Math.min(...rects.map(r => r.top)), left: Math.min(...rects.map(r => r.left)), right: Math.max(...rects.map(r => r.right)), bottom: Math.max(...rects.map(r => r.bottom)) };
    };
    const stickyHeaders = Array.from(document.querySelectorAll(".mobile-app-header,.wealth-sub-nav-shell")).filter(el => ["fixed", "sticky"].includes(getComputedStyle(el).position));
    const header = Math.max(18, ...stickyHeaders.map(el => {
      const top = parseFloat(getComputedStyle(el).top) || 0;
      return el.getBoundingClientRect().height + top + 14;
    }));
    const shortPhone = () => document.documentElement.clientWidth <= 760 && innerHeight <= 740;
    let trailDocumentTop: number | undefined;
    const layout = () => {
      const updated = findTargets();
      if (updated.length) targets = updated;
      let r = bounds();
      const w = document.documentElement.clientWidth;
      // A real slider adjustment can finish recalculating after the trail opens.
      // Keep its heading in place if the preceding simulator changes height.
      if (trailDocumentTop !== undefined) {
        const documentTop = window.scrollY + r.top;
        if (Math.abs(documentTop - trailDocumentTop) > 1) {
          trailDocumentTop = documentTop;
          window.scrollTo({ top: documentTop - header, behavior: "instant" });
          r = bounds();
        } else if (Math.abs(r.top - header) > 1) {
          trailDocumentTop = undefined;
        }
      }
      Object.assign(outline.style, { left: r.left - 4 + "px", top: r.top - 4 + "px", width: r.right - r.left + 8 + "px", height: r.bottom - r.top + 8 + "px" });
      const free = w - r.right - 16;
      const beside = stop === 1 && w >= 960 && free >= 375;
      setPointLeft(beside);
      shell.style.width = beside ? Math.min(470, free) + "px" : "";
      const trailFooter = stop >= 2 ? page?.querySelector("#tax-journey footer")?.getBoundingClientRect() : null;
      const desktopTrail = stop >= 2 && w > 1100;
      const below = (trailFooter?.bottom ?? r.bottom) + 12;
      const x = beside ? r.right + 8 : stop <= 1 ? r.left : r.right - shell.offsetWidth;
      const docked = shortPhone() && (stop === 0 || stop === 2);
      const y = docked ? innerHeight - shell.offsetHeight - 8 : desktopTrail ? below : beside ? r.top : below + shell.offsetHeight < innerHeight ? below
        : r.top - shell.offsetHeight - 10 >= header ? r.top - shell.offsetHeight - 10 : below;
      shell.style.left = Math.max(8, Math.min(w - shell.offsetWidth - 8, x)) + "px";
      shell.style.top = Math.max(header, Math.min(innerHeight - shell.offsetHeight - 8, y)) + "px";

    };
    layout();
    let cancel = () => {};
    let settleFrame = 0;
    // Native scrolling and the new comparison can both change the final bounds.
    // Reveal the guide after two consecutive paints at the same scroll position.
    function arrive() {
      if (stop === 2 && document.documentElement.clientWidth <= 1100) {
        trailDocumentTop = window.scrollY + bounds().top;
        window.scrollTo({ top: trailDocumentTop - header, behavior: "instant" });
      }
      layout();
      setArrived(true);
      interruptTravel.current = () => { trailDocumentTop = undefined; };
    }
    const settle = (interrupted = false) => {
      cancelAnimationFrame(settleFrame);
      const reveal = () => {
        if (interrupted) { trailDocumentTop = undefined; layout(); setArrived(true); }
        else arrive();
      };
      if (reducedMotion()) { reveal(); return; }
      let lastY = window.scrollY;
      const afterPaint = () => {
        if (lastY !== window.scrollY) {
          lastY = window.scrollY;
          settleFrame = requestAnimationFrame(afterPaint);
          return;
        }
        reveal();
      };
      settleFrame = requestAnimationFrame(() => { settleFrame = requestAnimationFrame(afterPaint); });
    };
    if (targets.length && !(stop === 1 && usingSlider)) {
      const r = bounds(), avail = innerHeight - header - shell.offsetHeight - (stop === 0 ? 72 : 24);
      const desired = header + (stop === 1 && document.documentElement.clientWidth >= 1024 ? 60 : 0) + Math.max(0, (avail - (r.bottom - r.top)) * .35);
      const tabTop = stop === 0 && !detailed ? page?.querySelector("#tax-planner-tab-quick")?.getBoundingClientRect().top : undefined;
      const delta = tabTop !== undefined ? tabTop - header - 14 : stop === 2 && document.documentElement.clientWidth <= 1100 ? r.top - header : r.top - desired;
      setArrived(false);
      interruptTravel.current = () => { cancel(); settle(true); };
      cancel = scrollGuideTo(window.scrollY + delta, () => {}, settle);
    } else {
      settle();
    }
    const observer = new ResizeObserver(layout);
    const observerContent = new MutationObserver(layout);
    if (page) observerContent.observe(page, { childList: true, subtree: true });
    if (page) observer.observe(page);
    for (const el of [shell, ...targets]) observer.observe(el);
    window.addEventListener("resize", layout); window.addEventListener("scroll", layout, true);
    return () => { cancel(); cancelAnimationFrame(settleFrame); interruptTravel.current = () => {}; observerContent.disconnect(); observer.disconnect(); window.removeEventListener("resize", layout); window.removeEventListener("scroll", layout, true); };
  }, [stop, detailed, unavailable, usingSlider]);

  const seconds = Math.ceil(left / 1000).toLocaleString(locale);
  const countdown = t(`Guide closes in ${seconds} ${Math.ceil(left / 1000) === 1 ? "second" : "seconds"}`, `${seconds} সেকেন্ড পর গাইড বন্ধ হবে`);
  function enterPlanner() {
    close(false, true);
    onEstimate?.();
  }
  function togglePause() {
    setPaused(value => !value);
  }
  const actionLabel = finalStop ? t("Try my own estimate", "নিজের হিসাব করুন")
    : stop === 0 ? t("Next: try the slider", "এরপর স্লাইডার দেখুন") : t("See how tax is calculated", "কর কীভাবে হলো দেখুন");

  return <><TaxGuideExample locale={locale} base={base} request={request} date={date} onPending={setLoadingComparison} onRevealed={comparisonRevealed} playingAt={stop === 1 && !usingSlider ? elapsed - stopEnds[0] : null} />
    {previewSlot && createPortal(<section className="tax-quick-sample">
      <strong>{t("Quick estimate · Example", "দ্রুত হিসাব · উদাহরণ")}</strong>
      <dl>{[[t("Yearly salary", "বার্ষিক বেতন"), "900000"], [t("Other income", "অন্যান্য আয়"), "0"], [t("Eligible investment", "রেয়াতযোগ্য বিনিয়োগ"), "0"]].map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{bdt(value, locale)}</dd></div>)}</dl>
      <span className="tax-sample-calculate">{t("Calculate estimate", "আনুমানিক হিসাব করুন")} →</span>
    </section>, previewSlot)}
    {createPortal(<>
      <div className="tour-accent tax-walk-ring" hidden={!arrived || requested !== stop} ref={ring} aria-hidden="true" />
      <div data-scrolling={!arrived || undefined} data-travel={!arrived || requested !== stop || undefined} data-trail={stop >= 2 ? !arrived ? "moving" : elapsed < 16000 ? "income" : elapsed < 18000 ? "basis" : "annual" : undefined} data-stop={stop} className="tour-dashboard-group tax-walk" ref={group}>
        <img alt="" className="tour-character" src={character} />
        <section onPointerMove={event => {
            const previous = pointerPosition.current;
            pointerPosition.current = {x:event.clientX, y:event.clientY};
            if (!finalStop || pointerInside.current || previous?.x === event.clientX && previous.y === event.clientY) return;
            pointerInside.current = true;
            setCountdownHeld(true);
          }}
          onPointerLeave={() => {
            pointerInside.current = false;
            setCountdownHeld(keyboardInside.current);
          }}
          onFocusCapture={event => {
            if (finalStop && event.target !== heading.current) {
              keyboardInside.current = true;
              setCountdownHeld(true);
            }
          }}
          onBlurCapture={event => {
            if (!event.currentTarget.contains(event.relatedTarget)) {
              keyboardInside.current = false;
              setCountdownHeld(pointerInside.current);
            }
          }}
          className="tour-speech" data-step="tax" aria-labelledby="tax-walk-title" data-waiting={finish || undefined}>
          <header><img alt="" className="tour-portrait" src={guideCharacterAssetByPose.welcome} /><h2 aria-live="polite" ref={heading} tabIndex={-1} id="tax-walk-title">{unavailable ? t("Tax rules unavailable", "কর হিসাবের নিয়ম পাওয়া যাচ্ছে না") : t(title[0], title[1])}</h2>{!finish && !unavailable && <button type="button" className="tour-pause" onClick={togglePause}>
                {paused ? <Play size={14} /> : <Pause size={14} />}
                {paused ? t("Resume", "চালিয়ে যান") : t("Pause", "বিরতি")}
              </button>}<button type="button" aria-label={t("Close guide", "গাইড বন্ধ করুন")} onClick={() => close()}><X size={16} /></button></header>
          {!unavailable && <div className="tour-playback">
            {!finish && <progress aria-label={t("Walkthrough progress", "গাইডের অগ্রগতি")} max={totalDuration} value={elapsed} />}
            <span className="tour-state" role="status">{finish ? countdownHeld || keepOpen ? t("Tour complete · Countdown paused", "ট্যুর শেষ · কাউন্টডাউন স্থগিত") : t("Tour complete", "ট্যুর শেষ") : paused ? t("Paused", "বিরতিতে") : t("Tour playing", "ট্যুর চলছে")}</span>
          </div>}
          <div className="tour-content"><div key={stop}><p>{unavailable ? t("Have your yearly salary, other income and eligible investments ready. Retry to load the rules.", "বার্ষিক বেতন, অন্যান্য আয় ও রেয়াতযোগ্য বিনিয়োগের অঙ্ক প্রস্তুত রাখুন। নিয়ম লোড করতে আবার চেষ্টা করুন।") : t(caption[0], caption[1])}</p></div></div>
          {stop === 0 && !unavailable && !detailed && example && <small>{t("Editable example", "সম্পাদনাযোগ্য উদাহরণ")}</small>}

          <footer>
            {unavailable ? <button type="button" className="tour-action" aria-disabled={retrying} onClick={() => { if (!retrying) retryRules?.(); }}>
              {retrying ? t("Retrying…", "আবার চেষ্টা চলছে…") : t("Retry", "আবার চেষ্টা করুন")}
            </button> : <>
              {finalStop && <div className="tour-handoff">
                {finish && <span role="timer">{countdown}</span>}
                <button type="button" aria-pressed={keepOpen} onClick={() => setKeepOpen(value => !value)}>{t("Keep open", "খোলা রাখুন")}</button>
                {finish && (countdownHeld || keepOpen) && <button type="button" onClick={() => {
                  setKeepOpen(false);
                  setCountdownHeld(false);
                  heading.current?.focus({ preventScroll: true });
                  keyboardInside.current = false;
                }}>{t("Resume", "চালিয়ে যান")}</button>}
              </div>}
              <button type="button" className="tour-action" onClick={finalStop ? enterPlanner : advance}>
                {actionLabel}
                {finalStop ? <Check size={15} /> : <ArrowRight size={14} />}
              </button>
            </>}
          </footer>
        </section>
      </div></>, document.body)}</>;
}
