import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, test } from "vitest";
import { jsonResponse, makeOrg, mockFetch, page, Providers } from "../../test/fixtures";
import { ContactForm, contactSchema } from "./ContactForm";

const realFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = realFetch;
});

const valid = { first_name: "Ada", last_name: "Brooks", email: "", phone: "", job_title: "", organization_id: "o1", status: "lead" };

describe("ContactForm", () => {
  test("[T6] names and organization are required", async () => {
    const calls = mockFetch(() => jsonResponse(page([makeOrg({ id: "o1" })])));
    render(
      <Providers>
        <ContactForm open onClose={() => {}} />
      </Providers>,
    );
    await screen.findByRole("option", { name: "Northwind Freight" });
    await userEvent.click(screen.getByRole("button", { name: "Add contact" }));
    await screen.findByText("First name is required");
    expect(screen.getAllByRole("alert").map((a) => a.textContent)).toEqual([
      "First name is required",
      "Last name is required",
      "Choose an organization",
    ]);
    expect(calls.filter((c) => c.method === "POST")).toHaveLength(0);
  });

  test("[T6] an invalid email is rejected, a valid or blank one accepted", () => {
    const bad = contactSchema.safeParse({ ...valid, email: "ada@" });
    expect(bad.success).toBe(false);
    expect(bad.error!.issues[0].message).toBe("Enter a valid email address");
    expect(contactSchema.safeParse({ ...valid, email: "ada@northwind.com" }).success).toBe(true);
    expect(contactSchema.safeParse(valid).success).toBe(true);
  });

  test("[T6][T8] status offers lead, qualified and customer, starting at lead", async () => {
    mockFetch(() => jsonResponse(page([makeOrg({ id: "o1" })])));
    render(
      <Providers>
        <ContactForm open onClose={() => {}} />
      </Providers>,
    );
    const status = await screen.findByLabelText("Status");
    expect(within(status).getAllByRole("option").map((o) => o.textContent)).toEqual(["Lead", "Qualified", "Customer"]);
    expect(status).toHaveValue("lead");
  });
});
