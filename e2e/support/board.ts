/** Helpers for the pipeline board. */
import { expect, type Locator, type Page } from "@playwright/test";

export const column = (page: Page, stage: string) => page.getByTestId(`column-${stage}`);
export const cards = (page: Page, stage: string) => column(page, stage).getByTestId("pipeline-card");
export const card = (page: Page, name: string) => page.getByTestId("pipeline-card").filter({ has: page.getByRole("link", { name, exact: true }) });

/** The deal IDs in an open column, top to bottom. */
export async function columnIds(page: Page, stage: string): Promise<string[]> {
  return cards(page, stage).evaluateAll((els) => els.map((el) => el.getAttribute("data-deal-id")!));
}

export async function openBoard(page: Page) {
  await page.goto("/pipeline");
  await expect(page.getByTestId("pipeline-card").first()).toBeVisible();
}

/**
 * Drag with the mouse in small steps, the way a person does. `where` picks the point on the
 * target: its top edge, its middle, or just below it.
 */
export async function drag(page: Page, source: Locator, target: Locator, where: "above" | "middle" | "below" = "middle") {
  const from = (await source.boundingBox())!;
  await page.mouse.move(from.x + from.width / 2, from.y + 20);
  await page.mouse.down();
  await page.mouse.move(from.x + from.width / 2 + 10, from.y + 30, { steps: 5 });
  const to = (await target.boundingBox())!;
  const y = where === "above" ? to.y + 8 : where === "below" ? to.y + to.height + 12 : to.y + to.height / 2;
  await page.mouse.move(to.x + to.width / 2, y, { steps: 20 });
  // Let the board settle before the drop.
  await page.mouse.move(to.x + to.width / 2, y + 1, { steps: 2 });
  await page.mouse.up();
}

export async function stripText(page: Page, stage: string) {
  return (await page.getByTestId(`strip-${stage}`).textContent())!.replace(/\s+/g, " ").trim();
}
