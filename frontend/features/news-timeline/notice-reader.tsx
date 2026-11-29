"use client";

import { ExternalLink, X } from "lucide-react";
import { useId, useLayoutEffect, useRef, useState, type RefObject } from "react";
import { createPortal } from "react-dom";

import type { AppLocale } from "@/lib/locale/app-locale";
import { dseDisclosureArchive, formatNoticeDate, newsTimelineCopy, originalNoticeUrl, scheduledNoticeLabels } from "./news-timeline-language";
import type { NoticeContent, NoticeReaderAnchor } from "./news-timeline-types";

import "./notice-reader.css";

type NoticeReaderProps = {
  notice: NoticeContent;
  portfolioMobile?: boolean;
  anchor: NoticeReaderAnchor;
  locale: AppLocale;
  archiveUrl?: string;
  hoverBoundary?: RefObject<HTMLElement | null>;
  onClose: (restoreFocus: boolean) => void;
};

function withinHoverPath(x: number, y: number, tile: DOMRect, popup: DOMRect) {
  const contains = (rect: DOMRect) => x >= rect.left && x <= rect.right && y >= rect.top && y <= rect.bottom;
  if (contains(tile) || contains(popup)) return true;
  const [upper, lower] = tile.top < popup.top ? [tile, popup] : [popup, tile];
  if (y < upper.bottom || y > lower.top || lower.top <= upper.bottom) return false;
  // Allow the pointer to cross the gap without covering the controls behind it.
  const progress = (y - upper.bottom) / (lower.top - upper.bottom);
  return x >= upper.left + (lower.left - upper.left) * progress - 8
    && x <= upper.right + (lower.right - upper.right) * progress + 8;
}

export function NoticeReader({ notice, anchor, locale, archiveUrl = dseDisclosureArchive, hoverBoundary, onClose, portfolioMobile = false }: NoticeReaderProps) {
  const id = useId();
  const panel = useRef<HTMLElement>(null);
  const closer = useRef<HTMLButtonElement>(null);
  const close = useRef(onClose);
  const [sheet] = useState(() => portfolioMobile || (window.matchMedia?.("(max-width: 620px), (pointer: coarse)").matches ?? false));
  const t = newsTimelineCopy[locale];
  const source = originalNoticeUrl(notice.sourceUrl);
  const continuation = /\(\s*(?:cont(?:inued)?\.?\s*\d*\.?|to be continued)\s*\)\s*$/i.test(notice.body ?? "");

  useLayoutEffect(() => {
    close.current = onClose;
  }, [onClose]);
  useLayoutEffect(() => {
    const element = panel.current;
    if (!element) return;
    const dialog = sheet && element instanceof HTMLDialogElement ? element : null;
    if (dialog) {
      if (typeof dialog.showModal === "function") dialog.showModal();
      else dialog.setAttribute("open", "");
    }
    function position() {
      if (!element || sheet) return;
      const rect = anchor.element.getBoundingClientRect();
      const width = element.offsetWidth;
      const center = rect.left + rect.width / 2;
      const left = Math.max(12, Math.min(center - width / 2, window.innerWidth - width - 12));
      const boundary = anchor.mode === "hover" ? hoverBoundary?.current?.getBoundingClientRect() : undefined;
      const aboveEnd = Math.min(rect.top, boundary?.top ?? rect.top) - 11;
      const belowStart = rect.bottom + 11;
      const belowRoom = window.innerHeight - belowStart - 12;
      const aboveRoom = aboveEnd - 12;
      const body = element.querySelector<HTMLElement>(".notice-reader-body");
      element.style.removeProperty("--notice-body-limit");
      const naturalHeight = element.offsetHeight;
      const above = aboveRoom >= naturalHeight || belowRoom < naturalHeight && aboveRoom > belowRoom;
      if (boundary && body) {
        const room = (above ? aboveRoom : belowRoom) - naturalHeight + body.offsetHeight;
        if (room >= 64) element.style.setProperty("--notice-body-limit", `${room}px`);
      }
      const height = element.offsetHeight;
      const top = above ? aboveEnd - height : belowStart;
      element.style.left = `${left}px`;
      element.style.top = `${Math.max(12, Math.min(top, window.innerHeight - height - 12))}px`;
      element.style.setProperty("--notice-arrow", `${Math.max(20, Math.min(width - 20, center - left))}px`);
      element.dataset.position = above ? "above" : "below";
      element.toggleAttribute("data-detached", Boolean(above && boundary));
    }
    position();
    if (anchor.mode === "explicit") closer.current?.focus({ preventScroll: true });
    function keyboard(event: KeyboardEvent) {
      if (event.key === "Escape" && !sheet) {
        event.preventDefault();
        close.current(anchor.mode === "explicit");
      }
    }
    function outside(event: PointerEvent) {
      if (!sheet && event.target instanceof Node && !element?.contains(event.target) && !anchor.element.contains(event.target)) {
        close.current(false);
      }
    }
    let leaveTimer: ReturnType<typeof setTimeout> | undefined;
    function scheduleClose() {
      if (leaveTimer === undefined) leaveTimer = setTimeout(() => close.current(false), 200);
    }
    function watchPointer(event: PointerEvent) {
      if (event.pointerType !== "mouse" || !element) return;
      if (withinHoverPath(event.clientX, event.clientY, anchor.element.getBoundingClientRect(), element.getBoundingClientRect())) {
        clearTimeout(leaveTimer);
        leaveTimer = undefined;
      } else scheduleClose();
    }
    function outsideWindow(event: PointerEvent) {
      if (event.pointerType === "mouse" && event.relatedTarget === null) scheduleClose();
    }
    const watching = anchor.mode === "hover" && !sheet;
    if (watching) {
      document.addEventListener("pointermove", watchPointer);
      document.addEventListener("pointerout", outsideWindow);
    }
    const observer = sheet || typeof ResizeObserver === "undefined" ? null : new ResizeObserver(position);
    observer?.observe(element);
    window.addEventListener("resize", position);
    window.addEventListener("scroll", position, true);
    window.addEventListener("keydown", keyboard);
    document.addEventListener("pointerdown", outside, true);
    return () => {
      observer?.disconnect();
      window.removeEventListener("resize", position);
      window.removeEventListener("scroll", position, true);
      window.removeEventListener("keydown", keyboard);
      document.removeEventListener("pointerdown", outside, true);
      if (watching) {
        clearTimeout(leaveTimer);
        document.removeEventListener("pointermove", watchPointer);
        document.removeEventListener("pointerout", outsideWindow);
      }
      if (dialog?.open && typeof dialog.close === "function") dialog.close();
    };
  }, [anchor.element, anchor.mode, sheet, hoverBoundary]);

  const content = (
    <>
      <header className="notice-reader-head">
        <div>
          {notice.symbol && <span className="notice-reader-ticker">{notice.symbol}</span>}
          <h3 id={id}>{notice.title}</h3>
        </div>
        <button type="button" ref={closer} aria-label={t.close} className="notice-reader-close" onClick={() => onClose(true)}>
          <X size={17} aria-hidden="true" />
        </button>
      </header>
      {notice.date && notice.dateBasis && <div className="notice-reader-dates">
        <span>{notice.dateBasis === "PUBLICATION" ? t.published : t.recorded} · <time dateTime={notice.date}>{formatNoticeDate(notice.date, locale, true)}</time></span>
      </div>}
      <div className="notice-reader-body" tabIndex={0}>
        {Boolean(notice.scheduledEvents?.length) && <ul className="notice-reader-schedule" aria-label={t.scheduled}>
          {notice.scheduledEvents?.map(event => <li key={`${event.kind}-${event.date}`}>
            <span>{scheduledNoticeLabels[locale][event.kind]}</span>
            <time dateTime={event.date}>{formatNoticeDate(event.date, locale, true)}</time>
          </li>)}
        </ul>}
        <p>{notice.body || t.noBody}</p>
        {continuation && <small>{t.continuation}</small>}
      </div>
      {(source || archiveUrl) && <footer className="notice-reader-footer">
        <a href={source ?? archiveUrl} target="_blank" rel="noopener noreferrer">
          {source ? t.source : t.archive}<ExternalLink size={13} aria-hidden="true" />
        </a>
      </footer>}
    </>
  );

  return createPortal(sheet ? (
    <dialog ref={node => { panel.current = node; }} aria-labelledby={id} className="notice-reader notice-reader-sheet" data-portfolio-mobile={portfolioMobile || undefined} lang={locale}
      onCancel={event => { event.preventDefault(); onClose(true); }}
      onClick={event => { if (event.target === event.currentTarget) onClose(true); }}>
      <div className="notice-reader-content">{content}</div>
    </dialog>
  ) : (
    <section ref={node => { panel.current = node; }} role="dialog" aria-labelledby={id} className="notice-reader notice-reader-popover"
      lang={locale}>
      {content}
    </section>
  ), document.body);
}
