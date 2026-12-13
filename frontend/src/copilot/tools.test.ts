import { describe, expect, it } from "vitest";

import { META, mockApi } from "../test-utils";
import { MOST_ROWS, Refusal, TOOLS, cardFor, checkCall, runChange, runRead, trimmed } from "./tools";

const signal = new AbortController().signal;

function deal(id: number, values: Record<string, unknown> = {}) {
  return {
    id,
    name: `Deal ${id}`,
    organization_id: 1,
    organization_name: "Acme",
    main_contact_id: 4,
    main_contact_name: "Sam Carter",
    stage: "proposal",
    value: 12000,
    probability: 40,
    expected_revenue: 4800,
    close_date: "2026-11-15",
    position: 0,
    ...values,
  };
}

const ACME_RENEWAL = deal(7, { name: "Acme renewal" });
const SAM = { id: 4, name: "Sam Carter", status: "lead", organization_id: 1 };

describe("checking a call against the list (J23)", () => {
  it("accepts a call that fits", () => {
    const call = checkCall("list_deals", '{"stages": ["won"], "close_from": "2026-11-01"}');
    expect(call.tool.name).toBe("list_deals");
    expect(call.values).toEqual({ stages: ["won"], close_from: "2026-11-01" });
  });

  it("leaves out an argument sent as null, as models often do", () => {
    expect(checkCall("list_deals", '{"organization_id": null}').values).toEqual({});
  });

  it.each([
    ["delete_deal", '{"deal_id": 1}', "There's no tool called delete_deal."],
    ["get_deal", "{}", "get_deal needs deal_id."],
    ["get_deal", '{"deal_id": 1, "sql": "drop"}', "get_deal has no argument called sql."],
    ["get_deal", '{"deal_id": "7"}', "deal_id must be a whole number."],
    ["get_deal", '{"deal_id": 1.5}', "deal_id must be a whole number."],
    [
      "move_deal",
      '{"deal_id": 1, "stage": "gone"}',
      "stage must be one of new, qualified, proposal, negotiation, won, lost.",
    ],
    ["list_deals", '{"stages": "won"}', "stages must be a list."],
    [
      "list_deals",
      '{"stages": ["won", "nowhere"]}',
      "stages must be one of new, qualified, proposal, negotiation, won, lost.",
    ],
    ["list_deals", '{"close_from": "November"}', "close_from must be a date, YYYY-MM-DD."],
    ["list_bills", '{"paid": "yes"}', "paid must be true or false."],
    ["search", '{"q": 5}', "q must be text."],
    ["get_deal", "not json", "The arguments aren't JSON."],
    ["get_deal", "[1]", "The arguments must be an object."],
  ])("refuses %s with %s", (name, argumentsText, message) => {
    expect(() => checkCall(name, argumentsText)).toThrow(new Refusal(message));
  });

  it("has no tool that deletes, and no change outside the CRM", () => {
    for (const tool of TOOLS) {
      expect(tool.method).not.toBe("DELETE");
      if (tool.change) expect(tool.path).toMatch(/^\/(organizations|contacts|deals|activities)/);
    }
  });
});

describe("reading (J6, J24)", () => {
  it("narrows a list by its filters in the browser, from one call to its route", async () => {
    const calls = mockApi({
      "GET /deals": [
        deal(1, { stage: "proposal", close_date: "2026-11-03" }),
        deal(2, { stage: "won", close_date: "2026-11-10" }),
        deal(3, { stage: "negotiation", close_date: "2026-12-01" }),
        deal(4, { stage: "new", close_date: "2026-10-31" }),
      ],
    });
    const { reply, words } = await runRead(
      checkCall(
        "list_deals",
        '{"stages": ["proposal", "negotiation", "new"], "close_from": "2026-11-01", "close_to": "2026-11-30"}',
      ),
      signal,
    );
    expect(calls).toEqual([{ method: "GET", path: "/deals", body: undefined }]);
    expect(reply).toEqual({ matched: 1, rows: [expect.objectContaining({ id: 1, name: "Deal 1" })] });
    expect(words).toBe("Listed deals: 1");
  });

  it("finds rows by a dotted field and by part of a name, in any case", async () => {
    mockApi({
      "GET /invoices": [
        { id: 1, number: "INV-1", organization: { id: 2, name: "Acme" }, total_cents: 100 },
        { id: 2, number: "INV-2", organization: { id: 3, name: "Harbor" }, total_cents: 100 },
      ],
      "GET /organizations": [
        { id: 1, name: "Acme Corp" },
        { id: 2, name: "Harbor & Pine" },
      ],
    });
    const invoices = await runRead(checkCall("list_invoices", '{"organization_id": 3}'), signal);
    expect(invoices.reply).toEqual({ matched: 1, rows: [expect.objectContaining({ id: 2 })] });
    const organizations = await runRead(checkCall("list_organizations", '{"name": "harbor"}'), signal);
    expect(organizations.reply).toEqual({ matched: 1, rows: [{ id: 2, name: "Harbor & Pine" }] });
  });

  it("tells paid bills from unpaid by whether they have a paid date", async () => {
    mockApi({
      "GET /bills": [
        { id: 1, paid_on: null },
        { id: 2, paid_on: "2026-10-01" },
      ],
    });
    const unpaid = await runRead(checkCall("list_bills", '{"paid": false}'), signal);
    expect(unpaid.reply).toEqual({ matched: 1, rows: [{ id: 1, paid_on: null }] });
  });

  it(`gives at most ${MOST_ROWS} rows, with the count of all that matched`, async () => {
    mockApi({ "GET /deals": Array.from({ length: 120 }, (_, index) => deal(index + 1)) });
    const { reply, words } = await runRead(checkCall("list_deals", "{}"), signal);
    const { matched, rows } = reply as { matched: number; rows: unknown[] };
    expect(matched).toBe(120);
    expect(rows).toHaveLength(MOST_ROWS);
    expect(words).toBe("Listed deals: 120");
  });

  it("fills a record's id into its route, and says what it read", async () => {
    const calls = mockApi({ "GET /deals/7": ACME_RENEWAL, "GET /search?q=harbor+pine": { deals: [] } });
    expect((await runRead(checkCall("get_deal", '{"deal_id": 7}'), signal)).words).toBe("Read Acme renewal");
    await runRead(checkCall("search", '{"q": "harbor pine"}'), signal);
    expect(calls.map(({ path }) => path)).toEqual(["/deals/7", "/search?q=harbor+pine"]);
  });

  it("gives money in dollars, as the app shows it, and leaves out what no answer needs", () => {
    expect(
      trimmed({
        total_cents: 125050,
        owed: { cents: 1 },
        due: { total_cents: "990" },
        position: 3,
        lines: [{ unit_price_cents: 5 }],
      }),
    ).toEqual({
      total_dollars: 1250.5,
      owed: { cents: 1 },
      due: { total_dollars: 9.9 },
      lines: [{ unit_price_dollars: 0.05 }],
    });
  });
});

describe("a change's card (J10)", () => {
  it("names the deal and its stages for a move, and reads nothing else", async () => {
    const calls = mockApi({ "GET /deals/7": ACME_RENEWAL, "GET /meta": META });
    const card = await cardFor(checkCall("move_deal", '{"deal_id": 7, "stage": "negotiation"}'), signal);
    expect(card).toEqual({ title: "Move Acme renewal from Proposal to Negotiation.", lines: [], notes: [] });
    expect(calls.every(({ method }) => method === "GET")).toBe(true);
  });

  it("says what else a move to Won changes", async () => {
    mockApi({ "GET /deals/7": ACME_RENEWAL, "GET /meta": META, "GET /contacts/4": SAM });
    const card = await cardFor(checkCall("move_deal", '{"deal_id": 7, "stage": "won"}'), signal);
    expect(card.notes).toEqual(["Close date set to today.", "Sam Carter becomes a customer."]);
  });

  it("leaves out the customer line when the main contact already is one, and Lost only sets the date", async () => {
    mockApi({ "GET /deals/7": ACME_RENEWAL, "GET /meta": META, "GET /contacts/4": { ...SAM, status: "customer" } });
    expect((await cardFor(checkCall("move_deal", '{"deal_id": 7, "stage": "won"}'), signal)).notes).toEqual([
      "Close date set to today.",
    ]);
    expect((await cardFor(checkCall("move_deal", '{"deal_id": 7, "stage": "lost"}'), signal)).notes).toEqual([
      "Close date set to today.",
    ]);
  });

  it("lists each changed field of an edit from what to what, with names for ids", async () => {
    mockApi({
      "GET /deals/7": ACME_RENEWAL,
      "GET /organizations/1": { id: 1, name: "Acme" },
      "GET /organizations/2": { id: 2, name: "Harbor & Pine" },
    });
    const card = await cardFor(
      checkCall("edit_deal", '{"deal_id": 7, "value": 15000, "organization_id": 2, "close_date": "2026-11-15"}'),
      signal,
    );
    expect(card.title).toBe("Change deal Acme renewal.");
    // The close date doesn't change, so it isn't listed.
    expect(card.lines).toEqual([
      { label: "Value", from: "$12,000", to: "$15,000", mono: true },
      { label: "Organization", from: "Acme", to: "Harbor & Pine", mono: false },
    ]);
  });

  it("lists a new record's fields", async () => {
    mockApi({ "GET /organizations/1": { id: 1, name: "Acme" } });
    const card = await cardFor(checkCall("add_contact", '{"name": "Lee Park", "organization_id": 1}'), signal);
    expect(card).toEqual({
      title: "Add contact Lee Park.",
      lines: [
        { label: "Name", to: "Lee Park", mono: false },
        { label: "Organization", to: "Acme", mono: false },
      ],
      notes: [],
    });
  });

  it("finds an activity on its deal's timeline for its old values", async () => {
    mockApi({
      "GET /deals/7/timeline?limit=500": {
        total: 2,
        entries: [
          { kind: "stage_change", id: 12, description: "Moved" },
          {
            kind: "activity",
            id: 12,
            type: "call",
            description: "Call back",
            follow_up_date: "2026-11-02",
            follow_up_done: false,
          },
        ],
      },
    });
    const card = await cardFor(
      checkCall("edit_activity", '{"activity_id": 12, "deal_id": 7, "follow_up_done": true}'),
      signal,
    );
    expect(card.title).toBe('Change activity "Call back".');
    expect(card.lines).toEqual([{ label: "Follow-up done", from: "Not done", to: "Done", mono: false }]);
  });

  it("refuses an activity it can't find", async () => {
    mockApi({ "GET /contacts/4/timeline?limit=500": { total: 0, entries: [] } });
    await expect(cardFor(checkCall("edit_activity", '{"activity_id": 12, "contact_id": 4}'), signal)).rejects.toThrow(
      "That activity isn't on that record's timeline.",
    );
    await expect(cardFor(checkCall("edit_activity", '{"activity_id": 12}'), signal)).rejects.toThrow(
      "Name the deal or the contact the activity is on.",
    );
  });
});

describe("making a change (J12)", () => {
  it("sends a move through the deal form's route, with the stage alone", async () => {
    const calls = mockApi({ "PATCH /deals/7": () => ({ body: { ...ACME_RENEWAL, stage: "negotiation" } }) });
    const { words } = await runChange(checkCall("move_deal", '{"deal_id": 7, "stage": "negotiation"}'), signal);
    expect(calls).toEqual([{ method: "PATCH", path: "/deals/7", body: { stage: "negotiation" } }]);
    expect(words).toBe("Moved Acme renewal to Negotiation");
  });

  it("leaves out the ids that only find the record", async () => {
    const calls = mockApi({ "PATCH /activities/12": { id: 12, description: "Call back" } });
    await runChange(checkCall("edit_activity", '{"activity_id": 12, "deal_id": 7, "follow_up_done": true}'), signal);
    expect(calls).toEqual([{ method: "PATCH", path: "/activities/12", body: { follow_up_done: true } }]);
  });

  it("adds a record with a POST", async () => {
    const calls = mockApi({ "POST /organizations": { id: 9, name: "Elm Street Bakery" } });
    const { words } = await runChange(checkCall("add_organization", '{"name": "Elm Street Bakery"}'), signal);
    expect(calls).toEqual([{ method: "POST", path: "/organizations", body: { name: "Elm Street Bakery" } }]);
    expect(words).toBe("Added Elm Street Bakery");
  });
});
