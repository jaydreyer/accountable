import { apiAll, axeIssues, expect, test } from "./fixtures";
import { panel } from "./support/ui";

test("[G1] every screen has no serious or critical accessibility issues", async ({ page }) => {
  const deal = (await apiAll<{ id: string; organization_id: string; main_contact_id: string }>(page, "/deals"))[0];
  for (const path of [
    "/",
    "/organizations",
    "/contacts",
    "/deals",
    "/pipeline",
    `/organizations/${deal.organization_id}`,
    `/contacts/${deal.main_contact_id}`,
    `/deals/${deal.id}`,
    "/no-such-page",
  ]) {
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await page.waitForLoadState("networkidle");
    expect(await axeIssues(page), path).toEqual([]);
  }
});

test("[T6] [T5] the open form and the delete dialog have no serious or critical issues", async ({ page }) => {
  const deal = (await apiAll<{ id: string }>(page, "/deals"))[0];
  await page.goto(`/deals/${deal.id}`);
  await page.getByRole("button", { name: "Edit", exact: true }).click();
  await expect(panel(page)).toBeVisible();
  await panel(page).getByLabel("Name", { exact: true }).fill("");
  await panel(page).getByRole("button", { name: "Save" }).click();
  await expect(panel(page).getByRole("alert").first()).toBeVisible();
  expect(await axeIssues(page), "deal form with errors").toEqual([]);
  await panel(page).getByRole("button", { name: "Cancel" }).click();

  await page.getByRole("button", { name: "Delete", exact: true }).click();
  await expect(page.getByRole("alertdialog").getByRole("button", { name: /^Delete deal/ })).toBeVisible();
  expect(await axeIssues(page), "delete dialog").toEqual([]);
});

test("[T4] table row actions are reachable by Tab", async ({ page }) => {
  await page.goto("/contacts");
  const firstRow = page.locator("table.data-table tbody tr").first();
  await expect(firstRow).toBeVisible();
  const name = (await firstRow.getByRole("link").first().textContent())!;
  await firstRow.getByRole("link").first().focus();
  const edit = page.getByRole("button", { name: `Edit ${name}` });
  for (let i = 0; i < 8 && !(await edit.evaluate((el) => el === document.activeElement)); i += 1) await page.keyboard.press("Tab");
  await expect(edit).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(page.getByRole("button", { name: `Delete ${name}` })).toBeFocused();
});
