import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent } from "react";
import type { AppLocale } from "@/lib/locale/app-locale";
import { bdt, taka, translator } from "./fields";
import css from "./planner.module.css";

/** The slider rests on every 5,000, is marked at every 50,000 and ends on the exact amount for the full saving. */
const fine = 5000, marked = 50000;
const gaps = [marked, 100000, 200000, 500000, 1000000, 2000000, 5000000];

export function nearestStop(raw: number, need: number) {
  const stop = Math.round(raw / fine) * fine;
  return stop >= need || need - raw < Math.abs(stop - raw) ? need : stop;
}
/** The next multiple up or down, so an odd typed amount comes back to a round one. */
export function nextStop(from: number, need: number, direction: number, step = fine) {
  return direction > 0 ? Math.min(need, Math.floor(from / step) * step + step) : Math.min(need, Math.max(0, Math.ceil(from / step) * step - step));
}
/** Labels thin out when there is no room for one at every mark. */
export function sliderMarks(need: number, width: number) {
  const room = width < 500 ? 74 : 92, gap = gaps.find((size) => need / size * room <= width) ?? gaps[gaps.length - 1];
  const every = need / marked > 60 ? gap : marked;
  const ticks: { at: number; big: boolean }[] = [], labels: number[] = [];
  for (let at = every; at < need; at += every) ticks.push({ at, big: at % gap === 0 });
  for (let at = 0; at < need; at += gap) if (!at || (need - at) / need * width > room * 1.25) labels.push(at);
  return { ticks, labels };
}
function shortMoney(value: number, locale: AppLocale) {
  const t = translator(locale), format = (size: number, unit: string) => "৳" + new Intl.NumberFormat(locale === "bn" ? "bn-BD" : "en-IN", { maximumFractionDigits: 2 }).format(value / size) + unit;
  return value >= 10000000 ? format(10000000, t(" crore", " কোটি")) : value >= 100000 ? format(100000, t(" lakh", " লাখ")) : value ? format(1000, t("k", " হাজার")) : format(1, "");
}

export function InvestmentSlider({ need, limit, position, amount, ready, locale, onStop, onPick }: {
  need: number; limit: string | null; position: number; amount?: string; ready: boolean; locale: AppLocale;
  onStop: (amount: number) => void; onPick: (amount: number) => void;
}) {
  const t = translator(locale), box = useRef<HTMLDivElement>(null), [width, setWidth] = useState(900);
  useEffect(() => {
    if (!box.current || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(([entry]) => { if (entry.contentRect.width) setWidth(entry.contentRect.width); });
    observer.observe(box.current);
    return () => observer.disconnect();
  }, []);
  const { ticks, labels } = ready ? sliderMarks(need, width) : { ticks: [], labels: [] };
  const at = (value: number) => ({ left: value / need * 100 + "%" }), wanted = Number(amount ?? NaN);
  function nudge(event: KeyboardEvent<HTMLInputElement>) {
    const direction = ["ArrowRight", "ArrowUp"].includes(event.key) ? 1 : ["ArrowLeft", "ArrowDown"].includes(event.key) ? -1 : 0;
    if (!direction || !ready) return;
    event.preventDefault();
    onStop(nextStop(wanted || 0, need, direction, event.shiftKey ? marked : fine));
  }
  return <div data-tax-tour-slider>
    <div data-tax-tour-rail className={css.rail} style={{ "--position": (need ? position / need * 100 : 0) + "%" } as CSSProperties}><div />
      {ticks.map((tick) => <i key={tick.at} style={at(tick.at)} className={[tick.big ? css.big : "", tick.at < position ? css.passed : ""].join(" ")} />)}
      <input type="range" min={0} max={need || 1} step="any" value={position} disabled={!ready} aria-label={t("Extra Investment slider", "আরও Investment স্লাইডার")} aria-valuetext={amount === undefined ? "—" : bdt(amount, locale)} onKeyDown={nudge} onChange={(event) => onStop(nearestStop(Number(event.target.value), need))} />
      {ready && wanted > 0 && <output aria-hidden="true">{bdt(amount!, locale)}</output>}</div>
    <div ref={box} className={css.marks} role="group" aria-label={t("Jump to an amount", "অঙ্ক বেছে নিন")}>{ready && <>
      {labels.map((value) => <button type="button" key={value} tabIndex={-1} style={at(value)} aria-label={bdt(String(value), locale)} aria-pressed={wanted === value} onClick={() => onPick(value)}>{shortMoney(value, locale)}</button>)}
      <button type="button" tabIndex={-1} style={at(need)} aria-pressed={wanted === need} onClick={() => onPick(need)}>{taka(limit!, locale)}</button></>}</div>
  </div>;
}
