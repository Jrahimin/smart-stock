import type { Metadata } from "next";
import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";

import { JsonLdScript } from "@/components/seo/json-ld-script";
import { TerminalAppShell } from "@/components/layout/terminal-app-shell";
import { WEALTH_TOOL_CONFIG } from "@/features/wealth/catalog/wealth-catalog";
import { DpsSimulatorWorkspace } from "@/features/wealth/components/dps-simulator-workspace";
import { FdrToolWorkspace } from "@/features/wealth/components/fdr-tool-workspace";
import { GrowthToolWorkspace } from "@/features/wealth/components/growth-tool-workspace";
import { LoanToolWorkspace } from "@/features/wealth/components/loan-tool-workspace";
import { RetirementToolWorkspace } from "@/features/wealth/components/retirement-tool-workspace";
import { SanchayapatraToolWorkspace } from "@/features/wealth/components/sanchayapatra-tool-workspace";
import { TaxPlannerV2Workspace } from "@/features/wealth/tax-v2/planner-workspace";
import { ZakatToolWorkspace } from "@/features/wealth/components/zakat-tool-workspace";
import type { CertificateRates } from "@/features/wealth/types/sanchayapatra-types";
import type { WealthToolSlug } from "@/features/wealth/types/wealth-types";
import { SANCHAYAPATRA_RATES_PATH } from "@/lib/api/sanchayapatra-api";
import { fetchServerMarketApiNoStore } from "@/lib/api/server-market-api";
import { LOCALE_COOKIE_NAME, parseAppLocale } from "@/lib/locale/app-locale";
import {
  buildWealthToolBreadcrumbJsonLd,
  buildWealthToolMetadata,
} from "@/lib/seo/wealth-page-seo";

type WealthToolPageProps = {
  params: Promise<{ toolSlug: string }>;
};

/** Sent with the page so the first answer needs no wait. If it is slow or fails, the browser asks again. */
async function loadCertificateRates() {
  const result = await fetchServerMarketApiNoStore<CertificateRates>(SANCHAYAPATRA_RATES_PATH, { signal: AbortSignal.timeout(2_500) });
  return result.status === "ok" ? result.data : null;
}

function isWealthToolSlug(toolSlug: string): toolSlug is WealthToolSlug {
  return toolSlug in WEALTH_TOOL_CONFIG;
}

export async function generateMetadata({ params }: WealthToolPageProps): Promise<Metadata> {
  const { toolSlug } = await params;
  if (!isWealthToolSlug(toolSlug)) {
    return {
      title: "Wealth Calculator",
      description: "Explore money scenarios in Wealth Workspace.",
    };
  }

  return buildWealthToolMetadata(toolSlug);
}

export default async function WealthToolPage({ params }: WealthToolPageProps) {
  const { toolSlug } = await params;
  if (!isWealthToolSlug(toolSlug)) {
    notFound();
  }
  if (toolSlug === "compound-growth") {
    redirect("/tools/invest");
  }
  const locale = parseAppLocale((await cookies()).get(LOCALE_COOKIE_NAME)?.value);

  const workspace =
    toolSlug === "dps" ? (
      <DpsSimulatorWorkspace locale={locale} />
    ) : toolSlug === "tax-planner" ? (
      <TaxPlannerV2Workspace locale={locale} />
    ) : toolSlug === "fdr" ? (
      <FdrToolWorkspace locale={locale} />
    ) : toolSlug === "sanchayapatra" ? (
      <SanchayapatraToolWorkspace initialRates={await loadCertificateRates()} locale={locale} />
    ) : toolSlug === "zakat" ? (
      <ZakatToolWorkspace locale={locale} />
    ) : toolSlug === "emi" ? (
      <LoanToolWorkspace locale={locale} />
    ) : toolSlug === "retirement" ? (
      <RetirementToolWorkspace locale={locale} />
    ) : (
      <GrowthToolWorkspace locale={locale} />
    );

  return (
    <TerminalAppShell dashboardLocale={locale}>
      <JsonLdScript data={buildWealthToolBreadcrumbJsonLd(toolSlug)} />
      {workspace}
    </TerminalAppShell>
  );
}
