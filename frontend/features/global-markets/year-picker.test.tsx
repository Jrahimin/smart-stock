// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { YearPicker } from "./year-picker";

afterEach(cleanup);

it("opens years in descending order and supports keyboard selection and escape", () => {
  const onChange = vi.fn();
  render(<YearPicker years={["2026", "2025", "2007"]} value="" onChange={onChange} />);
  const trigger = screen.getByRole("button", { name: "Calendar year" });
  fireEvent.click(trigger);
  const choices = screen.getAllByRole("option");
  expect(choices.map((choice) => choice.textContent)).toEqual(["2026", "2025", "2007"]);
  choices[0].focus();
  fireEvent.keyDown(choices[0], { key: "End" });
  expect(document.activeElement).toBe(choices[2]);
  fireEvent.click(choices[2]);
  expect(onChange).toHaveBeenCalledWith("2007");
  expect(screen.queryByRole("listbox")).toBeNull();
  fireEvent.click(trigger);
  fireEvent.keyDown(document, { key: "Escape" });
  expect(screen.queryByRole("listbox")).toBeNull();
  expect(document.activeElement).toBe(trigger);
});

it("announces the selected year on the closed control", () => {
  render(<YearPicker years={["2026", "2025"]} value="2025" onChange={vi.fn()} />);
  expect(screen.getByRole("button", { name: "Calendar year: 2025" })).toBeTruthy();
});
