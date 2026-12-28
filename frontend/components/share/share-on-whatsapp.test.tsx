/** @vitest-environment jsdom */
import { cleanup, fireEvent, render } from "@testing-library/react";
import React from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { ShareOnWhatsApp } from "@/components/share/share-on-whatsapp";
import { DpsSimulatorWorkspace } from "@/features/wealth/components/dps-simulator-workspace";
import { FdrToolWorkspace } from "@/features/wealth/components/fdr-tool-workspace";
import { frontendConfig } from "@/lib/frontend-config";

const at = vi.hoisted(() => ({ path: "/wealth/tools/dps" }));
vi.mock("next/navigation", () => ({ usePathname: () => at.path, useRouter: () => ({}), useSearchParams: () => new URLSearchParams() }));

vi.mock("next/font/local", () => ({ default: () => ({ className: "", variable: "" }) }));

const page = window as unknown as { dataLayer?: Array<ArrayLike<unknown>>; fbq?: { queue: unknown[][] } };
const open = vi.fn();
const sent = () => new URL(open.mock.calls.at(-1)![0]).searchParams.get("text")!;

beforeEach(() => {
  frontendConfig.gaMeasurementId = "G-TEST";
  frontendConfig.metaPixelId = "123";
  document.head.append(document.createElement("script"));
  open.mockReset().mockReturnValue({ opener: window });
  vi.stubGlobal("open", open);
  vi.stubGlobal("matchMedia", () => ({ matches: true }));
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  document.head.innerHTML = "";
  delete page.dataLayer;
  delete page.fbq;
});

it("writes the message for WhatsApp and reports only the calculator's name", () => {
  const view = render(<ShareOnWhatsApp locale="en" message="Save ৳98,765 & more" />);
  fireEvent.click(view.getByRole("button", { name: "Send on WhatsApp" }));
  expect(open.mock.calls[0][0]).toMatch(/^https:\/\/wa\.me\/\?text=/);
  expect(sent()).toMatch(/^Save ৳98,765 & more\n\nTry your own number:\nhttps?:\/\/[^/]+\/wealth\/tools\/dps$/);
  expect(Array.from(page.dataLayer![0])).toEqual(["event", "result_shared", { calculator: "dps" }]);
  expect(page.fbq!.queue.at(-1)).toEqual(["trackCustom", "ResultShared", { calculator: "dps" }]);
  expect(JSON.stringify([page.dataLayer, page.fbq!.queue])).not.toContain("98,765");
  // Analytics records the address of outside links, so the amounts must never sit in one.
  expect(view.container.querySelector("a")).toBeNull();
});

it("sends the DPS answer that is on screen, and nothing while a box is wrong", () => {
  const view = render(<DpsSimulatorWorkspace locale="bn" />);
  const button = view.getByRole("button", { name: "WhatsApp-এ পাঠান" }) as HTMLButtonElement;
  fireEvent.click(button);
  expect(sent()).toContain("মাসে ৳১০,০০০ করে ১০ বছর জমালে ৳১৯,৬৩,৬০৫ হতে পারে।\nবছরে ১০% profit ধরে, ট্যাক্স বাদে।");
  fireEvent.click(view.getByRole("button", { name: "Target ধরে" }));
  fireEvent.click(view.getByRole("button", { name: "WhatsApp-এ পাঠান" }));
  expect(sent()).toMatch(/পেতে মাসে ৳[০-৯,]+ করে জমাতে হতে পারে/);
  fireEvent.click(view.getByRole("button", { name: "মাসে মাসে" }));
  fireEvent.change(view.getByRole("textbox", { name: "মাসে কত জমাবেন" }), { target: { value: "" } });
  expect((view.getByRole("button", { name: "WhatsApp-এ পাঠান" }) as HTMLButtonElement).disabled).toBe(true);
});

it("says how the FDR profit is paid", () => {
  at.path = "/wealth/tools/fdr";
  const view = render(<FdrToolWorkspace locale="en" />);
  const button = view.getByRole("button", { name: "Send on WhatsApp" });
  fireEvent.click(button);
  expect(sent()).toMatch(/^Keep ৳5,00,000 in an FDR for 3 years and you may get ৳[\d,]+ at the end\./);
  fireEvent.click(view.getByRole("button", { name: "Profit monthly" }));
  fireEvent.click(button);
  expect(sent()).toMatch(/you may get ৳[\d,]+ profit every month\./);
});
