import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, test, vi } from "vitest";
import { jsonResponse, makeActivity, mockFetch, Providers } from "../../test/fixtures";
import { ActivityForm, activitySchema } from "./ActivityForm";

const realFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = realFetch;
  vi.useRealTimers();
});

describe("ActivityForm", () => {
  test("[A1] offers note, call and email, starting at note", () => {
    mockFetch(() => jsonResponse({}));
    render(
      <Providers>
        <ActivityForm open onClose={() => {}} target={{ deal_id: "d1" }} />
      </Providers>,
    );
    const radios = screen.getAllByRole("radio");
    expect(radios.map((r) => r.parentElement?.textContent)).toEqual(["Note", "Call", "Email"]);
    expect(screen.getByRole("radio", { name: "Note" })).toBeChecked();
  });

  test("[A1] when it happened defaults to now", () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(2026, 11, 6, 15, 30));
    mockFetch(() => jsonResponse({}));
    render(
      <Providers>
        <ActivityForm open onClose={() => {}} target={{ deal_id: "d1" }} />
      </Providers>,
    );
    expect(screen.getByLabelText("When it happened")).toHaveValue("2026-12-06T15:30");
  });

  test("[A1] the follow-up date is optional and a description is required", async () => {
    expect(activitySchema.safeParse({ type: "call", description: "Rang Ada", occurred_at: "2026-12-06T15:30", follow_up_date: "" }).success).toBe(true);
    const calls = mockFetch((method, _path, body) => jsonResponse(makeActivity(body as never), method === "POST" ? 201 : 200));
    render(
      <Providers>
        <ActivityForm open onClose={() => {}} target={{ deal_id: "d1", contact_id: "c1" }} />
      </Providers>,
    );
    await userEvent.click(screen.getByRole("button", { name: "Log activity" }));
    expect(await screen.findByText("Description is required")).toBeInTheDocument();
    expect(calls).toHaveLength(0);

    await userEvent.click(screen.getByRole("radio", { name: "Call" }));
    await userEvent.type(screen.getByLabelText("Description"), "Rang Ada about the pilot");
    await userEvent.click(screen.getByRole("button", { name: "Log activity" }));
    await waitFor(() => expect(calls.filter((c) => c.method === "POST")).toHaveLength(1));
    expect(calls[0].body).toMatchObject({ type: "call", description: "Rang Ada about the pilot", follow_up_date: null, deal_id: "d1", contact_id: "c1" });
  });
});
