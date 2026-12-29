import type { GuideLauncherCopy } from "@/features/guide/dialogs/dashboard-dialogs";
import type { AppLocale } from "@/lib/locale/app-locale";

type WealthGuideCopy = {
  close: string;
  finish: string;
  launcher: GuideLauncherCopy;
  next: string;
  progress: (step: number, total: number) => string;
  /** Slider, the My Money card, then the questions. */
  steps: Array<{ body: string; title: string }>;
};

const guide: Record<AppLocale, WealthGuideCopy> = {
  en: {
    close: "Close",
    finish: "Got it",
    launcher: { ariaLabel: "Show how this page works", title: "How this page works" },
    next: "Next",
    progress: (step, total) => `Step ${step} of ${total}`,
    steps: [
      { title: "Drag this", body: "See how much less you get for each year you wait." },
      { title: "Find your saved money", body: "Keep your DPS, FDR and loans in My Money. It adds them up." },
      { title: "Pick a question", body: "Tap what you want to know, then put in your own amount." },
    ],
  },
  bn: {
    close: "বন্ধ করুন",
    finish: "বুঝেছি",
    launcher: { ariaLabel: "এই page কীভাবে কাজ করে দেখুন", title: "কীভাবে কাজ করে" },
    next: "পরেরটা",
    progress: (step, total) => `${total}টির মধ্যে ${step} নম্বর`,
    steps: [
      { title: "এটা টেনে দেখুন", body: "কত বছর দেরি হলে কত কম পাবেন, সঙ্গে সঙ্গে বদলাবে।" },
      { title: "আপনার নিজের হিসাব এখানে", body: "DPS, FDR, লোন My Money-তে রাখুন। সব মিলিয়ে কত, দেখতে পাবেন।" },
      { title: "একটা প্রশ্ন বেছে নিন", body: "যেটা জানতে চান সেটায় চাপ দিন, তারপর নিজের টাকা বসিয়ে দেখুন।" },
    ],
  },
};

export function getWealthGuideCopy(locale: AppLocale) {
  return guide[locale];
}
