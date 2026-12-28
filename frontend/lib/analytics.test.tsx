/** @vitest-environment jsdom */
import { cleanup, fireEvent, render } from "@testing-library/react";
import { existsSync } from "node:fs";
import path from "node:path";
import React from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { VisitTracking } from "@/components/analytics/visit-tracking";
import { WEALTH_COMPARISON_CARDS, WEALTH_TOOL_CONFIG } from "@/features/wealth/catalog/wealth-catalog";
import type { WealthToolSlug } from "@/features/wealth/types/wealth-types";
import { reportsToMeta } from "@/lib/analytics";
import { frontendConfig } from "@/lib/frontend-config";
import { buildHomeMetadata, buildStocksMetadata } from "@/lib/seo/site-page-seo";
import { buildWealthComparisonMetadata, buildWealthHubMetadata, buildWealthSnapshotMetadata, buildWealthToolMetadata } from "@/lib/seo/wealth-page-seo";

const at = vi.hoisted(() => ({ path: "/" }));
vi.mock("next/navigation", () => ({ usePathname: () => at.path }));

type Page = { dataLayer?: Array<ArrayLike<unknown>>; fbq?: { queue: unknown[][] } };
const page = window as unknown as Page;
const google = () => (page.dataLayer ?? []).map((entry) => Array.from(entry));
const meta = () => (page.fbq?.queue ?? []).filter(([kind]) => String(kind).startsWith("track"));

function show(path: string) {
  at.path = path;
  return <><header><input aria-label="search" /></header><main><input aria-label="amount" /><button aria-pressed="true" className="dashboard-locale-switcher-button">EN</button><button aria-pressed="false">Yearly</button><button>Help</button><div className="gm-zone-personal"><input aria-label="gold" /></div></main><VisitTracking /></>;
}

beforeEach(() => { frontendConfig.gaMeasurementId = "G-TEST"; frontendConfig.metaPixelId = "123"; });
afterEach(() => {
  cleanup();
  document.head.innerHTML = "";
  delete page.dataLayer;
  delete page.fbq;
});

it("counts a calculator once per page visit and never sends what was typed", () => {
  const view = render(show("/wealth/tools/dps"));
  fireEvent.input(view.getByLabelText("search"), { target: { value: "BRAC" } });
  fireEvent.click(view.getByLabelText("amount"));
  fireEvent.click(view.getByText("Help"));
  fireEvent.click(view.getByText("EN"));
  expect(google()).toEqual([]);
  fireEvent.input(view.getByLabelText("amount"), { target: { value: "98765" } });
  fireEvent.input(view.getByLabelText("amount"), { target: { value: "987654" } });
  fireEvent.click(view.getByText("Yearly"));
  expect(google()).toEqual([["event", "calculator_used", { calculator: "dps" }]]);
  expect(meta()).toEqual([["track", "PageView"], ["trackCustom", "CalculatorUsed", { calculator: "dps" }]]);
  expect(JSON.stringify([google(), page.fbq?.queue])).not.toContain("98765");
  view.rerender(show("/wealth/tools/fdr"));
  fireEvent.click(view.getByText("Yearly"));
  expect(google()[1]).toEqual(["event", "calculator_used", { calculator: "fdr" }]);
});

it("counts only the gold calculators on Global Markets, not its chart", () => {
  const view = render(show("/wealth/global-markets"));
  fireEvent.click(view.getByText("Yearly"));
  expect(google()).toEqual([]);
  fireEvent.input(view.getByLabelText("gold"), { target: { value: "2" } });
  expect(google()).toHaveLength(1);
});

it("keeps private pages away from Meta", () => {
  for (const path of ["/login", "/register", "/verify-email", "/profile", "/portfolio", "/watchlist", "/wealth/snapshot", "/admin", "/admin/users/1"]) expect(reportsToMeta(path)).toBe(false);
  for (const path of ["/", "/stocks", "/stocks/DSE/GP", "/wealth", "/wealth/tools/tax-planner", "/wealth/compare/dps-vs-fdr", "/tools/invest"]) expect(reportsToMeta(path)).toBe(true);
  render(show("/portfolio"));
  expect(page.fbq).toBeUndefined();
  expect(document.querySelector("script")).toBeNull();
});

it("does nothing until the ids are set", () => {
  frontendConfig.gaMeasurementId = "";
  frontendConfig.metaPixelId = "";
  const view = render(show("/wealth/tools/dps"));
  fireEvent.input(view.getByLabelText("amount"), { target: { value: "1" } });
  expect([page.dataLayer, page.fbq]).toEqual([undefined, undefined]);
});

it("gives every main page a share picture that exists", () => {
  const pages = [
    buildHomeMetadata(), buildStocksMetadata(), buildWealthHubMetadata(), buildWealthSnapshotMetadata(),
    ...(Object.keys(WEALTH_TOOL_CONFIG) as WealthToolSlug[]).map(buildWealthToolMetadata),
    ...WEALTH_COMPARISON_CARDS.map((card) => buildWealthComparisonMetadata(card.slug)),
  ];
  for (const { openGraph } of pages) {
    const [image] = openGraph?.images as Array<{ url: string }>;
    expect(existsSync(path.join(process.cwd(), "public", image.url)), image.url).toBe(true);
  }
});
