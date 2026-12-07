import { apiAll, expect, test } from "./fixtures";
import { cards, column, columnIds, drag, openBoard } from "./support/board";
import { toast } from "./support/ui";

type Deal = { id: string; stage: string; position: number };

// The second move fails on purpose, so its 500 isn't a test failure.
test.use({ allowedErrors: /\b500\b|Failed to load resource/ });

test("[P5] when one of two quick moves fails, the board matches the server afterwards and says so", async ({ page }) => {
  await openBoard(page);
  const first = (await cards(page, "new").nth(0).getAttribute("data-deal-id"))!;
  const second = (await cards(page, "new").nth(1).getAttribute("data-deal-id"))!;

  let patches = 0;
  await page.route("**/api/v1/deals/*", async (route) => {
    if (route.request().method() !== "PATCH") return route.continue();
    patches += 1;
    if (patches === 1) {
      // Slow the first save so the second drag happens while it's still on its way.
      await new Promise((resolve) => setTimeout(resolve, 600));
      return route.continue();
    }
    return route.fulfill({
      status: 500,
      contentType: "application/json",
      body: JSON.stringify({ error: { code: "internal_error", message: "Something went wrong on our side." } }),
    });
  });

  await drag(page, column(page, "new").locator(`[data-deal-id="${first}"]`), column(page, "qualified"));
  await drag(page, column(page, "new").locator(`[data-deal-id="${second}"]`), column(page, "proposal"));

  await expect(toast(page, /Couldn't move/)).toBeVisible();
  await expect.poll(() => patches).toBe(2);

  const server = await apiAll<Deal>(page, "/deals");
  const stageOf = (id: string) => server.find((d) => d.id === id)!.stage;
  expect(stageOf(first)).toBe("qualified");
  expect(stageOf(second)).toBe("new");
  for (const stage of ["new", "qualified", "proposal", "negotiation"]) {
    const expected = server.filter((d) => d.stage === stage).sort((a, b) => a.position - b.position).map((d) => d.id);
    await expect.poll(() => columnIds(page, stage)).toEqual(expected);
  }
});
