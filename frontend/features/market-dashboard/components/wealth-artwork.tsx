import type { AppLocale } from "@/lib/locale/app-locale";
import "./wealth-artwork.css";

const tiles = [
  ["dps-fdr", "DPS & FDR", "ডিপিএস ও এফডিআর"],
  ["sanchayapatra", "Sanchayapatra", "সঞ্চয়পত্র"],
  ["tax-planner", "Tax Planner", "ট্যাক্স প্ল্যানার"],
  ["zakat-calculator", "Zakat Calculator", "যাকাত ক্যালকুলেটর"],
] as const;

export function WealthArtwork({ locale }: { locale: AppLocale }) {
  return <ul className="wealth-artwork" aria-label={locale === "bn" ? "সম্পদের পরিকল্পনার সরঞ্জাম" : "Wealth planning tools"}>
    {tiles.map(([file, en, bn]) => <li key={file}>
      <img alt={locale === "bn" ? bn : en} height="256" width="256" src={`/dashboard/wealth-tiles/${file}.webp`} />
    </li>)}
  </ul>;
}

