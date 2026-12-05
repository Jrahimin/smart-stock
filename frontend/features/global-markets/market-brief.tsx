import type { AppLocale } from "@/lib/locale/app-locale";
import Link from "next/link";
import { MarketArt } from "./market-art";
import { dateLabel, money, numeral, purityLabel, type Overview, type Quote } from "./market-data";
import {
  comparableQuote,
  completedMove,
  priceSubject,
  rankBriefMoves,
  verifiedRevision,
  type BriefMarket,
} from "./market-editorial";
import { useMarketHistory } from "./queries";

export function MarketBrief({
  data,
  locale,
  local,
  purity,
  onMarket,
}: {
  data: Overview;
  locale: AppLocale;
  local?: Quote | null;
  purity: string;
  onMarket: (market: BriefMarket | "local", inTaka: boolean) => void;
}) {
  const bn = locale === "bn";
  const now = data.generated_at;
  const [gold, silver, dollar] = (["gold", "silver", "usd-bdt"] as const).map((slug) =>
    data.assets.find((quote) => quote.slug === slug),
  );
  const goldQuote = comparableQuote(gold, now);
  const silverQuote = comparableQuote(silver, now);
  const dollarQuote = comparableQuote(dollar, now);
  // Use the same stored BDT series as Time Machine when the current quote can't be compared.
  const goldHistory = useMarketHistory(!goldQuote ? (gold?.slug ?? null) : null, "all", "BDT");
  const silverHistory = useMarketHistory(!silverQuote ? (silver?.slug ?? null) : null, "all", "BDT");
  const dollarHistory = useMarketHistory(!dollarQuote ? (dollar?.slug ?? null) : null, "all", "BDT");
  const revision = verifiedRevision(local, data.bhori_grams, now);
  const candidates = [
    { market: "gold", quote: goldQuote, history: goldHistory.data },
    { market: "silver", quote: silverQuote, history: silverHistory.data },
    { market: "usd-bdt", quote: dollarQuote, history: dollarHistory.data },
  ] as const;
  const availableMoves = candidates.flatMap(({ market, quote, history }) => {
    const move = quote ?? completedMove(history?.points ?? [], now);
    return move ? [{ ...move, market, completed: !quote }] : [];
  });
  const moves = rankBriefMoves(availableMoves, revision ? 2 : 3);
  const empty = availableMoves.length
    ? bn
      ? "সাম্প্রতিক তুলনাযোগ্য দরে বড় পরিবর্তন নেই।"
      : "No significant move in recent comparable prices."
    : bn
      ? "বাজারের হালচাল জানাতে সাম্প্রতিক তথ্য কম।"
      : "Too few recent prices for a market update.";
  return (
    <section className="gm-panel gm-brief" aria-labelledby="gm-brief-title">
      <h2 id="gm-brief-title">
        <MarketArt icon name="brief" />
        {bn ? "৩০ সেকেন্ডে বাজার" : "Markets in 30 seconds"}
      </h2>
      {revision && (
        <Link href="#market-history" prefetch={false} onClick={() => onMarket("local", false)}>
          <strong>
            {bn
              ? `BAJUS-এর ${purityLabel(locale, purity)} সোনা ভরিতে ${money(locale, Math.abs(revision.change))} ${revision.change > 0 ? "বেড়েছে" : "কমেছে"}`
              : `BAJUS ${revision.change > 0 ? "raised" : "cut"} its ${purityLabel(locale, purity)} rate by ${money(locale, Math.abs(revision.change))}/bhori`}
          </strong>
          <small>
            {bn ? "কার্যকর " : "Effective "}
            {dateLabel(locale, revision.date)} ↗
          </small>
        </Link>
      )}
      {moves.map(({ market, change, date, baseline, completed }) => {
        const inTaka = completed && market !== "usd-bdt";
        const label = priceSubject(locale, market, inTaka);
        const move = numeral(locale, Math.abs(change)) + "%";
        return (
          <Link
            key={market}
            href="#market-history"
            prefetch={false}
            onClick={() => onMarket(market, inTaka)}
          >
            <strong>
              {bn
                ? `${label} ${move} ${change > 0 ? "বেড়েছে" : "কমেছে"}`
                : `${label} ${change > 0 ? "rose" : "fell"} ${move}`}
            </strong>
            <small>
              {market === "usd-bdt"
                ? bn
                  ? "রেফারেন্স দর"
                  : "FX reference"
                : completed
                  ? bn
                    ? "দিনের দর"
                    : "Daily price"
                  : bn
                    ? "সর্বশেষ কোট"
                    : "Latest quote"}{" "}
              {dateLabel(locale, date)} · {bn ? "তুলনা" : "vs"} {dateLabel(locale, baseline)} ↗
            </small>
          </Link>
        );
      })}
      {!revision && !moves.length && <p className="gm-note">{empty}</p>}
    </section>
  );
}
