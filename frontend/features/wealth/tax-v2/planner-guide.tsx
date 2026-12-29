import type { AppLocale } from "@/lib/locale/app-locale";
import { openTaxPlannerGuide } from "@/features/guide/components/tax-planner-guide-launcher";
import type { RulePack, YearSummary } from "./contracts";
import { bdt, Button, dateLabel, Rows, translator } from "./fields";
import { RuleSources, sourceHref } from "./rule-sources";
import css from "./tax.module.css";

export function PlannerGuide({ rules, identity, locale, onStartTour }: { rules: RulePack; identity: YearSummary; locale: AppLocale; onStartTour?: () => void }) {
  const t = translator(locale), m = (v: string) => bdt(v, locale);
  return <section className={css.panel + " " + css.stack} aria-labelledby="tax-v2-help-title">
    <div className={css.row}><h2 id="tax-v2-help-title">{t("Tax planner guide", "Tax Planner guide")}</h2>
      <Button onClick={() => { onStartTour?.(); requestAnimationFrame(openTaxPlannerGuide); }}>{t("Start walkthrough", "গাইড শুরু করুন")}</Button></div>
    <div className={css.explainHero}><span aria-hidden="true">✧</span><div><h3>{t("A little clarity goes a long way", "সহজ করে জানুন, নিশ্চিন্তে পরিকল্পনা করুন")}</h3><p>{t("Explore a topic, check the official source, then return to your plan. Your numbers stay right where you left them.", "বিষয় বেছে জানুন, সরকারি উৎস মিলিয়ে নিন, তারপর হিসাবে ফিরুন। আপনার দেওয়া অঙ্ক আগের জায়গাতেই থাকবে।")}</p></div></div>
    <div className={css.explainMetrics}><div><small>{t("General threshold", "সাধারণ Tax-free সীমা")}</small><strong>{m(rules.thresholds.general)}</strong></div><div><small>{t("Investment rebate rate", "বিনিয়োগে রেয়াতের হার")}</small><strong>{rules.rebate.investment_rate}%</strong></div><div><small>{t("Ordinary minimum tax", "সাধারণ ন্যূনতম Tax")}</small><strong>{m(rules.minimum_tax.ordinary)}</strong></div></div>
    <p className={css.muted}>{t("Rules reviewed on ", "নিয়ম যাচাইয়ের তারিখ ")}{dateLabel(rules.reviewed_on, locale)}</p>
    <details className={css.detail}>
      <summary>{t("Rules for this year", "এই Tax বছরের নিয়ম")}</summary>
      <Rows items={[
        [t("General tax-free threshold", "সাধারণ Tax-free সীমা"), m(rules.thresholds.general)],
        [t("Salary exemption cap", "বেতনের Tax-free অংশের সর্বোচ্চ সীমা"), m(rules.employment_exemption_cap)],
        [t("Rebate limits", "রেয়াতের সীমা"), rules.rebate.income_rate + "% · " + rules.rebate.investment_rate + "% · " + m(rules.rebate.statutory_cap)],
        [t("Ordinary minimum / eligible new taxpayer minimum", "সাধারণ ন্যূনতম Tax / যোগ্য নতুন Taxpayer-এর ন্যূনতম Tax"), m(rules.minimum_tax.ordinary) + " / " + m(rules.minimum_tax.eligible_new_taxpayer)],
        [t("Domestic dividend special rate", "দেশীয় লভ্যাংশে বিশেষ হার"), rules.dividend_rate + "%"],
      ]} />
      <p>{t("The personal threshold sets the ordinary zero-rate band. It is not subtracted from the rebate income base. The rebate applies the lowest relevant income, investment and statutory limits. The minimum can still limit the tax reduction.", "ব্যক্তিগত সীমা সাধারণ Tax-এর শূন্য হারের অংশ নির্ধারণ করে। রেয়াতের আয়ের ভিত্তি থেকে এই সীমা বাদ যায় না। আয়, বিনিয়োগ ও আইনি সীমার মধ্যে প্রযোজ্য সর্বনিম্নটি রেয়াত নির্ধারণ করে। ন্যূনতম Tax-এর কারণে Tax হ্রাস সীমিত হতে পারে।")}</p>
      <p>{t("Confirm eligibility for the new taxpayer minimum using this year's official rules. First-return timing is a separate question. A new TIN or first use of this planner does not establish eligibility.", "এই Tax বছরের সরকারি নিয়ম দেখে নতুন Taxpayer-এর ন্যূনতম Tax-এর যোগ্যতা নিশ্চিত করুন। প্রথম রিটার্নের সময় আলাদা বিষয়। নতুন টিআইএন বা প্রথমবার এই হিসাব ব্যবহার যোগ্যতার প্রমাণ নয়।")}</p>
    </details>
    <details className={css.detail}>
      <summary>{t("Eligible payments and shared caps", "যোগ্য পরিশোধ ও সম্মিলিত সীমা")}</summary>
      <p>{t("For annual planning, type an eligible yearly amount in each investment tile. Shared DPS and government-security limits apply automatically. For insurance, provident funds and approved donations, enter the eligible portion after their conditions; the planner does not verify documents from an amount alone. One eligible total is an alternative, and the two methods are never added together. Optional individual contribution details are available when you need to verify a filing claim.", "বার্ষিক পরিকল্পনায় প্রতিটি বিনিয়োগের টাইলে যোগ্য বার্ষিক অঙ্ক দিন। ডিপিএস ও সরকারি সিকিউরিটিজের সম্মিলিত সীমা স্বয়ংক্রিয়ভাবে প্রযোজ্য। বীমা, ভবিষ্য তহবিল ও অনুমোদিত অনুদানে শর্তের পর যোগ্য অংশ দিন; শুধু অঙ্ক থেকে নথি যাচাই হয় না। বিকল্প হিসেবে একটি যোগ্য মোট দিতে পারেন; দুই পদ্ধতি একসঙ্গে যোগ হয় না। রিটার্ন দাবি যাচাইয়ে পৃথক জমার বিবরণ ঐচ্ছিকভাবে দেওয়া যায়।")}</p>
      <Rows items={[[t("DPS shared cap", "ডিপিএসের সম্মিলিত সীমা"), m(rules.dps_cap)], [t("Government securities shared cap", "সরকারি সিকিউরিটিজের সম্মিলিত সীমা"), m(rules.government_securities_cap)], [t("Life premium limit as a share of actual sum assured", "প্রকৃত বীমাকৃত অঙ্কের অনুপাতে জীবন বীমা প্রিমিয়ামের সীমা"), rules.life_insurance_sum_assured_rate + "%"]]} />
      <p>{t("New eligible listed investments may qualify; existing holdings and ordinary deposit principal do not. Review the category, date and allowed amount before using a confirmed total. Enter qualified CZM bank transfers as a deduction separately.", "নতুন যোগ্য তালিকাভুক্ত বিনিয়োগ গণ্য হতে পারে; আগের বিনিয়োগ ও সাধারণ আমানতের মূলধন গণ্য নয়। নিশ্চিত মোট দেওয়ার আগে শ্রেণি, তারিখ ও যোগ্য অঙ্ক দেখুন। যোগ্য সিজেডএম ব্যাংক ট্রান্সফার আলাদা বিয়োজন হিসেবে দিন।")}</p>
    </details>
    <details className={css.detail}>
      <summary>{t("Annual liability and filing balance", "বার্ষিক Tax ও দাখিলের বাকি Tax")}</summary>
      <p>{t("Enter gross interest or dividends before withholding. Add tax already cut or paid to see what is left to pay; filing on time is assumed until you pick a date. For a home you rent out, enter the full rent and 25% is taken off for repairs and upkeep. First-return timing and new taxpayer minimum eligibility are separate questions. Special regimes, uncertain credits, or filing exceptions may require review.", "Tax কাটার আগের মোট সুদ বা লভ্যাংশ দিন। আগে কাটা বা দেওয়া Tax যোগ করলে কত বাকি দেখা যাবে; তারিখ না দিলে সময়মতো রিটার্ন ধরা হয়। বাসা ভাড়া দিলে মোট ভাড়া দিন, মেরামত ও রক্ষণাবেক্ষণের জন্য ২৫% বাদ যাবে। প্রথম রিটার্নের সময় এবং নতুন Taxpayer-এর ন্যূনতম Tax-এর যোগ্যতা আলাদা। বিশেষ নিয়ম, অনিশ্চিত Tax সমন্বয় বা দাখিল ব্যতিক্রম যাচাই করতে হতে পারে।")}</p>
      <p>{t("Enter eligible financial expenses separately under the income source. Keep withholding out of expenses. Verify deductions against sections 64–65; uncertain eligibility or a financial loss needs review.", "যোগ্য আর্থিক ব্যয় সংশ্লিষ্ট আয়ের সঙ্গে আলাদাভাবে দিন। ব্যয়ে উৎসে কাটা Tax রাখবেন না। ধারা ৬৪–৬৫ অনুযায়ী বিয়োজন যাচাই করুন; যোগ্যতা অনিশ্চিত হলে বা আর্থিক ক্ষতি থাকলে পর্যালোচনা প্রয়োজন।")}</p>
      <div className={css.stack}><RuleSources rules={rules} ruleId="income.ordinary" t={t} provision="sections 64 and 65" /></div>
      <p>{t("Quick and Detailed share the same conditional estimate: unanswered questions take the usual case, with no special situation and the regular taxpayer minimum. Your answers remain unconfirmed until you verify them. Special cases you choose still require review. The filing balance counts only the tax payments you enter and is an estimate, not a return.", "দ্রুত ও বিস্তারিত অংশে একই শর্তসাপেক্ষ হিসাব থাকে: উত্তর না দেওয়া প্রশ্নে সাধারণ অবস্থা ধরা হয়, অর্থাৎ বিশেষ কোনো পরিস্থিতি নেই এবং সাধারণ ন্যূনতম Tax। যাচাই না করা পর্যন্ত আপনার উত্তর অনিশ্চিতই থাকে। আপনি বিশেষ পরিস্থিতি বেছে নিলে পর্যালোচনা লাগবে। দাখিলের বাকি Tax-এ শুধু আপনার দেওয়া Tax পরিশোধ ধরা হয়; এটি অনুমান, রিটার্ন নয়।")}</p>
      {rules.filing_windows.length > 0 && <Rows items={rules.filing_windows.map((win) => [
        dateLabel(win.start, locale) + " – " + dateLabel(win.end, locale),
        win.policy === "neutral" ? t("No adjustment", "সমন্বয় নেই") : win.rate + "% · " + (win.policy === "incentive" ? t("incentive, maximum ", "প্রণোদনা, সর্বোচ্চ ") : t("addition, minimum ", "অতিরিক্ত Tax, সর্বনিম্ন ")) + m(win.limit),
      ])} />}
    </details>
    <details className={css.detail}>
      <summary>{t("Year dates and investment comparisons", "Tax বছরের তারিখ ও বিনিয়োগের তুলনা")}</summary>
      <p>{dateLabel(identity.income_period_start, locale)} – {dateLabel(identity.income_period_end, locale)}</p>
      <p>{t("Enter your full-year income and compare additional eligible investments using the active rules. The administrator handles rule updates.", "আপনার বার্ষিক আয় দিন এবং সক্রিয় নিয়মে অতিরিক্ত যোগ্য বিনিয়োগের প্রভাব দেখুন। নিয়ম হালনাগাদ করেন প্রশাসক।")}</p>
    </details>
    <details className={css.detail}>
      <summary>{t("Records and official sources", "নথি ও সরকারি উৎস")}</summary>
      <p>{t("Consult salary statements, interest and dividend certificates, investment and premium records, and tax payment records. No upload is needed. Check the official rules for unsupported income or filing cases.", "বেতনের বিবরণী, সুদ ও লভ্যাংশের সনদ, বিনিয়োগ ও প্রিমিয়ামের নথি এবং Tax পরিশোধের নথি দেখুন। আপলোডের প্রয়োজন নেই। সমর্থিত নয় এমন আয় বা রিটার্নের জন্য সরকারি নিয়ম দেখুন।")}</p>
      <ul className={css.sourceCards}>{rules.sources.map((source) => <li key={source.id}><span className={css.sourceMark} aria-hidden="true">PDF ↗</span><a href={sourceHref(source)} target="_blank" rel="noreferrer">{source.public_edition ?? t("Official PDF", "সরকারি পিডিএফ")}</a>
        {" · "}{t("Evidence edition", "যাচাইকৃত সংস্করণ")}: {source.edition}</li>)}</ul>
    </details>
    <a href="https://etaxnbr.gov.bd/" target="_blank" rel="noreferrer">{t("Open NBR e-Return", "এনবিআর ই-রিটার্ন খুলুন")}</a>
  </section>;
}

