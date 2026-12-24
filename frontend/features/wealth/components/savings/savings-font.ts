import localFont from "next/font/local";

/** Anek Bangla (OFL, see fonts/AnekBangla-OFL.txt). Loads after the page is readable, so it never delays the answer. */
export const savingsFont = localFont({
  src: "./fonts/AnekBangla.woff2",
  weight: "100 800",
  display: "swap",
  preload: false,
  // The file holds Bangla only. Latin text keeps the site's own fonts instead of a resized Arial.
  adjustFontFallback: false,
  fallback: ["Inter", "ui-sans-serif", "system-ui", "Segoe UI", "Nirmala UI", "Noto Sans Bengali", "sans-serif"],
});
