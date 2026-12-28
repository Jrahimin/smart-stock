"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";

import { calculatorOnPage, reportCalculatorUse, reportPageToMeta } from "@/lib/analytics";

/** A box, slider, choice button or slider stop. The language buttons also sit inside the page but are not calculator use. */
const CONTROLS = "input, select, textarea, button[aria-pressed]:not(.dashboard-locale-switcher-button), span[data-current]";

/** Reports page views to Meta, and the first time a visitor changes something in a calculator, once per page visit. */
export function VisitTracking() {
  const pathname = usePathname();

  useEffect(() => reportPageToMeta(pathname), [pathname]);

  useEffect(() => {
    const calculator = calculatorOnPage(pathname);
    if (!calculator) return;
    const stop = () => {
      document.removeEventListener("input", onUse, true);
      document.removeEventListener("click", onUse, true);
    };
    const onUse = (event: Event) => {
      const control = event.target instanceof Element ? event.target.closest(CONTROLS) : null;
      if (!control?.closest(calculator.area)) return;
      // Clicking into a box is not use yet; typing or dragging arrives as "input".
      if (event.type === "click" && !control.matches("button, span")) return;
      stop();
      reportCalculatorUse(calculator.name, pathname);
    };
    document.addEventListener("input", onUse, true);
    document.addEventListener("click", onUse, true);
    return stop;
  }, [pathname]);

  return null;
}
