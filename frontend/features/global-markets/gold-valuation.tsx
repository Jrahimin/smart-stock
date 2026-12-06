"use client";
import { GoldLab } from "./gold-lab";
import type { HistoricalScenario } from "./gold-dynamics";
import { MarketArt } from "./market-art";
import { globalMarketsLanguage } from "./global-markets-language";

import { offerGoldDraft } from "@/features/wealth/lib/gold-valuation-draft";
import { normalizeMoneyInput } from "@/features/wealth/lib/normalize-money-input";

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
  const [presetKind, setPresetKind] = useState<string | null>(null);
  const [tax, setTax] = useState("");
  const [weight, setWeight] = useState("1");
  const [unit, setUnit] = useState("bhori");
  const [basis, setBasis] = useState<"auto" | "local" | "spot" | "custom">("auto");
  const [rates, setRates] = useState<Record<string, string>>({});
  const enteredRate = rates[purity] ?? "";
  const rate = data?.gold_rates.find((r) => r.purity === purity);
  const official = rate?.official;
  const localAvailable = rate?.per_gram != null;
  const spotAvailable = rate?.spot_per_gram != null;
  const currentLocal = localAvailable && official?.freshness === "notice";
  const defaultBasis = currentLocal ? "local" : spotAvailable ? "spot" : "custom";
  const chosen =
    basis === "auto" || (basis === "spot" && !spotAvailable) || (basis === "local" && !currentLocal)
      ? defaultBasis
      : basis;
  const perGram =
    chosen === "local" ? rate?.per_gram : chosen === "spot" ? rate?.spot_per_gram : enteredRate;
  const parseAmount = (raw?: string | null) =>
    raw && /^(?:\d+(?:\.\d*)?|\.\d+)$/.test(raw) ? Number(raw) : NaN;
  const bhori = Number(data?.bhori_grams ?? 11.664);
  const grams = parseAmount(weight) * (unit === "ana" ? bhori / 16 : unit === "bhori" ? bhori : 1);
  const ratePerGram = parseAmount(perGram);
  const metalValue = grams * ratePerGram;
  const value = grams > 0 && metalValue > 0 && Number.isFinite(metalValue) ? metalValue : null;
  const spot = data?.assets.find((a) => a.slug === "gold");
  const basisLabel =
    chosen === "local"
      ? bn
        ? "বাজুস"
        : "BAJUS"
      : chosen === "spot"
        ? copy.internationalSpotEstimate
        : copy.personalRate;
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
    : adjustment;
  const extra = parseAmount(appliedAdjustment || "0");
  const extraTax = parseAmount(tax || "0");
  const buying = costMode === "purchase";
  const selling = costMode === "resale";
  const validExtra = Number.isFinite(extra) && (buying || extra <= 100);
  const validTax = Number.isFinite(extraTax);
  const result =
    value == null || !validExtra
      ? null
      : selling
        ? value * (1 - extra / 100)
        : buying
          ? validTax
            ? value + extra + extraTax
            : null
          : value;
  const resultLabel = buying
    ? bn
      ? "মোট কেনার খরচ"
      : "Total purchase cost"
    : selling
      ? bn
        ? "আনুমানিক বিক্রয়মূল্য"
        : "Estimated resale proceeds"
      : copy.estimatedValue;
  const invalidInput = (() => {
    if (!validExtra || (buying && !validTax)) {
      return selling
        ? bn
          ? "কাটতি ০ থেকে ১০০ শতাংশের মধ্যে দিন।"
          : "Enter a deduction between 0% and 100%."
        : bn
          ? "মজুরি ও অতিরিক্ত কর শূন্য বা তার বেশি হতে হবে।"
          : "Enter zero or a positive amount for workmanship and tax.";
    }
    if (!Number.isFinite(grams) || grams <= 0) {
      return bn ? "শূন্যের বেশি ওজন লিখুন।" : "Enter a weight greater than zero.";
    }
    if (chosen === "custom" && (!Number.isFinite(ratePerGram) || ratePerGram <= 0)) {
      return bn ? "প্রতি গ্রামের দর লিখুন।" : "Enter a rate per gram greater than zero.";
    }
    if (value == null || (result != null && !Number.isFinite(result))) {
      return bn ? "ওজন বা দরের পরিমাণ কমিয়ে দেখুন।" : "Use a smaller weight or amount.";
    }
    return null;
  })();
  const transfer = (target: "snapshot" | "zakat") =>
    offerGoldDraft(
      target,
      value && Number.isFinite(value) ? { amount: value.toFixed(2), grams, note } : null,
    );
  return (
    <section id="gold-valuation" className="gm-calculator gm-panel gm-feature">
      <header>
        <h2>
          <MarketArt name="jewellery-studio" icon />
          {copy.goldValuation}
        </h2>
        <div className="gm-buttons" role="group" aria-label="Jewellery Studio">
          {[
            ["metal", locale === "bn" ? "ধাতুর মূল্য" : "Metal value"],
            ["purchase", locale === "bn" ? "গয়না কিনতে" : "Buy"],
            ["resale", locale === "bn" ? "গয়না বিক্রি করতে" : "Sell"],
          ].map(([mode, label]) => (
            <button
              key={mode}
              aria-pressed={mode === costMode}
              onClick={() => {
                setCostMode(mode);
                setPresetKind(null);
                setAdjustment("");
              }}
            >
              {label}
            </button>
          ))}
        </div>
      </header>
      <div className="gm-valuation-grid">
        <div className="gm-valuation-inputs">
          <p className="gm-note">
            {locale === "bn"
              ? "পাথর বাদ দিয়ে শুধু সোনার ওজন দিন। ১৬ আনা = ১ ভরি।"
              : "Enter the metal weight without stones. 16 ana equals one bhori."}
          </p>
          <div className="gm-input-row">
            <label>
              {copy.weight}
              <input
                type="text"
                inputMode="decimal"
                value={weight}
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
          <div className="gm-buttons">
            {[
              ["1", "gram", copy.period1Gram],
              ["0.5", "bhori", copy.halfBhori],
              ["1", "bhori", copy.period1Bhori],
            ].map(([n, u, label]) => (
              <button
                key={label}
                onClick={() => {
                  setWeight(n);
                  setUnit(u);
                }}
              >
                {label}
              </button>
            ))}
          </div>
          <div className="gm-input-row">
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
                <option disabled={!currentLocal} value="local">
                  {copy.publishedBAJUSRate}
                </option>
                <option disabled={!spotAvailable} value="spot">
                  {copy.internationalSpotEquivalent}
                </option>
                <option value="custom">{copy.enterARatePerGram}</option>
              </select>
            </label>
          </div>
          {chosen === "custom" ? (
            <label>
              {copy.yourRateBDTPerGram}
              <input
                type="text"
                inputMode="decimal"
                value={enteredRate}
                placeholder="0"
                onChange={(e) => setRates({ ...rates, [purity]: normalizeMoneyInput(e.target.value) })}
              />
            </label>
          ) : null}
          {(buying || selling) && (
            <div className={buying ? "gm-input-row gm-purchase-fields" : undefined}>
              <label>
                {buying
                  ? bn
                    ? "মজুরি (৳)"
                    : "Workmanship (৳)"
                  : bn
                    ? "দোকানের কাটতি (%)"
                    : "Dealer deduction (%)"}
                <input
                  inputMode="decimal"
                  value={appliedAdjustment}
                  onChange={(e) => {
                    setPresetKind(null);
                    setAdjustment(normalizeMoneyInput(e.target.value));
                  }}
                />
              </label>
              {buying && (
                <label>
                  {bn ? "আলাদাভাবে ধার্য কর (৳)" : "Separately quoted tax (৳)"}
                  <input
                    inputMode="decimal"
                    value={tax}
                    placeholder="0"
                    onChange={(e) => setTax(normalizeMoneyInput(e.target.value))}
                  />
                </label>
              )}
            </div>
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
          <p className="gm-note">
            {chosen === "local" && official?.vat === "included"
              ? copy.thisNoticeIncludesVAT
              : chosen === "local" && official?.vat === "excluded"
                ? copy.thisNoticeExcludesVAT
                : ""}
            {chosen === "spot"
              ? copy.spotEstimatesExcludeVATMakingChargesAndStones
              : copy.makingChargesAndStonesAreSeparate}
            {copy.period1Bhori11664G}
            {(buying || selling) &&
              (bn
                ? " Snapshot ও যাকাতের খসড়ায় শুধু ধাতুর মূল্য যাবে।"
                : " Snapshot and Zakat drafts use the metal value.")}
          </p>

          <div className="gm-links">
            <Link
              onNavigate={() => transfer("snapshot")}
              href="/wealth/snapshot?asset=gold#snapshot-add"
            >
              {value ? copy.goldAssetDraft : copy.openGoldAssets} <ArrowUpRight size={13} />
            </Link>
            <Link onNavigate={() => transfer("zakat")} href="/wealth/tools/zakat">
              {value ? copy.useThisValueInZakat : copy.zakatCalculator} <ArrowUpRight size={13} />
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
