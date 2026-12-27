// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { LoginPageClient } from "@/features/auth/components/login-page-client";

import { type MoneyPage, MoneyPageProvider } from "./money-context";
import { newHolding, readGuestFacts, writeGuestFacts } from "./money-facts";
import { moneyFormat } from "./money-format";
import { getMoneyLanguage } from "./money-language";
import type { Holding, HoldingView, MoneyEvent, MoneyView } from "./money-types";
import { MoveSheet } from "./sheet-account";
import { EditForm } from "./sheet-form";
import { useMoving } from "./use-moving";

const push = vi.hoisted(() => vi.fn());
const address = vi.hoisted(() => ({ query: "" }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }), useSearchParams: () => new URLSearchParams(address.query) }));
vi.mock("next/font/local", () => ({ default: () => ({ className: "" }) }));
vi.mock("@/lib/api/wealth-api", () => ({ getMoneySnapshot: async () => ({ assets: [], liabilities: [] }) }));
vi.mock("@/features/auth/context/auth-context", () => ({ useAuth: () => ({ isLoading: false, login: async () => undefined, user: { id: "me" } }) }));

const TODAY = "2026-12-27";
const words = getMoneyLanguage("en");
const cash = newHolding("cash", TODAY, { amount: 70_000 });
const dps = newHolding("dps", TODAY, { amount: 5_000, institution: "Islami Bank", start_on: "2026-11-10" });
const paid: MoneyEvent = { amount: 5_000, happened_on: "2026-11-10", holding_id: dps.id, key: "pay:1", recorded_at: `${TODAY}T00:00:00Z`, status: "ok" };
const viewOf = (...holdings: HoldingView[]) => ({ events: [], finished: [], gold: [], holdings, places: [], today: TODAY }) as unknown as MoneyView;
const worked = (holding: Holding): HoldingView => ({
  ...holding, closed_on: null, ends_on: null, expected_own: null, expected_profit: null, expected_total: null, gap_months: 1, missing: null, payout: null, profit: null, rate: null, renewal_on: null, value: 10_000,
  schedule: ["2026-11-10", "2026-12-10"].map((on, index) => ({ after: null, amount: 5_000, ask_again_on: null, assumed: false, cash: 0, happened_on: null, key: `pay:${index + 1}`, kind: "pay", last: false, on, own: 0, status: "ok" })),
});

const change = vi.fn();
const preview = vi.fn();
const Page = ({ children, view }: { children: React.ReactNode; view: MoneyView }) => (
  <MoneyPageProvider value={{ f: moneyFormat("en", false, TODAY), money: { busy: false, change, preview }, open: vi.fn(), say: vi.fn(), t: words, view } as unknown as MoneyPage}>{children}</MoneyPageProvider>
);
const Queries = ({ children }: { children: React.ReactNode }) => <QueryClientProvider client={new QueryClient()}>{children}</QueryClientProvider>;

beforeEach(() => { change.mockReset().mockResolvedValue({}); preview.mockReset().mockImplementation(async (holding: Holding) => worked(holding)); });
afterEach(() => { cleanup(); window.localStorage.clear(); push.mockReset(); address.query = ""; });

const kept = () => readGuestFacts().holdings.map((holding) => holding.type);
function Moving({ view }: { view: MoneyView }) {
  return <Page view={view}><MoveSheet moving={useMoving(view)} source="browser" /></Page>;
}

it("moves the ticked papers and leaves the others in the browser", async () => {
  writeGuestFacts({ events: [paid], holdings: [cash, dps], places: [] });
  // The account already has cash, so this one starts unticked.
  render(<Queries><Moving view={viewOf(worked(newHolding("cash", TODAY, { amount: 90_000 })))} /></Queries>);
  expect(screen.getByText("৳5,000 a month")).toBeTruthy();
  fireEvent.click(screen.getByText(words.moving.move("1")));
  await waitFor(() => expect(kept()).toEqual(["cash"]));
  expect(change.mock.calls[0][0]).toMatchObject({ events: [paid], holdings: [{ id: dps.id }] });
  expect(readGuestFacts().events).toEqual([]);
});

it("deletes this browser's papers only after a second tap", () => {
  writeGuestFacts({ events: [paid], holdings: [cash, dps], places: [] });
  render(<Queries><Moving view={viewOf()} /></Queries>);
  fireEvent.click(screen.getByText(words.moving.drop));
  expect(kept()).toEqual(["cash", "dps"]);
  fireEvent.click(screen.getByText(words.delete));
  expect(kept()).toEqual([]);
  expect(change).not.toHaveBeenCalled();
});

it("previews a changed DPS exactly as it will be saved", async () => {
  render(<Queries><Page view={viewOf(worked(dps))}><EditForm id={dps.id} /></Page></Queries>);
  fireEvent.change(screen.getByDisplayValue("5,000"), { target: { value: "6000" } });
  await waitFor(() => expect(preview).toHaveBeenLastCalledWith(expect.objectContaining({ amount: 6_000 }), []));
  fireEvent.click(screen.getByRole("checkbox"));
  const past = [1, 2].map((count) => expect.objectContaining({ amount: 5_000, key: `pay:${count}`, status: "ok" }));
  await waitFor(() => expect(preview).toHaveBeenLastCalledWith(expect.objectContaining({ amount: 6_000 }), past));
  fireEvent.click(screen.getByText(words.save));
  await waitFor(() => expect(change).toHaveBeenCalledWith(expect.objectContaining({ events: past })));
});

it.each([
  ["to My Money when papers wait in this browser", "", true, "/wealth/snapshot"],
  ["to the page that asked for the login", "redirect=/watchlist", true, "/watchlist"],
  ["to the first page otherwise", "", false, "/"],
])("goes %s after a login", async (_, query, papers, to) => {
  address.query = query;
  if (papers) writeGuestFacts({ events: [], holdings: [cash], places: [] });
  const { container } = render(<LoginPageClient />);
  fireEvent.submit(container.querySelector("form")!);
  await waitFor(() => expect(push).toHaveBeenCalledWith(to));
});
