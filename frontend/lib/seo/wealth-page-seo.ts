import type { Metadata } from "next";

import {
  WEALTH_COMPARISON_CARDS,
  WEALTH_TOOL_CONFIG,
} from "@/features/wealth/catalog/wealth-catalog";
import type { WealthComparisonSlug, WealthToolSlug } from "@/features/wealth/types/wealth-types";
import { shareImages, type ShareImage } from "@/lib/seo/share-image";
import { siteConfig } from "@/lib/seo/site-config";

const WEALTH_TOOL_SEO_TITLES: Partial<Record<WealthToolSlug, string>> = {
  "tax-planner": "Tax Planner Bangladesh",
  fdr: "FDR Calculator Bangladesh",
  dps: "DPS Calculator Bangladesh",
  sanchayapatra: "Sanchayapatra Calculator Bangladesh",
  "compound-growth": "Investment ROI Calculator Bangladesh",
  emi: "Loan EMI Calculator Bangladesh",
  cagr: "CAGR Calculator",
  zakat: "Zakat Calculator",
  retirement: "Retirement Goal Calculator",
};

const WEALTH_COMPARISON_SEO_TITLES: Record<WealthComparisonSlug, string> = {
  "dps-vs-fdr": "DPS vs FDR Comparison",
};

const WEALTH_TOOL_SHARE_IMAGES: Record<WealthToolSlug, ShareImage> = {
  "tax-planner": "tax",
  fdr: "fdr",
  dps: "dps",
  sanchayapatra: "sanchayapatra",
  "compound-growth": "invest",
  emi: "loan",
  cagr: "cagr",
  zakat: "zakat",
  retirement: "retirement",
};

const WEALTH_HUB_PATH = "/wealth";
const WEALTH_SNAPSHOT_PATH = "/wealth/snapshot";

export function buildWealthCanonical(path: string) {
  const normalized = path.startsWith("/") ? path : `/${path}`;
  return `${siteConfig.url}${normalized}`;
}

export function buildWealthToolPath(toolSlug: WealthToolSlug) {
  if (toolSlug === "compound-growth") {
    return "/tools/invest";
  }
  return `/wealth/tools/${toolSlug}`;
}

export function buildWealthComparisonPath(comparisonSlug: WealthComparisonSlug) {
  return `/wealth/compare/${comparisonSlug}`;
}

function buildAbsoluteTitle(title: string) {
  return `${title} | ${siteConfig.shortName}`;
}

export function buildWealthPageMetadata({
  title,
  description,
  path,
  image,
}: {
  title: string;
  description: string;
  path: string;
  image: ShareImage;
}): Metadata {
  const absoluteTitle = buildAbsoluteTitle(title);
  const canonical = buildWealthCanonical(path);

  return {
    title: {
      absolute: absoluteTitle,
    },
    description,
    alternates: {
      canonical,
    },
    openGraph: {
      title: absoluteTitle,
      description,
      type: "website",
      url: canonical,
      siteName: siteConfig.name,
      images: shareImages(image, absoluteTitle),
    },
    twitter: {
      card: "summary_large_image",
      title: absoluteTitle,
      description,
    },
  };
}

export function buildWealthHubMetadata(): Metadata {
  return buildWealthPageMetadata({
    title: "Wealth Workspace — Goals, Income & Future Planning",
    description:
      "Explore money decisions before you make them. FDR, DPS, Sanchayapatra, tax planning, comparisons, and personal wealth tools for Bangladesh.",
    path: WEALTH_HUB_PATH,
    image: "wealth",
  });
}

export function buildWealthSnapshotMetadata(): Metadata {
  return buildWealthPageMetadata({
    title: "My Money — DPS, FDR, Sanchayapatra, Loans and Savings in One Place",
    description:
      "Keep your DPS, FDR, Sanchayapatra, loans, cash and gold together. See what you have today, what you saved, and which dates come next.",
    path: WEALTH_SNAPSHOT_PATH,
    image: "my-money",
  });
}

export function buildWealthToolMetadata(toolSlug: WealthToolSlug): Metadata {
  const config = WEALTH_TOOL_CONFIG[toolSlug];
  const path = buildWealthToolPath(toolSlug);
  const title = WEALTH_TOOL_SEO_TITLES[toolSlug] ?? `${config.title} Calculator`;

  return buildWealthPageMetadata({
    title,
    description: config.prompt,
    path,
    image: WEALTH_TOOL_SHARE_IMAGES[toolSlug],
  });
}

export function buildWealthComparisonMetadata(comparisonSlug: WealthComparisonSlug): Metadata {
  const card = WEALTH_COMPARISON_CARDS.find((entry) => entry.slug === comparisonSlug);
  const path = buildWealthComparisonPath(comparisonSlug);
  const title = WEALTH_COMPARISON_SEO_TITLES[comparisonSlug] ?? card?.title ?? "Wealth Comparison";

  return buildWealthPageMetadata({
    title,
    description: card?.description ?? "Compare two money paths side by side in Wealth Workspace.",
    path,
    image: comparisonSlug,
  });
}

type BreadcrumbItem = {
  name: string;
  path: string;
};

export function buildWealthBreadcrumbJsonLd(items: BreadcrumbItem[]) {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((item, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: item.name,
      item: buildWealthCanonical(item.path),
    })),
  };
}

export function buildWealthHubBreadcrumbJsonLd() {
  return buildWealthBreadcrumbJsonLd([
    { name: "Home", path: "/" },
    { name: "Wealth Workspace", path: WEALTH_HUB_PATH },
  ]);
}

export function buildWealthToolBreadcrumbJsonLd(toolSlug: WealthToolSlug) {
  const config = WEALTH_TOOL_CONFIG[toolSlug];

  return buildWealthBreadcrumbJsonLd([
    { name: "Home", path: "/" },
    { name: "Wealth Workspace", path: WEALTH_HUB_PATH },
    { name: config.title, path: buildWealthToolPath(toolSlug) },
  ]);
}

export function buildWealthComparisonBreadcrumbJsonLd(comparisonSlug: WealthComparisonSlug) {
  const card = WEALTH_COMPARISON_CARDS.find((entry) => entry.slug === comparisonSlug);

  return buildWealthBreadcrumbJsonLd([
    { name: "Home", path: "/" },
    { name: "Wealth Workspace", path: WEALTH_HUB_PATH },
    {
      name: card?.title ?? "Comparison",
      path: buildWealthComparisonPath(comparisonSlug),
    },
  ]);
}

export function buildWealthSnapshotBreadcrumbJsonLd() {
  return buildWealthBreadcrumbJsonLd([
    { name: "Home", path: "/" },
    { name: "Wealth Workspace", path: WEALTH_HUB_PATH },
    { name: "My Money", path: WEALTH_SNAPSHOT_PATH },
  ]);
}

export function listWealthSitemapPaths() {
  const toolPaths = (Object.keys(WEALTH_TOOL_CONFIG) as WealthToolSlug[]).map(buildWealthToolPath);
  const comparisonPaths = WEALTH_COMPARISON_CARDS.map((card) => buildWealthComparisonPath(card.slug));

  return [WEALTH_HUB_PATH, WEALTH_SNAPSHOT_PATH, ...toolPaths, ...comparisonPaths];
}
