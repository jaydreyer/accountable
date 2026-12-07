/** Small helpers for driving the app's forms and tables. */
import { expect, type Locator, type Page } from "@playwright/test";

export const panel = (page: Page) => page.getByRole("dialog");
export const alertDialog = (page: Page) => page.getByRole("alertdialog");
export const rows = (page: Page) => page.locator("table.data-table tbody tr");
export const toast = (page: Page, text: string | RegExp) => page.locator(".toast").filter({ hasText: text });

/** The first column's text for each row, in order. */
export async function firstColumn(page: Page): Promise<string[]> {
  return (await rows(page).locator("td:first-child").allTextContents()).map((t) => t.trim());
}

export async function search(page: Page, label: string, text: string) {
  await page.getByRole("searchbox", { name: label }).fill(text);
}

export async function fill(scope: Locator | Page, values: Record<string, string>) {
  for (const [label, value] of Object.entries(values)) {
    const field = scope.getByLabel(label, { exact: true });
    const tag = await field.evaluate((el) => el.tagName);
    if (tag === "SELECT") await field.selectOption({ label: value });
    else await field.fill(value);
  }
}

/** Fill the open side panel and press its save button, then wait for it to close. */
export async function submitPanel(page: Page, values: Record<string, string>, save: string) {
  const dialog = panel(page);
  await expect(dialog).toBeVisible();
  await fill(dialog, values);
  await dialog.getByRole("button", { name: save, exact: true }).click();
  await expect(dialog).toBeHidden();
}

export function row(page: Page, text: string) {
  return rows(page).filter({ hasText: text });
}

/** The cell under a heading in a table row. */
export async function cell(page: Page, rowText: string, heading: string): Promise<string> {
  const headings = (await page.locator("table.data-table thead th").allTextContents()).map((t) => t.replace(/[↑↓]/g, "").trim());
  const index = headings.indexOf(heading);
  expect(index, `column ${heading}`).toBeGreaterThanOrEqual(0);
  return ((await row(page, rowText).first().locator("td").nth(index).textContent()) ?? "").trim();
}
