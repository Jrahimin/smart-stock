"use client";

import { useLayoutEffect, useRef, type ReactNode } from "react";

export function HoldingsScroll({ count, label, children }: { count: number; label: string; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const scrollable = count > 10;

  useLayoutEffect(() => {
    const container = ref.current;
    if (!container || !scrollable) return;
    const table = container.querySelector("table");
    const lastVisibleRow = table?.tBodies[0]?.rows[9];
    if (!table || !lastVisibleRow) return;
    const measure = () => {
      const height = lastVisibleRow.getBoundingClientRect().bottom - container.getBoundingClientRect().top + container.scrollTop;
      if (height > 0) container.style.setProperty("--holdings-scroll-height", `${height}px`);
    };
    measure();
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(measure);
    observer?.observe(table);
    observer?.observe(lastVisibleRow);
    return () => observer?.disconnect();
  }, [children, scrollable]);

  return (
    <div ref={ref} className="holdings-scroll" data-scrollable={scrollable}
      role={scrollable ? "region" : undefined} aria-label={scrollable ? label : undefined}
      tabIndex={scrollable ? 0 : undefined}>
      {children}
    </div>
  );
}
