"use client";

import {
  AreaSeries,
  CandlestickSeries,
  ColorType,
  createChart,
  LineSeries,
  LineType,
  type MouseEventParams,
  type Time,
  type UTCTimestamp,
} from "lightweight-charts";
import { useEffect, useRef, useState } from "react";
import type { AppLocale } from "@/lib/locale/app-locale";
import {
  compareSeries,
  dateLabel,
  money,
  percent,
  type History,
  type Period,
  type Point,
} from "./market-data";
import { useWorkspaceStore } from "@/stores/use-workspace-store";
import { globalMarketsLanguage } from "./global-markets-language";

const PERIOD_LENGTH: Partial<Record<Period, number>> = {
  "1w": 7,
  "1m": 30,
  "3m": 90,
  "6m": 180,
  "1y": 365,
};
function timestamp(iso: string) {
  return Math.floor(Date.parse(iso) / 1000) as UTCTimestamp;
}

export function PriceChart({
  history,
  compare,
  wholeBdt,
  locale,
  candles,
  overlay,
  asOf,
  localCheckedAt,
  label,
  otherLabel,
}: {
  history: History;
  compare?: History;
  wholeBdt: boolean;
  locale: AppLocale;
  candles: boolean;
  overlay: "sma20" | "sma50" | "sma200" | null;
  asOf: string;
  localCheckedAt?: string | null;
  label: string;
  otherLabel: string;
}) {
  const container = useRef<HTMLDivElement>(null);
  const chartRef = useRef<ReturnType<typeof createChart> | null>(null);
  useEffect(() => {
    if (!container.current) return;
    chartRef.current = createChart(container.current);
    return () => {
      chartRef.current?.remove();
      chartRef.current = null;
    };
  }, []);
  const theme = useWorkspaceStore((s) => s.theme);
  const [hover, setHover] = useState("");
  const [keyboard, setKeyboard] = useState(false);
  useEffect(() => {
    if (!container.current) return;
    const node = container.current;
    const css = getComputedStyle(node);
    const color = (name: string) => css.getPropertyValue(name).trim();
    const local = history.asset.startsWith("bajus-");
    const coinColor = (asset: string) =>
      asset === "bitcoin" || asset === "ethereum" ? color("--gm-" + asset) : null;
    const cryptoColor = coinColor(history.asset);
    const line = cryptoColor ?? (compare
      ? color("--wealth-accent")
      : local || history.asset === "gold"
        ? color("--warning")
        : color("--wealth-accent"));
    const chart = chartRef.current;
    if (!chart) return;
    const range = chart.timeScale().getVisibleRange();
    for (const pane of chart.panes())
      for (const series of [...pane.getSeries()]) chart.removeSeries(series);
    const price = (v: number | null) =>
      money(locale, wholeBdt && v != null ? Math.round(v) : v, history.currency);
    chart.applyOptions({
      autoSize: true,
      layout: {
        background: { type: ColorType.Solid, color: "transparent" },
        textColor: color("--muted"),
        fontSize: 11,
      },
      grid: { vertLines: { visible: false }, horzLines: { color: color("--border") } },
      rightPriceScale: { borderVisible: false },
      timeScale: {
        borderVisible: false,
        rightOffset: 1,
        fixLeftEdge: true,
        fixRightEdge: true,
        lockVisibleTimeRangeOnResize: true,
      },
      localization: {
        locale: locale === "bn" ? "bn-BD" : "en-GB",
        priceFormatter: (value: number) => (compare ? percent(locale, value) : price(value)),
      },
      handleScroll: {
        mouseWheel: false,
        pressedMouseMove: true,
        vertTouchDrag: false,
        horzTouchDrag: true,
      },
      handleScale: { mouseWheel: false, pinch: true, axisPressedMouseMove: true },
    });
    const notes = new Map<Time, { text: string; value: number }>();
    const note = (time: Time, value: number, text: string) => notes.set(time, { text, value });
    const format = (p: Point) =>
      dateLabel(locale, p.time, p.quality === "notice_time" || p.quality === "local_reference") +
      " · " +
      price(p.value) +
      (cryptoColor && p.fx_date ? " · USD/BDT " + dateLabel(locale, p.fx_date) : "") +
      (p.quality === "daily_average" ? (locale === "bn" ? " · দৈনিক গড়" : " · daily average") : "") +
      ((history.asset === "gold" || history.asset === "silver") && p.quality === "reference"
        ? " · " + globalMarketsLanguage[locale].dailyReferenceRate
        : "");
    const points = history.points;
    const ornaments = { priceLineVisible: false, lastValueVisible: false };
    if (compare) {
      const shared = compareSeries(points, compare.points);
      const first = chart.addSeries(LineSeries, { ...ornaments, color: line, lineWidth: 2 });
      const second = chart.addSeries(LineSeries, {
        ...ornaments,
        color: coinColor(compare.asset) ?? color("--info"),
        lineWidth: 2,
        lineStyle: 2,
      });
      first.setData(shared.map((p) => ({ time: timestamp(p.time), value: p.first })));
      second.setData(shared.map((p) => ({ time: timestamp(p.time), value: p.second })));
      const fxDates = new Map<string, string>();
      for (const series of [history, compare]) {
        if (coinColor(series.asset)) {
          for (const point of series.points) if (point.fx_date) fxDates.set(point.date, point.fx_date);
        }
      }
      for (const p of shared)
        note(
          timestamp(p.time),
          p.first,
          dateLabel(locale, p.time) +
            " · " +
            label +
            " " +
            percent(locale, p.first) +
            " · " +
            otherLabel +
            " " +
            percent(locale, p.second) +
            (fxDates.has(p.time) ? " · USD/BDT " + dateLabel(locale, fxDates.get(p.time)) : ""),
        );
    } else if (local) {
      const series = chart.addSeries(LineSeries, {
        ...ornaments,
        color: line,
        lineType: LineType.WithSteps,
        lineWidth: 2,
        pointMarkersVisible: true,
      });
      // Only extend a known effective rate, with an explicit carry-in at the left boundary.
      const end = timestamp(asOf);
      const localDay = new Date((end + 6 * 3600) * 1000).toISOString().slice(0, 10);
      const start = (
        history.start_date
          ? timestamp(history.start_date) - 6 * 3600
          : timestamp(localDay) - 6 * 3600 - ((PERIOD_LENGTH[history.period] ?? 1) - 1) * 86400
      ) as UTCTimestamp;
      const values = new Map<UTCTimestamp, number>();
      if (history.carry_in) {
        values.set(start, history.carry_in.value);
        note(start, history.carry_in.value, format(history.carry_in));
      }
      for (const p of points) {
        const ts = timestamp(p.time);
        values.set(ts, p.value);
        note(ts, p.value, format(p));
      }
      const last = points.at(-1) ?? history.carry_in;
      const checked = localCheckedAt ? (Math.min(end, timestamp(localCheckedAt)) as UTCTimestamp) : undefined;
      if (last && checked && checked >= Math.max(start, timestamp(last.time))) {
        values.set(checked, last.value);
        note(checked, last.value, format(last));
      }
      series.setData(
        Array.from(values, ([time, value]) => ({ time, value })).sort((a, b) => a.time - b.time),
      );
    } else {
      if (candles) {
        const series = chart.addSeries(CandlestickSeries, {
          ...ornaments,
          upColor: color("--positive"),
          downColor: color("--negative"),
          wickUpColor: color("--positive"),
          wickDownColor: color("--negative"),
          borderVisible: false,
        });
        series.setData(
          points.map((p) =>
            p.open != null && p.high != null && p.low != null
              ? { time: timestamp(p.date), open: p.open, high: p.high, low: p.low, close: p.value }
              : { time: timestamp(p.date) },
          ),
        );
      } else {
        const area = chart.addSeries(AreaSeries, {
          ...ornaments,
          lineColor: line,
          topColor: theme === "light" ? "rgba(154,125,53,.18)" : "rgba(173,148,80,.20)",
          bottomColor: "rgba(140,140,110,0)",
          lineWidth: 2,
          pointMarkersVisible: points.length < 3,
        });
        area.setData(points.map((p) => ({ time: timestamp(p.date), value: p.value })));
      }
      if (overlay) {
        const ma = chart.addSeries(LineSeries, { ...ornaments, color: color("--info"), lineWidth: 1 });
        ma.setData(
          points.map((p) =>
            p[overlay] == null
              ? { time: timestamp(p.date) }
              : { time: timestamp(p.date), value: p[overlay]! },
          ),
        );
      }
      for (const p of points) {
        const bar =
          candles && p.open != null
            ? " · O " + price(p.open) + " H " + price(p.high) + " L " + price(p.low)
            : "";
        note(timestamp(p.date), p.value, format(p) + bar);
      }
    }
    const observations = [...notes.entries()];
    const lastNote = observations.at(-1)?.[1].text ?? "";
    let cursor = observations.length - 1;
    let keyboardSelected = false;
    const series = chart.panes()[0]?.getSeries()[0];
    const scale = chart.timeScale();
    const positionCrosshair = () => {
      const [time, { value }] = observations[cursor];
      const x = scale.timeToCoordinate(time);
      if (series && x != null && x >= 0 && x < scale.width()) {
        chart.setCrosshairPosition(value, time, series);
      } else {
        chart.clearCrosshairPosition();
      }
    };
    setHover(lastNote);
    setKeyboard(false);
    const inspect = (event: KeyboardEvent) => {
      if (!observations.length || !["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key))
        return;
      event.preventDefault();
      if (event.key === "Home") cursor = 0;
      else if (event.key === "End") cursor = observations.length - 1;
      else
        cursor = Math.max(
          0,
          Math.min(observations.length - 1, cursor + (event.key === "ArrowLeft" ? -1 : 1)),
        );
      keyboardSelected = true;
      setKeyboard(true);
      setHover(observations[cursor][1].text);
      positionCrosshair();
    };
    const wrapper = node.parentElement;
    wrapper?.addEventListener("keydown", inspect);
    const resumePointer = () => {
      if (!keyboardSelected) return;
      keyboardSelected = false;
      setKeyboard(false);
    };
    node.addEventListener("pointermove", resumePointer, true);
    node.addEventListener("pointerdown", resumePointer, true);
    const crosshair = (event: MouseEventParams<Time>) => {
      // The chart can emit crosshair updates during a scroll with a stationary pointer.
      if (keyboardSelected) {
        if (event.time !== observations[cursor][0]) positionCrosshair();
        return;
      }
      setHover(event.time != null ? (notes.get(event.time)?.text ?? lastNote) : lastNote);
    };
    chart.subscribeCrosshairMove(crosshair);
    if (range) chart.timeScale().setVisibleRange(range);
    else chart.timeScale().fitContent();
    return () => {
      wrapper?.removeEventListener("keydown", inspect);
      node.removeEventListener("pointermove", resumePointer, true);
      node.removeEventListener("pointerdown", resumePointer, true);
      chart.unsubscribeCrosshairMove(crosshair);
    };
  }, [history, compare, locale, candles, overlay, asOf, localCheckedAt, theme, label, otherLabel, wholeBdt]);

  return (
    <>
      <div
        className="gm-plot"
        role="group"
        tabIndex={0}
        aria-label={
          label +
          (locale === "bn"
            ? " · দরের ইতিহাস জানতে তীরচিহ্নের বোতাম ব্যবহার করুন"
            : " · Use the arrow keys to explore daily prices")
        }
      >
        <div className="gm-crosshair" aria-live={keyboard ? "polite" : "off"}>
          {hover || " "}
        </div>
        <div className="gm-canvas" ref={container} />
      </div>

    </>
  );
}
