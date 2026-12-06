import { useEffect, useRef } from "react";
import type { AppLocale } from "@/lib/locale/app-locale";
import { dateLabel, numeral, wholeTaka, type Point } from "./market-data";
import { useMarketHistory } from "./queries";

export function noticeChanges(points: Point[], carryIn: Point | null, bhoriGrams: number) {
  const localDay = (point: Point) => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Dhaka" }).format(new Date(point.time));
  return points.flatMap((point, index) => {
    if (point.quality !== "notice_date" && point.quality !== "notice_time") return [];
    const previous = [...points.slice(0, index), ...(carryIn ? [carryIn] : [])]
      .filter((candidate) => Date.parse(candidate.time) < Date.parse(point.time) && (candidate.quality !== "reference" || localDay(candidate) !== localDay(point)))
      .sort((a, b) => Date.parse(b.time) - Date.parse(a.time))[0];
    const change = previous ? Math.round((point.value - previous.value) * bhoriGrams) : null;
    return [{ point, change }];
  });
}

export function RecentNotices({ locale, bhoriGrams }: { locale: AppLocale; bhoriGrams: number }) {
  const { data } = useMarketHistory("bajus-22k", "all", "BDT");
  const disclosure = useRef<HTMLDetailsElement>(null);
  const bn = locale === "bn";
  const hasData = !!data?.points.length;
  useEffect(() => {
    const media = window.matchMedia("(min-width: 768px)");
    const apply = () => {
      if (disclosure.current) disclosure.current.open = media.matches;
    };
    apply();
    media.addEventListener("change", apply);
    return () => media.removeEventListener("change", apply);
  }, [hasData]);
  if (!data || !hasData) return null;
  const rows = noticeChanges(data.points, data.carry_in, bhoriGrams)
    .slice(-10)
    .reverse();
  return (
    <details className="gm-notices" ref={disclosure}>
      <summary>
        {bn ? "২২ ক্যারেটের সাম্প্রতিক দর" : "Recent 22K rates"}
        {" · "}
        {numeral(locale, rows.length)} {bn ? "বিজ্ঞপ্তি" : rows.length === 1 ? "notice" : "notices"}
      </summary>
      {rows.map(({ point, change }) => (
        <div key={point.time}>
          <span>{dateLabel(locale, point.time, point.quality === "notice_time")}</span>
          <strong>
            {wholeTaka(locale, point.value * bhoriGrams)} / {bn ? "ভরি" : "bhori"}
          </strong>
          <span>
            {change == null
              ? bn
                ? "প্রথম সংরক্ষিত দর"
                : "First recorded price"
              : (change > 0 ? "+" : "−") + wholeTaka(locale, Math.abs(change))}
          </span>
          {point.notice_url && (
            <a href={point.notice_url} target="_blank" rel="noreferrer">
              {bn ? "বিজ্ঞপ্তি" : "Notice"} ↗
            </a>
          )}
        </div>
      ))}
    </details>
  );
}
