import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, test } from "vitest";
import { jsonResponse, makeContact, makeOrg, mockFetch, page, Providers } from "../test/fixtures";
import { Contacts, filterByStatus } from "./Contacts";

const contacts = [
  makeContact({ id: "c1", first_name: "Ada", last_name: "Brooks", status: "lead" }),
  makeContact({ id: "c2", first_name: "Ben", last_name: "Carter", status: "customer" }),
  makeContact({ id: "c3", first_name: "Ada", last_name: "Diaz", status: "customer" }),
  makeContact({ id: "c4", first_name: "Cy", last_name: "Evans", status: "qualified" }),
];
const realFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = realFetch;
});

describe("Contacts", () => {
  test("[T8] the status filter keeps only that status", () => {
    expect(filterByStatus(contacts, "customer").map((c) => c.id)).toEqual(["c2", "c3"]);
    expect(filterByStatus(contacts, "all")).toHaveLength(4);
  });

  test("[T8] the status filter works together with search", async () => {
    mockFetch((_m, path) => {
      if (path.startsWith("/contacts")) return jsonResponse(page(contacts));
      if (path.startsWith("/organizations")) return jsonResponse(page([makeOrg()]));
      return jsonResponse({}, 404);
    });
    render(
      <Providers route="/contacts">
        <Contacts />
      </Providers>,
    );
    await screen.findByText("Ada Brooks");
    const rowNames = () => screen.getAllByRole("row").slice(1).map((r) => within(r).getAllByRole("cell")[0].textContent);

    await userEvent.click(screen.getByRole("button", { name: "Customer" }));
    expect(screen.getByRole("button", { name: "Customer" })).toHaveAttribute("aria-pressed", "true");
    expect(rowNames()).toEqual(["Ben Carter", "Ada Diaz"]);

    await userEvent.type(screen.getByRole("searchbox", { name: "Search contacts" }), "ada");
    expect(rowNames()).toEqual(["Ada Diaz"]);

    await userEvent.click(screen.getByRole("button", { name: "All" }));
    expect(rowNames()).toEqual(["Ada Brooks", "Ada Diaz"]);
  });
});
