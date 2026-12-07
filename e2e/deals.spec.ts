import { apiAll, apiGet, expect, localToday, test } from "./fixtures";
import { cell, panel, row, rows, submitPanel, toast } from "./support/ui";

type Deal = { id: string; name: string; stage: string; probability: number; close_date: string; organization_id: string; organization_name: string; main_contact_id: string; main_contact_name: string };

function longDate(iso: string) {
  return new Date(`${iso}T12:00:00`).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

test("[S2] [T6] [T3] add a deal with its stage's probability, then change the probability by hand", async ({ page }) => {
  await page.goto("/deals");
  await expect(rows(page).first()).toBeVisible();
  const contacts = await apiAll<{ full_name: string; organization_name: string }>(page, "/contacts");
  const contact = contacts[0];

  await page.getByRole("button", { name: "Add deal" }).click();
  await panel(page).getByLabel("Stage", { exact: true }).selectOption({ label: "Proposal" });
  await expect(panel(page).getByLabel("Probability (%)")).toHaveValue("50");
  await submitPanel(page, { Name: "Warehouse sensors", Organization: contact.organization_name, "Main contact": contact.full_name, "Value (USD)": "30000" }, "Add deal");
  expect(await cell(page, "Warehouse sensors", "Probability")).toBe("50%");

  await page.getByRole("button", { name: "Edit Warehouse sensors", exact: true }).click();
  await submitPanel(page, { "Probability (%)": "65" }, "Save");
  expect(await cell(page, "Warehouse sensors", "Probability")).toBe("65%");
});

test("[S2] [S3] [S4] [R3] changing the stage on the deal page sets probability, close date and a timeline entry", async ({ page }) => {
  const deals = await apiAll<Deal>(page, "/deals?stage=qualified");
  const deal = deals[0];
  await page.goto(`/deals/${deal.id}`);
  await expect(page.getByRole("heading", { level: 1, name: deal.name })).toBeVisible();

  await page.getByRole("group", { name: "Stage" }).getByRole("button", { name: "Negotiation" }).click();
  await expect(page.locator(".details")).toContainText("75%");
  await expect(page.getByTestId("timeline-entry").first()).toContainText("Moved from Qualified to Negotiation");

  await page.getByRole("group", { name: "Stage" }).getByRole("button", { name: "Won" }).click();
  await expect(page.locator(".details")).toContainText("100%");
  await expect(page.locator(".details")).toContainText(longDate(localToday()));
  await expect(page.getByTestId("timeline-entry").first()).toContainText("Moved from Negotiation to Won");
  // Stage changes have no edit or delete.
  await expect(page.getByTestId("timeline-entry").first().getByRole("button")).toHaveCount(0);

  await page.getByRole("group", { name: "Stage" }).getByRole("button", { name: "Proposal" }).click();
  await expect(toast(page, `Reopened ${deal.name}. Its close date is now ${longDate(localToday(30))}.`)).toBeVisible();
  await expect(page.locator(".details")).toContainText(longDate(localToday(30)));
  await expect(page.locator(".details")).toContainText("50%");

  await page.reload();
  const saved = await apiGet<Deal>(page, `/deals/${deal.id}`);
  expect(saved).toMatchObject({ stage: "proposal", probability: 50, close_date: localToday(30) });
});

test("[T9] [S5] open deals past their close date carry the Late tag, others don't", async ({ page }) => {
  const deals = await apiAll<Deal & { stage: string }>(page, "/deals");
  const open = new Set(["new", "qualified", "proposal", "negotiation"]);
  const late = deals.filter((d) => open.has(d.stage) && d.close_date < localToday());
  const closedPast = deals.find((d) => !open.has(d.stage) && d.close_date < localToday())!;
  expect(late.length).toBeGreaterThan(0);
  await page.goto("/deals");
  await expect(rows(page).first()).toBeVisible();
  await expect(page.locator("table.data-table").getByText("Late", { exact: true })).toHaveCount(late.length);
  for (const d of late) await expect(row(page, d.name).getByText("Late", { exact: true })).toBeVisible();
  await expect(row(page, closedPast.name).getByText("Late", { exact: true })).toHaveCount(0);
});

test("[S7] the main contact list follows the organization, and a departed contact shows the notice", async ({ page }) => {
  const deals = await apiAll<Deal>(page, "/deals?stage=new");
  const deal = deals[0];
  const contacts = await apiAll<{ id: string; full_name: string; organization_id: string }>(page, "/contacts");
  const orgs = await apiAll<{ id: string; name: string }>(page, "/organizations");
  const other = orgs.find((o) => o.id !== deal.organization_id && contacts.some((c) => c.organization_id === o.id))!;

  await page.goto(`/deals/${deal.id}`);
  await page.getByRole("button", { name: "Edit", exact: true }).click();
  const form = panel(page);
  const offered = async () => (await form.getByLabel("Main contact").locator("option").allTextContents()).slice(1);
  expect((await offered()).sort()).toEqual(contacts.filter((c) => c.organization_id === deal.organization_id).map((c) => c.full_name).sort());
  await form.getByLabel("Organization", { exact: true }).selectOption(other.id);
  await expect(form.getByLabel("Main contact")).toHaveValue("");
  expect((await offered()).sort()).toEqual(contacts.filter((c) => c.organization_id === other.id).map((c) => c.full_name).sort());
  await form.getByRole("button", { name: "Cancel" }).click();

  // Move the main contact to another organization: the deal now shows the notice.
  await page.goto(`/contacts/${deal.main_contact_id}`);
  await page.getByRole("button", { name: "Edit", exact: true }).click();
  await submitPanel(page, { Organization: other.name }, "Save");
  await page.goto(`/deals/${deal.id}`);
  await expect(page.getByRole("alert").filter({ hasText: "Main contact is no longer at this organization" })).toBeVisible();
});
