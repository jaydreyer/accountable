import { act, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { App } from "./App";
import { META, mockApi, user } from "./test-utils";

// The router reads the address when the module loads, so it has to be set first.
vi.hoisted(() => window.history.replaceState(null, "", "/no-such-page"));

const QUIET_DASHBOARD = {
  today: "2026-12-08",
  overdue_follow_ups: 0,
  late_deals: 0,
  revenue_this_month: 0,
  revenue_last_month: 0,
  deals_won_this_month: 0,
  deals_won_last_month: 0,
  open_pipeline: 0,
  open_deals: 0,
  expected_revenue: 0,
  expected_share: 0,
  months: [{ month: "2026-12", label: "Dec", revenue: 0, deals: 0 }],
  band: [],
  funnel: [{ stage: "new", value: 0, carried: null }],
  follow_ups: { overdue: 0, upcoming: 0, items: [] },
  recent: [],
};

afterEach(() => {
  vi.useRealTimers();
});

describe("the app", () => {
  it("keeps the top bar on an unknown address, and its links lead to each section", async () => {
    vi.useFakeTimers({ toFake: ["Date"], now: new Date(2026, 11, 8, 10, 0) });
    const calls = mockApi({ "GET /meta": META, "GET /dashboard": QUIET_DASHBOARD, "GET /contacts": [] });
    render(<App />);

    expect(await screen.findByRole("heading", { name: "This page no longer exists" })).toBeTruthy();
    const nav = within(screen.getByRole("navigation", { name: "Sections" }));
    expect(nav.getAllByRole("link").map((link) => [link.textContent, link.getAttribute("href")])).toEqual([
      ["Dashboard", "/"],
      ["Organizations", "/organizations"],
      ["Contacts", "/contacts"],
      ["Deals", "/deals"],
      ["Pipeline", "/pipeline"],
    ]);
    expect(nav.queryByRole("link", { current: "page" })).toBeNull();
    expect(screen.getByText("Dec 8, 2026")).toBeTruthy();
    expect(calls.some((call) => call.path === "/meta")).toBe(true);

    await user().click(screen.getByRole("link", { name: "Back to Dashboard" }));
    expect(await screen.findByTestId("summary")).toBeTruthy();
    expect(window.location.pathname).toBe("/");
    expect(nav.getByRole("link", { current: "page" }).textContent).toBe("Dashboard");

    await user().click(nav.getByRole("link", { name: "Contacts" }));
    expect(await screen.findByText("No contacts yet. Add the first one.")).toBeTruthy();
    expect(window.location.pathname).toBe("/contacts");
    expect(nav.getByRole("link", { current: "page" }).textContent).toBe("Contacts");

    await act(async () => {
      window.history.back();
      await new Promise((resolve) => window.addEventListener("popstate", resolve, { once: true }));
    });
    expect(await screen.findByTestId("summary")).toBeTruthy();
  });
});
