"use client";

import { createContext, useContext } from "react";

import type { AppLocale } from "@/lib/locale/app-locale";

import type { AskKey } from "./money-asks";
import { daysBetween, type MoneyFormat } from "./money-format";
import type { MoneyLanguage } from "./money-language";
import styles from "./money.module.css";
import type { Holding, HoldingType, HoldingView, MoneyView } from "./money-types";
import type { Money } from "./use-money";

export type Sheet =
  | { kind: "add"; type: HoldingType; given?: Partial<Holding>; /** Matured money it is bought with. */ from?: number; /** Every box at once instead of one question. */ whole?: boolean }
  /** One question about one paper. */
  | { ask: AskKey; id: string; kind: "ask" }
  /** Which kind to add. */
  | { kind: "pick" }
  | { kind: "paper"; id: string }
  | { kind: "edit"; id: string; focus?: string }
  | { kind: "date"; id: string; key: string; back?: Sheet }
  /** A day ahead, with everything due by then. */
  | { kind: "day"; on: string }
  | { kind: "mature"; id: string }
  | { kind: "early"; id: string }
  | { kind: "year"; year: number }
  | { kind: "menu" }
  | { kind: "login" }
  | { kind: "move"; source: "browser" | "old" };

/** The thing just added, whose questions come one by one. `last`: what was told just now. */
export type FollowUp = { asked: AskKey[]; id: string; last: AskKey | "added" | null };

/** What just changed, so the picture can show it once. */
export type Play = { amount?: number; id?: string; kind: "got" | "land" | "paid" | "told"; n: number; type: HoldingType };

export type MoneyPage = {
  /** Shows a confirmed payment moving in the picture. */
  cheer: (play: Omit<Play, "n">) => void;
  f: MoneyFormat;
  follow: FollowUp | null;
  hidden: boolean;
  /** Closes the sheet and lets the new thing land in the picture. `gain`: what it added to the total. `asked`: what need not be asked any more. */
  land: (holding: Pick<Holding, "id" | "type">, gain?: number, asked?: AskKey[]) => void;
  locale: AppLocale;
  money: Money;
  open: (sheet: Sheet | null) => void;
  play: Play | null;
  /** A short message, with a way back when something changed. */
  say: (message: string, undo?: boolean) => void;
  setFollow: (follow: FollowUp | null) => void;
  setHidden: (hidden: boolean) => void;
  setSpend: (spend: number | null) => void;
  /** What a month costs, when its owner said so on this device. */
  spend: number | null;
  t: MoneyLanguage;
  view: MoneyView;
};

const Context = createContext<MoneyPage | null>(null);
export const MoneyPageProvider = Context.Provider;
export function useMoneyPage() {
  const page = useContext(Context);
  if (!page) throw new Error("My Money parts need MoneyPageProvider");
  return page;
}

/** Days of a paper. One worked out from a guessed start always says so, and is never counted down to the day. */
export function useDay() {
  const { f, t, view } = useMoneyPage();
  type Paper = Pick<Holding, "start_approx"> | undefined;
  const about = (text: string, paper: Paper) => (paper?.start_approx ? t.guess(text) : text);
  const date = (on: string, paper: Paper, withYear = false) => about(f.date(on, withYear), paper);
  return {
    about, date,
    /** "in 12 days" */
    when(on: string, paper: Paper) {
      const days = daysBetween(view.today, on);
      return paper?.start_approx && days < 75 ? date(on, paper) : t.inDays(days, f.digits);
    },
  };
}

/** Turns "paper dps" into the class names of this page's own style sheet. */
export const c = (names: string) => names.split(" ").filter(Boolean).map((name) => styles[name] ?? "").join(" ").trim();

/** The name its owner gave, or the bank it is with, so two of a kind can be told apart. Empty when neither is known. */
export const nameOf = (t: MoneyLanguage, holding: Pick<Holding, "institution" | "name" | "type">) =>
  holding.name || (isPaper(holding.type) && holding.institution ? `${holding.institution} ${t.types[holding.type]}` : "");
export const paperTitle = (page: Pick<MoneyPage, "t">, holding: Pick<Holding, "institution" | "name" | "type">) => nameOf(page.t, holding) || page.t.papers[holding.type];
export const allPapers = (view: MoneyView): HoldingView[] => [...view.holdings, ...view.finished];
export const cashOf = (view: MoneyView) => view.holdings.find((holding) => holding.type === "cash");
export const isPaper = (type: HoldingType) => type === "dps" || type === "fdr" || type === "sanchayapatra" || type === "loan";
