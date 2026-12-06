import type { AppLocale } from "@/lib/locale/app-locale";

import { dateLabel, money, numeral, purityLabel, type Overview, type Quote } from "./market-data";
import {
  comparableQuote,
  completedMove,
  priceSubject,
  rankBriefMoves,
  recentLocalChange,
} from "./market-editorial";
import { useMarketHistory } from "./queries";

export function MarketBrief({
  data,
  locale,
  local,
  purity,
}: {
  data: Overview;
  locale: AppLocale;
  local?: Quote | null;
  purity: string;
}) {
  const bn = locale === "bn";
  const now = data.generated_at;
  const [gold, silver, dollar] = (["gold", "silver", "usd-bdt"] as const).map((slug) =>
    data.assets.find((quote) => quote.slug === slug),
  );
  const revision = recentLocalChange(local, data.bhori_grams, now);
  const goldQuote = comparableQuote(gold, now);
  const silverQuote = comparableQuote(silver, now);
  const dollarQuote = comparableQuote(dollar, now);
  // Use the same stored BDT series as Time Machine when the current quote can't be compared.
  const goldHistory = useMarketHistory(
    !revision && !goldQuote ? (gold?.slug ?? null) : null,
    "all",
    "BDT",
  );
  const silverHistory = useMarketHistory(
    !revision && !silverQuote ? (silver?.slug ?? null) : null,
    "all",
    "BDT",
  );
  const dollarHistory = useMarketHistory(
    !revision && !dollarQuote ? (dollar?.slug ?? null) : null,
    "all",
    "BDT",
  );

  const candidates = [
    { market: "gold", quote: goldQuote, history: goldHistory.data },
    { market: "silver", quote: silverQuote, history: silverHistory.data },
    { market: "usd-bdt", quote: dollarQuote, history: dollarHistory.data },
  ] as const;
  const availableMoves = candidates.flatMap(({ market, quote, history }) => {
    const move = quote ?? completedMove(history?.points ?? [], now);
    return move ? [{ ...move, market, completed: !quote }] : [];
  });
  if (revision) {
    const amount = money(locale, Math.round(Math.abs(revision.change)));
    const karat = purityLabel(locale, purity);
    return (
      <p className="gm-hero-brief">
        {bn
          ? "দেশে " +
            karat +
            " সোনা ভরিতে " +
            amount +
            (revision.change > 0 ? " বেড়েছে।" : " কমেছে।")
          : "In Bangladesh, " + karat + " gold " +
            (revision.change > 0 ? "rose " : "fell ") + amount + " per bhori."}
      </p>
    );
  }
  const lead = rankBriefMoves(availableMoves, 1)[0];
  if (!lead) return null;
  const subject = priceSubject(locale, lead.market, lead.completed && lead.market !== "usd-bdt");
  const amount = numeral(locale, Math.abs(lead.change)) + "%";
  return (
    <p className="gm-hero-brief">
      {bn
        ? dateLabel(locale, lead.date) +
          " · " +
          subject +
          " " +
          amount +
          (lead.change > 0 ? " বেড়েছে।" : " কমেছে।")
        : subject +
          (lead.change > 0 ? " rose " : " fell ") +
          amount +
          " on " +
          dateLabel(locale, lead.date) +
          "."}
    </p>
  );
}
