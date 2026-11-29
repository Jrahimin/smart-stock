/** @vitest-environment jsdom */
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";

import { accountRow, accountWorkspace } from "@/test-fixtures/account-fixtures";
import { PortfolioWhatIf } from "./portfolio-what-if";

afterEach(cleanup);

it("starts at zero and applies the same price move to the selected sector or stock", () => {
  const data = accountWorkspace();
  data.pulse.known_current_value = "1000";
  data.shape.sector_exposure = [{ label: "Bank", current_value: "300", weight_percent: "30" }];
  data.shape.position_exposure = [{ label: "STOCK", current_value: "125", weight_percent: "12.50" }];
  render(<PortfolioWhatIf data={data} locale="en" />);

  const results = within(screen.getByRole("region", { name: "What If?" }));
  const slider = results.getByRole<HTMLInputElement>("slider", { name: "Price change" });
  expect(slider.value).toBe("0");
  expect(slider.step).toBe("1");
  expect(results.getAllByText("৳1,000")).toHaveLength(2);

  fireEvent.change(slider, { target: { value: "7" } });
  expect(slider.getAttribute("aria-valuetext")).toBe("+7%");
  expect(results.getByText("+৳21")).toBeTruthy();
  expect(results.getByText("৳1,021")).toBeTruthy();

  fireEvent.change(slider, { target: { value: "-10" } });
  expect(results.getByText("−৳30")).toBeTruthy();
  expect(results.getByText("−3.00%")).toBeTruthy();
  expect(results.getByText("৳970")).toBeTruthy();

  fireEvent.focus(results.getByRole("combobox"));
  fireEvent.click(results.getByRole("option", { name: "STOCK" }));
  fireEvent.change(slider, { target: { value: "20" } });
  expect(results.getByText("+৳25")).toBeTruthy();
  expect(results.getByText("+2.50%")).toBeTruthy();
  expect(results.getByText("৳1,025")).toBeTruthy();
});

it("keeps the rounded taka impact consistent with the new value and identifies partial coverage", () => {
  const data = accountWorkspace();
  data.pulse.known_current_value = "150.23";
  data.pulse.current_value_is_complete = false;
  data.shape.position_exposure = [{ label: "STOCK", current_value: "100.10", weight_percent: "66.63" }];
  render(<PortfolioWhatIf data={data} locale="en" />);
  fireEvent.change(screen.getByRole("slider"), { target: { value: "-5" } });
  expect(screen.getByText("−৳5.01")).toBeTruthy();
  expect(screen.getByText("৳145.22")).toBeTruthy();
  expect(screen.getByText("This estimate uses holdings with known values.")).toBeTruthy();
});

it("searches tickers, company names and both sector labels locally and supports keyboard selection", () => {
  const holding = accountRow({ symbol: "DHAKABANK", name: "Dhaka Bank PLC" });
  const data = accountWorkspace(holding);
  data.shape.sector_exposure = [{ label: "Bank", current_value: "300", weight_percent: "30" }];
  data.shape.position_exposure = [{ label: holding.symbol, current_value: "125", weight_percent: "12.50" }];
  render(<PortfolioWhatIf data={data} locale="bn" />);
  const input = screen.getByRole<HTMLInputElement>("combobox");
  for (const search of ["dhAkAbAnK", "DHAKABANK", "  dhaka   bank  "]) {
    fireEvent.change(input, { target: { value: search } });
    expect(screen.getAllByRole("option")).toHaveLength(1);
    expect(screen.getByRole("option", { name: /DHAKABANK/ })).toBeTruthy();
  }
  fireEvent.change(input, { target: { value: "ব্যাংক" } });
  expect(screen.getByRole("option", { name: "ব্যাংক" })).toBeTruthy();
  fireEvent.change(input, { target: { value: "missing" } });
  expect(screen.queryByRole("option")).toBeNull();
  fireEvent.change(input, { target: { value: "DhAkA" } });
  fireEvent.keyDown(input, { key: "ArrowDown" });
  expect(input.getAttribute("aria-activedescendant")).toBeTruthy();
  fireEvent.keyDown(input, { key: "Enter" });
  expect(input.value).toBe("DHAKABANK");
  expect(input.getAttribute("aria-expanded")).toBe("false");
});

it("offers an empty state when no holding has a usable market value", () => {
  render(<PortfolioWhatIf data={accountWorkspace()} locale="en" />);
  expect(screen.getByText("Add a holding with a known market value to run a scenario.")).toBeTruthy();
  expect(screen.queryByRole("slider")).toBeNull();
});
