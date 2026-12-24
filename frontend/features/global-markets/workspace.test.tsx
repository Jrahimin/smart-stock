// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";

import { GlobalMarketsWorkspace } from "./workspace";

vi.mock("./queries", () => ({ useMarketOverview: () => ({ data: { assets: [], gold_rates: [] }, isError: false, isPending: false }) }));
vi.mock("./use-current-overview", () => ({ useCurrentOverview: (data: unknown) => data }));
vi.mock("@/features/wealth/components/wealth-sub-nav", () => ({ WealthSubNav: () => null }));
vi.mock("./market-brief", () => ({ MarketBrief: () => null }));
vi.mock("./gold-board", () => ({ GoldBoard: () => <p>price</p> }));
vi.mock("./gold-valuation", () => ({ GoldValuation: () => <p>my gold</p> }));
vi.mock("./history-panel", () => ({ HistoryPanel: () => <p>history</p> }));
vi.mock("./time-machine", () => ({ TimeMachine: () => <p>time machine</p> }));

afterEach(cleanup);

it("puts the visitor's gold value right after today's price", () => {
  render(<GlobalMarketsWorkspace initial={null} locale="bn" />);
  expect(screen.getAllByText(/./).map((node) => node.textContent)).toEqual(["price", "my gold", "history", "time machine"]);
});
