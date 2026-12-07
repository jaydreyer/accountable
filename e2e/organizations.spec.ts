import { apiAll, expect, test } from "./fixtures";
import { cell, firstColumn, panel, row, rows, search, submitPanel } from "./support/ui";

test.beforeEach(async ({ page }) => {
  await page.goto("/organizations");
  await expect(rows(page).first()).toBeVisible();
});

test("[T1] [T2] the table shows the spec's columns, searches and sorts", async ({ page }) => {
  const headings = (await page.locator("table.data-table thead th").allTextContents()).map((t) => t.trim()).filter(Boolean);
  expect(headings).toEqual(["Name", "Industry", "Website", "Contacts", "Open deals", "Open value", "Actions"]);

  const all = await apiAll<{ name: string; industry: string | null }>(page, "/organizations");
  const industry = all[0].industry!;
  await search(page, "Search organizations", industry.toUpperCase());
  const expected = all.filter((o) => o.name.toLowerCase().includes(industry.toLowerCase()) || o.industry === industry).length;
  await expect(rows(page)).toHaveCount(expected);
  await search(page, "Search organizations", "");

  await page.getByRole("button", { name: "Name" }).click();
  const names = await firstColumn(page);
  expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b)));
  await page.getByRole("button", { name: "Name" }).click();
  expect(await firstColumn(page)).toEqual([...names].reverse());
  await expect(page.getByRole("columnheader", { name: /Name/ })).toHaveAttribute("aria-sort", "descending");
});

test("[T3] [T6] [G2] add an organization, find it, edit it, and it survives a refresh", async ({ page }) => {
  await page.getByRole("button", { name: "Add organization" }).click();
  await panel(page).getByRole("button", { name: "Add organization" }).click();
  await expect(panel(page).getByText("Name is required")).toBeVisible();
  await submitPanel(page, { Name: "Zephyr Analytics", Website: "https://zephyr.example", Industry: "Software" }, "Add organization");

  await search(page, "Search organizations", "zephyr");
  await expect(rows(page)).toHaveCount(1);
  expect(await cell(page, "Zephyr Analytics", "Website")).toBe("zephyr.example");

  await page.getByRole("button", { name: "Edit Zephyr Analytics" }).click();
  await submitPanel(page, { Industry: "Data" }, "Save");
  expect(await cell(page, "Zephyr Analytics", "Industry")).toBe("Data");

  await page.reload();
  await search(page, "Search organizations", "zephyr");
  expect(await cell(page, "Zephyr Analytics", "Industry")).toBe("Data");
});

test("[T4] [R1] a row opens its page with its contacts and deals; add a contact and a deal from it", async ({ page }) => {
  const orgs = await apiAll<{ id: string; name: string; contact_count: number; deal_count: number }>(page, "/organizations");
  const org = orgs.find((o) => o.contact_count > 0 && o.deal_count > 0)!;
  await row(page, org.name).locator("td").nth(1).click();
  await expect(page).toHaveURL(`/organizations/${org.id}`);
  await expect(page.getByRole("heading", { level: 1, name: org.name })).toBeVisible();

  const contactsPanel = page.getByRole("region", { name: "Contacts" });
  const dealsPanel = page.getByRole("region", { name: "Deals" });
  await expect(contactsPanel.getByRole("listitem")).toHaveCount(org.contact_count);
  await expect(dealsPanel.getByRole("listitem")).toHaveCount(org.deal_count);

  await contactsPanel.getByRole("button", { name: "Add contact" }).click();
  await expect(panel(page).getByLabel("Organization", { exact: true })).toHaveValue(org.id);
  await submitPanel(page, { "First name": "Quinn", "Last name": "Okafor" }, "Add contact");
  await expect(contactsPanel.getByRole("link", { name: "Quinn Okafor" })).toBeVisible();

  await dealsPanel.getByRole("button", { name: "Add deal" }).click();
  await expect(panel(page).getByLabel("Organization", { exact: true })).toHaveValue(org.id);
  await submitPanel(page, { Name: "Quinn's first order", "Main contact": "Quinn Okafor", "Value (USD)": "12000" }, "Add deal");
  await expect(dealsPanel.getByRole("link", { name: "Quinn's first order" })).toBeVisible();
  await expect(page.locator(".facts")).toContainText(`${org.contact_count + 1} contacts`);

  await page.reload();
  await expect(dealsPanel.getByRole("link", { name: "Quinn's first order" })).toBeVisible();
});

test("[T4] row actions are reachable with the keyboard", async ({ page }) => {
  const first = (await firstColumn(page))[0];
  await page.getByRole("link", { name: first, exact: true }).focus();
  // Tab moves through the row's links to its Edit button.
  for (let i = 0; i < 6; i += 1) {
    await page.keyboard.press("Tab");
    if (await page.getByRole("button", { name: `Edit ${first}` }).evaluate((el) => el === document.activeElement)) break;
  }
  await expect(page.getByRole("button", { name: `Edit ${first}` })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(panel(page)).toBeVisible();
  await expect(panel(page).getByLabel("Name", { exact: true })).toHaveValue(first);
});
