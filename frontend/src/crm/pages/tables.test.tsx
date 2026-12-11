import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor, within } from "@testing-library/react";
import type { ReactElement } from "react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { queryDefaults } from "../../App";
import { META, mockApi, user, SAMPLE } from "../../test-utils";
import type { ContactRow, Deal, OrganizationRow } from "../queries";
import { Contacts } from "./Contacts";
import { Deals } from "./Deals";
import { Organizations } from "./Organizations";

const TODAY = new Date(2026, 11, 8, 10, 0);
const FAILED = { status: 500, body: { detail: "Something went wrong." } };

const ORGANIZATIONS: OrganizationRow[] = [
  {
    ...SAMPLE,
    id: 1,
    name: "Harbor & Pine",
    website: "https://harborpine.example",
    industry: "Hospitality",
    notes: null,
    contact_count: 2,
    open_deal_count: 1,
    open_value: 36000,
    last_activity: "2026-11-20",
  },
  {
    ...SAMPLE,
    id: 2,
    name: "Alder Works",
    website: null,
    industry: null,
    notes: null,
    contact_count: 0,
    open_deal_count: 3,
    open_value: 120000,
    last_activity: null,
  },
];

const CONTACTS: ContactRow[] = [
  {
    ...SAMPLE,
    id: 11,
    name: "Sam Carter",
    email: "sam@harborpine.example",
    phone: "555-0100",
    job_title: "Head of operations",
    organization_id: 1,
    organization_name: "Harbor & Pine",
    status: "customer",
    last_activity: "2026-11-20",
  },
  {
    ...SAMPLE,
    id: 12,
    name: "Ana Lopez",
    email: null,
    phone: null,
    job_title: null,
    organization_id: null,
    organization_name: null,
    status: "lead",
    last_activity: null,
  },
  {
    ...SAMPLE,
    id: 13,
    name: "Ben Okafor",
    email: "ben@alder.example",
    phone: null,
    job_title: "Buyer",
    organization_id: 2,
    organization_name: "Alder Works",
    status: "qualified",
    last_activity: null,
  },
];

function deal(id: number, extra: Partial<Deal>): Deal {
  return {
    ...SAMPLE,
    id,
    name: `Deal ${id}`,
    organization_id: 1,
    organization_name: "Harbor & Pine",
    main_contact_id: 11,
    main_contact_name: "Sam Carter",
    stage: "proposal",
    value: 1000,
    probability: 40,
    expected_revenue: 400,
    close_date: "2026-12-20",
    position: id,
    ...extra,
  };
}

const DEALS: Deal[] = [
  deal(5, { name: "Annual support", value: 36000, expected_revenue: 14400, close_date: "2026-12-18" }),
  deal(6, {
    name: "Kitchen refit",
    stage: "won",
    value: 52000,
    probability: 100,
    expected_revenue: 52000,
    close_date: "2026-11-02",
  }),
  deal(7, {
    name: "Overdue pilot",
    stage: "new",
    value: 8000,
    probability: 5,
    expected_revenue: 400,
    close_date: "2026-12-01",
    organization_id: null,
    organization_name: null,
    main_contact_id: null,
    main_contact_name: null,
  }),
];

const LISTS = { "GET /meta": META, "GET /organizations": ORGANIZATIONS, "GET /contacts": CONTACTS };

function Address() {
  const location = useLocation();
  return <output data-testid="address">{location.search}</output>;
}

function showPage(path: string, page: ReactElement) {
  const client = new QueryClient({ defaultOptions: queryDefaults });
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path={path.split("?")[0]} element={page} />
        </Routes>
        <Address />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

function address() {
  return screen.getByTestId("address").textContent;
}

/** The text of each body row's first cell, top to bottom. */
function names() {
  return screen
    .getAllByRole("row")
    .slice(1)
    .map((row) => within(row).getAllByRole("cell")[0].textContent);
}

function rowFor(name: string) {
  return within(screen.getByRole("link", { name }).closest("tr")!);
}

function failing<T>(body: T) {
  const state = { fail: true };
  return { state, handler: () => (state.fail ? FAILED : { body }) };
}

async function dialogTitled(name: string) {
  const dialog = within(await screen.findByRole("dialog"));
  expect(dialog.getByRole("heading", { name })).toBeTruthy();
  return dialog;
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"], now: TODAY });
});

afterEach(() => {
  vi.useRealTimers();
});

describe("the Organizations table", () => {
  function show(path = "/organizations") {
    showPage(path, <Organizations />);
  }

  it("lists organizations by name with their figures", async () => {
    mockApi(LISTS);
    show();

    await screen.findByRole("link", { name: "Harbor & Pine" });
    expect(names()).toEqual(["Alder Works", "Harbor & Pine"]);
    const harbor = rowFor("Harbor & Pine");
    expect(screen.getByRole("link", { name: "Harbor & Pine" }).getAttribute("href")).toBe("/organizations/1");
    expect(harbor.getByRole("link", { name: "harborpine.example" }).getAttribute("href")).toBe(
      "https://harborpine.example",
    );
    expect(harbor.getByText("Hospitality")).toBeTruthy();
    expect(harbor.getByText("$36,000")).toBeTruthy();
    expect(harbor.getByText("Nov 20, 2026")).toBeTruthy();
    expect(rowFor("Alder Works").getByText("$120,000")).toBeTruthy();
  });

  it("sorts by open value, then the other way", async () => {
    mockApi(LISTS);
    show();
    await screen.findByRole("link", { name: "Harbor & Pine" });

    await user().click(screen.getByRole("button", { name: "Open value" }));
    expect(names()).toEqual(["Harbor & Pine", "Alder Works"]);
    expect(address()).toBe("?sort=open_value&dir=asc");
    await user().click(screen.getByRole("button", { name: "Open value" }));
    expect(names()).toEqual(["Alder Works", "Harbor & Pine"]);
  });

  it("searches websites, and sorts a blank last activity last", async () => {
    mockApi(LISTS);
    show();
    await screen.findByRole("link", { name: "Harbor & Pine" });

    await user().click(screen.getByRole("button", { name: "Last activity" }));
    expect(names()).toEqual(["Harbor & Pine", "Alder Works"]);
    await user().click(screen.getByRole("button", { name: "Last activity" }));
    expect(names()).toEqual(["Harbor & Pine", "Alder Works"]);

    await user().type(screen.getByRole("searchbox", { name: "Search organizations" }), "HARBORPINE");
    expect(names()).toEqual(["Harbor & Pine"]);
  });

  it("opening a website doesn't open the organization", async () => {
    mockApi(LISTS);
    show();
    const website = await screen.findByRole("link", { name: "harborpine.example" });
    website.addEventListener("click", (event) => event.preventDefault());
    await user().click(website);
    expect(screen.getByRole("heading", { level: 1, name: "Organizations" })).toBeTruthy();
  });

  it("opens the form to add one, and to edit a row", async () => {
    mockApi(LISTS);
    show();
    await screen.findByRole("link", { name: "Harbor & Pine" });

    await user().click(screen.getByRole("button", { name: "Add organization" }));
    let dialog = await dialogTitled("Add organization");
    expect((dialog.getByLabelText("Name") as HTMLInputElement).value).toBe("");
    await user().click(dialog.getByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());

    await user().click(screen.getByRole("button", { name: "Edit Harbor & Pine" }));
    dialog = await dialogTitled("Edit organization");
    expect((dialog.getByLabelText("Name") as HTMLInputElement).value).toBe("Harbor & Pine");
  });

  it("asks before deleting a row", async () => {
    mockApi({ ...LISTS, "GET /organizations/2/delete-impact": { contacts: 0, deals: 3 } });
    show();
    await screen.findByRole("link", { name: "Alder Works" });

    await user().click(screen.getByRole("button", { name: "Delete Alder Works" }));
    const dialog = within(await screen.findByRole("alertdialog"));
    expect(dialog.getByText("Delete Alder Works?")).toBeTruthy();
    expect(await dialog.findByText(/Its 0 contacts and 3 deals will stay/)).toBeTruthy();
    await user().click(dialog.getByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
  });

  it("invites the first organization when there are none", async () => {
    mockApi({ ...LISTS, "GET /organizations": [] });
    show();

    expect(await screen.findByText("No organizations yet. Add the first one.")).toBeTruthy();
    const addButtons = screen.getAllByRole("button", { name: "Add organization" });
    await user().click(addButtons[addButtons.length - 1]);
    await dialogTitled("Add organization");
  });

  it("offers Try again when the list can't be read", async () => {
    const read = failing(ORGANIZATIONS);
    mockApi({ "GET /organizations": read.handler });
    show();

    expect(await screen.findByText("Couldn't load this.")).toBeTruthy();
    expect(screen.queryByText("No organizations yet. Add the first one.")).toBeNull();
    read.state.fail = false;
    await user().click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByRole("link", { name: "Harbor & Pine" })).toBeTruthy();
  });
});

describe("the Contacts table", () => {
  function show(path = "/contacts") {
    showPage(path, <Contacts />);
  }

  function filter(name: RegExp) {
    return within(screen.getByRole("group", { name: "Filter by status" })).getByRole("button", { name });
  }

  it("lists contacts by name, with None for a blank organization", async () => {
    mockApi(LISTS);
    show();

    await screen.findByRole("link", { name: "Sam Carter" });
    expect(names()).toEqual(["Ana Lopez", "Ben Okafor", "Sam Carter"]);
    expect(screen.getByRole("link", { name: "Sam Carter" }).getAttribute("href")).toBe("/contacts/11");
    const sam = rowFor("Sam Carter");
    expect(sam.getByText("Harbor & Pine")).toBeTruthy();
    expect(sam.getByText("Head of operations")).toBeTruthy();
    expect(sam.getByText("555-0100")).toBeTruthy();
    expect(sam.getByText("Customer")).toBeTruthy();
    expect(sam.getByText("Nov 20, 2026")).toBeTruthy();
    expect(rowFor("Ana Lopez").getByText("None")).toBeTruthy();
  });

  it("sorts status in its own order rather than alphabetically", async () => {
    mockApi(LISTS);
    show();
    await screen.findByRole("link", { name: "Sam Carter" });

    await user().click(screen.getByRole("button", { name: "Status" }));
    expect(names()).toEqual(["Ana Lopez", "Ben Okafor", "Sam Carter"]);
    await user().click(screen.getByRole("button", { name: "Status" }));
    expect(names()).toEqual(["Sam Carter", "Ben Okafor", "Ana Lopez"]);
  });

  it("counts each status and filters by it", async () => {
    mockApi(LISTS);
    show();
    await screen.findByRole("link", { name: "Sam Carter" });

    expect(filter(/^All/).textContent).toBe("All3");
    expect(filter(/^Lead/).textContent).toBe("Lead1");
    expect(filter(/^Qualified/).textContent).toBe("Qualified1");
    expect(filter(/^Customer/).textContent).toBe("Customer1");
    expect(filter(/^All/).getAttribute("aria-pressed")).toBe("true");

    await user().click(filter(/^Customer/));
    expect(names()).toEqual(["Sam Carter"]);
    expect(address()).toBe("?status=customer");
    expect(filter(/^Customer/).getAttribute("aria-pressed")).toBe("true");

    await user().click(filter(/^All/));
    expect(names()).toHaveLength(3);
    expect(address()).toBe("");
  });

  it("filters from the address, and clearing a search with no matches clears the filter too", async () => {
    mockApi(LISTS);
    show("/contacts?status=lead&q=carter");

    expect(await screen.findByText("No contacts match.")).toBeTruthy();
    await user().click(screen.getByRole("button", { name: "Clear search" }));
    expect(await screen.findByRole("link", { name: "Sam Carter" })).toBeTruthy();
    expect(names()).toHaveLength(3);
    expect(address()).toBe("");
  });

  it("searches as you type, across organization and job title", async () => {
    mockApi(LISTS);
    show();
    await screen.findByRole("link", { name: "Sam Carter" });

    await user().type(screen.getByRole("searchbox", { name: "Search contacts" }), "alder");
    expect(names()).toEqual(["Ben Okafor"]);
  });

  it("opens the form to add one, and to edit a row", async () => {
    mockApi(LISTS);
    show();
    await screen.findByRole("link", { name: "Sam Carter" });

    await user().click(screen.getByRole("button", { name: "Add contact" }));
    let dialog = await dialogTitled("Add contact");
    await user().click(dialog.getByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());

    await user().click(screen.getByRole("button", { name: "Edit Ana Lopez" }));
    dialog = await dialogTitled("Edit contact");
    expect((dialog.getByLabelText("Name") as HTMLInputElement).value).toBe("Ana Lopez");
  });

  it("asks before deleting a row", async () => {
    mockApi({ ...LISTS, "GET /contacts/12/delete-impact": { deals: 0, activities: 2 } });
    show();
    await screen.findByRole("link", { name: "Ana Lopez" });

    await user().click(screen.getByRole("button", { name: "Delete Ana Lopez" }));
    const dialog = within(await screen.findByRole("alertdialog"));
    expect(dialog.getByText("Delete Ana Lopez?")).toBeTruthy();
    expect(await dialog.findByText(/2 activities logged on this contact will be deleted/)).toBeTruthy();
    await user().click(dialog.getByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
  });

  it("sorts by last activity, blanks last either way", async () => {
    mockApi({
      ...LISTS,
      "GET /contacts": CONTACTS.map((row) => (row.id === 13 ? { ...row, last_activity: "2026-12-02" } : row)),
    });
    show();
    await screen.findByRole("link", { name: "Sam Carter" });

    await user().click(screen.getByRole("button", { name: "Last activity" }));
    expect(names()).toEqual(["Sam Carter", "Ben Okafor", "Ana Lopez"]);
    await user().click(screen.getByRole("button", { name: "Last activity" }));
    expect(names()).toEqual(["Ben Okafor", "Sam Carter", "Ana Lopez"]);
  });

  it("invites the first contact when there are none", async () => {
    mockApi({ ...LISTS, "GET /contacts": [] });
    show();

    expect(await screen.findByText("No contacts yet. Add the first one.")).toBeTruthy();
    expect(filter(/^All/).textContent).toBe("All0");
    const addButtons = screen.getAllByRole("button", { name: "Add contact" });
    await user().click(addButtons[addButtons.length - 1]);
    await dialogTitled("Add contact");
  });

  it("offers Try again when the list can't be read, and shows no counts", async () => {
    const read = failing(CONTACTS);
    mockApi({ ...LISTS, "GET /contacts": read.handler });
    show();

    expect(await screen.findByText("Couldn't load this.")).toBeTruthy();
    expect(filter(/^All/).textContent).toBe("All");
    read.state.fail = false;
    await user().click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByRole("link", { name: "Sam Carter" })).toBeTruthy();
  });
});

describe("the Deals table", () => {
  function show(path = "/deals") {
    showPage(path, <Deals />);
  }

  it("lists deals by close date with their figures", async () => {
    mockApi({ ...LISTS, "GET /deals": DEALS });
    show();

    await screen.findByRole("link", { name: "Annual support" });
    expect(names()).toEqual(["Kitchen refit", "Overdue pilot", "Annual support"]);
    expect(screen.getByRole("link", { name: "Annual support" }).getAttribute("href")).toBe("/deals/5");

    const open = rowFor("Annual support");
    expect(open.getByText("Harbor & Pine")).toBeTruthy();
    expect(open.getByText("Sam Carter")).toBeTruthy();
    expect(open.getByText("Proposal")).toBeTruthy();
    expect(open.getByText("$36,000")).toBeTruthy();
    expect(open.getByText("40%")).toBeTruthy();
    expect(open.getByText("$14,400")).toBeTruthy();
    expect(open.getByText("Dec 18, 2026")).toBeTruthy();
    expect(open.queryByText("Late")).toBeNull();

    const won = rowFor("Kitchen refit");
    expect(won.getByText("Won")).toBeTruthy();
    expect(won.getAllByText("$52,000")).toHaveLength(1);
    expect(won.queryByText("Late")).toBeNull();

    const late = rowFor("Overdue pilot");
    expect(late.getByText("Late")).toBeTruthy();
    expect(late.getAllByText("None")).toHaveLength(2);
  });

  it("sorts stage in pipeline order", async () => {
    mockApi({ ...LISTS, "GET /deals": DEALS });
    show();
    await screen.findByRole("link", { name: "Annual support" });

    await user().click(screen.getByRole("button", { name: "Stage" }));
    expect(names()).toEqual(["Overdue pilot", "Annual support", "Kitchen refit"]);
  });

  it("sorts by value and probability, with closed deals' blank expected revenue last", async () => {
    mockApi({ ...LISTS, "GET /deals": DEALS });
    show();
    await screen.findByRole("link", { name: "Annual support" });

    await user().click(screen.getByRole("button", { name: "Value" }));
    expect(names()).toEqual(["Overdue pilot", "Annual support", "Kitchen refit"]);
    await user().click(screen.getByRole("button", { name: "Probability" }));
    expect(names()).toEqual(["Overdue pilot", "Annual support", "Kitchen refit"]);
    await user().click(screen.getByRole("button", { name: "Expected revenue" }));
    expect(names()).toEqual(["Overdue pilot", "Annual support", "Kitchen refit"]);
    await user().click(screen.getByRole("button", { name: "Expected revenue" }));
    expect(names()).toEqual(["Annual support", "Overdue pilot", "Kitchen refit"]);
  });

  it("searches names, organizations, contacts and stages", async () => {
    mockApi({ ...LISTS, "GET /deals": DEALS });
    show();
    await screen.findByRole("link", { name: "Annual support" });
    const search = screen.getByRole("searchbox", { name: "Search deals" });

    await user().type(search, "sam carter");
    expect(names()).toEqual(["Kitchen refit", "Annual support"]);
    await user().clear(search);
    await user().type(search, "won");
    expect(names()).toEqual(["Kitchen refit"]);
    await user().clear(search);
    await user().type(search, "nobody");
    expect(screen.getByText("No deals match.")).toBeTruthy();
  });

  it("invites the first deal when there are none", async () => {
    mockApi({ ...LISTS, "GET /deals": [] });
    show();

    expect(await screen.findByText("No deals yet. Add the first one.")).toBeTruthy();
    const addButtons = screen.getAllByRole("button", { name: "Add deal" });
    await user().click(addButtons[addButtons.length - 1]);
    await dialogTitled("Add deal");
  });

  it("shows only one stage when the address asks, until that's cleared", async () => {
    mockApi({ ...LISTS, "GET /deals": DEALS });
    show("/deals?stage=won&sort=close_date&dir=desc");

    await screen.findByRole("link", { name: "Kitchen refit" });
    expect(names()).toEqual(["Kitchen refit"]);
    const clear = screen.getByRole("button", { name: "Show every stage" });
    expect(clear.textContent).toBe("Won deals only");

    await user().click(clear);
    expect(names()).toHaveLength(3);
    expect(address()).toBe("?sort=close_date&dir=desc");
    expect(screen.queryByRole("button", { name: "Show every stage" })).toBeNull();
  });

  it("ignores a stage in the address that isn't one", async () => {
    mockApi({ ...LISTS, "GET /deals": DEALS });
    show("/deals?stage=sideways");
    await screen.findByRole("link", { name: "Kitchen refit" });
    expect(names()).toHaveLength(3);
    expect(screen.queryByRole("button", { name: "Show every stage" })).toBeNull();
  });

  it("opens the form to add one, and to edit a row", async () => {
    mockApi({ ...LISTS, "GET /deals": DEALS });
    show();
    await screen.findByRole("link", { name: "Annual support" });

    await user().click(screen.getByRole("button", { name: "Add deal" }));
    let dialog = await dialogTitled("Add deal");
    await user().click(dialog.getByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());

    await user().click(screen.getByRole("button", { name: "Edit Annual support" }));
    dialog = await dialogTitled("Edit deal");
    expect((dialog.getByLabelText("Name") as HTMLInputElement).value).toBe("Annual support");
  });

  it("asks before deleting a row, warning when won revenue will leave the dashboard", async () => {
    mockApi({
      ...LISTS,
      "GET /deals": DEALS,
      "GET /deals/6/delete-impact": { activities: 1, stage_changes: 3, won: true, value: 52000 },
    });
    show();
    await screen.findByRole("link", { name: "Kitchen refit" });

    await user().click(screen.getByRole("button", { name: "Delete Kitchen refit" }));
    const dialog = within(await screen.findByRole("alertdialog"));
    expect(dialog.getByText("Delete Kitchen refit?")).toBeTruthy();
    expect(await dialog.findByText(/Its revenue of \$52,000 will leave the dashboard/)).toBeTruthy();
    await user().click(dialog.getByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
  });

  it("offers Try again when the list can't be read", async () => {
    const read = failing(DEALS);
    mockApi({ ...LISTS, "GET /deals": read.handler });
    show();

    expect(await screen.findByText("Couldn't load this.")).toBeTruthy();
    read.state.fail = false;
    await user().click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByRole("link", { name: "Annual support" })).toBeTruthy();
  });
});
