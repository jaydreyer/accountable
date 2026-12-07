import { apiAll, expect, test } from "./fixtures";
import { alertDialog, rows, search, submitPanel } from "./support/ui";

type Org = { id: string; name: string; contact_count: number; deal_count: number };
type Deal = { id: string; name: string; organization_id: string; main_contact_id: string; main_contact_name: string };

test("[D1] [T5] delete an organization: the dialog counts what goes, and it all goes", async ({ page }) => {
  const orgs = await apiAll<Org>(page, "/organizations");
  const deals = await apiAll<Deal>(page, "/deals");
  const contacts = await apiAll<{ id: string; organization_id: string }>(page, "/contacts");
  // One whose contacts aren't main contacts of deals elsewhere.
  const org = orgs.find(
    (o) => o.deal_count > 0 && o.contact_count > 0 && !deals.some((d) => d.organization_id !== o.id && contacts.find((c) => c.id === d.main_contact_id)?.organization_id === o.id),
  )!;
  await page.goto("/organizations");
  await search(page, "Search organizations", org.name);
  await page.getByRole("button", { name: `Delete ${org.name}` }).click();
  const dialog = alertDialog(page);
  await expect(dialog.getByRole("heading", { name: `Delete ${org.name}?` })).toBeVisible();
  await expect(dialog).toContainText(`${org.contact_count} contact`);
  await expect(dialog).toContainText(`${org.deal_count} deal`);
  await expect(dialog).toContainText("This can't be undone.");
  await dialog.getByRole("button", { name: /^Delete organization/ }).click();
  await expect(dialog).toBeHidden();
  await expect(rows(page)).toHaveCount(0);

  expect((await apiAll<Org>(page, "/organizations")).some((o) => o.id === org.id)).toBe(false);
  expect((await apiAll<Deal>(page, `/deals?organization_id=${org.id}`)).length).toBe(0);
  expect((await apiAll<unknown>(page, `/contacts?organization_id=${org.id}`)).length).toBe(0);
});

test("[D2] [D3] a main contact can't be deleted until their deals change; then their deals keep their stage changes", async ({ page }) => {
  const deals = await apiAll<Deal & { stage: string }>(page, "/deals");
  const contacts = await apiAll<{ id: string; full_name: string; organization_id: string }>(page, "/contacts");
  // A deal with stage history, whose organization has another contact to take over.
  const deal = deals.find((d) => d.stage !== "new" && contacts.some((c) => c.organization_id === d.organization_id && c.id !== d.main_contact_id))!;
  const theirs = deals.filter((d) => d.main_contact_id === deal.main_contact_id);
  await page.goto(`/contacts/${deal.main_contact_id}`);
  await page.getByRole("button", { name: "Delete", exact: true }).click();
  const dialog = alertDialog(page);
  await expect(dialog.getByRole("heading", { name: `Can't delete ${deal.main_contact_name} yet` })).toBeVisible();
  await expect(dialog.getByRole("link")).toHaveCount(theirs.length);

  // Change each deal's main contact, starting from the dialog's links.
  for (const d of theirs) {
    const colleague = contacts.find((c) => c.organization_id === d.organization_id && c.id !== d.main_contact_id)!;
    await page.goto(`/deals/${d.id}`);
    await page.getByRole("button", { name: "Edit", exact: true }).click();
    await submitPanel(page, { "Main contact": colleague.full_name }, "Save");
  }
  const stageChangesBefore = (await apiAll<{ type: string }>(page, `/activities?deal_id=${deal.id}`)).filter((a) => a.type === "stage_change").length;
  expect(stageChangesBefore).toBeGreaterThan(0);

  await page.goto(`/contacts/${deal.main_contact_id}`);
  await page.getByRole("button", { name: "Delete", exact: true }).click();
  await expect(dialog.getByRole("heading", { name: `Delete ${deal.main_contact_name}?` })).toBeVisible();
  await dialog.getByRole("button", { name: /^Delete contact/ }).click();
  await expect(page).toHaveURL("/contacts");

  const after = await apiAll<{ type: string }>(page, `/activities?deal_id=${deal.id}`);
  expect(after.filter((a) => a.type === "stage_change").length).toBe(stageChangesBefore);
  await page.goto(`/deals/${deal.id}`);
  await expect(page.getByTestId("timeline-entry").filter({ hasText: "Moved from" }).first()).toBeVisible();
});

test("[D1] [T5] deleting a deal takes its timeline with it", async ({ page }) => {
  const deal = (await apiAll<Deal>(page, "/deals?stage=proposal"))[0];
  const activities = await apiAll<unknown>(page, `/activities?deal_id=${deal.id}`);
  await page.goto(`/deals/${deal.id}`);
  await page.getByRole("button", { name: "Delete", exact: true }).click();
  const dialog = alertDialog(page);
  await expect(dialog).toContainText(`${activities.length} activit`);
  await dialog.getByRole("button", { name: /^Delete deal/ }).click();
  await expect(page).toHaveURL("/deals");
  await expect(page.getByRole("link", { name: deal.name, exact: true })).toHaveCount(0);
  expect((await apiAll<unknown>(page, `/activities?deal_id=${deal.id}`)).length).toBe(0);
});
