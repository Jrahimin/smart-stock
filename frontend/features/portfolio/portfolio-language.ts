import { scheduledNoticeLabels } from "@/features/news-timeline/news-timeline-language";
import { holderActionLabels } from "@/lib/market/signal-action-labels";
import type {
  PortfolioAttentionCode,
  PortfolioPriceStatus,
  PortfolioWhatNextCode,
} from "@/lib/api/backend-api-types";
import type { AppLocale } from "@/lib/locale/app-locale";
import type { PortfolioUpcomingEventDto } from "@/lib/api/portfolio-api";

type PortfolioLanguage = {
  events: {
    title: string;
    window: string;
    next: string;
    more: string;
    less: string;
    loading: string;
    empty: string;
    noHoldings: string;
    unavailable: string;
    partial: string;
    filter: string;
    allStocks: string;
    noMatches: (symbol: string) => string;
    source: string;
    archive: string;
    weight: (percent: string) => string;
    knownWeight: (percent: string) => string;
    kinds: Record<PortfolioUpcomingEventDto["kind"], string>;
  };
  whatIf: {
    subtitle: string;
    select: string;
    searchPlaceholder: string;
    noMatches: string;
    sectors: string;
    stocks: string;
    weight: string;
    move: string;
    impact: string;
    after: string;
    assumption: string;
    partial: string;
    empty: string;
  };
  summary: {
    sectors: string;
    positions: string;
    topThree: string;
    emptyAllocation: string;
    unavailableAllocation: string;
    allocationScale: string;
    partialAllocation: string;
    sectorNames: Record<string, string>;
  };
  table: {
    owned: string;
    watched: string;
    liquidity: {
      holdings: string;
      check: string;
      view: string;
      quantity: string;
      volume: string;
      mobileVolume: string;
      ratio: string;
      traded: string;
      tradedCount: (count: number, size: number) => string;
      window: (size: number) => string;
      partialWindow: (count: number) => string;
      coverage: (count: number, size: number) => string;
      helpTitle: string;
      help: string;
      noVolume: string;
      noTradesData: string;
      zeroMedian: string;
      loading: string;
      error: string;
      retry: string;
    };
    add: string;
    mobileAdd: string;
    filters: string;
    allSignals: string;
    allTrends: string;
    removeFilter: (label: string) => string;
    resultCount: (shown: number, total: number, owned: boolean) => string;
    clearSearch: string;
    search: string;
    stock: string;
    quantity: string;
    price: string;
    move: string;
    value: string;
    profit: string;
    mobileProfit: string;
    signal: string;
    quoteDate: string;
    signalDate: string;
    average: string;
    shares: string;
    actions: string;
    editQuantity: string;
    editAverage: string;
    addNote: string;
    editNote: string;
    moveToOwned: string;
    moveToWatched: string;
    remove: string;
    back: string;
    clear: string;
    sort: string;
    ascending: string;
    descending: string;
    noOwned: string;
    noWatched: string;
    noMatches: string;
    noMove: string;
    staleMove: string;
    missingMove: string;
    noSignal: string;
    noReason: string;
    save: string;
    saved: string;
    removeAlert: string;
    quoteHelp: string;
    filtersReason: string;
    trend: string;
    quoteHelpTitle: string;
    trendLabels: Record<string, string>;
    signalLabels: Record<string, string>;
  };
  eyebrow: string;
  title: string;
  subtitle: string;
  freshness: string;
  live: string;
  finalized: string;
  pulse: string;
  attention: string;
  noAttention: string;
  noAttentionDetail: string;
  viewAll: string;
  showLess: string;
  holdings: string;
  shape: string;
  watchlist: string;
  watchlistEmpty: string;
  knownValue: string;
  knownInvestment: string;
  valueCoverage: string;
  partialAccount: string;
  valueMethod: string;
  unrealized: string;
  dailyMovement: string;
  holdingCount: string;
  estimated: string;
  coverage: (known: number, total: number) => string;
  hero: {
    sinceCost: string;
    sessionChange: string;
    noHoldings: string;
    valuePartial: string;
    metricCoverage: (known: number, total: number) => string;
    costUnavailable: string;
    sessionUnavailable: string;
    lastSession: string;
    refresh: { updated: string; unchanged: string; failed: string };
    signal: string;
    signalUnavailable: string;
    noAlerts: string;
    moreAlerts: string;
    language: string;
    deliveryDetails: string;
    preferenceLoading: string;
  };
  loading: string;
  error: string;
  retry: string;
  emptyTitle: string;
  emptyDetail: string;
  search: string;
  all: string;
  review: string;
  stable: string;
  incomplete: string;
  holdingsOnly: string;
  watchlistOnly: string;
  watching: string;
  position: string;
  market: string;
  signal: string;
  notHeld: string;
  markAsHolding: string;
  add: string;
  addNote: string;
  watched: string;
  holding: string;
  moreActions: string;
  actionsColumn: string;
  removeHolding: string;
  removeWatchlist: string;
  removeHoldingConfirm: string;
  removeWatchlistConfirm: string;
  cancel: string;
  edit: string;
  action: string;
  trend: string;
  stock: string;
  quantity: string;
  averagePrice: string;
  currentPrice: string;
  currentValue: string;
  weight: string;
  trendRisk: string;
  whatNext: string;
  details: string;
  close: string;
  save: string;
  saving: string;
  note: string;
  supportResistance: string;
  scanner: string;
  evidence: string;
  event: string;
  stockDetails: string;
  unknown: string;
  known: string;
  provisional: string;
  positionExposure: string;
  sectorExposure: string;
  knownSectorExposure: string;
  knownPositionExposure: string;
  actionGroups: string;
  largest: string;
  strongest: string;
  weakest: string;
  bestToday: string;
  worstToday: string;
  editHolding: string;
  filtersAnnouncement: (count: number) => string;
  completeHoldings: string;
  setupProgress: (completed: number, total: number) => string;
  chipHoldings: (count: number) => string;
  chipWatched: (count: number) => string;
  chipIncomplete: (count: number) => string;
  chipReview: (count: number) => string;
  chipDataState: string;
  valueAndPL: string;
  addQuantity: string;
  addAveragePrice: string;
  addQuantityAction: string;
  addAveragePriceAction: string;
  addHolding: string;
  addHoldingTitle: string;
  changeSelectedStock: string;
  updateHoldingTitle: string;
  addToPortfolio: string;
  updateHolding: string;
  stockSearchPlaceholder: string;
  stockSearchEmpty: string;
  stockSearchError: string;
  stockSearchLoading: string;
  stockRequired: string;
  quantityRequired: string;
  averageBuyPriceRequired: string;
  addNoteToggle: string;
  hideNote: string;
  alreadyOnWatchlist: string;
  ownedStockEdit: string;
  holdingDetailsLater: string;
  closeHolding: string;
  previewInvested: string;
  previewCurrentValue: string;
  previewUnrealized: string;
  previewPriceUnavailable: string;
  previewPriceStale: string;
  previewPriceSuspicious: string;
  previewNoDailyFromStale: string;
  savingHolding: string;
  needsSetup: string;
  signalUnavailable: string;
  holderInstruction: string;
  datedAction: string;
  sourceDetails: string;
  markDate: string;
  sourceTime: string;
  previousClose: string;
  sinceCost: string;
  pendingValues: string;
  editFailed: string;
  partialPL: string;
  partialDaily: string;
  partialInvestment: string;
  comparisonChanged: string;
  comparisonUnchanged: string;
  comparisonUnavailable: string;
  actionLabels: Record<string, string>;
  partialExposure: string;
  concentration: string;
  insights: string;
  highestRisk: string;
  lowestDailyContribution: string;
  dailyContributionBasis: string;
  percentagePoints: string;
  emailSummary: string;
  emailSummaryDetail: string;
  emailSummaryEnabled: string;
  emailSummaryDisabled: string;
  emailSummaryNote: string;
  viewStock: string;
  groupHoldings: (count: number) => string;
  groupWatching: (count: number) => string;
  filterAttention: string;
  guidance: Record<PortfolioWhatNextCode, string>;
  attentionLabels: Record<PortfolioAttentionCode, string>;
  reasonLabels: Record<string, string>;
  priceStatus: Record<PortfolioPriceStatus, string>;
  recordedPrice: string;
};

const en: PortfolioLanguage = {
  events: {
    title: "Upcoming events",
    window: "Next 14 calendar days",
    next: "Next event",
    more: "View all",
    less: "Show less",
    loading: "Checking upcoming announcements…",
    empty: "No announced events for your owned shares in the next 14 days.",
    noHoldings: "Upcoming events for your owned shares will appear here.",
    unavailable: "Upcoming event data is unavailable.",
    partial: "Showing known events. The announcement feed is out of date.",
    filter: "Filter upcoming events by stock",
    allStocks: "All owned shares",
    noMatches: symbol => `No matching events for ${symbol} in the next 14 days.`,
    source: "Source notice",
    archive: "DSE archive",
    weight: percent => `${percent}% of portfolio`,
    knownWeight: percent => `${percent}% of known value`,
    kinds: scheduledNoticeLabels.en,
  },
  whatIf: {
    subtitle: "See how a price move could affect your portfolio.",
    select: "Stock or sector",
    searchPlaceholder: "Search stocks or sectors",
    noMatches: "No matching stocks or sectors.",
    sectors: "Sectors",
    stocks: "Stocks",
    weight: "Portfolio weight",
    move: "Price change",
    impact: "Estimated impact",
    after: "After move",
    assumption: "Assumes all other prices stay the same.",
    partial: "This estimate uses holdings with known values.",
    empty: "Add a holding with a known market value to run a scenario.",
  },
  summary: {
    sectors: "Top 4 sectors",
    positions: "Largest holdings",
    topThree: "Top 3 combined",
    emptyAllocation: "No holdings yet",
    unavailableAllocation: "No portfolio weights available",
    allocationScale: "Each bar is scaled to the largest weight in its card.",
    partialAllocation: "Based on known portfolio value.",
    sectorNames: {},
  },
  table: {
    owned: "My shares",
    watched: "Watching",
    liquidity: {
      holdings: "Holdings",
      check: "Liquidity Check",
      view: "My shares view",
      quantity: "Owned quantity",
      volume: "Median daily volume",
      mobileVolume: "Median volume",
      ratio: "% of typical daily volume",
      traded: "Sessions traded",
      tradedCount: (count, size) => `Traded ${count}/${size} sessions`,
      window: size => `Last ${size} completed sessions`,
      partialWindow: count => count === 1 ? "1 finalized session available" : `${count} finalized sessions available`,
      coverage: (count, size) => `${count}/${size} observed`,
      helpTitle: "About liquidity",
      help: "The median uses sessions with known volume, including confirmed zero-volume days. Position size is your share count divided by median volume. Purple shows confirmed trading. Stripes show sessions with missing data.",
      noVolume: "Volume unavailable",
      noTradesData: "Trading data unavailable",
      zeroMedian: "Zero median volume",
      loading: "Loading liquidity data…",
      error: "Couldn’t load liquidity data.",
      retry: "Try again",
    },
    add: "Add shares",
    mobileAdd: "Add shares",
    filters: "Filters",
    allSignals: "All Signal",
    allTrends: "All Trend",
    removeFilter: label => `Remove ${label} filter`,
    resultCount: (shown, total, owned) => `${shown} of ${total} ${owned ? "holdings" : "watched stocks"} shown`,
    clearSearch: "Clear search",
    search: "Find a stock",
    stock: "Stock",
    quantity: "Quantity",
    price: "Market price",
    move: "vs. previous close",
    value: "Position value",
    profit: "Unrealized P/L",
    mobileProfit: "P/L",
    signal: "Signal",
    quoteDate: "Quote",
    signalDate: "Signal date",
    average: "Avg",
    shares: "shares",
    actions: "Actions",
    editQuantity: "Edit quantity",
    editAverage: "Edit average price",
    addNote: "Add note",
    editNote: "Edit note",
    moveToOwned: "Move to my shares",
    moveToWatched: "Move to watching",
    remove: "Remove saved stock",
    back: "Back to actions",
    clear: "Reset filters",
    sort: "Sort rows",
    ascending: "ascending",
    descending: "descending",
    noOwned: "No purchased shares yet",
    noWatched: "No stocks on your watchlist",
    noMatches: "No matching stocks",
    noMove: "No comparison",
    staleMove: "Earlier quote",
    missingMove: "Quote unavailable",
    noSignal: "Unavailable",
    noReason: "No published reason is available.",
    save: "Save",
    saved: "Changes saved",
    removeAlert: "Clear alert filter",
    quoteHelp: "The move compares the published price with the previous close. The taka figure is per share.",
    filtersReason: "Show stocks",
    trend: "Trend",
    quoteHelpTitle: "About the previous-close comparison",
    trendLabels: {},
    signalLabels: {"HOLD": "Hold", "REVIEW": "Review", "REDUCE": "Reduce", "SELL": "Sell", "WAIT": "Wait", "POTENTIAL_BUY": "Potential buy", "AVOID": "Avoid"},
  },
  eyebrow: "Your holdings",
  title: "My Portfolio",
  subtitle: "What your holdings are worth, what is happening now, and what deserves attention.",
  freshness: "Market data",
  live: "Live estimate",
  finalized: "Published session",
  pulse: "Portfolio Pulse",
  attention: "Needs Your Attention",
  noAttention: "No action needed for this holding",
  noAttentionDetail: "No material issue was found in the current signals and available holding data.",
  viewAll: "View all",
  showLess: "Show less",
  holdings: "Holdings",
  shape: "Portfolio Shape",
  watchlist: "Watchlist to Review",
  watchlistEmpty: "No watchlist idea has a meaningful current reason to surface.",
  knownValue: "Current value",
  valueCoverage: "Calculation details",
  partialAccount: "Partial coverage",
  valueMethod: "We calculate current value using your share quantities and the latest available prices.",
  knownInvestment: "Known investment",
  unrealized: "Since-cost P/L",
  dailyMovement: "Daily movement",
  holdingCount: "Holdings",
  estimated: "Estimated",
  coverage: (known, total) => known === total ? "All holdings are priced" : `${known} of ${total} holdings are priced.`,
  hero: {
    sinceCost: "Since purchase",
    sessionChange: "Session change",
    noHoldings: "No holdings yet",
    valuePartial: "Some prices need verification",
    metricCoverage: (known, total) => `${known} of ${total} holdings`,
    costUnavailable: "No holdings with cost and price",
    sessionUnavailable: "No comparable session prices",
    lastSession: "Last available session",
    refresh: { updated: "New market data loaded", unchanged: "No newer market data", failed: "Couldn’t refresh market data" },
    signal: "Signals",
    signalUnavailable: "Signal date unavailable",
    noAlerts: "No alerts",
    moreAlerts: "More",
    language: "Portfolio language",
    deliveryDetails: "Email delivery details",
    preferenceLoading: "Loading…",
  },
  loading: "Building your current-position view…",
  error: "Your portfolio could not be loaded.",
  retry: "Try again",
  emptyTitle: "No holdings yet",
  emptyDetail: "Add a holding with quantity and average buy price to see value, P/L, and attention.",
  search: "Search holdings",
  all: "All",
  review: "Review",
  stable: "Stable",
  incomplete: "Incomplete",
  holdingsOnly: "Holdings",
  watchlistOnly: "Watchlist only",
  watching: "Watching",
  position: "Position",
  market: "Market",
  signal: "Signal",
  notHeld: "Not held",
  markAsHolding: "Mark hold",
  add: "Add",
  addNote: "Add note",
  watched: "Watched",
  holding: "Holding",
  moreActions: "More actions",
  actionsColumn: "Actions",
  removeHolding: "Remove from holdings",
  removeWatchlist: "Remove from watchlist",
  removeHoldingConfirm: "Remove this stock from holdings? Quantity and average price will be cleared, but it will remain watched.",
  removeWatchlistConfirm: "Remove this stock from your watchlist? Its holding quantity, average price, and note will be lost.",
  cancel: "Cancel",
  edit: "Edit",
  action: "Action",
  trend: "Trend",
  stock: "Stock",
  quantity: "Quantity",
  averagePrice: "Average buy price",
  currentPrice: "Current price",
  currentValue: "Current value",
  weight: "Weight",
  trendRisk: "Trend / risk",
  whatNext: "What next",
  details: "Open holding details",
  close: "Close",
  save: "Save holding",
  saving: "Saving…",
  note: "Personal note",
  supportResistance: "Support / resistance",
  scanner: "Scanner matches",
  evidence: "Current evidence",
  event: "Relevant event",
  stockDetails: "Open Stock Details",
  unknown: "Unavailable",
  known: "Known",
  provisional: "Movement is provisional while the market session is live.",
  positionExposure: "Position exposure",
  sectorExposure: "Sector exposure",
  knownSectorExposure: "Known sector exposure",
  knownPositionExposure: "Known position exposure",
  actionGroups: "Holdings by action",
  largest: "Largest holding",
  strongest: "Strongest position",
  weakest: "Weakest position",
  bestToday: "Best session contributor",
  worstToday: "Lowest session contribution",
  editHolding: "Holding information",
  filtersAnnouncement: (count) => `${count} saved ${count === 1 ? "stock" : "stocks"} shown`,
  completeHoldings: "Complete holdings",
  setupProgress: (completed, total) => `${completed} of ${total} holdings completed`,
  chipHoldings: (count) => `${count} holdings`,
  chipWatched: (count) => `${count} saved`,
  chipIncomplete: (count) => `${count} incomplete`,
  chipReview: (count) => `Review now ${count}`,
  chipDataState: "Known value",
  valueAndPL: "Value & P/L",
  addQuantity: "Add quantity to calculate value and weight",
  addAveragePrice: "Add average buy price to calculate P/L",
  addQuantityAction: "Add quantity",
  addAveragePriceAction: "Add avg buy price",
  addHolding: "Add shares",
  addHoldingTitle: "Add shares",
  changeSelectedStock: "Change stock",
  updateHoldingTitle: "Edit holding",
  addToPortfolio: "Save shares",
  updateHolding: "Save",
  stockSearchPlaceholder: "Search by symbol or company name",
  stockSearchEmpty: "No matching stocks found.",
  stockSearchError: "Stock search failed. Try again.",
  stockSearchLoading: "Searching…",
  stockRequired: "Select a stock.",
  quantityRequired: "Enter a positive whole number of shares.",
  averageBuyPriceRequired: "Enter a price above 0 with up to four decimal places.",
  addNoteToggle: "Add note",
  hideNote: "Hide note",
  alreadyOnWatchlist: "Saving moves this stock from Watching to My shares. If you enter details later, it will appear without quantity or cost.",
  ownedStockEdit: "Already in My shares · Edit",
  holdingDetailsLater: "Enter details later",
  closeHolding: "Close",
  previewInvested: "Invested amount",
  previewCurrentValue: "Current value",
  previewUnrealized: "Estimated unrealized P/L",
  previewPriceUnavailable: "Current price unavailable",
  previewPriceStale: "Using a stale last-known price",
  previewPriceSuspicious: "Price needs verification",
  previewNoDailyFromStale: "Daily movement is not calculated from stale prices.",
  savingHolding: "Saving…",
  needsSetup: "Needs setup",
  signalUnavailable: "Decision unavailable",
  holderInstruction: "For this holding",
  datedAction: "Dated action",
  sourceDetails: "Price observation",
  markDate: "Price date",
  sourceTime: "Source observed",
  previousClose: "Previous close",
  sinceCost: "Since cost",
  pendingValues: "Saving · Showing last confirmed account values",
  editFailed: "Could not save. Account values remain unchanged. Try again.",
  partialPL: "P/L covers holdings with enough data to compare current value with what you paid.",
  partialDaily: "Daily movement includes only positions with comparable price changes.",
  partialInvestment: "Investment includes only positions with known quantity and cost.",
  comparisonChanged: "Changed since previous session",
  comparisonUnchanged: "Unchanged since previous session",
  comparisonUnavailable: "Previous-session comparison unavailable",
  actionLabels: { ...holderActionLabels.en, AVOID: "AVOID", WAIT: "WAIT", POTENTIAL_BUY: "Potential Buy" },
  partialExposure: "Exposure reflects only holdings with known current value.",
  concentration: "Concentration",
  insights: "Portfolio insights",
  highestRisk: "Highest position risk",
  lowestDailyContribution: "Lowest daily contribution",
  dailyContributionBasis: "Of portfolio daily return · comparable holdings",
  percentagePoints: "pp",
  emailSummary: "Daily email",
  emailSummaryDetail: "Get one concise email after the market close with your portfolio summary, P/L, and attention items.",
  emailSummaryEnabled: "On",
  emailSummaryDisabled: "Off",
  emailSummaryNote: "Delivered after finalized market close on trading days. Preference is saved to your account.",
  viewStock: "View stock",
  groupHoldings: (count) => `Holdings · ${count}`,
  groupWatching: (count) => `Watching · ${count}`,
  filterAttention: "Attention filter",
  guidance: {
    REVIEW_HOLDER_GUIDANCE: "Review the published holder guidance and its constraints.",
    DATA_INCOMPLETE: "Complete quantity, average price, or market data.",
    PRICE_STALE_OR_SUSPENDED: "Price quality needs review before acting.",
    REVIEW_SUPPORT_BREAK: "Review the support break and reassess risk.",
    REVIEW_SELL_OR_REDUCE: "Review the current SELL or REDUCE evidence.",
    REVIEW_ELEVATED_RISK: "Risk is elevated; review position size and evidence.",
    DO_NOT_AVERAGE_DOWN_FOR_COST_ONLY: "Do not average down only to reduce cost.",
    WATCH_RESISTANCE: "Price is near resistance; watch whether volume confirms.",
    PROFITABLE_TREND_INTACT: "Uptrend remains intact; watch support if momentum weakens.",
    NO_ACTION_NEEDED: "No action needed for this holding.",
  },
  attentionLabels: {
    HOLDER_REVIEW: "Review holder guidance",
    SUPPORT_BREAK: "Support break",
    SELL_OR_REDUCE: "SELL or REDUCE signal",
    PRICE_QUALITY: "Price quality or trading restriction",
    ELEVATED_RISK: "Elevated risk",
    INCOMPLETE_HOLDING: "Incomplete holding information",
    HIGH_CONCENTRATION: "High position concentration",
    WATCH_RESISTANCE: "Approaching resistance",
    UNUSUAL_VOLUME: "Unusual price and volume",
    IMPORTANT_EVENT: "Important company event",
  },
  reasonLabels: {
    ACTIONABLE_POTENTIAL_BUY: "Potential buy setup with an actionable condition",
    PRICE_VOLUME_BREAKOUT: "Price and volume breakout",
    SUPPORT_REBOUND: "Support rebound",
    MOMENTUM_CONTINUATION: "Momentum continuation",
    LOW_VOLATILITY_COMPRESSION: "Volatility compression",
    BREAKDOWN: "Breakdown — review with caution",
    HIGH_RISK_WATCH: "Elevated-risk watch",
    IMPORTANT_EVENT: "Important company event",
    ELEVATED_RISK: "Elevated risk warrants caution",
  },
  recordedPrice: "Recorded price · Entry unverified",
  priceStatus: {
    FINALIZED: "Finalized price",
    PROVISIONAL: "Provisional price",
    NON_TRADED: "No trade in this session",
    STALE_LAST_KNOWN: "Stale last-known price",
    SUSPENDED: "Trading suspended",
    SUSPICIOUS: "Price needs verification",
    UNAVAILABLE: "Price unavailable",
  },
};

const bn: PortfolioLanguage = {
  ...en,
  events: {
    title: "আসন্ন ইভেন্ট",
    window: "আগামী ১৪ দিন",
    next: "নিকটতম ইভেন্ট",
    more: "সব দেখুন",
    less: "কম দেখুন",
    loading: "আসন্ন ইভেন্টের ঘোষণা খোঁজা হচ্ছে…",
    empty: "আগামী ১৪ দিনে আপনার কেনা শেয়ারের কোনো ঘোষিত ইভেন্ট নেই।",
    noHoldings: "আপনার কেনা শেয়ারের আসন্ন ইভেন্ট এখানে দেখা যাবে।",
    unavailable: "আসন্ন ইভেন্টের তথ্য পাওয়া যাচ্ছে না।",
    partial: "পাওয়া ইভেন্টগুলো দেখানো হচ্ছে। ঘোষণার সর্বশেষ তথ্য পাওয়া যায়নি।",
    filter: "শেয়ার দিয়ে আসন্ন ইভেন্ট বাছুন",
    allStocks: "সব কেনা শেয়ার",
    noMatches: symbol => `আগামী ১৪ দিনে ${symbol}-এর কোনো ইভেন্ট মেলেনি।`,
    source: "মূল ঘোষণা",
    archive: "ডিএসই আর্কাইভ",
    weight: percent => `পোর্টফোলিওতে ${percent}%`,
    knownWeight: percent => `জানা মূল্যের ${percent}%`,
    kinds: scheduledNoticeLabels.bn,
  },
  whatIf: {
    subtitle: "দাম বদলালে পোর্টফোলিওতে কী প্রভাব পড়বে?",
    select: "শেয়ার বা খাত",
    searchPlaceholder: "শেয়ার বা খাত খুঁজুন",
    noMatches: "মিল আছে এমন শেয়ার বা খাত নেই।",
    sectors: "খাত",
    stocks: "শেয়ার",
    weight: "পোর্টফোলিওতে অংশ",
    move: "দামের পরিবর্তন",
    impact: "আনুমানিক প্রভাব",
    after: "দাম বদলালে",
    assumption: "বাকি দাম একই ধরা হয়েছে।",
    partial: "এই হিসাবে শুধু জানা মূল্য ধরা হয়েছে।",
    empty: "হিসাব দেখতে বাজারমূল্য জানা আছে এমন একটি শেয়ার যোগ করুন।",
  },
  summary: {
    sectors: "শীর্ষ ৪ খাত",
    positions: "বড় হোল্ডিং",
    topThree: "শীর্ষ ৩ মিলিয়ে",
    emptyAllocation: "এখনও কোনো হোল্ডিং নেই",
    unavailableAllocation: "হোল্ডিংয়ের ওজন পাওয়া যায়নি",
    allocationScale: "প্রতি কার্ডের সবচেয়ে বড় ওজনের তুলনায় বারগুলোর দৈর্ঘ্য দেখানো হয়েছে।",
    partialAllocation: "ওজন শুধু জানা মূল্যের ভিত্তিতে।",
    sectorNames: {
      "Bank": "ব্যাংক",
      "Textile": "বস্ত্র",
      "Mutual Funds": "মিউচুয়াল ফান্ড",
      "Ceramics": "সিরামিক",
      "Engineering": "প্রকৌশল",
      "Insurance": "বিমা",
      "General Insurance": "সাধারণ বিমা",
      "Life Insurance": "জীবন বিমা",
      "Fuel & Power": "জ্বালানি ও বিদ্যুৎ",
      "Pharmaceuticals & Chemicals": "ওষুধ ও রাসায়নিক",
      "Pharmaceuticals and Chemicals": "ওষুধ ও রাসায়নিক",
      "Food & Allied": "খাদ্য ও সংশ্লিষ্ট পণ্য",
      "Financial Institutions": "আর্থিক প্রতিষ্ঠান",
      "Telecommunication": "টেলিযোগাযোগ",
      "Cement": "সিমেন্ট",
      "IT Sector": "তথ্যপ্রযুক্তি",
      "Miscellaneous": "বিবিধ",
      "Services & Real Estate": "সেবা ও আবাসন",
      "Jute": "পাট",
      "Paper & Printing": "কাগজ ও মুদ্রণ",
      "Tannery Industries": "চামড়া শিল্প",
      "Travel & Leisure": "ভ্রমণ ও বিনোদন",
      "Corporate Bond": "করপোরেট বন্ড",
      "Treasury Bond": "ট্রেজারি বন্ড",
      "Unclassified": "শ্রেণিবিহীন",
      "Unknown": "খাত জানা নেই",
    },
  },
  table: {
    owned: "আমার শেয়ার",
    watched: "নজরে রাখা",
    liquidity: {
      holdings: "হোল্ডিং",
      check: "তারল্য যাচাই",
      view: "আমার শেয়ার দেখার ধরন",
      quantity: "শেয়ারের পরিমাণ",
      volume: "দৈনিক লেনদেনের মধ্যক",
      mobileVolume: "দৈনিক লেনদেনের মধ্যক",
      ratio: "স্বাভাবিক দৈনিক লেনদেনের %",
      traded: "লেনদেন হয়েছে",
      tradedCount: (count, size) => `${count.toLocaleString("bn-BD")}/${size.toLocaleString("bn-BD")} সেশনে লেনদেন`,
      window: size => `শেষ ${size.toLocaleString("bn-BD")}টি ট্রেডিং সেশন`,
      partialWindow: count => `${count.toLocaleString("bn-BD")}টি সম্পন্ন সেশনের তথ্য আছে`,
      coverage: (count, size) => `${count}/${size} সেশনের তথ্য আছে`,
      helpTitle: "তারল্য হিসাবের বিবরণ",
      help: "যেসব সেশনে লেনদেনের পরিমাণ জানা আছে, সেগুলো দিয়ে মধ্যক হিসাব করা হয়। নিশ্চিতভাবে লেনদেন না হওয়া সেশনও এতে ধরা হয়। আপনার শেয়ারের সংখ্যা মধ্যক দিয়ে ভাগ করে শতাংশ দেখানো হয়েছে। বেগুনি অংশে লেনদেন নিশ্চিত হয়েছে। ডোরাকাটা অংশের তথ্য নেই।",
      noVolume: "পরিমাণের তথ্য নেই",
      noTradesData: "লেনদেনের তথ্য নেই",
      zeroMedian: "লেনদেনের মধ্যক শূন্য",
      loading: "তারল্যের তথ্য লোড হচ্ছে…",
      error: "তারল্যের তথ্য লোড করা যায়নি।",
      retry: "আবার চেষ্টা করুন",
    },
    add: "কেনা শেয়ার যোগ করুন",
    mobileAdd: "কেনা শেয়ার যোগ করুন",
    filters: "ফিল্টার",
    allSignals: "সব সিগন্যাল",
    allTrends: "সব প্রবণতা",
    removeFilter: label => `${label} ফিল্টার সরান`,
    resultCount: (shown, total, owned) => `${owned ? "কেনা" : "নজরে রাখা"} ${total.toLocaleString("bn-BD")}টি শেয়ারের মধ্যে ${shown.toLocaleString("bn-BD")}টি দেখানো হচ্ছে`,
    clearSearch: "খোঁজ মুছুন",
    search: "শেয়ার খুঁজুন",
    stock: "শেয়ার",
    quantity: "সংখ্যা",
    price: "বাজারদর",
    move: "গতদিনের তুলনায়",
    value: "বর্তমান মূল্য",
    profit: "কেনা দামের তুলনায়",
    mobileProfit: "লাভ–ক্ষতি",
    signal: "সিগন্যাল",
    quoteDate: "দর",
    signalDate: "সিগন্যালের তারিখ",
    average: "গড়",
    shares: "শেয়ার",
    actions: "অপশন",
    editQuantity: "শেয়ারের সংখ্যা বদলান",
    editAverage: "গড় কেনার দাম বদলান",
    addNote: "নোট যোগ করুন",
    editNote: "নোট বদলান",
    moveToOwned: "কেনা শেয়ারে যোগ করুন",
    moveToWatched: "নজরে রাখায় সরান",
    remove: "তালিকা থেকে সরান",
    back: "অপশনে ফিরুন",
    clear: "ফিল্টার মুছুন",
    sort: "সাজান",
    ascending: "ছোট থেকে বড়",
    descending: "বড় থেকে ছোট",
    noOwned: "এখনও কেনা শেয়ার নেই",
    noWatched: "নজরে রাখা শেয়ার নেই",
    noMatches: "মিল আছে এমন শেয়ার নেই",
    noMove: "তুলনাযোগ্য দর নেই",
    staleMove: "পুরোনো দর",
    missingMove: "দর পাওয়া যায়নি",
    noSignal: "পাওয়া যায়নি",
    noReason: "প্রকাশিত কারণ পাওয়া যায়নি।",
    save: "সেভ করুন",
    saved: "পরিবর্তন সেভ হয়েছে",
    removeAlert: "সতর্কতার ফিল্টার মুছুন",
    quoteHelp: "আগের লেনদেন দিনের শেষ দামের সঙ্গে তুলনা করা হয়েছে। টাকার অঙ্কটি প্রতি শেয়ারের।",
    filtersReason: "শেয়ার দেখান",
    trend: "প্রবণতা",
    quoteHelpTitle: "দামের পরিবর্তন কীভাবে হিসাব করা হয়",
    trendLabels: { UPTREND: "ঊর্ধ্বমুখী", DOWNTREND: "নিম্নমুখী", SIDEWAYS: "স্থিতিশীল", UNKNOWN: "অজানা" },
    signalLabels: {"HOLD": "ধরে রাখুন", "REVIEW": "দেখে নিন", "REDUCE": "কমান", "SELL": "বেচুন", "WAIT": "অপেক্ষা", "POTENTIAL_BUY": "কেনার সুযোগ", "AVOID": "এড়িয়ে চলুন"},
  },

  eyebrow: "আপনার পোর্টফোলিও, আজকের হিসেবে",
  title: "আমার পোর্টফোলিও",
  subtitle: "আপনার হোল্ডিংস এখন কোথায় আছে, কী বদলাচ্ছে আর কোনগুলো একটু দেখে নেওয়া দরকার।",

  freshness: "Market data",
  live: "Live estimate",
  finalized: "Finalized session",

  pulse: "পোর্টফোলিওর আজকের ছবি",
  attention: "এখন যেগুলো একটু দেখে নিন",
  noAttention: "আজ আলাদা করে কিছু করার নেই",
  noAttentionDetail: "বর্তমান signal আর পাওয়া তথ্য অনুযায়ী এখনই নজর দেওয়ার মতো বড় কোনো বিষয় নেই।",

  viewAll: "সব দেখুন",
  showLess: "কম দেখুন",

  holdings: "হোল্ডিংস",
  shape: "পোর্টফোলিওর গঠন",
  watchlist: "ওয়াচলিস্টে দেখার মতো",
  watchlistEmpty: "ওয়াচলিস্টে এখন আলাদা করে সামনে আনার মতো কোনো নতুন কারণ নেই।",

  knownValue: "বর্তমান মূল্য",
  valueCoverage: "হিসাবের বিস্তারিত",
  partialAccount: "আংশিক হিসাব",
  valueMethod: "আপনার শেয়ারের সংখ্যা আর সর্বশেষ পাওয়া দাম দিয়ে বর্তমান মূল্য হিসাব করি।",
  knownInvestment: "হিসাবে ধরা বিনিয়োগ",
  unrealized: "বর্তমান লাভ/ক্ষতি",
  dailyMovement: "দৈনিক পরিবর্তন",
  holdingCount: "হোল্ডিংস",
  estimated: "আনুমানিক",

  coverage: (known, total) => known === total
    ? "সব হোল্ডিংয়ের দাম পাওয়া গেছে"
    : `${total}টির মধ্যে ${known}টির মূল্য হিসাব করা গেছে।`,
  hero: {
    sinceCost: "কেনা দামের তুলনায়",
    sessionChange: "সেশনের পরিবর্তন",
    noHoldings: "এখনও কোনো হোল্ডিং নেই",
    valuePartial: "কিছু দাম যাচাই করা দরকার",
    metricCoverage: (known, total) => `${total}টির মধ্যে ${known}টি`,
    costUnavailable: "কেনা ও বর্তমান দাম একসঙ্গে পাওয়া যায়নি",
    sessionUnavailable: "তুলনাযোগ্য দাম পাওয়া যায়নি",
    lastSession: "সর্বশেষ পাওয়া সেশন",
    refresh: { updated: "বাজারের নতুন তথ্য এসেছে", unchanged: "বাজারের নতুন তথ্য নেই", failed: "বাজারের তথ্য হালনাগাদ করা যায়নি" },
    signal: "সিগন্যাল",
    signalUnavailable: "সিগন্যালের তারিখ নেই",
    noAlerts: "কোনো সতর্কতা নেই",
    moreAlerts: "আরও",
    language: "পোর্টফোলিওর ভাষা",
    deliveryDetails: "ইমেইল পাঠানোর বিস্তারিত",
    preferenceLoading: "লোড হচ্ছে…",
  },

  loading: "আপনার পোর্টফোলিওর আজকের ছবি তৈরি হচ্ছে…",
  error: "পোর্টফোলিওটি এখন লোড করা যাচ্ছে না।",
  retry: "আবার চেষ্টা করুন",

  emptyTitle: "এখনও কোনো holding যোগ করা হয়নি",
  emptyDetail:
    "Quantity আর average buy price দিয়ে একটি holding যোগ করলেই value, লাভ/ক্ষতি আর attention দেখা যাবে।",

  search: "শেয়ার খুঁজুন",

  all: "সব",
  review: "দেখা দরকার",
  stable: "স্বাভাবিক",
  incomplete: "তথ্য অসম্পূর্ণ",
  holdingsOnly: "শুধু হোল্ডিং",
  watchlistOnly: "শুধু নজরে রাখা",
  watching: "ওয়াচলিস্টে",

  position: "পজিশন",
  market: "মার্কেট",
  signal: "signal",
  notHeld: "কেনা নেই",
  markAsHolding: "হোল্ডিংয়ে যোগ করুন",

  add: "যোগ করুন",
  addNote: "নোট লিখুন",
  watched: "ওয়াচলিস্টে",
  holding: "হোল্ডিং",

  moreActions: "আরও অপশন",
  actionsColumn: "অপশন",

  removeHolding: "Holding থেকে সরান",
  removeWatchlist: "Watchlist থেকে সরান",

  removeHoldingConfirm:
    "Holding থেকে সরাতে চান? Quantity আর average price মুছে যাবে, তবে শেয়ারটি Watchlist-এ থাকবে।",

  removeWatchlistConfirm:
    "Watchlist থেকে সরাতে চান? Holding-এর quantity, average price আর note-ও মুছে যাবে।",

  cancel: "বাতিল",
  edit: "এডিট",

  action: "অ্যাকশন",
  trend: "trend",
  stock: "শেয়ার",
  quantity: "শেয়ারের সংখ্যা",
  averagePrice: "গড় কেনার দাম",
  currentPrice: "বর্তমান দাম",
  currentValue: "বর্তমান মূল্য",
  weight: "পোর্টফোলিওতে অংশ",
  trendRisk: "Trend / Risk",
  whatNext: "এখন কী করবেন",

  details: "Holding-এর বিস্তারিত দেখুন",
  close: "বন্ধ করুন",
  save: "Save করুন",
  saving: "Save হচ্ছে…",

  note: "আপনার নোট",
  supportResistance: "Support / Resistance",
  scanner: "Scanner match",
  evidence: "কেন এই signal",
  event: "গুরুত্বপূর্ণ event",
  stockDetails: "শেয়ারের বিস্তারিত দেখুন",

  unknown: "তথ্য নেই",
  known: "হিসাব করা",
  provisional: "Market live থাকায় আজকের পরিবর্তনটি এখনও provisional।",

  positionExposure: "কোন শেয়ারে কতটা আছে",
  sectorExposure: "কোন খাতে কতটা আছে",
  knownSectorExposure: "হিসাব করা sector exposure",
  knownPositionExposure: "হিসাব করা position exposure",
  actionGroups: "হোল্ডিংয়ে করণীয়",

  largest: "সবচেয়ে বড় হোল্ডিং",
  strongest: "সবচেয়ে ভালো অবস্থানে",
  weakest: "সবচেয়ে দুর্বল অবস্থানে",
  bestToday: "আজ সবচেয়ে বেশি সহায়তা করেছে",
  worstToday: "আজ সবচেয়ে বেশি চাপ দিয়েছে",

  editHolding: "Holding-এর তথ্য",
  filtersAnnouncement: (count) => `${count}টি সংরক্ষিত শেয়ার দেখানো হচ্ছে`,

  completeHoldings: "তথ্যগুলো পূরণ করুন",
  setupProgress: (completed, total) =>
    `${total}টি হোল্ডিংয়ের মধ্যে ${completed}টির হিসাব সম্পূর্ণ`,

  chipHoldings: (count) => `${count}টি হোল্ডিং`,
  chipWatched: (count) => `${count}টি সংরক্ষিত`,
  chipIncomplete: (count) => `${count} তথ্য বাকি`,
  chipReview: (count) => `${count}টি দেখা দরকার`,
  chipDataState: "সম্পূর্ণ হিসাব",

  valueAndPL: "ভ্যালু ও লাভ/ক্ষতি",

  addQuantity: "শেয়ারের সংখ্যা দিলে মূল্য ও পোর্টফোলিওতে অংশ দেখা যাবে",
  addAveragePrice: "গড় কেনার দাম দিলে লাভ বা ক্ষতি দেখা যাবে",
  addQuantityAction: "শেয়ারের সংখ্যা দিন",
  addAveragePriceAction: "গড় কেনার দাম দিন",
  addHolding: "কেনা শেয়ার যোগ করুন",
  addHoldingTitle: "কেনা শেয়ার যোগ করুন",
  changeSelectedStock: "শেয়ার বদলান",
  updateHoldingTitle: "কেনা শেয়ারের তথ্য বদলান",
  addToPortfolio: "শেয়ার সেভ করুন",
  updateHolding: "সেভ করুন",
  stockSearchPlaceholder: "সিম্বল বা কোম্পানির নাম দিয়ে খুঁজুন",
  stockSearchEmpty: "কোনো মিল পাওয়া যায়নি।",
  stockSearchError: "স্টক সার্চ ব্যর্থ হয়েছে। আবার চেষ্টা করুন।",
  stockSearchLoading: "খোঁজা হচ্ছে…",
  stockRequired: "একটি শেয়ার বেছে নিন।",
  quantityRequired: "শেয়ারের সংখ্যা ১ বা তার বেশি পূর্ণ সংখ্যায় দিন।",
  averageBuyPriceRequired: "গড় কেনার দাম ০-এর বেশি দিন। দশমিকের পরে সর্বোচ্চ ৪ ঘর দিন।",
  addNoteToggle: "নোট যোগ করুন",
  hideNote: "নোট লুকান",
  alreadyOnWatchlist: "সেভ করলে শেয়ারটি নজরে রাখা থেকে আমার শেয়ারে যাবে। পরে তথ্য দিলে আপাতত পরিমাণ ও কেনার দাম দেখা যাবে না।",
  ownedStockEdit: "আমার শেয়ারে আছে · তথ্য বদলান",
  holdingDetailsLater: "পরে তথ্য দিন",
  closeHolding: "বন্ধ করুন",
  previewInvested: "বিনিয়োগকৃত পরিমাণ",
  previewCurrentValue: "বর্তমান মূল্য",
  previewUnrealized: "আনুমানিক P/L",
  previewPriceUnavailable: "বর্তমান দাম পাওয়া যায়নি",
  previewPriceStale: "পুরোনো সর্বশেষ দাম ব্যবহার করা হচ্ছে",
  previewPriceSuspicious: "দাম যাচাই করা দরকার",
  previewNoDailyFromStale: "পুরোনো দাম থেকে দৈনিক পরিবর্তন হিসাব করা হয় না।",
  savingHolding: "সেভ হচ্ছে…",

  needsSetup: "তথ্য বাকি",
  signalUnavailable: "সিদ্ধান্ত পাওয়া যায়নি",
  holderInstruction: "এই হোল্ডিংয়ের জন্য",
  datedAction: "প্রকাশিত অ্যাকশন",
  sourceDetails: "দামের পর্যবেক্ষণ",
  markDate: "দামের তারিখ",
  sourceTime: "উৎসে পর্যবেক্ষণ",
  previousClose: "আগের সমাপনী দাম",
  sinceCost: "ক্রয়মূল্যের তুলনায়",
  pendingValues: "সেভ হচ্ছে · সর্বশেষ নিশ্চিত হিসাব দেখানো হচ্ছে",
  editFailed: "সেভ হয়নি। আগের হিসাব অপরিবর্তিত আছে। আবার চেষ্টা করুন।",
  partialPL: "কেনা দাম ও বর্তমান মূল্য দুটোই জানা থাকলে সেই শেয়ারের লাভ–ক্ষতি হিসাব করি।",
  partialDaily: "তুলনাযোগ্য দাম পাওয়া হোল্ডিংগুলোই সেশনের পরিবর্তনের হিসাবে ধরা হয়।",
  partialInvestment: "শেয়ারের সংখ্যা ও কেনা দাম জানা থাকলেই হোল্ডিংটি বিনিয়োগের হিসাবে ধরা হয়।",
  comparisonChanged: "আগের সেশনের তুলনায় বদলেছে",
  comparisonUnchanged: "আগের সেশনের তুলনায় অপরিবর্তিত",
  comparisonUnavailable: "আগের সেশনের তুলনা পাওয়া যায়নি",
  actionLabels: { ...holderActionLabels.bn, AVOID: "AVOID", WAIT: "WAIT", POTENTIAL_BUY: "Potential Buy" },

  partialExposure:
    "যেসব holding-এর current value হিসাব করা গেছে, শুধু সেগুলো দিয়েই এই চিত্র দেখানো হচ্ছে।",

  concentration: "এক জায়গায় বেশি ওজন",
  insights: "পোর্টফোলিও ইনসাইট",
  highestRisk: "আজ সবচেয়ে বেশি ঝুঁকিতে",
  lowestDailyContribution: "দৈনিক রিটার্নে সর্বনিম্ন অবদান",
  dailyContributionBasis: "পোর্টফোলিওর দৈনিক রিটার্নে · তুলনাযোগ্য হোল্ডিংস",
  percentagePoints: "শতাংশ পয়েন্ট",

  emailSummary: "দৈনিক ইমেইল",
  emailSummaryDetail:
    "বাজার বন্ধের পর পোর্টফোলিওর মূল্য, লাভ-ক্ষতি ও নজর দেওয়ার বিষয়গুলো একটি ইমেইলে পাবেন।",

  emailSummaryEnabled: "চালু",
  emailSummaryDisabled: "বন্ধ",

  emailSummaryNote:
    "লেনদেনের দিনের চূড়ান্ত তথ্য প্রকাশের পর ইমেইল পাঠানো হয়। আপনার পছন্দ অ্যাকাউন্টে সংরক্ষিত থাকে।",

  viewStock: "শেয়ারটি দেখুন",

  groupHoldings: (count) => `হোল্ডিং · ${count}`,
  groupWatching: (count) => `নজরে রাখা · ${count}`,
  filterAttention: "যেগুলো দেখা দরকার",

  guidance: {
    REVIEW_HOLDER_GUIDANCE: "প্রকাশিত holder নির্দেশনা ও সীমাবদ্ধতা পর্যালোচনা করুন।",
    DATA_INCOMPLETE:
      "কিছু তথ্য এখনও বাকি। Quantity, average price বা market data পূরণ করুন।",

    PRICE_STALE_OR_SUSPENDED:
      "দামের তথ্য পুরোপুরি নির্ভরযোগ্য নয়। সিদ্ধান্তের আগে Stock Details দেখে নিন।",

    REVIEW_SUPPORT_BREAK:
      "দাম গুরুত্বপূর্ণ support-এর নিচে গেছে। Risk আর latest signal আবার দেখে নিন।",

    REVIEW_SELL_OR_REDUCE:
      "বর্তমান signal SELL বা REDUCE দেখাচ্ছে। কারণগুলো দেখে position আবার ভাবুন।",

    REVIEW_ELEVATED_RISK:
      "Risk বেড়েছে। Position size আর বর্তমান signal একটু ভালো করে দেখুন।",

    DO_NOT_AVERAGE_DOWN_FOR_COST_ONLY:
      "শুধু average price কমানোর জন্য আরও কিনবেন না। আগে stock-এর বর্তমান অবস্থা দেখুন।",

    WATCH_RESISTANCE:
      "দাম resistance-এর কাছে। Volume সঙ্গে আছে কি না দেখে পরের move বুঝুন।",

    PROFITABLE_TREND_INTACT:
      "Trend এখনও ভালো আছে। Momentum দুর্বল হলে support-এর দিকে নজর রাখুন।",

    NO_ACTION_NEEDED:
      "এই হোল্ডিংয়ে আলাদা করে কিছু করার নির্দেশনা নেই।",
  },

  attentionLabels: {
    HOLDER_REVIEW: "হোল্ডিং পর্যালোচনা",
    SUPPORT_BREAK: "সাপোর্ট ভেঙেছে",
    SELL_OR_REDUCE: "Sell বা Reduce সিগন্যাল",
    PRICE_QUALITY: "দাম বা লেনদেনে সীমাবদ্ধতা",
    ELEVATED_RISK: "ঝুঁকি বেশি",
    INCOMPLETE_HOLDING: "হোল্ডিংয়ের তথ্য বাকি",
    HIGH_CONCENTRATION: "এক শেয়ারে বেশি বিনিয়োগ",
    WATCH_RESISTANCE: "রেজিস্ট্যান্সের কাছে",
    UNUSUAL_VOLUME: "দাম ও লেনদেনে অস্বাভাবিক বদল",
    IMPORTANT_EVENT: "কোম্পানির খবর",
  },

  reasonLabels: {
    ACTIONABLE_POTENTIAL_BUY: "শর্ত মিললে সম্ভাব্য buy setup",
    PRICE_VOLUME_BREAKOUT: "দাম ও volume breakout",
    SUPPORT_REBOUND: "Support থেকে ঘুরে দাঁড়াচ্ছে",
    MOMENTUM_CONTINUATION: "Momentum এখনও চলছে",
    LOW_VOLATILITY_COMPRESSION: "দাম ছোট range-এ জমছে",
    BREAKDOWN: "দুর্বল breakdown—সতর্কভাবে দেখুন",
    HIGH_RISK_WATCH: "Risk বেশি, নজরে রাখুন",
    IMPORTANT_EVENT: "গুরুত্বপূর্ণ company event",
    ELEVATED_RISK: "Risk বেড়েছে, সতর্ক থাকুন",
  },

  recordedPrice: "নথিভুক্ত দাম · Entry যাচাই হয়নি",
  priceStatus: {
    FINALIZED: "চূড়ান্ত দাম",
    PROVISIONAL: "সাময়িক দাম",
    NON_TRADED: "এই সেশনে লেনদেন হয়নি",
    STALE_LAST_KNOWN: "সর্বশেষ পাওয়া পুরোনো দাম",
    SUSPENDED: "লেনদেন স্থগিত",
    SUSPICIOUS: "দামটি যাচাই করা দরকার",
    UNAVAILABLE: "দাম পাওয়া যায়নি",
  },
};

export const portfolioLanguage: Record<AppLocale, PortfolioLanguage> = { en, bn };
export const portfolioCashLanguage = {
  en: {
    total: "Total portfolio value",
    cash: "Portfolio cash",
    edit: "Edit cash",
    editHint: "Enter the cash in your brokerage account. Update it after a deposit or withdrawal.",
    save: "Save cash",
    invalid: "Enter a taka amount with up to two decimal places.",
    stale: "The balance changed while you were editing. Reopen Edit cash and try again.",
    saleQuestion: "Did you sell these shares?",
    recordProceeds: "Add the sale proceeds to portfolio cash",
    proceeds: "Net sale proceeds (৳)",
    cost: "Total purchase cost (৳)",
    useCash: "Pay from portfolio cash",
    proceedsHint: "Enter what you received after fees.",
    quoteDate: "Estimate uses the share price on",
    tradeStale: "The holding or available cash changed. Check the latest values and try again.",
    insufficient: "There isn’t enough portfolio cash for this purchase.",
    sharesOnly: "Shares only",
  },
  bn: {
    total: "পোর্টফোলিওর মোট মূল্য",
    cash: "পোর্টফোলিও ক্যাশ",
    edit: "এডিট ক্যাশ",
    editHint: "ব্রোকারেজ অ্যাকাউন্টে এখন কত নগদ টাকা আছে লিখুন। টাকা জমা দিলে বা তুলে নিলে অঙ্কটি বদলান।",
    save: "নগদ টাকা সেভ করুন",
    invalid: "টাকার অঙ্ক লিখুন। দশমিকের পর সর্বোচ্চ দুই ঘর দিন।",
    saleQuestion: "শেয়ারগুলো কি বিক্রি করেছেন?",
    stale: "এর মধ্যে নগদ টাকার পরিমাণ বদলেছে। আবার খুলে নতুন অঙ্কটি দেখুন।",
    recordProceeds: "বিক্রির টাকা পোর্টফোলিওর নগদে যোগ করুন",
    proceeds: "বিক্রি করে হাতে পাওয়া টাকা (৳)",
    cost: "শেয়ার কেনার মোট খরচ (৳)",
    useCash: "পোর্টফোলিওর নগদ থেকে খরচ কাটুন",
    proceedsHint: "ফি বাদ দিয়ে যত টাকা পেয়েছেন, তা লিখুন।",
    quoteDate: "যেদিনের শেয়ারের দাম ধরে হিসাব",
    tradeStale: "শেয়ারের সংখ্যা বা নগদ টাকা বদলেছে। নতুন হিসাব দেখে আবার চেষ্টা করুন।",
    insufficient: "এই কেনাকাটার জন্য পোর্টফোলিওতে যথেষ্ট নগদ টাকা নেই।",
    sharesOnly: "শুধু শেয়ারের হিসাব",
  },
} satisfies Record<AppLocale, Record<string, string>>;
