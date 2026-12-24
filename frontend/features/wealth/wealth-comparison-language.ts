import { localizeDigits } from "@/features/wealth/lib/wealth-formatters";
import type { WealthComparisonSlug, WealthInsightCard } from "@/features/wealth/types/wealth-types";
import { formatWealthCurrency } from "@/features/wealth/view-models/wealth-view-model";
import type { ComparisonHorizonSnapshot, ComparisonNarrativeBeat } from "@/features/wealth/view-models/wealth-comparison-view-model";
import type { AppLocale } from "@/lib/locale/app-locale";

type Side = "left" | "right";

/** Bangla names for the two sides. Text is chosen by comparison, never by position. */
const SIDES: Record<WealthComparisonSlug, Record<Side, string>> = {
  "dps-vs-fdr": { left: "DPS", right: "FDR" },
  "fdr-vs-stocks": { left: "FDR", right: "শেয়ার" },
  "save-vs-spend": { left: "জমানো", right: "খরচ" },
  "loan-prepayment-vs-investing": { left: "Loan আগে শোধ", right: "Investment" },
  "inflation-impact": { left: "অঙ্কে যা দেখায়", right: "আজকের দামে" },
};

const INSIGHTS: Record<string, { title: string; body: string }> = {
  "inflation-drag": { title: "দাম বাড়লে দুই পথেই টান পড়ে", body: "হাতে বেশি টাকা এলেও জিনিসের দাম বাড়লে তা দিয়ে কেনা যাবে কম।" },
  "long-horizon-gap": { title: "সময় বেশি হলে পার্থক্য কমে", body: "অনেক বছর ধরলে rate-এর ছোট পার্থক্যের চেয়ে নিয়ম করে জমানোটাই বড় হয়ে ওঠে।" },
  "consistency-momentum": { title: "নিয়ম করে জমানোর জোর", body: "মাসে মাসে রাখা টাকা সময়ের সঙ্গে কাজে লাগতে থাকে।" },
  "lump-sum-early": { title: "একসঙ্গে রাখলে শুরুতে এগিয়ে", body: "FDR-এ প্রথম দিন থেকেই পুরো টাকার ওপর profit আসে।" },
  "catch-up-horizon": { title: "সময় বাড়লে ছবিটা বদলাতে পারে", body: "নিয়ম করে জমালে DPS একসময় এগিয়ে যেতে পারে।" },
};

const SLUG_INSIGHT: Record<WealthComparisonSlug, { title: string; body: string }> = {
  "dps-vs-fdr": { title: "Rate-ই সব না", body: "হাতে একসঙ্গে টাকা আছে, নাকি মাসে মাসে জমাবেন, সেটাই আগে ভাবুন।" },
  "fdr-vs-stocks": { title: "শুধু profit দেখলে হবে না", body: "শেয়ারে বেশি পাওয়ার সুযোগ আছে, তবে দাম কমলে loss-ও হতে পারে। FDR-এ কত পাবেন, তা আগেই মোটামুটি জানা যায়।" },
  "save-vs-spend": { title: "আজকের খরচেরও একটা দাম আছে", body: "এই টাকাটা রেখে দিলে পরে বড় হতে পারত। তবে সব খরচই অপচয় নয়।" },
  "loan-prepayment-vs-investing": { title: "নিশ্চিন্ত থাকা, নাকি বেশি profit-এর আশা", body: "Loan আগে শোধ করলে interest বাঁচে, এটা নিশ্চিত। Investment-এ profit বেশি হতে পারে, কমও হতে পারে।" },
  "inflation-impact": { title: "টাকার দাম চুপচাপ কমে", body: "অঙ্ক একই থাকলেও কয়েক বছর পর সেই টাকায় কম জিনিস কেনা যায়।" },
};

export function getComparisonSideName(slug: WealthComparisonSlug, side: Side) {
  return SIDES[slug][side];
}

export function getComparisonAmountLabel(locale: AppLocale, slug: WealthComparisonSlug, side: Side, fallback: string) {
  if (locale !== "bn") return fallback;
  return slug === "fdr-vs-stocks" ? (side === "left" ? "FDR-এ কত রাখবেন" : "শেয়ারে কত রাখবেন") : slug === "dps-vs-fdr" ? "FDR-এ কত রাখবেন" : "কত টাকা";
}

export function getComparisonRateLabel(locale: AppLocale, slug: WealthComparisonSlug, side: Side) {
  if (slug === "fdr-vs-stocks" && side === "right") return locale === "bn" ? "বছরে return (%)" : "Return (%)";
  if (slug === "loan-prepayment-vs-investing") return locale === "bn" ? "বছরে return (%)" : "Return (%)";
  const product = slug === "dps-vs-fdr" && side === "left" ? "DPS" : "FDR";
  return locale === "bn" ? `${product} rate (%)` : `${product} rate (%)`;
}

export function localizeComparisonInsight(slug: WealthComparisonSlug, insight: WealthInsightCard) {
  return INSIGHTS[insight.id] ?? SLUG_INSIGHT[slug];
}

export function localizeComparisonBeat(slug: WealthComparisonSlug, beat: ComparisonNarrativeBeat): ComparisonNarrativeBeat {
  const when = localizeDigits(beat.when.replace(/^Year (.+)$/, "$1 বছর পর"), "bn");
  if (beat.id === "today") return { ...beat, when: "আজ", headline: "আজ থেকেই শুরু", detail: "আজকের সিদ্ধান্তেই দুই পথ তৈরি হচ্ছে।" };
  if (beat.id === "turning-point") return { ...beat, when, headline: "এখানে ছবিটা বদলায়", detail: `${SIDES[slug].left} এগিয়ে যেতে পারে।` };
  if (slug === "inflation-impact") return { ...beat, when, headline: "কেনার ক্ষমতা কমে", detail: SLUG_INSIGHT[slug].body };
  if (!beat.leader || beat.leader === "tie") return { ...beat, when, headline: "দুই পথ প্রায় সমান", detail: "এই সময়ে পার্থক্য খুব কম।" };
  const name = SIDES[slug][beat.leader];
  return { ...beat, when, headline: `${name} এগিয়ে থাকতে পারে`, detail: `এই হিসাবে পার্থক্য প্রায় ${formatWealthCurrency(beat.leadAmount ?? 0)}।` };
}

/** The line under the timeline: which side is ahead at the chosen year, and by how much. */
export function localizeComparisonMoment(slug: WealthComparisonSlug, snapshot: ComparisonHorizonSnapshot) {
  const years = Number(snapshot.horizonYears.toFixed(1));
  if (years <= 0) return { visitHeadline: "আজ", summaryLine: "আজকের সিদ্ধান্তেই দুই পথ শুরু।" };
  const visitHeadline = localizeDigits(`${years} বছর পর`, "bn");
  if (slug === "inflation-impact") return { visitHeadline, summaryLine: "অঙ্ক একই থাকলেও কেনার ক্ষমতা কমে।" };
  if (snapshot.favoredKey === "tie") return { visitHeadline, summaryLine: "দুই পথ প্রায় সমান।" };
  return { visitHeadline, summaryLine: `${SIDES[slug][snapshot.favoredKey]} প্রায় ${formatWealthCurrency(snapshot.leadAmount)} এগিয়ে থাকতে পারে।` };
}
