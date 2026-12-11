import { screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { mockApi, renderApp, user } from "../test-utils";
import type { SearchReply } from "./queries";
import { Search, searchGroups } from "./Search";

const LABEL = "Search organizations, contacts and deals";

const REPLY: SearchReply = {
  organizations: { total: 1, matches: [{ id: 1, name: "Harbor & Pine", industry: "Hospitality" }] },
  contacts: { total: 1, matches: [{ id: 11, name: "Sam Harbison", organization_name: "Northwind Supply" }] },
  deals: {
    total: 1,
    matches: [
      { id: 5, name: "Harbor & Pine renewal", organization_name: "Harbor & Pine", value: 36000, stage: "proposal" },
    ],
  },
};

describe("the top-bar search", () => {
  it("asks the backend once typing pauses, then shows each group's matches with their details", async () => {
    const calls = mockApi({ "GET /search?q=harb": REPLY });
    renderApp(<Search />);
    await user().type(screen.getByRole("combobox", { name: LABEL }), "harb");

    const list = within(await screen.findByRole("listbox"));
    expect(await list.findByText("Sam Harbison")).toBeTruthy();
    expect(list.getByText("Hospitality")).toBeTruthy();
    expect(list.getByText("Northwind Supply")).toBeTruthy();
    expect(list.getByText("$36,000")).toBeTruthy();
    expect(list.getByText("Proposal")).toBeTruthy();
    expect(calls.map((call) => call.path)).toEqual(["/search?q=harb"]);
  });

  it("says a failed search failed", async () => {
    mockApi({ "GET /search?q=harb": () => ({ status: 500, body: { detail: "Something went wrong." } }) });
    renderApp(<Search />);
    await user().type(screen.getByRole("combobox", { name: LABEL }), "harb");
    await waitFor(() => expect(screen.getByText("Couldn't search. Try again.")).toBeTruthy());
  });

  it("never asks about blank text", async () => {
    const calls = mockApi({});
    renderApp(<Search />);
    await user().type(screen.getByRole("combobox", { name: LABEL }), "   ");
    await new Promise((resolve) => setTimeout(resolve, 200));
    expect(calls).toEqual([]);
  });
});

describe("searchGroups", () => {
  it("links Search all to each table, searched for the same text", () => {
    const groups = searchGroups("harb & co", REPLY).groups;
    expect(groups.map((group) => group.heading)).toEqual(["Organizations", "Contacts", "Deals"]);
    expect(groups.map((group) => group.searchAll)).toEqual([
      "/organizations?q=harb+%26+co",
      "/contacts?q=harb+%26+co",
      "/deals?q=harb+%26+co",
    ]);
    expect(groups[2].matches[0].to).toBe("/deals/5");
  });
});
