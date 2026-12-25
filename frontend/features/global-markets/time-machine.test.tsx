// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { carryTo, peekCarried } from "@/features/wealth/components/savings/savings-carry";
import { TimeMachine } from "./time-machine";

const points = {
  gold: [80, 100, 110, 108, 115, 120],
  silver: [50, 100, 90, 85, 80, 70],
  "usd-bdt": [100, 100, 102, 101, 103, 105],
};
const dates = ["2023-12-04", "2025-12-04", "2026-07-01", "2026-07-21", "2026-11-04", "2026-12-04"];

afterEach(() => cleanup());

vi.mock("./queries", () => ({
  useMarketHistory: (asset: keyof typeof points) => ({
    data: {
      asset,
      points: dates.map((date, index) => ({ date, value: points[asset][index] })),
    },
  }),
}));

it("compares gold, silver and the dollar and hides periods without prices", () => {
  render(<TimeMachine locale="en" />);
  expect(screen.getByRole("heading", { name: "What if you had invested earlier?" })).toBeTruthy();
  expect(screen.getByText(/worth today in gold, silver, and the US dollar/)).toBeTruthy();
  expect(screen.queryByRole("button", { name: "1 year" })).toBeNull();
  expect(screen.queryByRole("button", { name: "3 years" })).toBeNull();
  expect(screen.queryByText("5 years")).toBeNull();
  expect(screen.queryByText(/unavailable/)).toBeNull();
  for (const label of ["1 month", "3 months", "6 months"]) {
    expect(screen.getByRole("button", { name: label })).toBeTruthy();
  }
  const years = screen.getByRole("combobox", { name: "Years" }) as HTMLSelectElement;
  expect(years.value).toBe("12");
  expect(Array.from(years.options, (option) => option.text)).toEqual(["1 year", "3 years"]);
  expect(screen.getByRole("button", { name: "50k" })).toBeTruthy();
  expect(screen.getByRole("button", { name: "5 lakh" })).toBeTruthy();
  expect(screen.getByRole("button", { name: "10 lakh" })).toBeTruthy();
  expect(document.querySelector(".gm-machine-pick")?.textContent).toBe("Pick a date");
  expect(document.querySelectorAll(".gm-machine-stops i")).toHaveLength(20);
  expect(screen.getByText(/Gold did best/)).toBeTruthy();
  expect(screen.getByText(/on 4 December 2025/)).toBeTruthy();
  expect(screen.getByText("The mark is where you started.")).toBeTruthy();
  const results = within(screen.getByRole("list", { name: "Results" }));
  const items = results.getAllByRole("listitem");
  expect(items.map((item) => item.textContent?.replace(/৳.*/, ""))).toEqual(["Gold", "Dollar", "Silver"]);
  expect(items[0].getAttribute("data-best")).toBe("true");
  expect(items[1].hasAttribute("data-best")).toBe(false);
  expect(results.getByText("৳1,20,000")).toBeTruthy();
  expect(screen.getByText(/not the local jewellery rate/)).toBeTruthy();

  fireEvent.click(screen.getByRole("button", { name: "Pick a date" }));
  fireEvent.click(screen.getByRole("button", { name: "20 December 2025" }));
  expect(screen.getByRole("button", { name: "20 December 2025" }).getAttribute("aria-pressed")).toBe("true");
  expect(screen.getByText(/on 20 December 2025/)).toBeTruthy();
  expect(screen.getByText(/Prices start on 1 July 2026/)).toBeTruthy();

  fireEvent.change(screen.getByRole("combobox", { name: "Years" }), { target: { value: "36" } });
  expect(screen.getByText(/on 4 December 2023/)).toBeTruthy();
  fireEvent.change(screen.getByRole("slider", { name: "Amount" }), { target: { value: "150000" } });
  expect(screen.getByRole("slider", { name: "Amount" }).getAttribute("step")).toBe("50000");
  expect(results.getByText("৳2,25,000")).toBeTruthy();

  fireEvent.click(screen.getByRole("button", { name: "1 month" }));
  expect(screen.getByText(/on 4 November 2026/)).toBeTruthy();
  expect((screen.getByRole("combobox", { name: "Years" }) as HTMLSelectElement).value).toBe("");
  expect((screen.getByRole("combobox", { name: "Years" }) as HTMLSelectElement).selectedOptions[0].text).toBe("Years");
  fireEvent.change(screen.getByRole("textbox", { name: "Exact amount (৳)" }), { target: { value: "10" } });
  expect(screen.getByText("Enter an amount from ৳50,000 to ৳10 lakh.")).toBeTruthy();
});

it("reads the same comparison in plain Bangla", () => {
  render(<TimeMachine locale="bn" />);
  expect(screen.getByRole("heading", { name: "আগে টাকা দিলে এখন কত হতো?" })).toBeTruthy();
  expect(screen.getByText(/সোনায় সবচেয়ে বেশি হতো/)).toBeTruthy();
  expect(screen.getByText(/ডিসেম্বর ২০২৫/)).toBeTruthy();
  expect(screen.queryByText(/ডিসেম্বর,/)).toBeNull();
  expect(screen.getByText("দাগটা যেখান থেকে শুরু।")).toBeTruthy();
  expect(screen.queryByText("৫ বছর")).toBeNull();
  expect(screen.getByRole("button", { name: "১ মাস" })).toBeTruthy();
  expect(screen.getByRole("button", { name: "তারিখ বেছে নিন" })).toBeTruthy();
  expect(screen.getByRole("button", { name: "৫ লাখ" })).toBeTruthy();
  expect(screen.queryByRole("button", { name: "২ লাখ" })).toBeNull();
  const items = screen.getAllByRole("listitem");
  expect(items.map((item) => item.textContent?.replace(/৳.*/, ""))).toEqual(["সোনা", "ডলার", "রুপা"]);
  expect(screen.getByText(/জুয়েলারির দর নয়/)).toBeTruthy();
});

it("opens on the years and amount a link asked for, once", () => {
  const scrollIntoView = vi.fn();
  Element.prototype.scrollIntoView = scrollIntoView;
  carryTo("gold", { amount: 200_000, years: 3 });
  const first = render(<TimeMachine locale="en" />);
  expect((screen.getByRole("combobox", { name: "Years" }) as HTMLSelectElement).value).toBe("36");
  expect(screen.getByText(/৳2,00,000 on 4 December 2023/)).toBeTruthy();
  expect(scrollIntoView).toHaveBeenCalled();
  expect(peekCarried("gold")).toBeUndefined();
  first.unmount();
  // Prices here do not reach five years back, so the usual one-year view is shown instead.
  carryTo("gold", { amount: 100_000, years: 5 });
  render(<TimeMachine locale="en" />);
  expect((screen.getByRole("combobox", { name: "Years" }) as HTMLSelectElement).value).toBe("12");
  expect(screen.getByText(/on 4 December 2025/)).toBeTruthy();
  delete (Element.prototype as { scrollIntoView?: unknown }).scrollIntoView;
});
