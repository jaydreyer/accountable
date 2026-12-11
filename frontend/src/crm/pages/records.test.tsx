import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor, within } from "@testing-library/react";
import type { ReactElement } from "react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { queryDefaults } from "../../App";
import { META, mockApi, user, SAMPLE } from "../../test-utils";
import type { ContactDetail, Deal as DealRecord, OrganizationDetail } from "../queries";
import { Contact } from "./Contact";
import { Deal } from "./Deal";
import { Organization } from "./Organization";

const TODAY = new Date(2026, 11, 8, 10, 0);
const FAILED = { status: 500, body: { detail: "Something went wrong." } };
const NOTHING_LOGGED = { entries: [], total: 0 };

const ORGANIZATION: OrganizationDetail = {
  ...SAMPLE,
  id: 1,
  name: "Harbor & Pine",
  website: "https://harborpine.example",
  industry: "Hospitality",
  notes: "Prefers calls in the morning.",
  contacts: [{ id: 11, name: "Sam Carter", job_title: "Head of operations", status: "customer" }],
  deals: [{ id: 5, name: "Annual support", stage: "proposal", value: 36000, close_date: "2026-12-18" }],
};

const CONTACT: ContactDetail = {
  ...SAMPLE,
  id: 11,
  name: "Sam Carter",
  email: "sam@harborpine.example",
  phone: "555-0100",
  job_title: "Head of operations",
  organization_id: 1,
  organization_name: "Harbor & Pine",
  status: "customer",
  deals: [{ id: 5, name: "Annual support", stage: "proposal", value: 36000, close_date: "2026-12-18" }],
};

const DEAL: DealRecord = {
  ...SAMPLE,
  id: 5,
  name: "Annual support",
  organization_id: 1,
  organization_name: "Harbor & Pine",
  main_contact_id: 11,
  main_contact_name: "Sam Carter",
  stage: "proposal",
  value: 36000,
  probability: 40,
  expected_revenue: 14400,
  close_date: "2026-12-18",
  position: 0,
};

/** What the forms opened from these pages read. */
const LISTS = {
  "GET /meta": META,
  "GET /organizations": [
    { ...ORGANIZATION, contact_count: 1, open_deal_count: 1, open_value: 36000, last_activity: null },
  ],
  "GET /contacts": [{ ...CONTACT, last_activity: null }],
};

function Address() {
  const location = useLocation();
  return <output data-testid="address">{location.pathname}</output>;
}

function showPage(path: string, pattern: string, page: ReactElement) {
  const client = new QueryClient({ defaultOptions: queryDefaults });
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path={pattern} element={page} />
          <Route path="*" element={<p>Another page</p>} />
        </Routes>
        <Address />
      </MemoryRouter>
    </QueryClientProvider>,
  );
  return client;
}

function address() {
  return screen.getByTestId("address").textContent;
}

function panel(name: string) {
  return within(screen.getByRole("region", { name }));
}

/** A read that fails until told otherwise. */
function failing<T>(body: T) {
  const state = { fail: true };
  return { state, handler: () => (state.fail ? FAILED : { body }) };
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"], now: TODAY });
});

afterEach(() => {
  vi.useRealTimers();
});

describe("an organization's page", () => {
  const ROUTES = {
    ...LISTS,
    "GET /organizations/1": ORGANIZATION,
    "GET /organizations/1/timeline?limit=50&offset=0": NOTHING_LOGGED,
  };

  function show(path = "/organizations/1") {
    return showPage(path, "/organizations/:id", <Organization />);
  }

  it("shows its details, notes and linked records", async () => {
    mockApi(ROUTES);
    show();

    expect(await screen.findByRole("heading", { level: 1, name: "Harbor & Pine" })).toBeTruthy();
    const details = panel("Details");
    const website = details.getByRole("link", { name: "harborpine.example" });
    expect(website.getAttribute("href")).toBe("https://harborpine.example");
    expect(website.getAttribute("target")).toBe("_blank");
    expect(details.getByText("Hospitality")).toBeTruthy();
    expect(details.getByText("Prefers calls in the morning.")).toBeTruthy();

    const contacts = panel("Contacts");
    expect(contacts.getByRole("link", { name: "Sam Carter" }).getAttribute("href")).toBe("/contacts/11");
    expect(contacts.getByText("Head of operations")).toBeTruthy();
    expect(contacts.getByText("Customer")).toBeTruthy();

    const deals = panel("Deals");
    expect(deals.getByRole("link", { name: "Annual support" }).getAttribute("href")).toBe("/deals/5");
    expect(deals.getByText("$36,000")).toBeTruthy();
    expect(deals.getByText("Proposal")).toBeTruthy();

    expect(await screen.findByText("Nothing has happened here yet.")).toBeTruthy();
  });

  it("shows None for blank details and says when nothing is linked", async () => {
    mockApi({
      ...ROUTES,
      "GET /organizations/1": {
        ...ORGANIZATION,
        website: null,
        industry: null,
        notes: null,
        contacts: [],
        deals: [],
      },
    });
    show();

    const details = within(await screen.findByRole("region", { name: "Details" }));
    expect(details.getAllByText("None")).toHaveLength(2);
    expect(details.queryByRole("link")).toBeNull();
    expect(panel("Contacts").getByText("No contacts yet.")).toBeTruthy();
    expect(panel("Deals").getByText("No deals yet.")).toBeTruthy();
  });

  it("opens the forms for editing it and adding to it", async () => {
    mockApi(ROUTES);
    show();
    await screen.findByRole("heading", { level: 1, name: "Harbor & Pine" });

    await user().click(screen.getByRole("button", { name: "Edit" }));
    let dialog = within(await screen.findByRole("dialog"));
    expect(dialog.getByRole("heading", { name: "Edit organization" })).toBeTruthy();
    expect((dialog.getByLabelText("Name") as HTMLInputElement).value).toBe("Harbor & Pine");
    await user().click(dialog.getByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());

    await user().click(panel("Contacts").getByRole("button", { name: "Add contact" }));
    dialog = within(await screen.findByRole("dialog"));
    expect(dialog.getByRole("heading", { name: "Add contact" })).toBeTruthy();
    await user().click(dialog.getByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());

    await user().click(panel("Deals").getByRole("button", { name: "Add deal" }));
    dialog = within(await screen.findByRole("dialog"));
    expect(dialog.getByRole("heading", { name: "Add deal" })).toBeTruthy();
  });

  it("goes back to Organizations after a delete", async () => {
    const calls = mockApi({
      ...ROUTES,
      "GET /organizations/1/delete-impact": { contacts: 1, deals: 1 },
      "DELETE /organizations/1": () => ({ status: 204, body: null }),
    });
    show();
    await screen.findByRole("heading", { level: 1, name: "Harbor & Pine" });

    await user().click(screen.getByRole("button", { name: "Delete" }));
    const dialog = within(await screen.findByRole("alertdialog"));
    expect(dialog.getByText("Delete Harbor & Pine?")).toBeTruthy();
    await dialog.findByText(/Its 1 contact and 1 deal will stay/);
    await user().click(dialog.getByRole("button", { name: "Delete organization" }));

    await waitFor(() => expect(address()).toBe("/organizations"));
    expect(calls.some((call) => call.method === "DELETE" && call.path === "/organizations/1")).toBe(true);
  });

  it("says it no longer exists, with a link back", async () => {
    mockApi({});
    show();
    expect(await screen.findByRole("heading", { name: "This organization no longer exists" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Back to Organizations" }).getAttribute("href")).toBe("/organizations");
  });

  it("treats an address that can't be a record as missing, without asking the backend", async () => {
    const calls = mockApi({});
    show("/organizations/abc");
    expect(screen.getByRole("heading", { name: "This organization no longer exists" })).toBeTruthy();
    expect(calls).toEqual([]);
  });

  it("keeps what's showing when a later read fails, and tries again", async () => {
    const read = failing(ORGANIZATION);
    read.state.fail = false;
    mockApi({ ...ROUTES, "GET /organizations/1": read.handler });
    const client = show();
    await screen.findByRole("heading", { level: 1, name: "Harbor & Pine" });

    read.state.fail = true;
    await client.refetchQueries({ queryKey: ["organizations", 1], exact: true });
    expect(await screen.findByText("Couldn't refresh this, so it may be out of date.")).toBeTruthy();
    expect(panel("Contacts").getByRole("link", { name: "Sam Carter" })).toBeTruthy();

    read.state.fail = false;
    await user().click(screen.getByRole("button", { name: "Try again" }));
    await waitFor(() => expect(screen.queryByText("Couldn't refresh this, so it may be out of date.")).toBeNull());
  });

  it("offers Try again when it can't be read", async () => {
    const read = failing(ORGANIZATION);
    mockApi({ ...ROUTES, "GET /organizations/1": read.handler });
    show();

    expect(await screen.findByText("Couldn't load this.")).toBeTruthy();
    expect(screen.queryByRole("heading", { level: 1 })).toBeNull();
    read.state.fail = false;
    await user().click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByRole("heading", { level: 1, name: "Harbor & Pine" })).toBeTruthy();
  });
});

describe("a contact's page", () => {
  const ROUTES = {
    ...LISTS,
    "GET /contacts/11": CONTACT,
    "GET /contacts/11/timeline?limit=50&offset=0": NOTHING_LOGGED,
  };

  function show(path = "/contacts/11") {
    return showPage(path, "/contacts/:id", <Contact />);
  }

  it("shows their details, status, organization and deals", async () => {
    mockApi(ROUTES);
    show();

    expect(await screen.findByRole("heading", { level: 1, name: "Sam Carter" })).toBeTruthy();
    expect(screen.getAllByText("Customer").length).toBeGreaterThan(0);
    const details = panel("Details");
    expect(details.getByRole("link", { name: "Harbor & Pine" }).getAttribute("href")).toBe("/organizations/1");
    expect(details.getByText("Head of operations")).toBeTruthy();
    expect(details.getByRole("link", { name: "sam@harborpine.example" }).getAttribute("href")).toBe(
      "mailto:sam@harborpine.example",
    );
    expect(details.getByText("555-0100")).toBeTruthy();

    const deals = panel("Deals");
    expect(deals.getByRole("link", { name: "Annual support" }).getAttribute("href")).toBe("/deals/5");
    expect(deals.getByText("$36,000")).toBeTruthy();
    expect(await screen.findByText("Nothing logged yet.")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Log activity" })).toBeTruthy();
  });

  it("shows None for each blank detail", async () => {
    mockApi({
      ...ROUTES,
      "GET /contacts/11": {
        ...CONTACT,
        organization_id: null,
        organization_name: null,
        job_title: null,
        email: null,
        phone: null,
        deals: [],
      },
    });
    show();

    const details = within(await screen.findByRole("region", { name: "Details" }));
    expect(details.getAllByText("None")).toHaveLength(4);
    expect(panel("Deals").getByText("No deals yet.")).toBeTruthy();
  });

  it("opens the forms for editing them and adding a deal", async () => {
    mockApi(ROUTES);
    show();
    await screen.findByRole("heading", { level: 1, name: "Sam Carter" });

    await user().click(screen.getByRole("button", { name: "Edit" }));
    let dialog = within(await screen.findByRole("dialog"));
    expect(dialog.getByRole("heading", { name: "Edit contact" })).toBeTruthy();
    expect((dialog.getByLabelText("Name") as HTMLInputElement).value).toBe("Sam Carter");
    await user().click(dialog.getByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());

    await user().click(panel("Deals").getByRole("button", { name: "Add deal" }));
    dialog = within(await screen.findByRole("dialog"));
    expect(dialog.getByRole("heading", { name: "Add deal" })).toBeTruthy();
  });

  it("goes back to Contacts after a delete", async () => {
    mockApi({
      ...ROUTES,
      "GET /contacts/11/delete-impact": { deals: 1, activities: 0 },
      "DELETE /contacts/11": () => ({ status: 204, body: null }),
    });
    show();
    await screen.findByRole("heading", { level: 1, name: "Sam Carter" });

    await user().click(screen.getByRole("button", { name: "Delete" }));
    const dialog = within(await screen.findByRole("alertdialog"));
    await dialog.findByText(/Their 1 deal will stay/);
    await user().click(dialog.getByRole("button", { name: "Delete contact" }));

    await waitFor(() => expect(address()).toBe("/contacts"));
  });

  it("says they no longer exist, with a link back", async () => {
    mockApi({});
    show();
    expect(await screen.findByRole("heading", { name: "This contact no longer exists" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Back to Contacts" }).getAttribute("href")).toBe("/contacts");
  });

  it("treats an address that can't be a record as missing", () => {
    mockApi({});
    show("/contacts/0");
    expect(screen.getByRole("heading", { name: "This contact no longer exists" })).toBeTruthy();
  });

  it("keeps what's showing when a later read fails, and says so", async () => {
    const read = failing(CONTACT);
    read.state.fail = false;
    mockApi({ ...ROUTES, "GET /contacts/11": read.handler });
    const client = show();
    await screen.findByRole("heading", { level: 1, name: "Sam Carter" });

    read.state.fail = true;
    await client.refetchQueries({ queryKey: ["contacts", 11], exact: true });

    expect(await screen.findByText("Couldn't refresh this, so it may be out of date.")).toBeTruthy();
    expect(screen.getByRole("heading", { level: 1, name: "Sam Carter" })).toBeTruthy();
    read.state.fail = false;
    await user().click(screen.getByRole("button", { name: "Try again" }));
    await waitFor(() => expect(screen.queryByText("Couldn't refresh this, so it may be out of date.")).toBeNull());
  });

  it("offers Try again when they can't be read", async () => {
    const read = failing(CONTACT);
    mockApi({ ...ROUTES, "GET /contacts/11": read.handler });
    show();

    expect(await screen.findByText("Couldn't load this.")).toBeTruthy();
    read.state.fail = false;
    await user().click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByRole("heading", { level: 1, name: "Sam Carter" })).toBeTruthy();
  });
});

describe("a deal's page", () => {
  const ROUTES = {
    ...LISTS,
    "GET /deals/5": DEAL,
    "GET /deals/5/timeline?limit=50&offset=0": NOTHING_LOGGED,
  };

  function show(path = "/deals/5") {
    return showPage(path, "/deals/:id", <Deal />);
  }

  function detail(label: string) {
    const term = panel("Details").getByText(label, { selector: "dt" });
    return term.nextElementSibling!.textContent;
  }

  it("shows its stage, figures, close date and links", async () => {
    mockApi(ROUTES);
    show();

    expect(await screen.findByRole("heading", { level: 1, name: "Annual support" })).toBeTruthy();
    expect(screen.getByText("Proposal")).toBeTruthy();
    expect(screen.queryByText("Late")).toBeNull();
    expect(detail("Value")).toBe("$36,000");
    expect(detail("Probability")).toBe("40%");
    expect(detail("Expected revenue")).toBe("$14,400");
    expect(detail("Close date")).toBe("Dec 18, 2026");
    const details = panel("Details");
    expect(details.getByRole("link", { name: "Harbor & Pine" }).getAttribute("href")).toBe("/organizations/1");
    expect(details.getByRole("link", { name: "Sam Carter" }).getAttribute("href")).toBe("/contacts/11");
    expect(await screen.findByText("Nothing logged yet.")).toBeTruthy();
  });

  it("marks an open deal past its close date as late", async () => {
    mockApi({ ...ROUTES, "GET /deals/5": { ...DEAL, close_date: "2026-12-01" } });
    show();
    await screen.findByRole("heading", { level: 1, name: "Annual support" });
    expect(screen.getByText("Late")).toBeTruthy();
  });

  it("leaves out expected revenue and the Late chip once the deal is closed", async () => {
    mockApi({
      ...ROUTES,
      "GET /deals/5": {
        ...DEAL,
        stage: "won",
        probability: 100,
        close_date: "2026-11-02",
        organization_id: null,
        organization_name: null,
        main_contact_id: null,
        main_contact_name: null,
      },
    });
    show();

    await screen.findByRole("heading", { level: 1, name: "Annual support" });
    expect(screen.getByText("Won")).toBeTruthy();
    expect(screen.queryByText("Late")).toBeNull();
    expect(panel("Details").queryByText("Expected revenue")).toBeNull();
    expect(detail("Organization")).toBe("None");
    expect(detail("Main contact")).toBe("None");
  });

  it("opens the deal form to edit it", async () => {
    mockApi(ROUTES);
    show();
    await screen.findByRole("heading", { level: 1, name: "Annual support" });

    await user().click(screen.getByRole("button", { name: "Edit" }));
    const dialog = within(await screen.findByRole("dialog"));
    expect(dialog.getByRole("heading", { name: "Edit deal" })).toBeTruthy();
    expect((dialog.getByLabelText("Name") as HTMLInputElement).value).toBe("Annual support");
  });

  it("goes back to Deals after a delete", async () => {
    mockApi({
      ...ROUTES,
      "GET /deals/5/delete-impact": { activities: 2, stage_changes: 1, won: false, value: 36000 },
      "DELETE /deals/5": () => ({ status: 204, body: null }),
    });
    show();
    await screen.findByRole("heading", { level: 1, name: "Annual support" });

    await user().click(screen.getByRole("button", { name: "Delete" }));
    const dialog = within(await screen.findByRole("alertdialog"));
    await dialog.findByText(/Its 2 activities and 1 stage-change entry will be deleted/);
    await user().click(dialog.getByRole("button", { name: "Delete deal" }));

    await waitFor(() => expect(address()).toBe("/deals"));
  });

  it("stays on the page when the delete is cancelled", async () => {
    const calls = mockApi({
      ...ROUTES,
      "GET /deals/5/delete-impact": { activities: 0, stage_changes: 0, won: false, value: 36000 },
    });
    show();
    await screen.findByRole("heading", { level: 1, name: "Annual support" });

    await user().click(screen.getByRole("button", { name: "Delete" }));
    const dialog = within(await screen.findByRole("alertdialog"));
    await user().click(dialog.getByRole("button", { name: "Cancel" }));

    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
    expect(address()).toBe("/deals/5");
    expect(calls.some((call) => call.method === "DELETE")).toBe(false);
  });

  it("says it no longer exists, with a link back", async () => {
    mockApi({});
    show();
    expect(await screen.findByRole("heading", { name: "This deal no longer exists" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Back to Deals" }).getAttribute("href")).toBe("/deals");
  });

  it("treats an address that can't be a record as missing", () => {
    mockApi({});
    show("/deals/abc");
    expect(screen.getByRole("heading", { name: "This deal no longer exists" })).toBeTruthy();
  });

  it("offers Try again when it can't be read", async () => {
    const read = failing(DEAL);
    mockApi({ ...ROUTES, "GET /deals/5": read.handler });
    show();

    expect(await screen.findByText("Couldn't load this.")).toBeTruthy();
    read.state.fail = false;
    await user().click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByRole("heading", { level: 1, name: "Annual support" })).toBeTruthy();
  });

  it("keeps what's showing when a later read fails, and tries again", async () => {
    const read = failing(DEAL);
    read.state.fail = false;
    mockApi({ ...ROUTES, "GET /deals/5": read.handler });
    const client = show();
    await screen.findByRole("heading", { level: 1, name: "Annual support" });

    read.state.fail = true;
    await client.refetchQueries({ queryKey: ["deals", 5], exact: true });
    expect(await screen.findByText("Couldn't refresh this, so it may be out of date.")).toBeTruthy();
    expect(detail("Value")).toBe("$36,000");

    read.state.fail = false;
    await user().click(screen.getByRole("button", { name: "Try again" }));
    await waitFor(() => expect(screen.queryByText("Couldn't refresh this, so it may be out of date.")).toBeNull());
  });

  it("names itself in the browser tab", async () => {
    mockApi(ROUTES);
    show();
    await screen.findByRole("heading", { level: 1, name: "Annual support" });
    await waitFor(() => expect(document.title).toBe("Annual support | Accountable"));
  });
});

describe("who added a record (R6, U12, U13)", () => {
  const ADDED_BY_ALEX = {
    created_at: "2026-10-31T15:00:00Z",
    created_by_name: "Alex Rivera",
    updated_at: "2026-10-31T15:00:00Z",
    updated_by_name: "Alex Rivera",
  };
  const CHANGED_BY_JORDAN = {
    ...ADDED_BY_ALEX,
    updated_at: "2026-11-02T16:00:00Z",
    updated_by_name: "jordan@accountable.test",
  };

  async function details() {
    return within(await screen.findByRole("region", { name: "Details" }));
  }

  function showOrganization(people: object) {
    mockApi({
      ...LISTS,
      "GET /organizations/1": { ...ORGANIZATION, ...people },
      "GET /organizations/1/timeline?limit=50&offset=0": NOTHING_LOGGED,
    });
    showPage("/organizations/1", "/organizations/:id", <Organization />);
  }

  it("says who added it and when, under the details", async () => {
    showOrganization(ADDED_BY_ALEX);

    expect((await details()).getByText("Added by Alex Rivera on Oct 31, 2026")).toBeTruthy();
    expect(screen.queryByText(/Last changed/)).toBeNull();
  });

  it("says who last changed it, once that's later than when it was added", async () => {
    showOrganization(CHANGED_BY_JORDAN);

    expect((await details()).getByText("Added by Alex Rivera on Oct 31, 2026")).toBeTruthy();
    expect(panel("Details").getByText("Last changed by jordan@accountable.test on Nov 2, 2026")).toBeTruthy();
  });

  it("shows Sample data for a record nobody added", async () => {
    showOrganization(SAMPLE);

    expect((await details()).getByText("Sample data, added Oct 31, 2026")).toBeTruthy();
    expect(screen.queryByText(/Added by/)).toBeNull();
  });

  it("gives the date of a change nobody is recorded against", async () => {
    showOrganization({ ...SAMPLE, updated_at: "2026-11-02T16:00:00Z" });

    expect((await details()).getByText("Last changed on Nov 2, 2026")).toBeTruthy();
  });

  it("shows on a contact's page", async () => {
    mockApi({
      ...LISTS,
      "GET /contacts/11": { ...CONTACT, ...CHANGED_BY_JORDAN },
      "GET /contacts/11/timeline?limit=50&offset=0": NOTHING_LOGGED,
    });
    showPage("/contacts/11", "/contacts/:id", <Contact />);

    expect((await details()).getByText("Added by Alex Rivera on Oct 31, 2026")).toBeTruthy();
    expect(panel("Details").getByText("Last changed by jordan@accountable.test on Nov 2, 2026")).toBeTruthy();
  });

  it("shows on a deal's page", async () => {
    mockApi({
      ...LISTS,
      "GET /deals/5": { ...DEAL, ...ADDED_BY_ALEX },
      "GET /deals/5/timeline?limit=50&offset=0": NOTHING_LOGGED,
    });
    showPage("/deals/5", "/deals/:id", <Deal />);

    expect((await details()).getByText("Added by Alex Rivera on Oct 31, 2026")).toBeTruthy();
  });
});
