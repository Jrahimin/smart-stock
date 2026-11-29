export type NoticeDateBasis = "PUBLICATION" | "RECORDED_DATE";
export type NoticeTag = "q1" | "q2" | "q3" | "dividend" | "agm" | "record_date" | "meetings" | "trading" | "rating" | "nav" | "other";
export type NoticeRange = "recent" | "90d" | "all";
export type ScheduledNoticeKind = "BOARD_MEETING" | "TRUSTEE_MEETING" | "AGM" | "EGM" | "RECORD_DATE"
  | "EARNINGS_RELEASE" | "EX_DIVIDEND" | "DIVIDEND_PAYMENT" | "CORPORATE_ACTION";
export type ScheduledNotice = { kind: ScheduledNoticeKind; date: string };

export type TimelineNotice = {
  id: string;
  stock_id: string | null;
  symbol: string | null;
  title: string;
  body: string | null;
  category: "RESULTS" | "DIVIDEND" | "AGM" | "MEETING" | "TRADING" | "RATING" | "NAV" | "OTHER";
  quarter: "q1" | "q2" | "q3" | null;
  date: string;
  date_basis: NoticeDateBasis;
  published_at: string | null;
  source: string;
  source_url: string | null;
  scheduled_events: ScheduledNotice[];
};

export type NoticePage = {
  status: "AVAILABLE" | "NO_HOLDINGS";
  items: TimelineNotice[];
  range_start: string | null;
  range_end: string;
  next_cursor: string | null;
};

export type NoticeContent = {
  symbol: string | null;
  title: string;
  body: string | null;
  date: string | null;
  dateBasis: NoticeDateBasis | null;
  scheduledEvents?: ScheduledNotice[];
  sourceUrl: string | null;
};

export type NoticeReaderAnchor = {
  element: HTMLElement;
  mode: "hover" | "explicit";
};
