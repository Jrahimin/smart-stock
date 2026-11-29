"use client";

import { ArrowDownToLine, ArrowUpRight, ChevronLeft, ChevronRight, GripHorizontal, RotateCw } from "lucide-react";
import { useEffect, useEffectEvent, useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent, type RefObject } from "react";

import type { AppLocale } from "@/lib/locale/app-locale";
import { NoticeReader } from "./notice-reader";
import { formatNoticeDate, newsTimelineCopy, noticeExcerpt, noticeHeadline } from "./news-timeline-language";
import type { NoticeReaderAnchor, NoticeTag, TimelineNotice } from "./news-timeline-types";

import "./announcement-strip.css";

const settleMs = 190;
const fadeOutMs = 360;
const hiddenMs = 65;
const fadeInMs = 540;
const endPauseMs = 1050;
const dragThreshold = 6;
const scrollQuietMs = 100;

function findTile(track: HTMLElement, id: string) {
  return [...track.querySelectorAll<HTMLButtonElement>("[data-notice-id]")].find(node => node.dataset.noticeId === id);
}

function leftOf(track: HTMLElement, tile: HTMLElement) {
  return track.scrollLeft + tile.getBoundingClientRect().left - track.getBoundingClientRect().left - 2;
}

function snapPoint(track: HTMLElement, tile: HTMLElement) {
  return Math.max(0, Math.min(track.scrollWidth - track.clientWidth, leftOf(track, tile)));
}

type StripProps = {
  items: TimelineNotice[];
  locale: AppLocale;
  filter: NoticeTag | null;
  visible: boolean;
  hasMore: boolean;
  isLoadingMore: boolean;
  loadError: boolean;
  onLoadMore: () => void;
  archiveUrl?: string;
  hoverBoundary?: RefObject<HTMLElement | null>;
};

export function AnnouncementStrip({ items, locale, filter, visible, hasMore, isLoadingMore, loadError, onLoadMore, archiveUrl, hoverBoundary }: StripProps) {
  const t = newsTimelineCopy[locale];
  const track = useRef<HTMLDivElement>(null);
  const loop = useRef<HTMLDivElement>(null);
  const grip = useRef<HTMLLabelElement>(null);
  const [activeId, setActiveId] = useState(items[0]?.id);
  const [reader, setReader] = useState<(NoticeReaderAnchor & { id: string }) | null>(null);
  const activeIdRef = useRef(activeId);
  const offset = useRef<{ id: string; left: number } | null>(null);
  const drag = useRef<{
    id: number; x: number; y: number; from: number; moved: boolean;
    sampleX: number; sampleTime: number; velocity: number;
  } | null>(null);
  const ignoreClick = useRef(false);
  const mouse = useRef<{ x: number; y: number } | null>(null);
  const hoverTarget = useRef<HTMLElement | null>(null);
  const destination = useRef<number | null>(null);
  const frame = useRef<number | null>(null);
  const settleTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const hoverTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const activeIndex = Math.max(0, items.findIndex(item => item.id === activeId));
  const current = items[activeIndex];
  const isLast = items.length > 1 && activeIndex === items.length - 1;
  const openItem = visible && reader ? items.find(item => item.id === reader.id) : undefined;

  function remember() {
    const viewport = track.current;
    const id = activeIdRef.current;
    if (!viewport || !id || !viewport.clientWidth) return;
    const last = viewport.children[items.length - 1] as HTMLElement | undefined;
    const max = last ? snapPoint(viewport, last) : 0;
    const progress = max > 0 ? Math.max(0, Math.min(1, viewport.scrollLeft / max)) : 0;
    grip.current?.style.setProperty("--scroll-ratio", String(progress));
    const tile = findTile(viewport, id);
    if (tile) offset.current = { id, left: leftOf(viewport, tile) - viewport.scrollLeft };
  }

  useLayoutEffect(() => {
    if (!visible || !track.current || !items.length) return;
    const viewport = track.current;
    const anchor = offset.current;
    const anchoredTile = anchor && findTile(viewport, anchor.id);
    if (anchoredTile) {
      viewport.scrollLeft = leftOf(viewport, anchoredTile) - anchor.left;
    } else if (!items.some(item => item.id === activeIdRef.current)) {
      activeIdRef.current = items[0].id;
      setActiveId(items[0].id);
      viewport.scrollLeft = 0;
    }
    remember();
  }, [items, visible]);

  useLayoutEffect(() => {
    const viewport = track.current;
    if (!visible || !viewport || typeof ResizeObserver === "undefined") return;
    let width = viewport.clientWidth;
    const observer = new ResizeObserver(() => {
      if (!viewport.clientWidth || viewport.clientWidth === width) return;
      width = viewport.clientWidth;
      const tile = findTile(viewport, activeIdRef.current);
      if (!tile) return;
      cancelSnap();
      viewport.scrollLeft = snapPoint(viewport, tile);
      remember();
    });
    observer.observe(viewport);
    return () => observer.disconnect();
  }, [visible, items]);

  useEffect(() => {
    if (!visible) setReader(null);
    const viewport = track.current;
    return () => {
      if (viewport) {
        delete viewport.dataset.dragging;
        delete viewport.dataset.snapping;
        delete viewport.dataset.wrapping;
      }
      if (frame.current !== null) cancelAnimationFrame(frame.current);
      frame.current = null;
      if (settleTimer.current !== null) clearTimeout(settleTimer.current);
      if (hoverTimer.current !== null) clearTimeout(hoverTimer.current);
      drag.current = null;
      destination.current = null;
      settleTimer.current = null;
      hoverTimer.current = null;
      hoverTarget.current = null;
    };
  }, [visible]);

  function stopHoverTimer() {
    if (hoverTimer.current !== null) clearTimeout(hoverTimer.current);
    hoverTimer.current = null;
    hoverTarget.current = null;
  }

  function cancelSnap() {
    if (frame.current !== null) cancelAnimationFrame(frame.current);
    frame.current = null;
    destination.current = null;
    if (track.current) {
      delete track.current.dataset.snapping;
      delete track.current.dataset.wrapping;
    }
    if (settleTimer.current !== null) clearTimeout(settleTimer.current);
    settleTimer.current = null;
  }

  function closeReader(restoreFocus: boolean) {
    stopHoverTimer();
    if (restoreFocus && reader?.mode === "explicit") {
      const target = reader.element;
      requestAnimationFrame(() => {
        const focus = loop.current?.contains(target) && track.current
          ? findTile(track.current, activeIdRef.current) : target;
        focus?.focus({ preventScroll: true });
      });
    }
    setReader(null);
  }

  function setActive(index: number) {
    const id = items[index]?.id;
    if (!id || id === activeIdRef.current) return;
    activeIdRef.current = id;
    setActiveId(id);
  }

  function indexAt(viewport: HTMLElement, left: number) {
    const first = viewport.firstElementChild as HTMLElement | null;
    const second = first?.nextElementSibling as HTMLElement | null;
    const pitch = first && second ? leftOf(viewport, second) - leftOf(viewport, first) : 0;
    return pitch > 0 ? Math.min(items.length - 1, Math.max(0, Math.round(left / pitch))) : 0;
  }

  function follow(viewport: HTMLElement) {
    setActive(indexAt(viewport, viewport.scrollLeft));
    remember();
  }

  function stepTo(index: number, focus = false, animate = true) {
    const wraps = index === items.length && Boolean(loop.current);
    const logicalIndex = wraps ? 0 : index;
    const item = items[logicalIndex];
    const viewport = track.current;
    if (!item || !viewport) return;
    const node = findTile(viewport, item.id);
    if (!node) return;
    cancelSnap();
    const start = viewport.scrollLeft;
    const goal = snapPoint(viewport, node);
    function arrive() {
      if (!viewport || !node) return;
      viewport.scrollLeft = goal;
      setActive(logicalIndex);
      remember();
    }
    function finish() {
      if (!viewport || !node) return;
      if (focus && wraps) node.focus({ preventScroll: true });
      delete viewport.dataset.snapping;
      delete viewport.dataset.wrapping;
      frame.current = null;
      destination.current = null;
    }
    if (focus && !wraps) node.focus({ preventScroll: true });
    if (!animate || (!wraps && Math.abs(goal - start) < 1) || window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) {
      arrive();
      finish();
      return;
    }
    destination.current = index;
    viewport.dataset.snapping = "true";
    const begin = performance.now();
    function slide(now: number) {
      if (!viewport) return;
      const fraction = Math.min(1, (now - begin) / settleMs);
      const progress = 1 - (1 - fraction) ** 3;
      viewport.scrollLeft = start + (goal - start) * progress;
      follow(viewport);
      if (fraction < 1) {
        frame.current = requestAnimationFrame(slide);
      } else {
        arrive();
        finish();
      }
    }
    function fadeOut(now: number) {
      if (!viewport) return;
      const fraction = Math.min(1, (now - begin) / fadeOutMs);
      viewport.style.setProperty("--wrap-row-opacity", String(1 - fraction));
      if (fraction < 1) {
        frame.current = requestAnimationFrame(fadeOut);
        return;
      }
      // Reset only once the tiles are hidden, then give the reset its own frame.
      arrive();
      const revealAt = now + hiddenMs;
      function fadeIn(time: number) {
        if (!viewport) return;
        const fraction = Math.min(1, Math.max(0, (time - revealAt) / fadeInMs));
        viewport.style.setProperty("--wrap-row-opacity", String(1 - (1 - fraction) ** 2));
        if (fraction < 1) frame.current = requestAnimationFrame(fadeIn);
        else finish();
      }
      frame.current = requestAnimationFrame(fadeIn);
    }
    if (wraps) {
      viewport.style.setProperty("--wrap-row-opacity", "1");
      viewport.dataset.wrapping = "true";
    }
    frame.current = requestAnimationFrame(wraps ? fadeOut : slide);
  }

  const returnToStart = useEffectEvent(() => {
    const viewport = track.current;
    if (!viewport || !visible || !isLast || reader || document.hidden
      || window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
    const focus = document.activeElement;
    stepTo(items.length, Boolean(focus?.matches(".announcement-tile") && viewport.contains(focus)));
  });

  useEffect(() => {
    if (!visible || !isLast || reader) return;
    let timer: ReturnType<typeof setTimeout>;
    function afterPause() {
      // The slider and track both need to be released before advancing.
      const tile = track.current?.querySelector('.announcement-tile[data-active="true"]');
      const inspecting = tile?.matches(":focus-visible") || (window.matchMedia?.("(hover: hover)").matches
        && track.current?.querySelector(".announcement-tile:hover"));
      if (inspecting || drag.current || grip.current?.matches(":active") || frame.current !== null || settleTimer.current !== null) {
        timer = setTimeout(afterPause, endPauseMs);
        return;
      }
      returnToStart();
    }
    timer = setTimeout(afterPause, endPauseMs);
    return () => clearTimeout(timer);
  }, [visible, isLast, reader, current?.id]);

  function scrollChanged() {
    const viewport = track.current;
    if (!viewport) return;
    follow(viewport);
    if (drag.current?.moved || frame.current !== null) return;
    if (!isLast && !hoverTarget.current?.matches(":hover")) stopHoverTimer();
    setReader(value => value?.mode === "hover" ? null : value);
    if (settleTimer.current !== null) clearTimeout(settleTimer.current);
    settleTimer.current = setTimeout(() => {
      settleTimer.current = null;
    }, scrollQuietMs);
  }

  function pointerDown(event: PointerEvent<HTMLDivElement>) {
    ignoreClick.current = false;
    if (!event.isPrimary || event.button !== 0) return;
    cancelSnap();
    stopHoverTimer();
    if (event.pointerType === "touch") {
      closeReader(false);
      return;
    }
    if (event.currentTarget.scrollWidth <= event.currentTarget.clientWidth) return;
    drag.current = {
      id: event.pointerId, x: event.clientX, y: event.clientY, from: event.currentTarget.scrollLeft, moved: false,
      sampleX: event.clientX, sampleTime: event.timeStamp, velocity: 0,
    };
  }

  function pointerMove(event: PointerEvent<HTMLDivElement>) {
    const moved = !mouse.current || mouse.current.x !== event.clientX || mouse.current.y !== event.clientY;
    if (event.pointerType === "mouse") mouse.current = { x: event.clientX, y: event.clientY };
    const intent = drag.current;
    if (!intent) {
      if (moved) hoverTile(event);
      return;
    }
    if (event.pointerId !== intent.id) return;
    const dx = event.clientX - intent.x;
    if (!intent.moved) {
      if (Math.abs(dx) < dragThreshold || Math.abs(dx) < Math.abs(event.clientY - intent.y)) return;
      intent.moved = true;
      ignoreClick.current = true;
      closeReader(false);
      event.currentTarget.dataset.dragging = "true";
      event.currentTarget.setPointerCapture(event.pointerId);
    }
    const elapsed = event.timeStamp - intent.sampleTime;
    if (elapsed > 0) {
      const velocity = (intent.sampleX - event.clientX) / elapsed;
      intent.velocity = intent.velocity * .3 + velocity * .7;
      intent.sampleX = event.clientX;
      intent.sampleTime = event.timeStamp;
    }
    event.currentTarget.scrollLeft = intent.from - dx;
    follow(event.currentTarget);
  }

  function pointerEnd(event: PointerEvent<HTMLDivElement>) {
    const intent = drag.current;
    if (!intent || event.pointerId !== intent.id) return;
    drag.current = null;
    if (!intent.moved) return;
    const viewport = event.currentTarget;
    const released = event.type === "pointerup" && event.timeStamp - intent.sampleTime < 75;
    const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    const glide = released && !reduced ? Math.max(-150, Math.min(150, intent.velocity * 88)) : 0;
    stepTo(indexAt(viewport, viewport.scrollLeft + glide));
    delete event.currentTarget.dataset.dragging;
  }

  function hoverTile(event: PointerEvent<HTMLElement>) {
    if (event.pointerType !== "mouse" || event.buttons || reader?.mode === "explicit") return;
    if (!window.matchMedia?.("(hover: hover) and (pointer: fine) and (min-width: 621px)").matches) return;
    const element = (event.target as HTMLElement).closest<HTMLButtonElement>("[data-notice-id]");
    const id = element?.dataset.noticeId;
    if (!element || !id || hoverTarget.current === element || reader?.element === element) return;
    const candidate = { id, element, mode: "hover" as const };
    stopHoverTimer();
    // A move directly onto another tile hands off the reader. Its previous
    // leave timer must not cancel the new tile's pending preview.
    if (reader?.mode === "hover") setReader(null);
    hoverTarget.current = element;
    function showWhenStill() {
      if (hoverTarget.current !== element) return;
      if (frame.current !== null || settleTimer.current !== null) {
        hoverTimer.current = setTimeout(showWhenStill, scrollQuietMs);
        return;
      }
      hoverTimer.current = null;
      hoverTarget.current = null;
      if (candidate.element.isConnected && candidate.element.matches(":hover")) setReader(candidate);
    }
    hoverTimer.current = setTimeout(showWhenStill, 175);
  }

  function browse(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    const next = { ArrowLeft: index - 1, ArrowRight: index + 1, Home: 0, End: items.length - 1 }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    closeReader(false);
    if (destination.current === items.length) return;
    stepTo(Math.min(items.length === 1 ? 0 : items.length, Math.max(0, next)), true);
  }

  if (!current) return null;
  const isFirst = activeIndex === 0;
  function moveBy(direction: number) {
    closeReader(false);
    const index = destination.current ?? activeIndex;
    if (index === items.length) return;
    stepTo(Math.min(items.length, Math.max(0, index + direction)));
  }
  function renderTile(item: TimelineNotice, index: number, copy = false) {
    return (
            <button type="button" key={item.id} data-notice-id={item.id} className="announcement-tile"
              aria-haspopup="dialog" aria-expanded={openItem?.id === item.id} data-active={!copy && index === activeIndex}
              aria-label={`[${item.symbol ?? ""}] ${noticeHeadline(item, locale, filter)} · ${formatNoticeDate(item.date, locale)} · ${t.read}`}
              tabIndex={!copy && index === activeIndex ? 0 : -1}
              onPointerLeave={event => {
                if (hoverTarget.current === event.currentTarget) stopHoverTimer();
              }}
              onKeyDown={event => browse(event, index)}
              onMouseDown={copy ? event => event.preventDefault() : undefined}
              onClick={event => {
                stopHoverTimer();
                if (!copy) stepTo(index, false, false);
                setReader({ id: item.id, element: event.currentTarget, mode: "explicit" });
              }}>
              <span className="announcement-tile-meta">
                {item.symbol && <span className="announcement-ticker">{item.symbol}</span>}
                <time dateTime={item.date}>{formatNoticeDate(item.date, locale)}</time>
              </span>
              <span className="announcement-title">
                <strong>{noticeHeadline(item, locale, filter)}</strong><ChevronRight size={14} aria-hidden="true" />
              </span>
              <span className="announcement-excerpt">{noticeExcerpt(item, locale, filter)}</span>
            </button>
    );
  }
  return (
    <div className="announcement-strip">
      <div className="announcement-stage">
        <div className="announcement-wave" aria-hidden="true" />
        <button className="announcement-arrow announcement-prev" aria-label={t.previous} type="button" disabled={isFirst}
          onClick={() => moveBy(-1)}><ChevronLeft size={20} aria-hidden="true" /></button>
        <div className="announcement-track" ref={track} onScroll={scrollChanged} data-multiple={items.length > 1}
          data-at-end={isLast || undefined}
          data-short={items.length < 5} data-pair={items.length === 2}
          style={{ "--notice-count": Math.min(5, items.length) } as CSSProperties}
          onWheel={event => { if ((event.deltaX || event.shiftKey) && frame.current !== null) cancelSnap(); }}
          onPointerDown={pointerDown} onPointerMove={pointerMove} onPointerUp={pointerEnd}
          onPointerCancel={pointerEnd} onLostPointerCapture={pointerEnd}
          onPointerLeave={() => {
            if (drag.current?.moved) return;
            stopHoverTimer();
            ignoreClick.current = false;
            drag.current = null;
          }}
          onClickCapture={event => {
            if (ignoreClick.current && event.detail !== 0) { event.preventDefault(); event.stopPropagation(); }
            ignoreClick.current = false;
          }}>
          {items.map((item, index) => renderTile(item, index))}
          {items.length > 1 && <div className="announcement-loop" ref={loop} aria-hidden="true">
            {items.slice(0, Math.min(3, items.length - 1)).map((item, index) => renderTile(item, index, true))}
          </div>}
        </div>
        <button className="announcement-arrow announcement-next" aria-label={isLast ? t.wrap : t.next} title={isLast ? t.wrap : undefined}
          type="button" disabled={items.length < 2} onClick={() => moveBy(1)}>
          {isLast ? <RotateCw size={15} aria-hidden="true" /> : <ChevronRight size={20} aria-hidden="true" />}
        </button>
        <div className="announcement-ribbon">
          <label className="announcement-grip" ref={grip}>
            <span className="sr-only">{t.grip}</span>
            <input type="range" min={0} max={Math.max(1, items.length - 1)} value={activeIndex} disabled={items.length < 2}
              aria-valuetext={`${formatNoticeDate(current.date, locale)} · ${current.symbol ?? ""} ${noticeHeadline(current, locale, filter)}`}
              onChange={event => { closeReader(false); stepTo(event.currentTarget.valueAsNumber, false, false); }} />
            <span className="announcement-grip-glyph" style={{ "--progress-ratio": activeIndex / Math.max(1, items.length - 1) } as CSSProperties} aria-hidden="true">
              <GripHorizontal size={18} />
            </span>
          </label>
          <div className="announcement-ribbon-meta">
            <span className="announcement-active-date" aria-live="polite">
              <span className="sr-only">{current.symbol} · {noticeHeadline(current, locale, filter)} · </span>
              {current.date_basis === "PUBLICATION" ? t.published : t.recorded} · <time dateTime={current.date}>{formatNoticeDate(current.date, locale, true)}</time>
            </span>
            {items.length > 1 && <button className="announcement-latest" type="button" disabled={isFirst} onClick={() => { closeReader(false); stepTo(isLast ? items.length : 0, true); }}>
              {isLast ? t.wrapShort : t.latest}<ArrowUpRight size={13} aria-hidden="true" />
            </button>}
          </div>
        </div>
      </div>
      <footer className="announcement-strip-footer">
        <div>
          {loadError && <span role="status">{t.loadFailed}</span>}
          {hasMore && <button type="button" onClick={onLoadMore} disabled={isLoadingMore}>
            <ArrowDownToLine size={14} aria-hidden="true" />{isLoadingMore ? t.loading : loadError ? t.retry : t.loadOlder}
          </button>}
        </div>
        {archiveUrl && <a href={archiveUrl} target="_blank" rel="noopener noreferrer">
          {t.archive}<ArrowUpRight size={14} aria-hidden="true" />
        </a>}
      </footer>
      {reader && openItem && <NoticeReader
        notice={{ symbol: openItem.symbol, title: openItem.title, body: openItem.body, date: openItem.date,
          dateBasis: openItem.date_basis, sourceUrl: openItem.source_url, scheduledEvents: openItem.scheduled_events }}
        anchor={reader} locale={locale} archiveUrl={archiveUrl} onClose={closeReader} hoverBoundary={hoverBoundary} />}
    </div>
  );
}
