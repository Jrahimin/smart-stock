import { DEFAULT_LOCALE, type AppLocale } from "@/lib/locale/app-locale";

const english = {
  hero: {
    title: (years: string) => ["What if you start", `${years} later?`],
    less: "less",
    today: "Start today",
    later: (years: string) => `${years} later`,
    slider: "How long will you wait?",
    years: (count: number, digits: string) => `${digits} ${count === 1 ? "year" : "years"}`,
    sliderValue: (years: string, less: string) => `${years} late, ${less} less`,
    cta: "Try it with your money",
    example: (monthly: string, years: string, rate: string) => `${monthly} a month, ${years}, ${rate} profit, after tax`,
  },
  markets: {
    title: "Bought ৳1\u00a0lakh of gold 5\u00a0years ago?",
    cta: "See its value today",
    gold: "Gold, 22K bhori",
    goldOn: (day: string) => `Gold on ${day}, 22K bhori`,
    goldMissing: "See today's gold price",
    dollar: "Dollar",
    dollarOn: (day: string) => `Dollar on ${day}`,
  },
  tax: {
    title: "Could you pay a little less tax?",
    line: "See what investing could cut",
    cta: "Check mine",
  },
  tools: {
    title: "Work out your own",
    dps: "Save monthly",
    fdr: "Deposit once",
    sanchayapatra: "Monthly income",
    invest: "See returns",
    emi: "Monthly EMI",
    zakat: "Amount to give",
  },
  more: "More tools",
  snapshot: {
    ask: "How much do you have in total?",
    make: "Make a Snapshot",
    saved: "Your saved money",
    netWorth: "Savings minus loans",
    onDevice: "Saved on this device",
    open: "Open Snapshot",
  },
};

export type WealthLandingCopy = typeof english;

const bangla: WealthLandingCopy = {
  hero: {
    title: (years) => [`${years} দেরি করলে`, "কত কম পাবেন?"],
    less: "কম",
    today: "আজ শুরু করলে",
    later: (years) => `${years} পরে`,
    slider: "কত বছর দেরি হবে?",
    years: (_count, digits) => `${digits} বছর`,
    sliderValue: (years, less) => `${years} দেরি, ${less} কম`,
    cta: "নিজের টাকায় দেখুন",
    example: (monthly, years, rate) => `উদাহরণ: মাসে ${monthly}, ${years}, ${rate} profit, ট্যাক্স বাদে`,
  },
  markets: {
    title: "৫ বছর আগের ১ লাখ টাকার gold আজ কত?",
    cta: "উত্তর দেখুন",
    gold: "Gold, ২২K ভরি",
    goldOn: (day) => `${day}-এর gold, ২২K ভরি`,
    goldMissing: "আজকের gold-এর দাম দেখুন",
    dollar: "Dollar",
    dollarOn: (day) => `${day}-এর dollar`,
  },
  tax: {
    title: "ট্যাক্স কি একটু কমানো যায়?",
    line: "Invest করলে কত কমতে পারে",
    cta: "আমারটা দেখুন",
  },
  tools: {
    title: "নিজের হিসাব করুন",
    dps: "মাসে মাসে জমালে?",
    fdr: "একসঙ্গে রাখলে?",
    sanchayapatra: "মাসে কত আসবে?",
    invest: "লাভ কেমন হবে?",
    emi: "মাসে কিস্তি কত?",
    zakat: "কত দিতে হবে?",
  },
  more: "আরও হিসাব",
  snapshot: {
    ask: "আপনার মোট কত টাকা আছে?",
    make: "Snapshot বানান",
    saved: "আপনার জমানো হিসাব",
    netWorth: "জমা থেকে loan বাদে",
    onDevice: "এই device-এ save করা",
    open: "Snapshot খুলুন",
  },
};

export function getWealthLandingCopy(locale: AppLocale = DEFAULT_LOCALE): WealthLandingCopy {
  return locale === "bn" ? bangla : english;
}
