import { useEffect, useState, type CSSProperties } from "react";
import { createPortal } from "react-dom";
import { calculateTax } from "./api";
import type { TaxBreakdown, TaxRequest, TaxResult } from "./contracts";
import { taka, translator } from "./fields";
import { usableBase } from "./planner-template";
import type { AppLocale } from "@/lib/locale/app-locale";

// Request a hypothetical comparison against the current revision. It never enters PlannerSession.
export function TaxGuideExample({ locale, base, request, date, playingAt, onPending, onRevealed }: {
  locale: AppLocale; base?: TaxBreakdown; request?: TaxRequest | null; date?: string; playingAt: number | null; onPending: (pending: boolean) => void; onRevealed: () => void;
}) {
  const t = translator(locale);
  const [comparison, setComparison] = useState<{ request: TaxRequest; result: TaxResult }>();
  const [pending, setPending] = useState(false);
  const limit = base?.rebate.additional_eligible_investment_for_lowest_usable_liability;
  const amount = Math.min(50000, Number(limit));
  const possible = usableBase(base) && Number(base?.rebate.potential_additional_tax_saving) > 0;
  useEffect(() => {
    setPending(false);
    if (!possible || !request || !date || !(amount > 0)) return;
    const abort = new AbortController();
    setPending(true);
    const timeout = window.setTimeout(() => { abort.abort(); setPending(false); }, 10000);
    calculateTax({ ...request, scenario: { mode: "confirmed_eligible_total", amount: String(amount), confirmed_for_year: true, contributed_on: date } }, abort.signal)
      .then(result => {
        if (!abort.signal.aborted && result.revision_id === request.expected_ruleset_revision) setComparison({ request, result });
      }).catch(() => undefined).finally(() => {
        window.clearTimeout(timeout);
        if (!abort.signal.aborted) setPending(false);
      });
    return () => { window.clearTimeout(timeout); abort.abort(); };
  }, [request, possible, date, amount]);
  useEffect(() => { onPending(pending); }, [pending, onPending]);
  const slot = document.querySelector("[data-tax-tour-example]");

  const result = possible && request && comparison?.request === request ? comparison.result : null;
  const scenario = result?.scenario;
  const ready = scenario && usableBase(scenario.breakdown) && scenario.annual_saving != null && scenario.breakdown.annual_liability != null;
  const fullyShown = !!ready && playingAt !== null;
  useEffect(() => { if (fullyShown) onRevealed(); }, [fullyShown, onRevealed]);
  if (!slot || playingAt === null) return null;
  const labels = [t("Extra investment", "অতিরিক্ত বিনিয়োগ"), t("Additional saving", "অতিরিক্ত সাশ্রয়"), t("Revised annual tax", "নতুন বার্ষিক Tax")];
  const values = ready ? [scenario.eligible_increment, scenario.annual_saving!, scenario.breakdown.annual_liability!] : [];
  const rail = document.querySelector("[data-tax-tour-rail]");
  const slider = rail?.querySelector("input");
  const percent = Math.min(100, 100 * amount / Number(slider?.max || amount));
  return <>{createPortal(<section className="tax-guide-comparison">
    <header><strong>{t("Example", "পরীক্ষামূলক হিসাব")}</strong>{ready && <span>{t("Current annual tax", "বর্তমান বার্ষিক Tax")} · {taka(result!.base.annual_liability!, locale)}</span>}</header>
    {ready ? <dl>{values.map((value, i) => <div key={labels[i]}>
      <dt>{labels[i]}</dt><dd>{taka(value, locale)}</dd></div>)}</dl> :
      <p role="status">{pending ? t("Calculating example…", "উদাহরণের হিসাব চলছে…") : usableBase(base) && base?.rebate.potential_additional_tax_saving != null && !possible
        ? t("Extra eligible investment gives no further tax saving with these figures.", "এই হিসাবে অতিরিক্ত রেয়াতযোগ্য বিনিয়োগে আর Tax সাশ্রয় হবে না।")
        : t("The example needs a current estimate and an available comparison.", "উদাহরণ দেখতে বর্তমান হিসাব ও তুলনার ফল প্রয়োজন।")}</p>}
  </section>, slot)}
    {ready && rail && <>{createPortal(<span aria-hidden="true" className="tax-guide-thumb"
      style={{ "--demo-end": percent + "%", left: (percent * Math.min(1, playingAt / 1000)) + "%" } as CSSProperties} />, rail)}</>}
  </>;
}
