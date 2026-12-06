"use client";

import Link from "next/link";
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { DASHBOARD_GUIDE_OPEN_EVENT } from "@/features/guide/components/dashboard-guide-launcher";
import type { AppLocale } from "@/lib/locale/app-locale";
import "./wealth-artwork.css";

const tools = [
  ["dps", "DPS & FDR", "/wealth/tools/dps"],
  ["sanchayapatra", "Sanchayapatra", "/wealth/tools/sanchayapatra"],
  ["tax-planner", "Tax Planner", "/wealth/tools/tax-planner"],
  ["global-markets", "Global Markets", "/wealth/global-markets"],
  ["zakat", "Zakat Calculator", "/wealth/tools/zakat"],
] as const;

export function WealthPreviewLink({ locale, children }: { locale: AppLocale; children: ReactNode }) {
  const link = useRef<HTMLAnchorElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [open, setOpen] = useState(false);
  const keyboard = useRef(false);
  const over = useRef(false);
  const escaped = useRef(false);
  const clearTimer = useCallback(() => {
    if (timer.current !== null) clearTimeout(timer.current);
    timer.current = null;
  }, []);
  const dismiss = useCallback(() => {
    clearTimer();
    setOpen(false);
    keyboard.current = false;
    over.current = false;
  }, [clearTimer]);
  function show() {
    if (!escaped.current && !link.current?.closest("[data-dashboard-tour]")) setOpen(true);
  }
  function leave() {
    clearTimer();
    over.current = false;
    escaped.current = false;
    if (!keyboard.current) timer.current = setTimeout(dismiss, 150);
  }
  function blur(next: EventTarget | null) {
    if (next instanceof Node && (next === link.current || panel.current?.contains(next))) return;
    keyboard.current = false;
    escaped.current = false;
    if (!over.current) dismiss();
  }
  useEffect(() => {
    window.addEventListener(DASHBOARD_GUIDE_OPEN_EVENT, dismiss);
    const escape = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || !panel.current) return;
      escaped.current = true;
      if (panel.current.contains(document.activeElement)) link.current?.focus({ preventScroll: true });
      dismiss();
    };
    window.addEventListener("keydown", escape);
    return () => {
      clearTimer();
      window.removeEventListener(DASHBOARD_GUIDE_OPEN_EVENT, dismiss);
      window.removeEventListener("keydown", escape);
    };
  }, [clearTimer, dismiss]);
  useLayoutEffect(() => {
    if (!open || !panel.current || !link.current) return;
    const box = panel.current;
    const anchor = link.current;
    box.showPopover?.();
    function position() {
      const r = anchor.getBoundingClientRect();
      const vh = document.documentElement.clientHeight;
      const vw = document.documentElement.clientWidth;
      if (r.bottom <= 0 || r.top >= vh) { dismiss(); return; }
      const x = Math.max(6, Math.min(vw - box.offsetWidth - 6, r.left + (r.width - box.offsetWidth) / 2));
      box.style.left = x + "px";
      box.style.top = (r.top - box.offsetHeight) + "px";
    }
    position();
    const observer = new ResizeObserver(position);
    observer.observe(anchor);
    observer.observe(box);
    window.addEventListener("resize", position);
    window.addEventListener("scroll", position, true);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", position);
      window.removeEventListener("scroll", position, true);
    };
  }, [dismiss, open]);
  return <>
    <Link ref={link} className="sw-wealth-card" href="/wealth" prefetch={false}
      aria-labelledby="sw-wealth-title" aria-describedby="sw-wealth-preview"
      onPointerEnter={() => { if (open) clearTimer(); }}
      onPointerMove={event => {
        if (over.current || escaped.current || link.current?.closest("[data-dashboard-tour]")) return;
        if (event.pointerType === "touch" || !window.matchMedia("(any-hover: hover)").matches) return;
        clearTimer();
        over.current = true;
        timer.current = setTimeout(show, 220);
      }}
      onPointerLeave={leave}
      onFocus={event => {
        if (!escaped.current && event.currentTarget.matches(":focus-visible")) {
          clearTimer();
          keyboard.current = true;
          show();
        }
      }}
      onBlur={event => blur(event.relatedTarget)} onNavigate={dismiss}>{children}</Link>
    {open && <div className="wealth-hover-panel" popover={"showPopover" in HTMLElement.prototype ? "manual" : undefined} ref={panel}
      onFocus={() => { keyboard.current = true; clearTimer(); }} onBlur={event => blur(event.relatedTarget)}
      onPointerEnter={() => { clearTimer(); over.current = true; }} onPointerLeave={leave}>
      <ul aria-label={locale === "bn" ? "সম্পদের পরিকল্পনার টুল" : "Wealth planning tools"}>
        {tools.map(([slug, label, href]) => <li key={slug}>
          <Link href={href} prefetch={false} onNavigate={dismiss}>
            <img src={`/dashboard/wealth-bubbles/${slug}.webp`} alt="" width={64} height={56} />
            <span lang="en">{label}</span>
          </Link>
        </li>)}
      </ul>
    </div>}
  </>;
}
