import { screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { mockApi, renderApp, user } from "../test-utils";
import type { TimelineEntry } from "./queries";
import { Timeline } from "./Timeline";

const FIRST_PAGE = "GET /deals/7/timeline?limit=50&offset=0";

const CALL: TimelineEntry = {
  kind: "activity",
  id: 1,
  at: "2026-10-30T15:20:00Z",
  type: "call",
  description: "Called about the renewal",
  follow_up_date: null,
  follow_up_done: false,
  about: { kind: "deal", id: 7, name: "Annual support" },
  added_by_name: null,
};

function show(logTo?: { deal_id: number }) {
  mockApi({ [FIRST_PAGE]: { entries: [CALL], total: 1 } });
  renderApp(<Timeline kind="deals" id={7} logTo={logTo} empty="Nothing logged yet." />);
}

async function cancel() {
  await user().click(within(screen.getByRole("dialog")).getByRole("button", { name: "Cancel" }));
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
}

describe("the timeline's dialogs", () => {
  it("opens Log activity, and closes it again", async () => {
    show({ deal_id: 7 });
    await screen.findByText("Called about the renewal");
    await user().click(screen.getByRole("button", { name: "Log activity" }));

    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByRole("heading", { name: "Log activity" })).toBeTruthy();
    await cancel();
  });

  it("has no Log activity where there's nowhere to log to", async () => {
    show();
    await screen.findByText("Called about the renewal");
    expect(screen.queryByRole("button", { name: "Log activity" })).toBeNull();
  });

  it("opens Edit with the activity filled in, and closes it again", async () => {
    show({ deal_id: 7 });
    await user().click(await screen.findByRole("button", { name: "Edit Called about the renewal" }));

    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByRole("heading", { name: "Edit activity" })).toBeTruthy();
    expect(within(dialog).getByDisplayValue("Called about the renewal")).toBeTruthy();
    await cancel();
  });

  it("closes the delete dialog without deleting", async () => {
    show({ deal_id: 7 });
    await user().click(await screen.findByRole("button", { name: "Delete Called about the renewal" }));

    await screen.findByRole("alertdialog");
    await user().click(within(screen.getByRole("alertdialog")).getByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
    expect(screen.getByText("Called about the renewal")).toBeTruthy();
  });
});
