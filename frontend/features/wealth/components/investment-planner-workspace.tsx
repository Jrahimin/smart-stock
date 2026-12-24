"use client";

import { useRef, useState, type ReactNode } from "react";

import { WEALTH_DEFAULT_RATES } from "@/features/wealth/catalog/wealth-catalog";
import { AnythingView, FlatView, GoldView, LandView, OfferView, type GoldChoice, type InvestField, type ProfitChoice, type ViewProps } from "@/features/wealth/components/investment-views";
import { useNumberField } from "@/features/wealth/components/savings/savings-inputs";
import { HeroImage, SavingsPage, type HeroArt } from "@/features/wealth/components/savings/savings-page";
import styles from "@/features/wealth/components/savings/savings.module.css";
import { getInvestmentLanguage } from "@/features/wealth/investment-language";
import { parseSavingsNumber } from "@/features/wealth/lib/savings-input";
import type { AppLocale } from "@/lib/locale/app-locale";

const CARDS = {
  any: { art: "invest", View: AnythingView },
  flat: { art: "flat", View: FlatView },
  land: { art: "land", View: LandView },
  gold: { art: "gold", View: GoldView },
  offer: { art: "offer", View: OfferView },
} as const satisfies Record<string, { art: HeroArt; View: (props: ViewProps) => ReactNode }>;
type Card = keyof typeof CARDS;
const CARD_KEYS = Object.keys(CARDS) as Card[];

const LIMITS: Partial<Record<InvestField, { max?: number; min?: number }>> = {
  amount: { min: 1 },
  bhori: { max: 10_000, min: 0.01 },
  costsRise: { max: 50 },
  emptyMonths: { max: 12 },
  incomeRise: { max: 50 },
  katha: { max: 100_000, min: 0.01 },
  makingRate: { max: 100 },
  price: { min: 1 },
  shopCut: { max: 90 },
  taxRate: { max: 100 },
};

/** Round starting numbers to edit, not market prices. The gold price is the saved one. */
const EXAMPLES: Record<Card, Partial<Record<InvestField, number>>> = {
  any: { income: 12, price: 1_000_000, years: 5 },
  flat: { emptyMonths: 1, income: 25_000, monthlyCosts: 5_000, price: 6_000_000, startCosts: 500_000, years: 10 },
  land: { katha: 5, price: 400_000, startCosts: 200_000, years: 5 },
  gold: { bhori: 1, makingRate: 6, priceRise: 0, shopCut: 15 },
  offer: { amount: 100_000, income: 5_000, stopMonth: 6 },
};

type Entry = { raw: string; value: number };
const start = (card: Card) => Object.fromEntries(
  Object.entries(EXAMPLES[card]).map(([name, value]) => [name, { raw: String(value), value }]),
) as Partial<Record<InvestField, Entry>>;

export function InvestmentPlannerWorkspace({ locale }: { locale: AppLocale }) {
  const copy = getInvestmentLanguage(locale);
  const [card, setCard] = useState<Card>("any");
  // Each card keeps its own numbers, so looking at another one loses nothing.
  const [forms, setForms] = useState(() => Object.fromEntries(CARD_KEYS.map((key) => [key, start(key)])) as Record<Card, Partial<Record<InvestField, Entry>>>);
  const fdrRate = useNumberField(WEALTH_DEFAULT_RATES.fdr, { max: 30 });
  const [gold, setGold] = useState<GoldChoice>({ price: null, purity: "22k" });
  const [profit, setProfit] = useState<ProfitChoice>({ mode: "yearly", reinvest: false });
  const row = useRef<HTMLFieldSetElement>(null);

  const field = (name: InvestField) => {
    const entry = forms[card][name];
    const { raw, value } = entry ?? { raw: "0", value: 0 };
    return {
      typed: entry !== undefined,
      raw,
      value,
      invalid: parseSavingsNumber(raw, LIMITS[name]) === null,
      set: (next: string, exact?: number) => setForms((all) => ({
        ...all,
        [card]: { ...all[card], [name]: { raw: next, value: exact ?? parseSavingsNumber(next, LIMITS[name]) ?? value } },
      })),
    };
  };

  function choose(key: Card) {
    setCard(key);
    // On a phone the row scrolls sideways; bring the chosen card to the middle without moving the page.
    const chosen = row.current?.querySelector(`input[value="${key}"]`)?.parentElement;
    if (chosen && row.current?.scrollTo) row.current.scrollTo({ behavior: "smooth", left: chosen.offsetLeft - (row.current.clientWidth - chosen.offsetWidth) / 2 });
  }

  function checkOffer(amount: number, monthly: number) {
    const entry = (value: number) => ({ raw: String(value), value });
    setForms((all) => ({ ...all, offer: { ...all.offer, amount: entry(amount), income: entry(monthly) } }));
    choose("offer");
  }

  const { View } = CARDS[card];
  return (
    <SavingsPage locale={locale}>
      <fieldset className={styles.picks} ref={row}>
        <legend className={styles.srOnly}>{copy.choose}</legend>
        {CARD_KEYS.map((key) => (
          <label className={`${styles.certificate} ${styles.pick}`} key={key}>
            <input checked={key === card} name="investment" onChange={() => choose(key)} type="radio" value={key} />
            <HeroImage art={CARDS[key].art} className={styles.pickArt} />
            <span className={styles.certificateText}><b>{copy.cards[key].name}</b><small>{copy.cards[key].ask}</small></span>
          </label>
        ))}
      </fieldset>
      <View checkOffer={checkOffer} fdrRate={fdrRate} field={field} gold={{ ...gold, set: setGold }} key={card} locale={locale} profit={{ ...profit, set: setProfit }} />
    </SavingsPage>
  );
}
