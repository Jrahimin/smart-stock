"use client";

import { ArrowRight, CalendarDays, ChevronUp, ExternalLink, FileText } from "lucide-react";
import { useEffect, useId, useRef, useState, type CSSProperties } from "react";

import { dseDisclosureArchive, formatNoticeDate, newsTimelineCopy, originalNoticeUrl } from "@/features/news-timeline/news-timeline-language";
import { NoticeReader } from "@/features/news-timeline/notice-reader";
import { portfolioLanguage } from "@/features/portfolio/portfolio-language";
import { parseDecimal } from "@/features/portfolio/view-models/portfolio-view-model";
import type { BackendPortfolioWorkspaceDto } from "@/lib/api/backend-api-types";
import type { PortfolioUpcomingEventDto, PortfolioUpcomingEventsDto } from "@/lib/api/portfolio-api";
import type { AppLocale } from "@/lib/locale/app-locale";

import "./portfolio-events.css";

const previewCount = 3;

export function portfolioEventId(event: PortfolioUpcomingEventDto) {
  return `portfolio-event-${event.stock_id}-${event.kind.toLowerCase()}-${event.date}`;
}

export function PortfolioEvents({ data, schedule, loading, focus, visible, onReadAnnouncements, locale }: {
  data: BackendPortfolioWorkspaceDto;
  schedule: PortfolioUpcomingEventsDto | undefined;
  loading: boolean;
  focus: { id: string } | null;
  visible: boolean;
  onReadAnnouncements: () => void;
  locale: AppLocale;
}) {
  const id = useId();
  const [expanded, setExpanded] = useState(false);
  const [stockFilter, setStockFilter] = useState("");
  const [reader, setReader] = useState<{ event: PortfolioUpcomingEventDto; element: HTMLElement } | null>(null);
  const handled = useRef<{ id: string } | null>(null);
  const t = portfolioLanguage[locale].events;
  const common = newsTimelineCopy[locale];
  const stocks = data.holdings.map(item => item.symbol).sort();
  const selectedStock = stocks.includes(stockFilter) ? stockFilter : "";
  const events = schedule?.events ?? [];
  const matchingEvents = selectedStock ? events.filter(event => event.symbol === selectedStock) : events;
  const preview = matchingEvents.slice(0, previewCount);
  const more = matchingEvents.slice(previewCount);
  const weights = new Map(data.shape.position_exposure.map(row => [row.label, parseDecimal(row.weight_percent)]));
  const formatWeight = data.pulse.current_value_is_complete ? t.weight : t.knownWeight;
  const emptyLabel = data.holdings.length === 0 || schedule?.status === "NO_HOLDINGS" ? t.noHoldings
    : loading ? t.loading : selectedStock && events.length ? t.noMatches(selectedStock)
      : schedule?.status === "AVAILABLE" ? t.empty : t.unavailable;
  const bulletin = schedule?.status === "UNAVAILABLE" ? schedule.latest_recorded_date : null;

  useEffect(() => {
    if (!visible) setReader(null);
  }, [visible]);

  useEffect(() => {
    if (!focus || focus === handled.current) return;
    const index = schedule?.events.findIndex(event => portfolioEventId(event) === focus.id) ?? -1;
    if (index < 0) return;
    if (selectedStock) {
      setStockFilter("");
      return;
    }
    if (index >= previewCount && !expanded) {
      setExpanded(true);
      return;
    }
    const node = document.getElementById(focus.id);
    if (!node) return;
    const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    handled.current = focus;
    node.focus({ preventScroll: true });
    node.scrollIntoView?.({ behavior: reduced ? "instant" : "smooth", block: "center" });
  }, [focus, expanded, schedule, selectedStock]);

  function renderEvent(event: PortfolioUpcomingEventDto, nearest = false) {
    const itemId = portfolioEventId(event);
    const weight = weights.get(event.symbol);
    const sourceUrl = originalNoticeUrl(event.source_url);
    return (
      <li id={itemId} key={itemId} className="portfolio-event" data-nearest={nearest} tabIndex={-1}>
        <time dateTime={event.date}>{formatNoticeDate(event.date, locale)}</time>
        <span className="portfolio-event-dot" aria-hidden="true" />
        <div className="portfolio-event-name">
          {nearest && <span className="sr-only">{t.next} · </span>}
          <span><strong>{event.symbol}</strong><span aria-hidden="true"> · </span>{t.kinds[event.kind]}</span>
        </div>
        <div className="portfolio-event-meta">
          {weight != null && <span>{formatWeight(weight.toFixed(2))}</span>}
          <div className="portfolio-event-links">
            {event.announcement && (
              <button type="button" className="portfolio-event-notice" aria-haspopup="dialog"
                aria-label={`${event.symbol} · ${common.read}`} aria-expanded={reader?.event === event}
                onClick={click => setReader({ event, element: click.currentTarget })}>
                <FileText size={13} aria-hidden="true" />{common.read}
              </button>
            )}
            <a href={sourceUrl ?? dseDisclosureArchive} target="_blank" rel="noopener noreferrer"
              aria-label={`${event.symbol} · ${t.kinds[event.kind]} · ${sourceUrl ? t.source : t.archive}`}>
              {sourceUrl ? t.source : t.archive}<ExternalLink size={11} aria-hidden="true" />
            </a>
          </div>
        </div>
      </li>
    );
  }

  return (
    <section className="portfolio-events" aria-labelledby={`${id}-heading`}>
      <header className="portfolio-events-heading">
        <CalendarDays size={20} aria-hidden="true" />
        <div>
          <h3 id={`${id}-heading`}>{t.title}</h3>
          <p>{t.window}</p>
        </div>
        {events.length > 0 && stocks.length > 1 && <select className="portfolio-events-stock-filter" value={selectedStock}
          aria-label={t.filter} onChange={event => { setStockFilter(event.target.value); setExpanded(false); }}>
          <option value="">{t.allStocks}</option>
          {stocks.map(stock => <option key={stock} value={stock}>{stock}</option>)}
        </select>}
      </header>
      {preview.length > 0 ? (
        <ol className="portfolio-events-list" data-connected={preview.length > 1}
          style={{ "--portfolio-events-count": preview.length } as CSSProperties}>
          {preview.map((event, index) => renderEvent(event, index === 0))}
        </ol>
      ) : <div className="portfolio-events-state">
        <p role="status">{emptyLabel}</p>
        {bulletin && <p>{common.lastBulletin} · <time dateTime={bulletin}>{formatNoticeDate(bulletin, locale, true)}</time></p>}
        {!loading && data.holdings.length > 0 && <button type="button" onClick={onReadAnnouncements}>{common.viewNews}<ArrowRight size={13} aria-hidden="true" /></button>}
      </div>}
      {more.length > 0 && (
        <button type="button" className="portfolio-events-more" aria-expanded={expanded} aria-controls={`${id}-more`}
          onClick={() => setExpanded(value => !value)}>
          {expanded ? t.less : t.more}{expanded ? <ChevronUp size={15} aria-hidden="true" /> : <ArrowRight size={15} aria-hidden="true" />}
        </button>
      )}
      {more.length > 0 && <div id={`${id}-more`} className="portfolio-events-more-list" hidden={!expanded}>
        <ol className="portfolio-events-list" start={previewCount + 1}>
          {more.map(event => renderEvent(event))}
        </ol>
      </div>}
      {events.length > 0 && schedule?.status === "UNAVAILABLE" && <p className="portfolio-events-note">{t.partial}</p>}
      {reader && visible && <NoticeReader anchor={{ mode: "explicit", element: reader.element }} locale={locale}
        notice={{ symbol: reader.event.symbol, title: reader.event.title ?? t.kinds[reader.event.kind],
          body: reader.event.announcement, date: reader.event.notice_date ?? null, dateBasis: reader.event.notice_basis ?? null,
          scheduledEvents: [reader.event], sourceUrl: reader.event.source_url }}
        onClose={restore => {
          if (restore) requestAnimationFrame(() => reader.element.focus({ preventScroll: true }));
          setReader(null);
        }} />}
    </section>
  );
}
