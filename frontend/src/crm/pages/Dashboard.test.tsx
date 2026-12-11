import { screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { mockApi, renderApp, user } from "../../test-utils";
import type { Dashboard as Figures } from "../queries";
import { Dashboard } from "./Dashboard";

const TODAY = new Date(2026, 11, 8, 10, 0);
const FAILED = { status: 500, body: { detail: "Something went wrong." } };

const MONTHS = Array.from({ length: 12 }, (_, index) => {
  const month = new Date(2026, index, 1);
  return {
    month: `2026-${String(index + 1).padStart(2, "0")}`,
    label: month.toLocaleString("en-US", { month: "short" }),
    revenue: index === 10 ? 52000 : index === 11 ? 18000 : 0,
    deals: index === 10 ? 2 : index === 11 ? 1 : 0,
  };
});

const FIGURES: Figures = {
  today: "2026-12-08",
  overdue_follow_ups: 2,
  late_deals: 1,
  revenue_this_month: 18000,
  revenue_last_month: 52000,
  deals_won_this_month: 1,
  deals_won_last_month: 2,
  open_pipeline: 164000,
  open_deals: 4,
  expected_revenue: 49200,
  expected_share: 30,
  months: MONTHS,
  band: [
    { stage: "new", value: 8000, count: 1 },
    { stage: "qualified", value: 20000, count: 1 },
    { stage: "proposal", value: 36000, count: 1 },
    { stage: "negotiation", value: 100000, count: 1 },
  ],
  funnel: [
    { stage: "new", value: 234000, carried: null },
    { stage: "qualified", value: 200000, carried: 85 },
    { stage: "proposal", value: 150000, carried: 75 },
    { stage: "negotiation", value: 120000, carried: 80 },
    { stage: "won", value: 70000, carried: 58 },
  ],
  follow_ups: {
    overdue: 2,
    upcoming: 1,
    items: [
      {
        id: 21,
        description: "Send the revised quote",
        follow_up_date: "2026-12-01",
        overdue: true,
        about: { kind: "deal", id: 5, name: "Annual support" },
      },
      {
        id: 22,
        description: "Check in after the trial",
        follow_up_date: "2026-12-04",
        overdue: true,
        about: { kind: "contact", id: 11, name: "Sam Carter" },
      },
      {
        id: 23,
        description: "Confirm the start date",
        follow_up_date: "2026-12-08",
        overdue: false,
        about: { kind: "contact", id: 12, name: "Ana Lopez" },
      },
    ],
  },
  recent: [
    {
      kind: "stage_change",
      id: 3,
      at: "2026-12-07T15:20:00",
      type: null,
      description: "Moved from Proposal to Negotiation",
      follow_up_date: null,
      follow_up_done: false,
      about: { kind: "deal", id: 5, name: "Annual support" },
      added_by_name: null,
    },
    {
      kind: "activity",
      id: 9,
      at: "2026-12-06T09:05:00",
      type: "call",
      description: "Called about the renewal",
      follow_up_date: null,
      follow_up_done: false,
      about: { kind: "contact", id: 11, name: "Sam Carter" },
      added_by_name: null,
    },
  ],
};

const QUIET: Figures = {
  ...FIGURES,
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
  months: MONTHS.map((month) => ({ ...month, revenue: 0, deals: 0 })),
  band: FIGURES.band.map((stage) => ({ ...stage, value: 0, count: 0 })),
  funnel: FIGURES.funnel.map((stage) => ({ ...stage, value: 0, carried: null })),
  follow_ups: { overdue: 0, upcoming: 0, items: [] },
  recent: [],
};

function section(name: string) {
  return within(screen.getByRole("region", { name }));
}

function show(routes: Record<string, unknown>) {
  const calls = mockApi(routes);
  const view = renderApp(<Dashboard />);
  return { calls, ...view };
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"], now: TODAY });
});

afterEach(() => {
  vi.useRealTimers();
});

describe("the dashboard", () => {
  it("sums up what's overdue and late in one line", async () => {
    show({ "GET /dashboard": FIGURES });
    expect((await screen.findByTestId("summary")).textContent).toBe("2 follow-ups overdue and 1 deal running late.");
  });

  it("says when nothing is overdue or late", async () => {
    show({ "GET /dashboard": { ...QUIET, overdue_follow_ups: 1 } });
    expect((await screen.findByTestId("summary")).textContent).toBe("1 follow-up overdue and no deals running late.");
  });

  it("shows revenue won this month and last, linking to the won deals", async () => {
    show({ "GET /dashboard": FIGURES });

    expect((await screen.findByTestId("revenue-this-month")).textContent).toBe("$18,000");
    expect(screen.getByTestId("revenue-last-month").textContent).toBe("November $52,000");
    const revenue = section("Revenue won");
    expect(revenue.getByText("Revenue won in December")).toBeTruthy();
    expect(revenue.getByRole("link").getAttribute("href")).toBe("/deals?stage=won&sort=close_date&dir=desc");
    expect(revenue.getByRole("img", { name: /Revenue won per month/ })).toBeTruthy();
  });

  it("shows the open pipeline and expected revenue, linking to the Pipeline", async () => {
    show({ "GET /dashboard": FIGURES });

    const strip = within(await screen.findByRole("region", { name: "Open pipeline" }));
    const pipeline = strip.getByRole("link", { name: /^Open pipeline/ });
    expect(pipeline.textContent).toBe("Open pipeline$164,0004 open deals");
    expect(pipeline.getAttribute("href")).toBe("/pipeline");
    const expected = strip.getByRole("link", { name: /^Expected revenue/ });
    expect(expected.textContent).toBe("Expected revenue$49,20030% of open pipeline");
    expect(expected.getAttribute("href")).toBe("/pipeline");
    expect(strip.getByTestId("pipeline-band")).toBeTruthy();
  });

  it("shows deals won this month and last, with the chart and funnel", async () => {
    show({ "GET /dashboard": FIGURES });

    expect((await screen.findByTestId("deals-this-month")).textContent).toBe("1");
    expect(screen.getByTestId("deals-last-month").textContent).toBe("November 2");
    const won = section("Deals won");
    expect(won.getByRole("link", { name: "Deals won in December" }).getAttribute("href")).toBe(
      "/deals?stage=won&sort=close_date&dir=desc",
    );
    expect(won.getByRole("img", { name: /Deals won per month/ })).toBeTruthy();
    expect(section("Sales funnel").getByRole("img", { name: /Sales funnel/ })).toBeTruthy();
  });

  it("lists follow-ups with what they're about, overdue ones marked", async () => {
    show({ "GET /dashboard": FIGURES });

    expect((await screen.findByTestId("follow-up-counts")).textContent).toBe("2 overdue, 1 upcoming");
    const rows = screen.getAllByTestId("follow-up").map((row) => within(row));
    expect(rows).toHaveLength(3);

    expect(rows[0].getByText("Send the revised quote")).toBeTruthy();
    expect(rows[0].getByRole("link", { name: "Annual support" }).getAttribute("href")).toBe("/deals/5");
    expect(rows[0].getByText("Overdue")).toBeTruthy();
    expect(rows[0].getByText("Dec 1")).toBeTruthy();

    expect(rows[1].getByRole("link", { name: "Sam Carter" }).getAttribute("href")).toBe("/contacts/11");

    expect(rows[2].queryByText("Overdue")).toBeNull();
    expect(rows[2].getByText("Today")).toBeTruthy();
  });

  it("ticks a follow-up done, which takes it off the list", async () => {
    let figures = FIGURES;
    const { calls } = show({
      "GET /dashboard": () => ({ body: figures }),
      "PATCH /activities/21": () => {
        const items = FIGURES.follow_ups.items.filter((item) => item.id !== 21);
        figures = { ...FIGURES, follow_ups: { overdue: 1, upcoming: 1, items } };
        return { body: { id: 21, follow_up_done: true } };
      },
    });
    await screen.findAllByTestId("follow-up");

    await user().click(screen.getByRole("checkbox", { name: "Mark Send the revised quote done" }));

    await waitFor(() => expect(screen.queryByText("Send the revised quote")).toBeNull());
    expect(screen.getByTestId("follow-up-counts").textContent).toBe("1 overdue, 1 upcoming");
    expect(calls).toContainEqual({ method: "PATCH", path: "/activities/21", body: { follow_up_done: true } });
  });

  it("lists recent activity with links and times", async () => {
    show({ "GET /dashboard": FIGURES });

    const entries = (await screen.findAllByTestId("recent-entry")).map((entry) => within(entry));
    expect(entries).toHaveLength(2);
    expect(entries[0].getByText("Moved from Proposal to Negotiation")).toBeTruthy();
    expect(entries[0].getByRole("link", { name: "Annual support" }).getAttribute("href")).toBe("/deals/5");
    expect(entries[0].getByText("Dec 7, 3:20 PM")).toBeTruthy();
    expect(entries[1].getByText("Called about the renewal")).toBeTruthy();
    expect(entries[1].getByRole("link", { name: "Sam Carter" }).getAttribute("href")).toBe("/contacts/11");
  });

  it("says what will appear before there's anything to show", async () => {
    show({ "GET /dashboard": QUIET });

    expect((await screen.findByTestId("summary")).textContent).toBe("No follow-ups overdue and no deals running late.");
    expect(section("Revenue won").getByText("Revenue will show here once you've won a deal.")).toBeTruthy();
    expect(section("Revenue won").queryByRole("img")).toBeNull();
    expect(section("Deals won").getByText("Wins will show here month by month.")).toBeTruthy();
    expect(section("Sales funnel").getByText("Deals will show here once you've added some.")).toBeTruthy();
    expect(section("Follow-ups").getByText("No follow-ups due.")).toBeTruthy();
    expect(section("Recent activity").getByText("Nothing has happened yet.")).toBeTruthy();
    expect(screen.getByTestId("revenue-this-month").textContent).toBe("$0");
  });

  it("names the months from the figures' own day", async () => {
    show({ "GET /dashboard": { ...FIGURES, today: "2027-01-01" } });
    expect(await screen.findByText("Revenue won in January")).toBeTruthy();
    expect(screen.getByTestId("revenue-last-month").textContent).toBe("December $52,000");
  });

  it("shows no figures when they can't be read, and offers Try again", async () => {
    let fail = true;
    show({ "GET /dashboard": () => (fail ? FAILED : { body: FIGURES }) });

    expect(await screen.findByText("Couldn't load this.")).toBeTruthy();
    expect(screen.queryByTestId("summary")).toBeNull();
    expect(screen.queryByTestId("revenue-this-month")).toBeNull();

    fail = false;
    await user().click(screen.getByRole("button", { name: "Try again" }));
    expect((await screen.findByTestId("revenue-this-month")).textContent).toBe("$18,000");
  });

  it("keeps the figures when a later read fails, and says so", async () => {
    let fail = false;
    const { client } = show({ "GET /dashboard": () => (fail ? FAILED : { body: FIGURES }) });
    await screen.findByTestId("summary");

    fail = true;
    await client.refetchQueries({ queryKey: ["dashboard"] });

    expect(await screen.findByText("Couldn't refresh this, so it may be out of date.")).toBeTruthy();
    expect(screen.getByTestId("revenue-this-month").textContent).toBe("$18,000");
  });
});
