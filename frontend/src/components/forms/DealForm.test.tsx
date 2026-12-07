import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, test } from "vitest";
import { jsonResponse, makeContact, makeDeal, makeOrg, mockFetch, page, Providers } from "../../test/fixtures";
import { DealForm, dealSchema } from "./DealForm";

const orgs = [makeOrg({ id: "o1", name: "Northwind Freight" }), makeOrg({ id: "o2", name: "Acme Robotics" })];
const contacts = [
  makeContact({ id: "c1", first_name: "Ada", last_name: "Brooks", organization_id: "o1" }),
  makeContact({ id: "c2", first_name: "Ben", last_name: "Carter", organization_id: "o2" }),
  makeContact({ id: "c3", first_name: "Cy", last_name: "Evans", organization_id: "o2" }),
];
const realFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = realFetch;
});

function setup() {
  const calls = mockFetch((method, path, body) => {
    if (path.startsWith("/organizations")) return jsonResponse(page(orgs));
    if (path.startsWith("/contacts")) return jsonResponse(page(contacts));
    if (method === "POST" && path === "/deals") return jsonResponse(makeDeal({ ...(body as object), id: "d9" } as never), 201);
    return jsonResponse({}, 404);
  });
  render(
    <Providers>
      <DealForm open onClose={() => {}} />
    </Providers>,
  );
  return calls;
}

const offeredContacts = () =>
  within(screen.getByLabelText("Main contact"))
    .getAllByRole("option")
    .map((o) => o.textContent)
    .slice(1);

describe("DealForm", () => {
  test("[S7][T6] only the chosen organization's contacts are offered", async () => {
    setup();
    await screen.findByRole("option", { name: "Acme Robotics" });
    expect(screen.getByLabelText("Main contact")).toBeDisabled();
    await userEvent.selectOptions(screen.getByLabelText("Organization"), "o2");
    await waitFor(() => expect(offeredContacts()).toEqual(["Ben Carter", "Cy Evans"]));
    await userEvent.selectOptions(screen.getByLabelText("Organization"), "o1");
    expect(offeredContacts()).toEqual(["Ada Brooks"]);
  });

  test("[S7] changing the organization clears the main contact", async () => {
    setup();
    await screen.findByRole("option", { name: "Acme Robotics" });
    await userEvent.selectOptions(screen.getByLabelText("Organization"), "o2");
    await userEvent.selectOptions(await screen.findByLabelText("Main contact"), "c3");
    expect(screen.getByLabelText("Main contact")).toHaveValue("c3");
    await userEvent.selectOptions(screen.getByLabelText("Organization"), "o1");
    expect(screen.getByLabelText("Main contact")).toHaveValue("");
  });

  test("[T6] required fields show their messages and nothing is sent", async () => {
    const calls = setup();
    await screen.findByRole("option", { name: "Acme Robotics" });
    await userEvent.click(screen.getByRole("button", { name: "Add deal" }));
    await screen.findByText("Name is required");
    expect(screen.getAllByRole("alert").map((a) => a.textContent)).toEqual([
      "Name is required",
      "Choose an organization",
      "Choose a main contact",
      "Value is required",
    ]);
    expect(screen.getByLabelText("Name")).toHaveAttribute("aria-invalid", "true");
    expect(calls.filter((c) => c.method === "POST")).toHaveLength(0);
  });

  test("[T6] a negative value and a probability over 100 are refused", () => {
    const base = { name: "X", organization_id: "o1", main_contact_id: "c1", stage: "new", close_date: "2027-01-01" };
    const bad = dealSchema.safeParse({ ...base, value: "-5", probability: "101" });
    expect(bad.success).toBe(false);
    const messages = bad.error!.issues.map((i) => i.message);
    expect(messages).toContain("Value must be 0 or more");
    expect(messages).toContain("Probability must be between 0 and 100");
    expect(dealSchema.safeParse({ ...base, value: "48200", probability: "25" }).success).toBe(true);
  });

  test("[S2][T6] choosing a stage fills in its default probability, and the deal saves", async () => {
    const calls = setup();
    await screen.findByRole("option", { name: "Acme Robotics" });
    expect(screen.getByLabelText("Probability (%)")).toHaveValue("10");
    await userEvent.selectOptions(screen.getByLabelText("Stage"), "proposal");
    expect(screen.getByLabelText("Probability (%)")).toHaveValue("50");

    await userEvent.type(screen.getByLabelText("Name"), "Robot arms");
    await userEvent.selectOptions(screen.getByLabelText("Organization"), "o2");
    await userEvent.selectOptions(screen.getByLabelText("Main contact"), "c2");
    await userEvent.type(screen.getByLabelText("Value (USD)"), "48200");
    await userEvent.click(screen.getByRole("button", { name: "Add deal" }));
    await waitFor(() => expect(calls.some((c) => c.method === "POST")).toBe(true));
    expect(calls.find((c) => c.method === "POST")!.body).toMatchObject({
      name: "Robot arms",
      organization_id: "o2",
      main_contact_id: "c2",
      stage: "proposal",
      value: { amount: 4_820_000, currency: "USD" },
      probability: 50,
    });
  });
});
