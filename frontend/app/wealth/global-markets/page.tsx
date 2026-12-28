import type { Metadata } from "next";
import { cookies } from "next/headers";
import { TerminalAppShell } from "@/components/layout/terminal-app-shell";
import { JsonLdScript } from "@/components/seo/json-ld-script";
import { MARKETS_PATH, type Overview } from "@/features/global-markets/market-data";
import { GlobalMarketsWorkspace } from "@/features/global-markets/workspace";
import { fetchServerMarketApiNoStore } from "@/lib/api/server-market-api";
import { LOCALE_COOKIE_NAME, parseAppLocale } from "@/lib/locale/app-locale";
import { shareImages } from "@/lib/seo/share-image";
import { siteConfig } from "@/lib/seo/site-config";

const canonical = siteConfig.url + MARKETS_PATH;
async function pageLocale() {
  return parseAppLocale((await cookies()).get(LOCALE_COOKIE_NAME)?.value);
}
export async function generateMetadata(): Promise<Metadata> {
  const bn = (await pageLocale()) === "bn";
  const title = bn
    ? "বাংলাদেশের সোনার দর ও বিশ্ববাজার"
    : "Bangladesh gold prices and global markets";
  const description = bn
    ? "বাজুসের দর, ভরি ও গ্রামে সোনার মূল্য, আন্তর্জাতিক স্পট সোনা, রুপা ও ডলারের দরের ইতিহাস।"
    : "Explore Bangladesh gold notices, compare bhori and gram valuations with international spot gold, and track silver and USD/BDT history.";
  return {
    title,
    description,
    alternates: { canonical },
    openGraph: { title, description, url: canonical, type: "website", siteName: siteConfig.name, images: shareImages("gold", title) },
  };
}
export default async function GlobalMarketsPage({
  searchParams,
}: {
  searchParams: Promise<{ market?: string }>;
}) {
  const [locale, params, overview] = await Promise.all([
    pageLocale(),
    searchParams,
    fetchServerMarketApiNoStore<Overview>("/global-markets/overview", {
      signal: AbortSignal.timeout(3500),
    }),
  ]);
  const names =
    locale === "bn" ? ["সম্পদ পরিকল্পনা", "বিশ্ববাজার"] : ["Wealth Workspace", "Global Markets"];
  return (
    <TerminalAppShell dashboardLocale={locale}>
      <JsonLdScript
        data={{
          "@context": "https://schema.org",
          "@type": "BreadcrumbList",
          itemListElement: names.map((name, i) => ({
            "@type": "ListItem",
            position: i + 1,
            name,
            item: i === 0 ? siteConfig.url + "/wealth" : canonical,
          })),
        }}
      />
      <GlobalMarketsWorkspace
        locale={locale}
        initial={overview.status === "ok" ? overview.data : null}
        initialMarket={params.market}
      />
    </TerminalAppShell>
  );
}
