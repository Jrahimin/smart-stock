"use client";

import { ArrowRight, Lightbulb, SlidersHorizontal } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useEffect, useId, useRef, useState, type CSSProperties, type ReactNode } from "react";

import { WealthSubNav } from "@/features/wealth/components/wealth-sub-nav";
import { formatTaka } from "@/features/wealth/lib/wealth-formatters";
import { getWealthSavingsLanguage } from "@/features/wealth/wealth-savings-language";
import type { AppLocale } from "@/lib/locale/app-locale";

import { savingsFont } from "./savings-font";
import styles from "./savings.module.css";

export function SavingsPage({ children, locale }: { children: ReactNode; locale: AppLocale }) {
  return (
    <section className={`${styles.page} ${savingsFont.className}`}>
      <WealthSubNav locale={locale} />
      {children}
    </section>
  );
}

/** Transparent pictures in public/wealth/calculators, trimmed to their edges. */
const HERO_ART = {
  cagr: { height: 425, width: 560 },
  dps: { height: 473, width: 623 },
  family: { height: 360, width: 440 },
  fdr: { height: 473, width: 672 },
  "five-year": { height: 400, width: 291 },
  flat: { height: 720, width: 705 },
  gold: { height: 211, width: 496 },
  "gold-globe": { height: 400, width: 371 },
  invest: { height: 620, width: 733 },
  land: { height: 491, width: 720 },
  loan: { height: 684, width: 755 },
  "money-tree": { height: 640, width: 465 },
  offer: { height: 409, width: 720 },
  pensioner: { height: 359, width: 440 },
  quarter: { height: 400, width: 293 },
  retirement: { height: 478, width: 560 },
  sanchayapatra: { height: 748, width: 820 },
  "tax-cut": { height: 400, width: 400 },
  "zakat-box": { height: 400, width: 371 },
} as const;
export type HeroArt = keyof typeof HERO_ART;

/** One size for every use of a picture, so the browser fetches it once. */
export function HeroImage({ art, className }: { art: HeroArt; className: string }) {
  return <Image alt="" className={className} decoding="sync" priority sizes="(min-width: 900px) 280px, 130px" src={`/wealth/calculators/${art}.webp`} {...HERO_ART[art]} />;
}

/** The one card that answers the page's question: words, then a picture, then the assumptions behind them. */
export function AnswerCard({ art, children, error, picture, settings, stale }: {
  /** Stands beside the title on a phone and in the picture on a wide screen. */
  art?: HeroArt;
  children: ReactNode;
  error?: string | null;
  picture: ReactNode;
  /** Left out when every input is already in the sentence. */
  settings?: ReactNode;
  /** True while a box holds something that is not a number, so an old answer is not mistaken for a new one. */
  stale?: boolean;
}) {
  return (
    <div
      className={`${styles.card} ${art ? styles.withArt : ""} ${stale ? styles.stale : ""}`}
      data-art={art}
      style={art ? { "--art-ratio": HERO_ART[art].height / HERO_ART[art].width } as CSSProperties : undefined}
    >
      <div className={styles.words}>
        {children}
        {error ? <p className={styles.error} role="alert">{error}</p> : null}
      </div>
      {art ? <HeroImage art={art} className={styles.art} /> : null}
      <div className={styles.picture}>{picture}</div>
      {settings ? <div className={styles.settingsRow}>{settings}</div> : null}
    </div>
  );
}

/** Shrinks a long amount so it stays on one line; `room` is how many characters fit at full size. */
export function fitText(text: string, room: number) {
  return { fontSize: `min(1em, ${(room / Math.max(text.length, 1)).toFixed(3)}em)` };
}

export function BigAnswer({ format = formatTaka, label, locale, loss = false, value }: {
  /** Taka unless the answer is something else, such as a percentage. */
  format?: (value: number, locale: AppLocale) => string;
  label: ReactNode;
  locale: AppLocale;
  loss?: boolean;
  value: number;
}) {
  const shown = useCountUp(value);
  const text = format(value, locale);
  return (
    <div className={styles.answer}>
      <p>{label}</p>
      <strong className={loss ? styles.lossText : undefined} style={fitText(text, 9.6)}>
        <span aria-hidden="true">{format(shown, locale)}</span>
        <span className={styles.srOnly}>{text}</span>
      </strong>
    </div>
  );
}

export function SplitFigures({ items, locale }: { items: Array<{ label: string; value: number | string }>; locale: AppLocale }) {
  return (
    <dl className={styles.split}>
      {items.map((item) => <div key={item.label}><dt>{item.label}</dt><dd>{typeof item.value === "string" ? item.value : formatTaka(item.value, locale)}</dd></div>)}
    </dl>
  );
}

export function SettingsLine({ action, children, locale, onToggle, open, summary }: {
  /** Button text while closed; "Change" when left out. */
  action?: string;
  children: ReactNode;
  locale: AppLocale;
  onToggle: (open: boolean) => void;
  open: boolean;
  summary: string;
}) {
  const panelId = useId();
  const copy = getWealthSavingsLanguage(locale).common;
  return (
    <>
      <button aria-controls={panelId} aria-expanded={open} className={styles.settingsLine} onClick={() => onToggle(!open)} type="button">
        <SlidersHorizontal aria-hidden="true" size={15} />
        <span>{summary}</span>
        <b>{open ? copy.done : action ?? copy.change}</b>
      </button>
      {open ? <div className={styles.settingsPanel} id={panelId}>{children}</div> : null}
    </>
  );
}

export function TipRow({ action, icon, next, tip }: {
  action?: { href?: string; label: string; onClick?: () => void };
  icon?: ReactNode;
  /** Left out when there is nowhere useful to go; the tip then takes the full width. */
  next?: { href: string; label: string; onClick?: () => void };
  tip: ReactNode;
}) {
  return (
    <div className={styles.tipRow}>
      <div className={styles.tip}>
        <span aria-hidden="true" className={styles.tipIcon}>{icon ?? <Lightbulb size={18} strokeWidth={1.8} />}</span>
        <p>{tip}</p>
        {action?.href
          ? <Link href={action.href} onClick={action.onClick}>{action.label}<ArrowRight aria-hidden="true" size={15} /></Link>
          : action ? <button onClick={action.onClick} type="button">{action.label}</button> : null}
      </div>
      {next ? <Link className={styles.next} href={next.href} onClick={next.onClick}>{next.label}<ArrowRight aria-hidden="true" size={17} /></Link> : null}
    </div>
  );
}

export function TipText({ parts }: { parts: string[] }) {
  return <>{parts[0]}<b>{parts[1]}</b>{parts[2]}</>;
}

/** The details under the answer, always in view as small cards. */
export function MoreSection({ children }: { children: ReactNode }) {
  return <div className={styles.more}>{children}</div>;
}

export function SaveBlock({ account, locale, onSave, onSaveScenario }: {
  account?: { onChange: (value: string) => void; value: string };
  locale: AppLocale;
  /** Left out when there is nothing to add to the Money Snapshot. */
  onSave?: () => void;
  onSaveScenario: () => Promise<void>;
}) {
  const copy = getWealthSavingsLanguage(locale).common;
  const [message, setMessage] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function saveScenario() {
    setSaving(true);
    try {
      await onSaveScenario();
      setMessage(copy.scenarioSaved);
    } catch {
      setMessage(copy.saveFailed);
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className={styles.save}>
      <h2>{copy.saveTitle}</h2>
      {account ? <input aria-label={copy.accountNumber} className={styles.accountField} onChange={(event) => account.onChange(event.target.value)} placeholder={copy.accountNumber} type="text" value={account.value} /> : null}
      <div className={styles.saveActions}>
        {onSave ? <button className={styles.primaryButton} onClick={() => { onSave(); setMessage(copy.saved); }} type="button">{copy.save}</button> : null}
        <button className={styles.quietButton} disabled={saving} onClick={() => void saveScenario()} type="button">{copy.saveScenario}</button>
        <Link className={styles.textLink} href="/wealth/snapshot">{copy.openSnapshot}<ArrowRight aria-hidden="true" size={15} /></Link>
      </div>
      {message ? <p role="status">{message}</p> : null}
    </section>
  );
}

/** A short count between answers. Falls back to the plain number when motion is reduced or the tab is hidden. */
export function useCountUp(target: number) {
  const [shown, setShown] = useState(target);
  const current = useRef(target);
  useEffect(() => {
    const from = current.current;
    if (from === target) return;
    if (document.hidden || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      current.current = target;
      setShown(target);
      return;
    }
    let frame = 0;
    const started = performance.now();
    const step = (now: number) => {
      const progress = Math.min(1, Math.max(0, (now - started) / 260));
      current.current = progress === 1 ? target : from + (target - from) * (1 - (1 - progress) ** 3);
      setShown(current.current);
      if (progress < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    // If frames stop, the right number still appears.
    const settle = setTimeout(() => { cancelAnimationFrame(frame); current.current = target; setShown(target); }, 420);
    return () => { cancelAnimationFrame(frame); clearTimeout(settle); };
  }, [target]);
  return shown;
}
