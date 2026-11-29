import { describe, expect, it } from "vitest";

import { accountRow } from "@/test-fixtures/account-fixtures";
import { holdingQuoteMove, sortHoldingsTable } from "./holdings-table";

const sampleQuote = accountRow().display_quote!;

describe("portfolio quote comparisons", () => {
  it("keeps a verified zero and rejects an unverified percentage that also says zero", () => {
    const row = accountRow({ display_quote: { ...sampleQuote, price_change_percent: 0, price_change: 0 }, price_change_percent: "9.00" });
    expect(holdingQuoteMove(row)).toMatchObject({ percent: 0, amount: 0, quality: null });
    for (const quote of [
      { ...row.display_quote!, observation_status: "UNAVAILABLE" },
      { ...row.display_quote!, session_date_verified: false },
      { ...row.display_quote!, observation_session_date: "2026-11-11" },
      { ...row.display_quote!, current_price: 110 },
    ]) {
      expect(holdingQuoteMove({ ...row, display_quote: quote })).toMatchObject({ percent: null, amount: null, quality: "NON_COMPARABLE" });
    }
    expect(holdingQuoteMove({ ...row, price_status: "STALE_LAST_KNOWN" })).toMatchObject({ percent: null, quality: "STALE_LAST_KNOWN" });
    expect(holdingQuoteMove({ ...row, display_quote: { ...row.display_quote!, observation_status: "NO_TRADE" } }))
      .toMatchObject({ percent: null, quality: "NON_TRADED" });
  });

  it("sorts by the comparable quote numerically and puts missing quotes last in both directions", () => {
    const rows = [
      accountRow({ symbol: "GAIN", display_quote: { ...sampleQuote, price_change_percent: 10 } }),
      accountRow({ symbol: "UNAVAILABLE", display_quote: null }),
      accountRow({ symbol: "LOSS", display_quote: { ...sampleQuote, price_change_percent: -2 } }),
      accountRow({ symbol: "FLAT", display_quote: { ...sampleQuote, price_change_percent: 0 } }),
    ];
    expect(sortHoldingsTable(rows, { key: "move", direction: "asc" }).map(row => row.symbol)).toEqual(["LOSS", "FLAT", "GAIN", "UNAVAILABLE"]);
    expect(sortHoldingsTable(rows, { key: "move", direction: "desc" }).map(row => row.symbol)).toEqual(["GAIN", "FLAT", "LOSS", "UNAVAILABLE"]);
  });
});
