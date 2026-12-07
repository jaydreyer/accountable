import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, test, vi } from "vitest";
import { jsonResponse, makeActivity, mockFetch, Providers } from "../test/fixtures";
import { Timeline } from "./Timeline";

const realFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = realFetch;
});

const local = (y: number, m: number, d: number, h: number, min: number) => new Date(y, m - 1, d, h, min).toISOString();

const activities = [
  makeActivity({ id: "a1", type: "note", description: "Oldest note", occurred_at: local(2026, 11, 1, 9, 0) }),
  makeActivity({
    id: "a2",
    type: "stage_change",
    description: "Moved from Qualified to Proposal",
    occurred_at: local(2026, 11, 20, 10, 0),
    from_stage: "qualified",
    to_stage: "proposal",
  }),
  makeActivity({
    id: "a3",
    type: "call",
    description: "Newest call",
    occurred_at: local(2026, 12, 5, 15, 30),
    follow_up_date: "2026-12-03",
  }),
  makeActivity({ id: "a4", type: "email", description: "Sent the proposal", occurred_at: local(2026, 11, 25, 8, 0), contact_id: null, contact_name: null }),
];

function setup(onEdit = vi.fn()) {
  render(
    <Providers>
      <Timeline activities={activities} context="deal" today="2026-12-06" onEdit={onEdit} />
    </Providers>,
  );
  return screen.getAllByTestId("timeline-entry");
}

describe("Timeline", () => {
  test("[R4] entries are newest first", () => {
    expect(setup().map((e) => within(e).getByText(/note|call|proposal|Moved/i).textContent)).toEqual([
      "Newest call",
      "Sent the proposal",
      "Moved from Qualified to Proposal",
      "Oldest note",
    ]);
  });

  test("[R4][A1] each of the four types has its own icon", () => {
    const entries = setup();
    expect(entries.map((e) => within(e).getByRole("img").getAttribute("aria-label"))).toEqual(["Call", "Email", "Stage change", "Note"]);
  });

  test("[R4][G5] each entry shows its date and time", () => {
    const entries = setup();
    expect(within(entries[0]).getByText("Dec 5, 2026, 3:30 PM")).toBeInTheDocument();
  });

  test("[R4][A3] a follow-up shows its date, its done box, and Overdue when past", () => {
    const entries = setup();
    expect(within(entries[0]).getByText("Dec 3, 2026")).toBeInTheDocument();
    expect(within(entries[0]).getByText("Overdue")).toBeInTheDocument();
    expect(within(entries[0]).getByRole("checkbox", { name: "Done" })).not.toBeChecked();
  });

  test("[R5][S3] stage changes have no edit or delete; other entries do", async () => {
    const onEdit = vi.fn();
    const entries = setup(onEdit);
    expect(within(entries[2]).queryByRole("button")).toBeNull();
    await userEvent.click(within(entries[0]).getByRole("button", { name: "Edit “Newest call”" }));
    expect(onEdit).toHaveBeenCalledWith(expect.objectContaining({ id: "a3" }));
    expect(within(entries[3]).getByRole("button", { name: "Delete “Oldest note”" })).toBeInTheDocument();
  });

  test("[R5][A3] ticking Done saves the follow-up as done", async () => {
    const calls = mockFetch((_m, _p, body) => jsonResponse(makeActivity({ id: "a3", ...(body as object) })));
    const entries = setup();
    await userEvent.click(within(entries[0]).getByRole("checkbox", { name: "Done" }));
    await waitFor(() => expect(calls.some((c) => c.method === "PATCH")).toBe(true));
    expect(calls.find((c) => c.method === "PATCH")).toMatchObject({ path: "/activities/a3", body: { is_follow_up_done: true } });
  });

  test("[R4] an entry with no contact still shows", () => {
    const entries = setup();
    expect(within(entries[1]).getByText("Sent the proposal")).toBeInTheDocument();
    expect(within(entries[1]).queryByRole("link")).toBeNull();
  });
});
