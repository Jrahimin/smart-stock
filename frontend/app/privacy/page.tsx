import type { Metadata } from "next";
import { cookies } from "next/headers";

import { TerminalAppShell } from "@/components/layout/terminal-app-shell";
import { DashboardLocaleSwitcher } from "@/features/market-dashboard/components/dashboard-locale-switcher";
import { PRIVACY_CONTENT, PRIVACY_EMAIL } from "@/features/privacy/privacy-content";
import styles from "@/features/privacy/privacy.module.css";
import { LOCALE_COOKIE_NAME, parseAppLocale } from "@/lib/locale/app-locale";
import { buildSitePageMetadata } from "@/lib/seo/site-page-seo";

export const metadata: Metadata = buildSitePageMetadata({
  title: "Privacy Policy",
  description: "What StockWealth BD collects, why, and the choices you have.",
  path: "/privacy",
  image: "home",
});

export default async function PrivacyPage() {
  const locale = parseAppLocale((await cookies()).get(LOCALE_COOKIE_NAME)?.value);
  const copy = PRIVACY_CONTENT[locale];

  return (
    <TerminalAppShell dashboardLocale={locale}>
      <article className={styles.page}>
        <header>
          <h1>{copy.title}</h1>
          <DashboardLocaleSwitcher locale={locale} />
        </header>
        <small>{copy.updated}</small>
        <p>{copy.intro}</p>
        {copy.sections.map((section) => (
          <section key={section.heading}>
            <h2>{section.heading}</h2>
            <ul>{section.points.map((point) => <li key={point}>{point}</li>)}</ul>
          </section>
        ))}
        <p>{copy.contact} <a href={`mailto:${PRIVACY_EMAIL}`}>{PRIVACY_EMAIL}</a></p>
      </article>
    </TerminalAppShell>
  );
}
