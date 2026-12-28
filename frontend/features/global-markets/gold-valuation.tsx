"use client";
import { GoldLab } from "./gold-lab";
import type { HistoricalScenario } from "./gold-dynamics";
import { MarketArt } from "./market-art";
import { globalMarketsLanguage } from "./global-markets-language";

import { ShareOnWhatsApp } from "@/components/share/share-on-whatsapp";
import { carryPaper } from "@/features/wealth/money/money-carry";
import { isGoldPurity } from "@/features/wealth/money/money-facts";
import { offerGoldDraft } from "@/features/wealth/lib/gold-valuation-draft";
import { normalizeMoneyInput } from "@/features/wealth/lib/normalize-money-input";
import { localizeDigits } from "@/features/wealth/lib/wealth-formatters";
import { formatDay } from "@/features/wealth/wealth-savings-language";
import { TaxInfoTooltip } from "@/features/wealth/components/tax-info-tooltip";

import Link from "next/link";
import { ArrowUpRight, Calculator } from "lucide-react";
import { useState } from "react";
import type { AppLocale } from "@/lib/locale/app-locale";
import { dateLabel, money, numeral, purityLabel, type Overview } from "./market-data";

export function GoldValuation({
  data,
  locale,
  purity,
  onPurity,
  scenario = null,
}: {
  data?: Overview;
  scenario?: HistoricalScenario | null;
  locale: AppLocale;
  purity: string;
  onPurity: (purity: string) => void;
}) {
  const bn = locale === "bn";
  const copy = globalMarketsLanguage[locale];
  const [costMode, setCostMode] = useState("metal");
  const [adjustment, setAdjustment] = useState("");
  const [deduction, setDeduction] = useState("20");
  const [presetKind, setPresetKind] = useState<string | null>(null);
  const [tax, setTax] = useState("5");
  const [weight, setWeight] = useState("1");
  const [unit, setUnit] = useState("bhori");
  const [basis, setBasis] = useState<"auto" | "local" | "spot">("auto");
  const rate = data?.gold_rates.find((r) => r.purity === purity);
  const official = rate?.official;
  const localAvailable = rate?.per_gram != null;
  const spotAvailable = rate?.spot_per_gram != null;
  const defaultBasis = localAvailable ? "local" : spotAvailable ? "spot" : "";
  const chosen =
    basis === "auto" || (basis === "spot" && !spotAvailable) || (basis === "local" && !localAvailable)
      ? defaultBasis
      : basis;
  const parseAmount = (raw?: string | null) =>
    raw && /^(?:\d+(?:\.\d*)?|\.\d+)$/.test(raw) ? Number(raw) : NaN;
  const bhori = Number(data?.bhori_grams ?? 11.664);
  const unitGrams = unit === "ana" ? bhori / 16 : unit === "bhori" ? bhori : 1;
  const grams = parseAmount(weight) * unitGrams;
  const ratePerGram = chosen === "local" ? parseAmount(rate?.per_gram)
    : chosen === "spot" ? parseAmount(rate?.spot_per_gram) : NaN;
  const perGram = Number.isFinite(ratePerGram) ? String(ratePerGram) : null;
  const metalValue = grams * ratePerGram;
  const value = grams > 0 && metalValue > 0 && Number.isFinite(metalValue) ? metalValue : null;
  const spot = data?.assets.find((a) => a.slug === "gold");
  const basisLabel =
    chosen === "local"
      ? copy.localGoldRate
      : chosen === "spot"
        ? copy.internationalSpotEstimate
        : (bn ? "দর পাওয়া যায়নি" : "Rate unavailable");
  const sourceDate = chosen === "local" ? official?.as_of : chosen === "spot" ? spot?.as_of : null;
  const note = [
    purityLabel(locale, purity),
    numeral(locale, weight, 4) +
      " " +
      (unit === "gram"
        ? copy.gram
        : unit === "ana"
          ? locale === "bn"
            ? "আনা"
            : "ana"
          : copy.bhoriUnit),
    basisLabel,
    money(locale, perGram) + "/" + copy.gram,
    sourceDate && dateLabel(locale, sourceDate),
    chosen === "spot" &&
      "USD/BDT · " + dateLabel(locale, data?.assets.find((a) => a.slug === "usd-bdt")?.as_of),
  ]
    .filter(Boolean)
    .join(" · ");
  const presets = (data?.jewellery_presets ?? []).filter((p) =>
    costMode === "purchase" ? p.kind === "making" : costMode === "resale" && p.kind !== "making",
  );
  const preset = presets.find((p) => p.kind === presetKind);
  const appliedAdjustment = preset
    ? preset.kind === "making"
      ? value == null
        ? ""
        : ((value * Number(preset.percent)) / 100).toFixed(2)
      : String(preset.percent)
    : costMode === "resale" ? deduction : adjustment;
  const extra = parseAmount(appliedAdjustment || "0");
  const extraTax = parseAmount(tax || "0");
  const buying = costMode === "purchase";
  const selling = costMode === "resale";
  const validExtra = Number.isFinite(extra) && (buying || extra <= 100);
  const validTax = Number.isFinite(extraTax) && extraTax <= 100;
  const result =
    value == null || !validExtra
      ? null
      : selling
        ? value * (1 - extra / 100)
        : buying
          ? validTax
            ? value * (1 + extraTax / 100) + extra
            : null
          : value;
  const resultLabel = buying
    ? bn
      ? "আনুমানিক কেনার খরচ"
      : "Estimated buying cost"
    : selling
      ? bn
        ? "আনুমানিক বিক্রয়মূল্য"
        : "Estimated selling value"
      : copy.estimatedValue;
  const invalidInput = (() => {
    if (!validExtra || (buying && !validTax)) {
      return selling
        ? bn
          ? "কাটতি ০ থেকে ১০০ শতাংশের মধ্যে দিন।"
          : "Enter a deduction between 0% and 100%."
        : bn
          ? "মজুরি শূন্য বা বেশি এবং ভ্যাট ০ থেকে ১০০ শতাংশের মধ্যে দিন।"
          : "Enter a non-negative making charge and VAT between 0% and 100%.";
    }
    if (!Number.isFinite(grams) || grams <= 0) {
      return bn ? "শূন্যের বেশি ওজন লিখুন।" : "Enter a weight greater than zero.";
    }
    if (!chosen) {
      return bn ? "এখন সোনার দর পাওয়া যাচ্ছে না।" : "Gold rates are currently unavailable.";
    }
    if (value == null || (result != null && !Number.isFinite(result))) {
      return bn ? "ওজন বা দরের পরিমাণ কমিয়ে দেখুন।" : "Use a smaller weight or amount.";
    }
    return null;
  })();
  const shareMessage = copy.shareGold[selling ? "resale" : buying ? "purchase" : "metal"](
    `${numeral(locale, weight, 4)} ${unit === "gram" ? copy.gram : unit === "ana" ? (bn ? "আনা" : "ana") : bn ? copy.bhoriUnit : "bhori"}`,
    purityLabel(locale, purity),
    money(locale, result == null ? null : Math.round(result)),
    [
      basisLabel,
      sourceDate && formatDay(new Date(sourceDate).toLocaleDateString("en-CA", { timeZone: "Asia/Dhaka" }), locale),
    ].filter(Boolean).join(", "),
  );
  const takeToZakat = () =>
    offerGoldDraft(value && Number.isFinite(value) ? { amount: value.toFixed(2), grams, note } : null);
  return (
    <section id="gold-valuation" className="gm-calculator gm-panel gm-feature">
      <header>
        <h2>
          <MarketArt name="jewellery-studio" icon />
          {copy.goldValuation}
          <TaxInfoTooltip ariaLabel={bn ? "সোনার মূল্য হিসাবের তথ্য" : "About the gold valuation"} align="start">
            <p>
              {bn ? "পাথর বাদ দিয়ে সোনার ওজন দিন। ১ ভরি = ১১.৬৬৪ গ্রাম। " : "Enter gold weight without stones. 1 bhori = 11.664 g. "}
              {chosen === "local" && (official?.vat === "included"
                ? (bn ? "স্থানীয় দরে ভ্যাট অন্তর্ভুক্ত। " : "The local rate includes VAT. ")
                : official?.vat === "excluded"
                  ? (bn ? "স্থানীয় দরে ভ্যাট নেই। " : "The local rate excludes VAT. ")
                  : (bn ? "স্থানীয় দরে ভ্যাট আছে কি না উৎসে বলা নেই। " : "The source does not specify whether the local rate includes VAT. "))}
              {chosen === "spot" && (bn ? "Spot দরে ভ্যাট ও মজুরি নেই। " : "The spot rate excludes VAT and making charges. ")}
              {buying && (bn ? "নির্বাচিত দরের ওপর ভ্যাট যোগ হয়। " : "VAT is added to the selected rate. ")}
              {selling && (bn ? "নির্বাচিত দর থেকে কাটতি বাদ যায়। " : "The deduction is applied to the selected rate. ")}
              {bn ? "সম্পদ ও যাকাতের খসড়ায় মূল সোনার মূল্য যাবে।" : "Net worth and Zakat drafts use the underlying gold value."}
            </p>
          </TaxInfoTooltip>
        </h2>
        <div className="gm-valuation-modes" role="radiogroup" aria-label={bn ? "মূল্যের ধরন" : "Value type"}>
          {[
            ["metal", bn ? "বর্তমান মূল্য" : "Current value"],
            ["purchase", bn ? "কিনতে খরচ" : "Buying cost"],
            ["resale", bn ? "বিক্রয় মূল্য" : "Selling value"],
          ].map(([mode, label]) => (
            <label
              key={mode}
            >
              <input type="radio" name="gold-valuation-mode" value={mode} checked={mode === costMode}
              onChange={() => {
                setCostMode(mode);
                setPresetKind(null);
              }}
              />
              {label}
            </label>
          ))}
        </div>
      </header>
      <div className="gm-valuation-grid">
        <div className="gm-valuation-inputs">
          <div className="gm-input-row">
            <label>
              {copy.weight}
              <input
                type="text"
                inputMode="decimal"
                value={localizeDigits(weight, locale)}
                onChange={(e) => setWeight(normalizeMoneyInput(e.target.value))}
              />
            </label>
            <label>
              {copy.unit}
              <select value={unit} onChange={(e) => setUnit(e.target.value)}>
                <option value="bhori">{copy.bhoriUnit}</option>
                <option value="ana">{locale === "bn" ? "আনা" : "Ana"}</option>
                <option value="gram">{copy.gramDetail}</option>
              </select>
            </label>
          </div>
          <div className={buying || selling ? "gm-input-row gm-valuation-basis-row has-adjustment" : "gm-input-row gm-valuation-basis-row"}>
            <label>
              {copy.goldPurity}
              <select value={purity} onChange={(e) => onPurity(e.target.value)}>
                {["22k", "21k", "18k", "traditional"].map((p) => (
                  <option key={p} value={p}>
                    {purityLabel(locale, p)}
                  </option>
                ))}
              </select>
            </label>
            <label>
              {copy.valuationBasis}
              <select value={chosen} onChange={(e) => setBasis(e.target.value as typeof basis)}>
                <option disabled={!localAvailable} value="local">
                  {bn ? "বাংলাদেশের দর" : "Bangladesh rate"}
                </option>
                <option disabled={!spotAvailable} value="spot">
                  {bn ? "আন্তর্জাতিক দর" : "International rate"}
                </option>
                {!chosen && <option value="">{bn ? "দর পাওয়া যায়নি" : "Rate unavailable"}</option>}
              </select>
            </label>
            {(buying || selling) && (
              <label>
                {buying ? (bn ? "ভ্যাট (%)" : "VAT (%)") : bn ? "কাটতি (%)" : "Deduction (%)"}
                <input inputMode="decimal" value={localizeDigits(buying ? tax : appliedAdjustment, locale)} onChange={(e) => {
                  if (buying) setTax(normalizeMoneyInput(e.target.value));
                  else { setPresetKind(null); setDeduction(normalizeMoneyInput(e.target.value)); }
                }} />
              </label>
            )}
          </div>
          {(buying || (selling && presets.length > 0)) && (
            <details className="gm-disclosure gm-valuation-extras">
              <summary>{bn ? "মজুরি ও কাটতির বিকল্প" : "Making charges and deduction options"}</summary>
              {buying && (
              <label>
                {bn ? "মজুরি (৳)" : "Workmanship (৳)"}
                <input
                  inputMode="decimal"
                  value={localizeDigits(appliedAdjustment, locale)}
                  onChange={(e) => {
                    setPresetKind(null);
                    setAdjustment(normalizeMoneyInput(e.target.value));
                  }}
                />
              </label>
              )}
          {presets.map((p) => (
            <div className="gm-policy" key={p.kind}>
              <button
                type="button"
                aria-pressed={presetKind === p.kind}
                disabled={p.kind === "making" && value == null}
                onClick={() => setPresetKind(p.kind)}
              >
                {p.kind === "making"
                  ? bn
                    ? "ন্যূনতম মজুরি"
                    : "Minimum making charge"
                  : p.kind === "exchange"
                    ? bn
                      ? "বদলের কাটতি"
                      : "Exchange deduction"
                    : bn
                      ? "বিক্রির কাটতি"
                      : "Buy-back deduction"}{" "}
                · {numeral(locale, Number(p.percent))}%
              </button>
              <a href={p.source_url} target="_blank" rel="noreferrer">
                {bn ? "কার্যকর " : "As of "}
                {dateLabel(locale, p.as_of)} ↗
              </a>
            </div>
          ))}
            </details>
          )}
        </div>
        <div className="gm-valuation-total">
          <div className="gm-result" aria-live="polite">
            <small>
              {resultLabel} · {purityLabel(locale, purity)}
              {Number.isFinite(grams) && grams > 0
                ? " · " + numeral(locale, grams, 3) + " " + copy.g
                : ""}
            </small>
            <strong>{money(locale, result == null ? null : Math.round(result))}</strong>
            {invalidInput && <small>{invalidInput}</small>}
            <details className="gm-disclosure">
              <summary>{bn ? "হিসাবের বিবরণ" : "Valuation details"}</summary>
              {result != null && (
                <small>
                  {resultLabel} · {money(locale, result)}
                </small>
              )}
              {(buying || selling) && (
                <small>
                  {bn ? "ধাতুর মূল্য" : "Metal value"} · {money(locale, value)}
                </small>
              )}
              <small>{note}</small>
            </details>
          </div>
          <ShareOnWhatsApp className="gm-share" disabled={result == null || invalidInput !== null} locale={locale} message={shareMessage} />
          <div className="gm-links">
            <Link
              onNavigate={() => carryPaper({ type: "gold", given: { gold_ana: grams > 0 ? Math.round((grams / bhori) * 1600) / 100 : null, ...(isGoldPurity(purity) ? { gold_purity: purity } : {}) } })}
              href="/wealth/snapshot"
            >
              {bn ? "My Money-তে রাখুন" : "Add to My Money"} <ArrowUpRight size={13} />
            </Link>
            <Link onNavigate={takeToZakat} href="/wealth/tools/zakat">
              {bn ? "যাকাত হিসাব করুন" : "Calculate Zakat"} <ArrowUpRight size={13} />
            </Link>
          </div>
        </div>
      </div>
      <GoldLab
        locale={locale}
        data={data}
        scenario={scenario}
        purity={purity}
        bhoriWeight={grams / bhori}
      />
    </section>
  );
}
