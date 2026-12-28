import css from "./planner.module.css";

/** One set of small line icons for the whole planner. Always decorative. */
const shapes = {
  quick: <path d="M13 2 4.5 13.5H11L10 22l8.5-11.5H12z" fill="currentColor" stroke="none" />,
  detailed: <path d="M4 7h9m5 0h2M4 17h3m5 0h8M15.5 4.5v5M9.5 14.5v5" />,
  tax: <path d="M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6" />,
  save: <path d="M12 3v12m0 0 4.5-4.5M12 15l-4.5-4.5M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2" />,
  need: <path d="M12 21V11m0 0c0-4-3-6-7-6 0 4 3 6 7 6Zm0 2c0-3 2-5 7-5 0 4-3 5-7 5Z" />,
  details: <><rect x="5" y="3" width="14" height="18" rx="3" /><path d="M9 8h6M9 12h.01M12 12h.01M15 12h.01M9 16h.01M12 16h.01M15 16h.01" /></>,
  rules: <path d="m12 3 7 3v5c0 5-3 8-7 10-4-2-7-5-7-10V6zM9 12l2 2 4-4" />,
  wallet: <path d="M17 7V5a2 2 0 0 0-2-2H6a2.5 2.5 0 0 0 0 5h13a1 1 0 0 1 1 1v10a2 2 0 0 1-2 2H6a2.5 2.5 0 0 1-2.5-2.5v-13M20 12h-4a2 2 0 0 0 0 4h4" />,
  job: <path d="M4 8h16v11H4zM9 8V5h6v3M4 13h16M12 12v2" />,
  home: <path d="m3 11 9-7 9 7M6 9.5V20h12V9.5M10 20v-6h4v6" />,
  shop: <path d="M5 10v10h14V10M3 9l2-5h14l2 5a3 3 0 0 1-6 0 3 3 0 0 1-6 0 3 3 0 0 1-6 0ZM10 20v-5h4v5" />,
  bank: <path d="m3 9 9-5 9 5zM5 9v8m4.7-8v8m4.6-8v8M19 9v8M3 20h18" />,
  percent: <path d="M18 6 6 18M7.5 9.5a2 2 0 1 0 0-4 2 2 0 0 0 0 4Zm9 9a2 2 0 1 0 0-4 2 2 0 0 0 0 4Z" />,
  calendar: <path d="M4 6h16v14H4zM4 11h16M8 3v5m8-5v5m-4 6v3m-1.5-1.5h3" />,
  certificate: <path d="M13 17H4V4h16v9M8 8h8M8 12h4M17 18a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5Zm-1.5 0v4l1.5-1 1.5 1v-4" />,
  shares: <path d="M4 4v16h16M8 15l4-5 3 3 5-7m-4 0h4v4" />,
  fund: <path d="M12 3a9 9 0 1 0 9 9h-9zM16 3.5A9 9 0 0 1 20.5 8H16z" />,
  give: <path d="M12 20s-8-4.5-8-10.5A4.5 4.5 0 0 1 12 7a4.5 4.5 0 0 1 8 2.5C20 15.5 12 20 12 20Z" />,
  add: <path d="M12 5v14M5 12h14" />,
};

/** The site's green and gold artwork, for the places that deserve a picture. */
const pictures = {
  quick: "calculators/quarter", detailed: "money/other", earned: "money/cash", protected: "calculators/fdr", tax: "calculators/tax-cut",
  details: "calculators/loan", qualify: "calculators/money-tree", rules: "calculators/offer",
};

export function Art({ name }: { name: keyof typeof pictures }) {
  return <img className={css.art} src={"/wealth/" + pictures[name] + ".webp"} alt="" width="48" height="48" />;
}

export type PlannerIconName = keyof typeof shapes;

export function investmentIcon(category: string): PlannerIconName {
  return category === "dps" ? "calendar" : category === "savings_certificate" || category === "government_security" ? "certificate" : category === "listed_security" ? "shares"
    : category === "fund_unit_etf" || category.includes("pf") || category.includes("pension") ? "fund" : category.includes("insurance") || category.includes("annuity") ? "rules"
    : category.includes("donation") || category === "zakat" ? "give" : "need";
}

export function IconBox({ name }: { name: PlannerIconName }) {
  return <span className={css.icon} aria-hidden="true"><PlannerIcon name={name} /></span>;
}

export function PlannerIcon({ name }: { name: PlannerIconName }) {
  return <svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{shapes[name]}</svg>;
}
