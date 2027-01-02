import { frontendConfig } from "@/lib/frontend-config";

type Fbq = ((...args: unknown[]) => void) & { callMethod?: (...args: unknown[]) => void; queue: unknown[]; loaded: boolean; version: string; push: unknown };
type TrackedWindow = Window & { dataLayer?: unknown[]; fbq?: Fbq; _fbq?: Fbq };

/** Public pages only. Accounts, My Money, portfolio, watchlist and admin never report to Meta. */
const META_PAGES = /^\/(?:$|stocks(?:\/|$)|market-pulse$|scanner$|signals$|tools\/invest$|wealth$|wealth\/(?:global-markets|tools\/[\w-]+|compare\/[\w-]+)$)/;

export function reportsToMeta(pathname: string) {
  return Boolean(frontendConfig.metaPixelId) && META_PAGES.test(pathname);
}

/** Which calculator a page holds, and the part of the page that counts as using it. */
export function calculatorOnPage(pathname: string): { name: string; area: string } | null {
  // The capture listener sees the old selection, so only an inactive stop changes the delay.
  if (pathname === "/wealth") return { name: "wealth_delay", area: 'main [data-guide="wealth-delay"] :is(input[type="range"], span[data-current="false"])' };
  if (pathname === "/tools/invest") return { name: "invest", area: "main" };
  if (pathname === "/wealth/global-markets") return { name: "gold", area: "main .gm-zone-personal" };
  const name = /^\/wealth\/(?:tools|compare)\/([\w-]+)$/.exec(pathname)?.[1];
  return name ? { name, area: "main" } : null;
}

function startPixel(id: string) {
  const page = window as TrackedWindow;
  if (page.fbq) return page.fbq;
  const fbq = function (...args: unknown[]) {
    if (fbq.callMethod) fbq.callMethod(...args);
    else fbq.queue.push(args);
  } as Fbq & { allowDuplicatePageViews?: boolean; disablePushState?: boolean };
  fbq.push = fbq;
  fbq.loaded = true;
  fbq.version = "2.0";
  fbq.queue = [];
  // Page changes are reported below, so the private pages stay out.
  fbq.disablePushState = true;
  // Without this Meta counts only the first page of a visit.
  fbq.allowDuplicatePageViews = true;
  page.fbq = fbq;
  page._fbq = fbq;
  // Stops Meta from reading button text and form fields by itself.
  fbq("set", "autoConfig", false, id);
  fbq("init", id);
  const script = document.createElement("script");
  script.async = true;
  script.src = "https://connect.facebook.net/en_US/fbevents.js";
  document.head.appendChild(script);
  return fbq;
}

export function reportPageToMeta(pathname: string) {
  if (reportsToMeta(pathname)) startPixel(frontendConfig.metaPixelId)("track", "PageView");
}

export const reportCalculatorUse = (name: string, pathname: string) => report("calculator_used", "CalculatorUsed", name, pathname);

/** The visitor pressed a share button. Whether the message was sent is not known. */
export const reportResultShare = (name: string, pathname: string) => report("result_shared", "ResultShared", name, pathname);

/** Sends the calculator's name and nothing else. Never add what the visitor typed or the result. */
function report(googleEvent: string, metaEvent: string, name: string, pathname: string) {
  if (frontendConfig.gaMeasurementId) {
    const page = window as TrackedWindow;
    page.dataLayer ??= [];
    // Google reads the arguments object itself, not an array.
    const gtag = function () { page.dataLayer!.push(arguments); } as (...args: unknown[]) => void;
    gtag("event", googleEvent, { calculator: name });
  }
  if (reportsToMeta(pathname)) startPixel(frontendConfig.metaPixelId)("trackCustom", metaEvent, { calculator: name });
}
