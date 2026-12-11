import { screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { META, mockApi, renderApp, user, SAMPLE } from "../../test-utils";
import type { Deal, Stage } from "../queries";
import { Pipeline } from "./Pipeline";

const TODAY = new Date(2026, 11, 8, 10, 0);
const FAILED = { status: 500, body: { detail: "Something went wrong." } };

function deal(id: number, stage: Stage, value: number, probability: number): Deal {
  return {
    ...SAMPLE,
    id,
    name: `Deal ${id}`,
    organization_id: 1,
    organization_name: "Harbor & Pine",
    main_contact_id: 11,
    main_contact_name: "Sam Carter",
    stage,
    value,
    probability,
    expected_revenue: Math.round((value * probability) / 100),
    close_date: "2026-12-20",
    position: id,
  };
}

const DEALS = [
  deal(1, "new", 10000, 5),
  deal(2, "proposal", 30000, 40),
  deal(3, "won", 50000, 100),
  deal(4, "lost", 7000, 0),
];

const READS = { "GET /meta": META, "GET /organizations": [], "GET /contacts": [] };

function show(routes: Record<string, unknown>) {
  mockApi({ ...READS, ...routes });
  return renderApp(<Pipeline />);
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"], now: TODAY });
});

afterEach(() => {
  vi.useRealTimers();
});

describe("the pipeline", () => {
  it("totals the open deals only, and shows a column per stage", async () => {
    show({ "GET /deals": DEALS });

    expect((await screen.findByTestId("board-value")).textContent).toBe("$40,000");
    expect(screen.getByTestId("board-expected").textContent).toBe("$12,500");
    expect(screen.getAllByRole("region").map((column) => column.getAttribute("aria-label"))).toEqual([
      "New",
      "Qualified",
      "Proposal",
      "Negotiation",
      "Won",
      "Lost",
    ]);
    expect(screen.queryByText("No deals yet. Add the first one.")).toBeNull();
  });

  it("invites the first deal when there are none", async () => {
    show({ "GET /deals": [] });

    expect(await screen.findByText("No deals yet. Add the first one.")).toBeTruthy();
    expect(screen.getByTestId("board-value").textContent).toBe("$0");
  });

  it("opens the deal form from a column", async () => {
    show({ "GET /deals": DEALS });
    await screen.findByTestId("board-value");

    await user().click(screen.getByRole("button", { name: "Add deal to Proposal" }));

    const dialog = within(await screen.findByRole("dialog"));
    expect(dialog.getByRole("heading", { name: "Add deal" })).toBeTruthy();
    expect(dialog.getByText("Proposal")).toBeTruthy();

    await user().click(dialog.getByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });

  it("shows no totals or board when the deals can't be read, and offers Try again", async () => {
    let fail = true;
    show({ "GET /deals": () => (fail ? FAILED : { body: DEALS }) });

    expect(await screen.findByText("Couldn't load this.")).toBeTruthy();
    expect(screen.queryByTestId("board-value")).toBeNull();
    expect(screen.queryByRole("region", { name: "New" })).toBeNull();

    fail = false;
    await user().click(screen.getByRole("button", { name: "Try again" }));
    expect((await screen.findByTestId("board-value")).textContent).toBe("$40,000");
  });
});
