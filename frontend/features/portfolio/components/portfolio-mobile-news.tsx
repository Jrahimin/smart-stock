"use client";

import { ArrowRight, ChevronLeft, ChevronRight } from "lucide-react";
import { useRef, useState } from "react";

import { formatNoticeDate, newsTimelineCopy, noticeExcerpt, noticeHeadline, noticeSpotDetail } from "@/features/news-timeline/news-timeline-language";
import type { NoticeTag, TimelineNotice } from "@/features/news-timeline/news-timeline-types";
import { NoticeReader } from "@/features/news-timeline/notice-reader";
import type { AppLocale } from "@/lib/locale/app-locale";

export const mobileNewsCopy = {
  en: { filters: "Filters", clear: "Clear all", done: "Done", viewAll: "View all notices", back: "Back to preview" },
  bn: { filters: "ফিল্টার", clear: "সব মুছুন", done: "ঠিক আছে", viewAll: "সব ঘোষণা দেখুন", back: "সাম্প্রতিক তালিকায় ফিরুন" },
};

const previewSize = 3;

export function PortfolioMobileNews({ items, locale, filter, hasMore, isLoadingMore, loadError, onLoadMore }: {
  items: TimelineNotice[];
  locale: AppLocale;
  filter: NoticeTag | null;
  hasMore: boolean;
  isLoadingMore: boolean;
  loadError: boolean;
  onLoadMore: () => void;
}) {
  const t = newsTimelineCopy[locale];
  const mobile = mobileNewsCopy[locale];
  const [archive, setArchive] = useState(false);
  const [reader, setReader] = useState<{ notice: TimelineNotice; title: string; element: HTMLButtonElement } | null>(null);
  const list = useRef<HTMLDivElement>(null);
  const viewAll = useRef<HTMLButtonElement>(null);
  const back = useRef<HTMLButtonElement>(null);
  const showArchive = items.length > previewSize || hasMore || archive;

  function switchArchive(next: boolean) {
    setArchive(next);
    if (next && items.length <= previewSize && hasMore) onLoadMore();
    requestAnimationFrame(() => {
      (next ? back : viewAll).current?.focus({ preventScroll: true });
      if (!next) list.current?.scrollIntoView({ block: "nearest" });
    });
  }

  return (
    <div className="portfolio-mobile-notices" ref={list}>
      {archive && <button ref={back} type="button" className="portfolio-mobile-notices-back" onClick={() => switchArchive(false)}>
        <ChevronLeft size={16} aria-hidden="true" />{mobile.back}
      </button>}
      <ul className="portfolio-mobile-notice-list">
        {(archive ? items : items.slice(0, previewSize)).map(notice => {
          const spot = noticeSpotDetail(notice, locale);
          const title = noticeHeadline(notice, locale, filter);
          return (
            <li key={notice.id}>
              <button type="button" className="portfolio-mobile-notice" aria-haspopup="dialog"
                data-reading={reader?.notice.id === notice.id || undefined}
                onClick={event => setReader({ notice, title, element: event.currentTarget })}>
                <span className="portfolio-mobile-notice-copy">
                  <span className="portfolio-mobile-notice-meta"><strong>{notice.symbol}</strong><span aria-hidden="true">·</span><time dateTime={notice.date}>{formatNoticeDate(notice.date, locale)}</time></span>
                  <span className="portfolio-mobile-notice-title">{title}</span>
                  <span className="portfolio-mobile-notice-detail" data-spot={Boolean(spot) || undefined}>
                    {spot ? <span className="portfolio-mobile-spot-dates">
                      <span>{spot[0]}</span>{" "}<span><span className="portfolio-mobile-spot-divider">· </span>{spot[1]}</span>
                    </span> : noticeExcerpt(notice, locale, filter)}
                  </span>
                </span>
                <ChevronRight size={19} aria-hidden="true" />
              </button>
            </li>
          );
        })}
      </ul>
      {showArchive && <footer className="portfolio-mobile-notices-footer">
        {archive && loadError && <p role="status">{t.loadFailed}</p>}
        {!archive ? <button ref={viewAll} type="button" onClick={() => switchArchive(true)}>{mobile.viewAll}<ArrowRight size={17} aria-hidden="true" /></button>
          : hasMore && <button type="button" disabled={isLoadingMore} onClick={onLoadMore}>{isLoadingMore ? t.loading : loadError ? t.retry : t.loadOlder}</button>}
      </footer>}
      {reader && <NoticeReader portfolioMobile locale={locale} anchor={{ mode: "explicit", element: reader.element }}
        notice={{ symbol: reader.notice.symbol, title: reader.title, body: reader.notice.body,
          date: reader.notice.date, dateBasis: reader.notice.date_basis, scheduledEvents: reader.notice.scheduled_events, sourceUrl: reader.notice.source_url }}
        onClose={() => {
          setReader(null);
          requestAnimationFrame(() => reader.element.focus({ preventScroll: true }));
        }} />}
    </div>
  );
}
