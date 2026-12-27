import { formatLocalNumber, formatTaka, localizeDigits } from "@/features/wealth/lib/wealth-formatters";
import type { AppLocale } from "@/lib/locale/app-locale";

const DAY = 86_400_000;
const MONTHS = {
  bn: ["জানুয়ারি", "ফেব্রুয়ারি", "মার্চ", "এপ্রিল", "মে", "জুন", "জুলাই", "আগস্ট", "সেপ্টেম্বর", "অক্টোবর", "নভেম্বর", "ডিসেম্বর"],
  en: ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"],
};
const SHORT_BN = ["জানু", "ফেব", "মার্চ", "এপ্রিল", "মে", "জুন", "জুলাই", "আগস্ট", "সেপ্ট", "অক্টো", "নভে", "ডিসে"];

// ISO days compare correctly as text, so they are kept as text everywhere.
export const dayParts = (iso: string) => iso.split("-").map(Number) as [number, number, number];
export const dayNumber = (iso: string) => Date.parse(`${iso}T00:00:00Z`) / DAY;
export const fromDayNumber = (day: number) => new Date(day * DAY).toISOString().slice(0, 10);
export const addDays = (iso: string, days: number) => fromDayNumber(dayNumber(iso) + days);
export const daysBetween = (from: string, to: string) => dayNumber(to) - dayNumber(from);
export const isoDay = (year: number, month: number, day: number) => new Date(Date.UTC(year, month - 1, day)).toISOString().slice(0, 10);
/** The same day some months later or earlier; a shorter month ends sooner. */
export function addMonths(iso: string, months: number) {
  const [year, month, day] = dayParts(iso);
  return isoDay(year, month + months, Math.min(day, dayParts(isoDay(year, month + months + 1, 0))[2]));
}
/** The first instalment of a DPS with `paid` instalments before today, one on this day of every month. */
export function firstInstalment(today: string, paid: number, day: number) {
  const [year, month, now] = dayParts(today);
  const first = month - paid + (day < now ? 1 : 0);
  return isoDay(year, first, Math.min(day, dayParts(isoDay(year, first + 1, 0))[2]));
}
/** The other way round: how many monthly instalments fell before today. */
export function instalmentsBefore(today: string, start: string) {
  const [[year, month, now], [startYear, startMonth, day]] = [dayParts(today), dayParts(start)];
  return Math.max(0, (year - startYear) * 12 + month - startMonth + (day < now ? 1 : 0));
}
/** A moment as a day in Bangladesh, which has no summer time. */
export const dhakaDay = (moment: string) => new Date(Date.parse(moment) + 6 * 3_600_000).toISOString().slice(0, 10);

export function moneyFormat(locale: AppLocale, hidden: boolean, today: string) {
  const bn = locale === "bn";
  const digits = (value: number | string) => localizeDigits(value, locale);
  const monthName = (month: number) => MONTHS[locale][month - 1];
  const shortMonth = (month: number) => (bn ? SHORT_BN[month - 1] : MONTHS.en[month - 1].slice(0, 3));
  return {
    /** "12 Jan", with the year when asked for or when it is far away. */
    date(iso: string, withYear = false) {
      const [year, month, day] = dayParts(iso);
      const text = `${digits(day)} ${bn ? monthName(month) : shortMonth(month)}`;
      return withYear || Math.abs(daysBetween(today, iso)) > 300 ? `${text} ${digits(year)}` : text;
    },
    digits,
    monthName,
    /** The month by its full name, for a sentence. */
    longMonth(iso: string) {
      const [year, month] = dayParts(iso);
      return `${monthName(month)} ${digits(year)}`;
    },
    monthYear(iso: string) {
      const [year, month] = dayParts(iso);
      return `${shortMonth(month)} ${digits(year)}`;
    },
    number: (value: number) => formatLocalNumber(value, locale),
    /** The mark that ends a sentence. */
    stop: bn ? "।" : ".",
    shortMonth,
    taka: (value: number | null | undefined) => (hidden ? "৳••••" : formatTaka(value ?? 0, locale)),
    /** While typing, amounts are never hidden. */
    takaOpen: (value: number) => formatTaka(value, locale),
  };
}
export type MoneyFormat = ReturnType<typeof moneyFormat>;
