import type { AppLocale } from "@/lib/locale/app-locale";

export type GuideControls = {
  closeLabel: string;
  skipSectionTitle: string;
  skipConfirmTitle: string;
  skipConfirmMessage: string;
  mobileSkipConfirmMessage: string;
  suppressPrompts: string;
  continue: string;
  dismiss: string;
  previous: string;
  skip: string;
  next: string;
  startMenuTour?: string;
  finish: string;
  dashboardPhase: string;
  menuPhase: string;
  introPhase: string;
};

export type GuideNudgeCopy = {
  eyebrow: string;
  title: string;
  message: string;
  snooze: string;
  dismiss: string;
  accept: string;
};

export type GuideLauncherCopy = {
  ariaLabel: string;
  title: string;
};

const dashboardTourCopy = {
  bn: {
    progress: ["১ / ২", "২ / ২"],
    shortCaptions: [
      "সূচক আর শেয়ারের ওঠানামা দেখে বাজারের দিক বুঝুন।",
      "রঙে খাতের ওঠানামা দেখুন, বিস্তারিত জানতে শেয়ারে চাপুন।",
      "সেটআপ থাকলে আগে তার শর্ত ও ঝুঁকি দেখুন।",
      "সঞ্চয়, ট্যাক্স আর যাকাতের হিসাব করতে সম্পদের পরিকল্পনা খুলুন।",
      "মার্কেট পালসে বাজার দেখুন, স্ক্যানারে বাছুন, পোর্টফোলিওতে রাখুন।",
    ],
    headings: ["বাজারের সারাংশ", "খাতের মানচিত্র", "নজরে রাখার শেয়ার", "সম্পদের পরিকল্পনা", "Smart Stock"],
    captions: [
      "স্বাগতম! সূচক কোন দিকে গেল আর কতগুলো শেয়ারের দাম বাড়ল বা কমল, এক নজরে দেখুন।",
      "কোন খাতে দাম বাড়ছে বা কমছে, রঙেই বুঝবেন। কোনো শেয়ার বেছে নিলে তার বিস্তারিত দেখবেন।",
      "কোন শেয়ারে নজর রাখবেন? এখানে শেয়ারের সঙ্গে তার শর্ত আর ঝুঁকিও দেখুন।",
      "মাসে মাসে জমালে কত হতে পারে? সঞ্চয়, ট্যাক্স আর যাকাতের হিসাব এখানেই দেখে নিন।",
      "বাজারের চিত্র বুঝতে মার্কেট পালস দেখুন। স্ক্যানারে শেয়ার বাছুন, আর নিজের শেয়ারগুলো দেখুন পোর্টফোলিওতে।",
    ],
    keepOpen: "অপেক্ষা করুন", waiting: "আপনার পছন্দের অপেক্ষায়",
    countdown: (seconds: number, menu: boolean) => `${seconds.toLocaleString("bn")} সেকেন্ড পর ${menu ? "গাইড বন্ধ হবে" : "মেনু খুলবে"}`,
    launchTitle: "এখন কোথা থেকে শুরু করবেন?",
    destinations: [["মার্কেট পালস", "বাজারের চিত্র দেখুন"], ["স্ক্যানার", "নিজের শর্তে শেয়ার বাছুন"], ["পোর্টফোলিও", "নিজের বিনিয়োগের হিসাব দেখুন"]],
    next: "মেনু দেখুন", finish: "শেষ করুন", close: "গাইড বন্ধ করুন", pause: "বিরতি", resume: "চালিয়ে যান",
  },
  en: {
    progress: ["1 / 2", "2 / 2"],
    shortCaptions: [
      "Read the index and the share counts to see which way the market moved.",
      "Use the colors to spot sector moves and tap a stock for details.",
      "When a setup appears, check its conditions and risk first.",
      "Open Wealth to work out savings, tax, and Zakat.",
      "Read Market Pulse, screen with Scanner, track in Portfolio.",
    ],
    headings: ["Market summary", "Sector map", "Shares to watch", "Wealth Workspace", "Smart Stock"],
    captions: [
      "Welcome! See how the index moved and how many shares rose or fell.",
      "See which sectors are gaining or losing ground. Select a stock to explore it.",
      "Which stocks deserve a closer look? Start with the setup conditions and risks.",
      "What could your monthly savings add up to? Explore savings, tax, and Zakat in one place.",
      "Read Market Pulse, use the Scanner to shortlist stocks, and track your holdings in Portfolio.",
    ],
    keepOpen: "Keep open", waiting: "Waiting for your choice",
    countdown: (seconds: number, menu: boolean) => `${menu ? "Guide closes" : "Menu opens"} in ${seconds} second${seconds === 1 ? "" : "s"}`,
    launchTitle: "Where would you like to start?",
    destinations: [["Market Pulse", "See how the market is moving"], ["Scanner", "Find stocks that match your filters"], ["Portfolio", "Review your holdings"]],
    next: "Explore menu", finish: "Finish", close: "Close guide", pause: "Pause", resume: "Resume",
  },
} as const;

export function getDashboardTourCopy(locale: AppLocale) {
  return dashboardTourCopy[locale];
}

const guideLauncherBn: GuideLauncherCopy = {
  ariaLabel: "গাইড ট্যুর শুরু করুন",
  title: "ট্যুর গাইড",
};

const guideLauncherEn: GuideLauncherCopy = {
  ariaLabel: "Start guide tour",
  title: "Tour guide",
};

export function getGuideLauncherCopy(locale: AppLocale): GuideLauncherCopy {
  return locale === "bn" ? guideLauncherBn : guideLauncherEn;
}
