import type { AppLocale } from "@/lib/locale/app-locale";
import type { NoticeTag, ScheduledNoticeKind, TimelineNotice } from "./news-timeline-types";

export const scheduledNoticeLabels: Record<AppLocale, Record<ScheduledNoticeKind, string>> = {
  en: {
    BOARD_MEETING: "Board meeting", TRUSTEE_MEETING: "Trustee meeting", AGM: "AGM", EGM: "EGM",
    RECORD_DATE: "Record date", EARNINGS_RELEASE: "Earnings release", EX_DIVIDEND: "Ex-dividend date",
    DIVIDEND_PAYMENT: "Dividend payment", CORPORATE_ACTION: "Corporate action",
  },
  bn: {
    BOARD_MEETING: "বোর্ড সভা", TRUSTEE_MEETING: "ট্রাস্টি সভা", AGM: "বার্ষিক সাধারণ সভা", EGM: "বিশেষ সাধারণ সভা",
    RECORD_DATE: "রেকর্ড ডেট", EARNINGS_RELEASE: "আর্থিক ফল প্রকাশ", EX_DIVIDEND: "এক্স-ডিভিডেন্ড তারিখ",
    DIVIDEND_PAYMENT: "লভ্যাংশ প্রদান", CORPORATE_ACTION: "করপোরেট কার্যক্রম",
  },
};

export const newsTimelineCopy = {
  en: {
    title: "Portfolio events",
    owned: "Owned shares",
    news: "News",
    viewNews: "View announcements",
    upcoming: "Upcoming",
    previous: "Newer announcement",
    next: "Older announcement",
    wrap: "Back to the newest announcement",
    wrapShort: "Back to newest",
    grip: "Browse announcements",
    read: "Read notice",
    close: "Close notice",
    source: "Original source",
    archive: "DSE archive",
    published: "Published",
    recorded: "Recorded",
    scheduled: "Scheduled",
    latest: "Jump to latest",
    loadOlder: "Load earlier notices",
    loading: "Loading announcements…",
    loadFailed: "Couldn’t load earlier notices.",
    error: "Announcements are temporarily unavailable.",
    retry: "Try again",
    noHoldings: "Announcements for your owned shares will appear here.",
    noMatches: "No announcements match these filters.",
    noRecent: "No announcements for your holdings in this date range.",
    noNotices: "There are no recorded announcements for your holdings.",
    noBody: "The source did not supply the notice text.",
    continuation: "The archived notice ends with a continuation marker. The text shown is the part available here.",
    showArchive: "Search all dates",
    search: "Search stocks or notices",
    searchWithin: "Search notices",
    removeTicker: (ticker: string) => `Remove ${ticker} filter`,
    clearSearch: "Clear search",
    dateRange: "Date range",
    ranges: { recent: "Last 30 days", "90d": "Last 90 days", all: "All available dates" },
    categories: "Announcement filters",
    moreFilters: "More",
    all: "All",
    tags: { q1: "Q1", q2: "Q2", q3: "Q3", dividend: "Dividend", agm: "AGM", record_date: "Record dates", meetings: "Meetings", trading: "Trading", rating: "Credit rating", nav: "Daily NAV", other: "Other" },
    quarterTitle: (quarter: string) => `${quarter} financial results`,
    dividends: "Dividend declaration",
    dividendAndAgm: "Dividend and AGM notice",
    board: "Board meeting scheduled",
    trustee: "Trustee meeting scheduled",
    spot: "Spot market trading",
    spotDates: "Spot trading",
    eps: "Consolidated EPS",
    versus: "vs.",
    lastBulletin: "Latest recorded bulletin",
  },
  bn: {
    title: "পোর্টফোলিওর খবর",
    owned: "কেনা শেয়ার",
    news: "ঘোষণা",
    viewNews: "ঘোষণা দেখুন",
    upcoming: "আসন্ন",
    previous: "নতুন ঘোষণা",
    next: "পুরোনো ঘোষণা",
    wrap: "সর্বশেষ ঘোষণায় ফিরুন",
    wrapShort: "সর্বশেষে ফিরুন",
    grip: "ঘোষণার তালিকায় যান",
    read: "ঘোষণা দেখুন",
    close: "ঘোষণা বন্ধ করুন",
    source: "মূল উৎস",
    archive: "ডিএসই আর্কাইভ",
    published: "প্রকাশিত",
    recorded: "নথিভুক্ত",
    scheduled: "নির্ধারিত তারিখ",
    latest: "সর্বশেষে যান",
    loadOlder: "আগের ঘোষণা দেখুন",
    loading: "ঘোষণা লোড হচ্ছে…",
    loadFailed: "আগের ঘোষণাগুলো লোড করা যায়নি।",
    error: "এখন ঘোষণা পাওয়া যাচ্ছে না।",
    retry: "আবার চেষ্টা করুন",
    noHoldings: "আপনার কেনা শেয়ারের ঘোষণা এখানে দেখা যাবে।",
    noMatches: "এই ফিল্টারে কোনো ঘোষণা পাওয়া যায়নি।",
    noRecent: "এই সময়সীমায় আপনার কেনা শেয়ারের কোনো ঘোষণা নেই।",
    noNotices: "আপনার কেনা শেয়ারের কোনো ঘোষণা রেকর্ডে নেই।",
    noBody: "উৎসে ঘোষণার মূল লেখা পাওয়া যায়নি।",
    continuation: "রেকর্ড করা অংশের শেষে ধারাবাহিক ঘোষণার উল্লেখ আছে। এখানে পাওয়া অংশটুকু দেখানো হয়েছে।",
    showArchive: "সব তারিখে খুঁজুন",
    search: "শেয়ার বা ঘোষণা খুঁজুন",
    searchWithin: "ঘোষণা খুঁজুন",
    removeTicker: (ticker: string) => `${ticker} ফিল্টার সরান`,
    clearSearch: "খোঁজ মুছুন",
    dateRange: "সময়সীমা",
    ranges: { recent: "শেষ ৩০ দিন", "90d": "শেষ ৯০ দিন", all: "সব তারিখ" },
    categories: "ঘোষণার ধরন",
    moreFilters: "আরও",
    all: "সব",
    tags: { q1: "Q1", q2: "Q2", q3: "Q3", dividend: "লভ্যাংশ", agm: "AGM", record_date: "রেকর্ড ডেট", meetings: "সভা", trading: "লেনদেন", rating: "ক্রেডিট রেটিং", nav: "Daily NAV", other: "অন্যান্য" },
    quarterTitle: (quarter: string) => `${quarter} ফল প্রকাশ`,
    dividends: "লভ্যাংশ ঘোষণা",
    dividendAndAgm: "লভ্যাংশ ও AGM ঘোষণা",
    board: "বোর্ড সভার তারিখ ঘোষণা",
    trustee: "ট্রাস্টি সভার তারিখ ঘোষণা",
    spot: "স্পট মার্কেটে লেনদেন",
    spotDates: "স্পট লেনদেন",
    eps: "সমন্বিত EPS",
    versus: "আগে",
    lastBulletin: "সবশেষ সংরক্ষিত ঘোষণা",
  },
};

const spotHeading = /^spot news$/i;

export function noticeSpotDetail(notice: TimelineNotice, locale: AppLocale) {
  const record = notice.scheduled_events.find(event => event.kind === "RECORD_DATE");
  if (!record || !spotHeading.test(notice.title.trim())) return null;
  const dates = notice.body?.match(/\bspot (?:market|settlement cycle)\b[^.;]{0,150}?\bfrom\s+(\d{1,2}[./-]\d{1,2}[./-]\d{4})\s+to\s+(\d{1,2}[./-]\d{1,2}[./-]\d{4})\b/i);
  if (!dates) return null;
  const [start, end] = dates.slice(1).map(value => {
    const [day, month, year] = value.split(/[./-]/).map(Number);
    const date = new Date(Date.UTC(year, month - 1, day));
    return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day ? date : null;
  });
  if (!start || !end || start > end) return null;
  const range = new Intl.DateTimeFormat(locale === "bn" ? "bn-BD" : "en-GB", {
    timeZone: "Asia/Dhaka", day: "numeric", month: locale === "bn" ? "long" : "short",
  }).formatRange(start, end).replace(/\s*–\s*/g, "–");
  return [`${newsTimelineCopy[locale].spotDates} ${range}`,
    `${scheduledNoticeLabels[locale].RECORD_DATE} ${formatNoticeDate(record.date, locale)}`] as const;
}

export function noticeHeadline(notice: TimelineNotice, locale: AppLocale, filter: NoticeTag | null) {
  const t = newsTimelineCopy[locale];
  if (notice.quarter) return t.quarterTitle(notice.quarter.toUpperCase());
  if (filter === "agm" && notice.category === "DIVIDEND") return t.dividendAndAgm;
  const title = notice.title.trim();
  if (/^dividend declaration$/i.test(title)) return t.dividends;
  if (/^board meeting schedule\b/i.test(title)) return t.board;
  if (/^trustee (?:committee )?meeting schedule\b/i.test(title)) return t.trustee;
  if (spotHeading.test(title)) return t.spot;
  return title;
}

export function noticeExcerpt(notice: TimelineNotice, locale: AppLocale, filter: NoticeTag | null = null) {
  const spot = noticeSpotDetail(notice, locale);
  if (spot) return spot.join(" · ");
  const body = notice.body?.replace(/\s+/g, " ").trim();
  if (!body) return newsTimelineCopy[locale].noBody;

  if (notice.quarter) {
    const eps = body.match(/\bconsolidated EPS (?:was |is )?(?:Tk\.?\s*|৳\s*)(-?[\d,]+(?:\.\d+)?)[^.;]*?\b(?:as against|compared with)\s*(?:Tk\.?\s*|৳\s*)(-?[\d,]+(?:\.\d+)?)/i);
    const t = newsTimelineCopy[locale];
    if (eps) return `${t.eps} ৳${eps[1]} · ${t.versus} ৳${eps[2]}`;
  }
  const event = notice.scheduled_events.find(event => event.kind === (filter === "agm" ? "AGM" : "RECORD_DATE"));
  if (event && (filter === "record_date" || filter === "agm" || notice.category === "TRADING")) {
    return `${scheduledNoticeLabels[locale][event.kind]} · ${formatNoticeDate(event.date, locale)}`;
  }

  const meeting = notice.scheduled_events?.find(event =>
    event.kind === "BOARD_MEETING" || event.kind === "TRUSTEE_MEETING");
  if (!meeting) return body;

  const purpose = body.match(
    /\b(to (?:consider|approve|discuss|review))\s*,?\s*(?:among others,?\s+)?([^.!?]+)/i,
  );
  if (!purpose) return `${formatNoticeDate(meeting.date, locale)} · ${body}`;

  const detail = purpose[2].trim();
  const quarter = detail.match(/\bfinancial statements\b.*?\(Q([1-4])\)/i);
  const excerpt = quarter && purpose[1].toLowerCase() === "to consider"
    ? locale === "bn" ? `Q${quarter[1]} আর্থিক বিবরণী বিবেচনা` : `Consider Q${quarter[1]} financial statements`
    : `${purpose[1].slice(3, 4).toUpperCase()}${purpose[1].slice(4)} ${detail}`;
  return `${formatNoticeDate(meeting.date, locale)} · ${excerpt}`;
}

export function formatNoticeDate(day: string, locale: AppLocale, includeYear = false) {
  const value = new Date(`${day}T00:00:00+06:00`);
  if (!Number.isFinite(value.getTime())) return day;
  return new Intl.DateTimeFormat(locale === "bn" ? "bn-BD" : "en-GB", {
    timeZone: "Asia/Dhaka", day: "numeric", month: locale === "bn" ? "long" : "short",
    year: includeYear ? "numeric" : undefined,
  }).format(value);
}

export function originalNoticeUrl(url: string | null) {
  if (!url) return null;
  try {
    const link = new URL(url);
    return (link.protocol === "http:" || link.protocol === "https:") && !link.username && !link.password ? link.href : null;
  } catch {
    return null;
  }
}

export const dseDisclosureArchive = "https://www.dse.com.bd/news";
