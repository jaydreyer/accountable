import { apiGet, expect, test } from "./fixtures";
import type { Page } from "@playwright/test";
import { column, columnIds, openBoard } from "./support/board";

/** Press keys one at a time, giving the board a moment to measure after each, as a person would. */
async function keys(page: Page, ...names: string[]) {
  for (const name of names) {
    await page.keyboard.press(name);
    await page.waitForTimeout(200);
  }
}

test("[P7] a card can be moved with the keyboard alone", async ({ page }) => {
  await openBoard(page);
  const ids = await columnIds(page, "new");
  const id = ids[0];
  const deal = await apiGet<{ name: string }>(page, `/deals/${id}`);
  const grip = page.getByRole("button", { name: `Move ${deal.name}`, exact: true });
  await grip.focus();
  await expect(grip).toBeFocused();
  await keys(page, "Space", "ArrowRight", "Space");
  await expect(page.getByRole("status").filter({ hasText: `Dropped ${deal.name} in the Qualified column.` })).toBeAttached();
  await expect(column(page, "qualified").locator(`[data-deal-id="${id}"]`)).toBeVisible();
  await expect.poll(async () => (await apiGet<{ stage: string }>(page, `/deals/${id}`)).stage).toBe("qualified");

  // And within a column: down one place.
  const before = await columnIds(page, "qualified");
  const top = await apiGet<{ name: string }>(page, `/deals/${before[0]}`);
  await page.getByRole("button", { name: `Move ${top.name}`, exact: true }).focus();
  await keys(page, "Space", "ArrowDown", "Space");
  await expect.poll(() => columnIds(page, "qualified")).toEqual([before[1], before[0], ...before.slice(2)]);
  await page.reload();
  await expect.poll(() => columnIds(page, "qualified")).toEqual([before[1], before[0], ...before.slice(2)]);
});
