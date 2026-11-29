"use client";

import { useInfiniteQuery } from "@tanstack/react-query";
import { ChevronDown, ExternalLink, Newspaper, SlidersHorizontal, X } from "lucide-react";
import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type KeyboardEvent } from "react";

import { useAuth } from "@/features/auth/context/auth-context";
import { AnnouncementStrip } from "@/features/news-timeline/announcement-strip";
import { dseDisclosureArchive, newsTimelineCopy } from "@/features/news-timeline/news-timeline-language";
import type { NoticeRange, NoticeTag, TimelineNotice } from "@/features/news-timeline/news-timeline-types";
import { assertBackendAuthSession, BackendApiError, getBackendAuthSessionVersion } from "@/lib/api/backend-api-client";
import type { BackendPortfolioWorkspaceDto } from "@/lib/api/backend-api-types";
import { getPortfolioNewsTimeline, type PortfolioUpcomingEventsDto } from "@/lib/api/portfolio-api";
import type { AppLocale } from "@/lib/locale/app-locale";
import { PortfolioEvents, portfolioEventId } from "./portfolio-events";
import { mobileNewsCopy, PortfolioMobileNews } from "./portfolio-mobile-news";
import { PortfolioNewsSearch } from "./portfolio-news-search";

import "./portfolio-news-timeline.css";

const quickTags = ["q1", "q2", "q3", "dividend", "agm"] as const;
const extraTags = ["meetings", "trading", "rating", "nav", "other"] as const;
const mobileExtraTags = ["agm", "record_date", ...extraTags] as const;
const ranges = ["recent", "90d", "all"] as const;
const tabs = ["news", "upcoming"] as const;
const mobileQuery = "(max-width: 640px)";
type TimelineTab = typeof tabs[number];

function subscribeToMobile(callback: () => void) {
  const media = window.matchMedia?.(mobileQuery);
  media?.addEventListener("change", callback);
  return () => media?.removeEventListener("change", callback);
}

export type UpcomingFocus = { id: string };

export function PortfolioNewsTimeline({ data, ownedKey, schedule, scheduleLoading, eventFocus, locale }: {
  data: BackendPortfolioWorkspaceDto;
  ownedKey: string;
  schedule: PortfolioUpcomingEventsDto | undefined;
  scheduleLoading: boolean;
  eventFocus: UpcomingFocus | null;
  locale: AppLocale;
}) {
  const id = useId();
  const t = newsTimelineCopy[locale];
  const mobile = useSyncExternalStore(subscribeToMobile, () => window.matchMedia?.(mobileQuery).matches ?? false, () => false);
  const m = mobileNewsCopy[locale];
  const [selectedTab, setSelectedTab] = useState<TimelineTab>("news");
  const [tags, setTags] = useState<NoticeTag[]>([]);
  const [preferredRange, setRange] = useState<NoticeRange>("recent");
  const [moreFilters, setMoreFilters] = useState(false);
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [selectedTicker, setTicker] = useState<string>();
  const [hashFocus, setHashFocus] = useState<UpcomingFocus | null>(null);
  const hashHandled = useRef(false);
  const controls = useRef<HTMLDivElement>(null);
  const moreMenu = useRef<HTMLDivElement>(null);
  const moreButton = useRef<HTMLButtonElement>(null);
  const filtersSheet = useRef<HTMLDialogElement>(null);
  const ticker = data.holdings.some(item => item.symbol === selectedTicker) ? selectedTicker : undefined;
  const quarter = tags.some(tag => tag === "q1" || tag === "q2" || tag === "q3");
  const menuTags: readonly NoticeTag[] = mobile ? mobileExtraTags : tags.includes("record_date") ? [...extraTags, "record_date"] : extraTags;
  const moreCount = menuTags.filter(tag => tags.includes(tag)).length
    + Number(mobile && preferredRange !== "recent" && !quarter);
  const range = quarter ? "all" : preferredRange;
  const { user, isAuthenticated } = useAuth();
  const authVersion = getBackendAuthSessionVersion();
  const result = useInfiniteQuery({
    queryKey: ["portfolio", "news", user?.id, authVersion, data.meta.exchange, ownedKey, range, tags, ticker, query],
    queryFn: ({ signal, pageParam }) => {
      assertBackendAuthSession(authVersion);
      return getPortfolioNewsTimeline(data.meta.exchange, { range, tags, ticker, q: query, cursor: pageParam }, signal);
    },
    initialPageParam: null as string | null,
    getNextPageParam: page => page.next_cursor ?? undefined,
    enabled: isAuthenticated && Boolean(ownedKey),
    staleTime: 60_000,
    retry: 1,
  });
  const items = useMemo(() => {
    const notices = new Map<string, TimelineNotice>();
    for (const page of result.data?.pages ?? []) {
      for (const notice of page.items) if (!notices.has(notice.id)) notices.set(notice.id, notice);
    }
    return [...notices.values()];
  }, [result.data]);

  useEffect(() => {
    const value = search.trim();
    const timer = setTimeout(() => setQuery(value), value ? 200 : 0);
    return () => clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    if (hashHandled.current || scheduleLoading) return;
    hashHandled.current = true;
    const target = window.location.hash.slice(1);
    if (schedule?.events.some(event => portfolioEventId(event) === target)) setHashFocus({ id: target });
  }, [schedule, scheduleLoading]);

  const focus = eventFocus ?? hashFocus;
  useEffect(() => {
    if (focus) setSelectedTab("upcoming");
  }, [focus]);

  useEffect(() => {
    if (!moreFilters || mobile) return;
    function closeOutside(event: PointerEvent | FocusEvent) {
      if (event.target instanceof Node && !moreMenu.current?.contains(event.target)) setMoreFilters(false);
    }
    document.addEventListener("pointerdown", closeOutside);
    document.addEventListener("focusin", closeOutside);
    return () => {
      document.removeEventListener("pointerdown", closeOutside);
      document.removeEventListener("focusin", closeOutside);
    };
  }, [moreFilters, mobile]);

  useLayoutEffect(() => {
    const dialog = filtersSheet.current;
    if (!mobile || !moreFilters || !dialog) return;
    dialog.showModal();
    return () => { if (dialog.open) dialog.close(); };
  }, [mobile, moreFilters]);

  function handleTabKey(event: KeyboardEvent<HTMLButtonElement>) {
    const next = event.key === "Home" ? "news" : event.key === "End" ? "upcoming"
      : event.key === "ArrowLeft" || event.key === "ArrowRight" ? selectedTab === "news" ? "upcoming" : "news"
      : null;
    if (!next) return;
    event.preventDefault();
    setSelectedTab(next);
    document.getElementById(`${id}-tab-${next}`)?.focus();
  }

  function toggleTag(filter: NoticeTag) {
    setTags(current => current.includes(filter) ? current.filter(tag => tag !== filter) : [...current, filter].sort());
  }

  function filterButton(filter: NoticeTag | null) {
    return <button key={filter ?? "all"} type="button" className="portfolio-news-filter"
      aria-pressed={filter ? tags.includes(filter) : tags.length === 0}
      onClick={() => {
        if (filter) toggleTag(filter);
        else setTags([]);
      }}>
      {filter ? t.tags[filter] : t.all}
    </button>;
  }

  const empty = !ownedKey || result.data?.pages[0]?.status === "NO_HOLDINGS" ? t.noHoldings
    : result.isPending ? t.loading
    : result.isError ? t.error
    : query || tags.length || ticker ? t.noMatches
    : range === "all" ? t.noNotices : t.noRecent;
  const expandingRange = ownedKey && !result.isPending && !result.isError && !items.length && range !== "all";
  const feedKey = `${ownedKey}:${range}:${tags.join(",")}:${ticker}:${query}`;
  function loadMore() {
    if (result.error instanceof BackendApiError && result.error.status === 422) void result.refetch();
    else void result.fetchNextPage();
  }

  function closeFilters() {
    setMoreFilters(false);
    requestAnimationFrame(() => moreButton.current?.focus({ preventScroll: true }));
  }

  const dateSelect = (
    <label className="portfolio-news-range">
      <span className={mobile ? "portfolio-news-range-label" : "sr-only"}>{t.dateRange}</span>
      <select value={range} disabled={quarter} onChange={event => setRange(event.currentTarget.value as NoticeRange)}>
        {ranges.map(value => <option key={value} value={value}>{t.ranges[value]}</option>)}
      </select>
      <ChevronDown size={15} aria-hidden="true" />
    </label>
  );
  const searchBox = (
    <PortfolioNewsSearch holdings={data.holdings} locale={locale} value={search} ticker={ticker} showInlineTicker={!mobile}
      onChange={setSearch} onClear={() => { setSearch(""); setQuery(""); }} onTicker={symbol => {
        setTicker(symbol);
        if (symbol) { setSearch(""); setQuery(""); }
      }} />
  );
  const categoryOptions = menuTags.map(filter => <label className="portfolio-news-extra-option" key={filter}>
    <input type="checkbox" checked={tags.includes(filter)} onChange={() => toggleTag(filter)} />
    {t.tags[filter]}
  </label>);
  const filtersMenu = (
    <div className="portfolio-news-more-wrap" ref={moreMenu} onKeyDown={event => {
      if (!mobile && event.key === "Escape" && moreFilters) {
        event.stopPropagation();
        closeFilters();
      }
    }}>
      <button ref={moreButton} type="button" className="portfolio-news-filter portfolio-news-more"
        data-selected={moreCount > 0} aria-expanded={moreFilters} aria-controls={`${id}-extra`} aria-haspopup={mobile ? "dialog" : undefined}
        onClick={() => setMoreFilters(value => !value)}>
        {mobile && <SlidersHorizontal size={15} aria-hidden="true" />}
        {mobile ? m.filters : t.moreFilters}{moreCount > 0 && <span className="portfolio-news-more-count">{moreCount.toLocaleString(locale)}</span>}
        {!mobile && <ChevronDown size={13} aria-hidden="true" />}
      </button>
      {mobile ? <dialog id={`${id}-extra`} ref={filtersSheet} className="portfolio-news-filter-sheet" aria-label={m.filters}
        onCancel={event => { event.preventDefault(); closeFilters(); }}
        onClick={event => { if (event.target === event.currentTarget) closeFilters(); }}>
        <div className="portfolio-news-filter-sheet-content">
          <h3>{m.filters}</h3>
          <div className="portfolio-news-filter-sheet-options">
            {dateSelect}
            {categoryOptions}
          </div>
          <div className="portfolio-news-filter-actions">
            <button type="button" className="portfolio-news-filter" onClick={() => {
              setTags([]);
              setRange("recent");
              setTicker(undefined);
              setSearch("");
              setQuery("");
              closeFilters();
            }}>{m.clear}</button>
            <button type="button" className="portfolio-news-filter" onClick={closeFilters}>{m.done}</button>
          </div>
        </div>
      </dialog> : <div id={`${id}-extra`} className="portfolio-news-extra" role="group" aria-label={t.moreFilters} hidden={!moreFilters}>
        {categoryOptions}
      </div>}
    </div>
  );

  return (
    <section className="portfolio-news" data-mobile={mobile || undefined} aria-labelledby={`${id}-title`} lang={locale}>
      <header className="portfolio-news-head">
        <div className="portfolio-news-identity">
          <span className="portfolio-news-icon" aria-hidden="true"><Newspaper size={22} strokeWidth={1.8} /></span>
          <div><h2 id={`${id}-title`}>{t.title}</h2><p>{t.owned}</p></div>
        </div>
        <div className="portfolio-news-tabs" role="tablist" aria-labelledby={`${id}-title`}>
          {tabs.map(tab => (
            <button type="button" key={tab} id={`${id}-tab-${tab}`} role="tab" aria-selected={selectedTab === tab}
              aria-controls={`${id}-panel-${tab}`} tabIndex={selectedTab === tab ? 0 : -1}
              onClick={() => setSelectedTab(tab)} onKeyDown={handleTabKey}>{t[tab]}</button>
          ))}
        </div>
      </header>
      <div id={`${id}-panel-news`} className="portfolio-news-body" role="tabpanel"
        aria-labelledby={`${id}-tab-news`} hidden={selectedTab !== "news"}>
        {Boolean(ownedKey) && (
          <div className="portfolio-news-controls" ref={controls}>
            {mobile ? <>{searchBox}{filtersMenu}</> : dateSelect}
            <div className="portfolio-news-quick" role="group" aria-label={t.categories}>
              {[null, ...(mobile ? quickTags.slice(0, -1) : quickTags)].map(filterButton)}
              {!mobile && filtersMenu}
            </div>
            {!mobile && searchBox}
            {mobile && ticker && <button type="button" className="portfolio-news-ticker-chip" aria-label={t.removeTicker(ticker)} onClick={() => setTicker(undefined)}>
              {ticker}<X size={15} aria-hidden="true" />
            </button>}
          </div>
        )}
        {items.length ? (
          mobile ? <PortfolioMobileNews key={feedKey}
            items={items} locale={locale} filter={tags.length === 1 ? tags[0] : null}
            hasMore={result.hasNextPage} isLoadingMore={result.isFetchingNextPage} loadError={result.isFetchNextPageError}
            onLoadMore={loadMore} />
          : <AnnouncementStrip key={feedKey}
            items={items} locale={locale} filter={tags.length === 1 ? tags[0] : null} visible={selectedTab === "news"} hoverBoundary={controls}
            hasMore={result.hasNextPage} isLoadingMore={result.isFetchingNextPage} loadError={result.isFetchNextPageError}
            onLoadMore={loadMore} archiveUrl={dseDisclosureArchive} />
        ) : (
          <div className="portfolio-news-state">
            <p role="status">{empty}</p>
            {!result.isPending && result.isError && <button type="button" onClick={() => { void result.refetch(); }}>{t.retry}</button>}
            {expandingRange && <button type="button" onClick={() => setRange("all")}>{t.showArchive}</button>}
          </div>
        )}
        {Boolean(ownedKey) && !items.length && (
          <div className="portfolio-news-archive">
            <a href={dseDisclosureArchive} target="_blank" rel="noopener noreferrer">{t.archive}<ExternalLink size={13} aria-hidden="true" /></a>
          </div>
        )}
      </div>
      <div id={`${id}-panel-upcoming`} className="portfolio-news-body" role="tabpanel"
        aria-labelledby={`${id}-tab-upcoming`} hidden={selectedTab !== "upcoming"}>
        <PortfolioEvents data={data} schedule={schedule} loading={scheduleLoading} locale={locale}
          focus={selectedTab === "upcoming" ? focus : null} visible={selectedTab === "upcoming"}
          onReadAnnouncements={() => {
            setSelectedTab("news");
            document.getElementById(`${id}-tab-news`)?.focus();
          }} />
      </div>
    </section>
  );
}
