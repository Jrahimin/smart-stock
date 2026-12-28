/** @vitest-environment jsdom */
import React from "react";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { RegisterPageClient } from "./register-page-client";

const mocks = vi.hoisted(() => ({
  push: vi.fn(), register: vi.fn(), loginWithGoogleToken: vi.fn(), query: "",
  config: { googleClientId: "client-id" },
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: mocks.push }), useSearchParams: () => new URLSearchParams(mocks.query) }));
vi.mock("@/lib/frontend-config", () => ({ frontendConfig: mocks.config }));
vi.mock("@/features/auth/context/auth-context", () => ({ useAuth: () => mocks }));
vi.mock("@/features/wealth/money/money-facts", () => ({ readGuestFacts: () => ({ holdings: [] }) }));
vi.mock("@react-oauth/google", () => ({
  GoogleLogin: ({ text, onSuccess }: { text: string; onSuccess: (value: { credential: string }) => void }) =>
    <button onClick={() => onSuccess({ credential: "google-token" })}>{text}</button>,
}));

beforeEach(() => { mocks.query = ""; mocks.config.googleClientId = "client-id"; mocks.loginWithGoogleToken.mockResolvedValue(undefined); });
afterEach(() => { cleanup(); vi.clearAllMocks(); });

it("signs up with Google and returns to the page that asked for an account", async () => {
  mocks.query = "redirect=/wealth/snapshot";
  render(<RegisterPageClient />);
  fireEvent.click(screen.getByText("signup_with"));
  await waitFor(() => expect(mocks.push).toHaveBeenCalledWith("/wealth/snapshot"));
  expect(mocks.loginWithGoogleToken).toHaveBeenCalledWith("google-token");
  expect(mocks.register).not.toHaveBeenCalled();
});

it.each(["https://evil.test", "//evil.test"])("never leaves the site for %s", async (address) => {
  mocks.query = `redirect=${encodeURIComponent(address)}`;
  render(<RegisterPageClient />);
  fireEvent.click(screen.getByText("signup_with"));
  await waitFor(() => expect(mocks.push).toHaveBeenCalledWith("/"));
});

it("says so and stays when Google sign-up fails", async () => {
  mocks.loginWithGoogleToken.mockRejectedValue(new Error("no"));
  render(<RegisterPageClient />);
  fireEvent.click(screen.getByText("signup_with"));
  expect(await screen.findByText("Google sign-up failed. Please try again.")).toBeTruthy();
  expect(mocks.push).not.toHaveBeenCalled();
});

it("shows only the email form when Google is not configured", () => {
  mocks.config.googleClientId = "";
  render(<RegisterPageClient />);
  expect(screen.queryByText("signup_with")).toBeNull();
  expect(screen.queryByText("or use your email")).toBeNull();
  expect(screen.getByText("Create account")).toBeTruthy();
});
