import { apiAll, expect, test } from "./fixtures";
import { cell, panel, row, rows, search, submitPanel } from "./support/ui";

test("[T8] [T3] add a lead, filter by each status, edit to customer, open its page, refresh", async ({ page }) => {
  await page.goto("/contacts");
  await expect(rows(page).first()).toBeVisible();
  const contacts = await apiAll<{ status: string }>(page, "/contacts");

  await page.getByRole("button", { name: "Add contact" }).click();
  const orgSelect = panel(page).getByLabel("Organization", { exact: true });
  const orgName = (await orgSelect.locator("option").nth(1).textContent())!;
  await submitPanel(page, { "First name": "Rosa", "Last name": "Lindqvist", Organization: orgName, Email: "rosa@example.com", "Job title": "Buyer" }, "Add contact");

  const filter = page.getByRole("group", { name: "Filter by status" });
  for (const [label, status] of [["Lead", "lead"], ["Qualified", "qualified"], ["Customer", "customer"]] as const) {
    await filter.getByRole("button", { name: label }).click();
    const expected = contacts.filter((c) => c.status === status).length + (status === "lead" ? 1 : 0);
    await expect(rows(page)).toHaveCount(expected);
    for (const text of await rows(page).locator("td:nth-child(6)").allTextContents()) expect(text.trim()).toBe(label);
  }
  await filter.getByRole("button", { name: "Lead" }).click();
  await search(page, "Search contacts", "lindqvist");
  await expect(rows(page)).toHaveCount(1);

  await page.getByRole("button", { name: "Edit Rosa Lindqvist" }).click();
  await submitPanel(page, { Status: "Customer" }, "Save");
  await expect(rows(page)).toHaveCount(0);
  await filter.getByRole("button", { name: "Customer" }).click();
  expect(await cell(page, "Rosa Lindqvist", "Status")).toBe("Customer");

  await row(page, "Rosa Lindqvist").getByRole("link", { name: "Rosa Lindqvist" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Rosa Lindqvist" })).toBeVisible();
  await page.reload();
  await expect(page.getByRole("heading", { level: 1, name: "Rosa Lindqvist" })).toBeVisible();
  await expect(page.locator(".facts").getByText("Customer")).toBeVisible();
});

test("[R2] a contact's page shows its organization link, its deals and its timeline", async ({ page }) => {
  const deals = await apiAll<{ main_contact_id: string; main_contact_name: string; organization_name: string; organization_id: string }>(page, "/deals");
  const deal = deals[0];
  const theirs = deals.filter((d) => d.main_contact_id === deal.main_contact_id);
  await page.goto(`/contacts/${deal.main_contact_id}`);
  await expect(page.getByRole("heading", { level: 1, name: deal.main_contact_name })).toBeVisible();
  await expect(page.getByRole("region", { name: "Deals" }).getByRole("listitem")).toHaveCount(theirs.length);
  await expect(page.getByTestId("timeline-entry").first()).toBeVisible();
  await page.locator(".facts").getByRole("link", { name: deal.organization_name }).click();
  await expect(page).toHaveURL(`/organizations/${deal.organization_id}`);
});
