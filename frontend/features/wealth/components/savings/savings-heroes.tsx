import type { ReactNode } from "react";

import { fitText } from "./savings-page";
import styles from "./savings-heroes.module.css";

/*
 * The live part beside the artwork on the DPS, FDR, Invest and Loan pages. No money is worked out here:
 * callers pass finished values from the view model and these only turn them into widths.
 */
const share = (value: number, of: number) => `${of > 0 ? Math.min(Math.max((value / of) * 100, 0), 100) : 0}%`;

/** Keeps the space beside the artwork, so nothing below it moves when the words change. */
export function HeroHead({ children, tone = "gold" }: { children: ReactNode; tone?: Tone | "green" }) {
  return <div className={styles.head} data-tone={tone}>{children}</div>;
}

export function HeroPicture({ children }: { children: ReactNode }) {
  return <div className={styles.live}>{children}</div>;
}

type Tone = "gold" | "coral";
type Part = { label: string; value: number };

/** One amount split in two. `of` is the amount that fills the whole width. */
export function SplitBar({ first, of, second, tone = "gold" }: { first: Part; of: number; second: Part; tone?: Tone }) {
  return (
    <div aria-hidden="true" className={styles.bar}>
      {[{ ...first, tone: "green" as const }, { ...second, tone }].map((part) => (
        <div className={styles[part.tone]} key={part.tone} style={{ width: share(part.value, of) }} />
      ))}
    </div>
  );
}

/** One amount on a shared scale. A hatched rest is what waiting costs. */
export function GapBar({ hatched = false, muted = false, of, value }: { hatched?: boolean; muted?: boolean; of: number; value: number }) {
  return (
    <div aria-hidden="true" className={`${styles.bar} ${hatched ? styles.hatched : ""}`}>
      <div className={muted ? styles.muted : styles.green} style={{ width: share(value, of) }} />
    </div>
  );
}

export function BarRow({ children, label, value }: { children: ReactNode; label: string; value: ReactNode }) {
  return (
    <div className={styles.row}>
      <p><span>{label}</span><b>{value}</b></p>
      {children}
    </div>
  );
}

export function HeroFigure({ label, large = false, tone, value }: { label: string; large?: boolean; tone?: "green" | "gold" | "coral"; value: string }) {
  return (
    <div className={`${styles.figure} ${large ? styles.large : ""}`}>
      <span>{tone ? <i className={styles[tone]} /> : null}{label}</span>
      <b className={tone === "gold" ? styles.goldText : tone === "coral" ? styles.coralText : undefined} style={fitText(value, 11)}>{value}</b>
    </div>
  );
}
