import { apiAll, apiGet, expect, localToday, test } from "./fixtures";
import { card, cards, column, columnIds, drag, openBoard, stripText } from "./support/board";
import { cell, rows, search } from "./support/ui";

type Deal = { id: string; name: string; stage: string; probability: number; position: number; close_date: string };

const byPosition = (deals: Deal[], stage: string) =>
  deals.filter((d) => d.stage === stage).sort((a, b) => a.position - b.position).map((d) => d.id);

test("[P3] [P4] [S2] dragging to another column changes stage, probability and totals at once", async ({ page }) => {
  await openBoard(page);
  const moving = cards(page, "new").first();
  const name = (await moving.getByRole("link").first().textContent())!;
  const newBefore = await stripText(page, "new");
  const proposalBefore = await stripText(page, "proposal");
  const totalBefore = await page.getByTestId("strip-total").textContent();

  await drag(page, moving, cards(page, "proposal").first(), "above");

  const moved = card(page, name);
  await expect(column(page, "proposal").getByRole("link", { name, exact: true })).toBeVisible();
  await expect(moved).toContainText("50%");
  expect(await stripText(page, "new")).not.toBe(newBefore);
  expect(await stripText(page, "proposal")).not.toBe(proposalBefore);
  await expect(page.getByTestId("strip-total")).not.toHaveText(totalBefore!); // expected revenue went up

  await page.reload();
  await expect(column(page, "proposal").getByRole("link", { name, exact: true })).toBeVisible();
  expect((await columnIds(page, "proposal"))[0]).toBe(await moved.getAttribute("data-deal-id"));

  await page.goto("/deals");
  await search(page, "Search deals", name);
  expect(await cell(page, name, "Stage")).toBe("Proposal");
  expect(await cell(page, name, "Probability")).toBe("50%");
});

test("[S4] [P1] dropping on Won puts the deal at the top of Won with today's date", async ({ page }) => {
  await openBoard(page);
  const moving = cards(page, "negotiation").first();
  const id = (await moving.getAttribute("data-deal-id"))!;
  const name = (await moving.getByRole("link").first().textContent())!;
  await drag(page, moving, column(page, "won"));
  const won = column(page, "won").getByTestId("closed-row");
  await expect(won.first()).toContainText(name);
  await page.reload();
  await expect(column(page, "won").getByTestId("closed-row").first()).toContainText(name);
  expect(await apiGet<Deal>(page, `/deals/${id}`)).toMatchObject({ stage: "won", probability: 100, close_date: localToday() });
});

test("[P2] drag within a column to the top, the middle and the bottom; the order survives a refresh", async ({ page }) => {
  await openBoard(page);
  const stage = "qualified";
  const start = await columnIds(page, stage);
  expect(start.length).toBeGreaterThanOrEqual(3);
  const cardById = (id: string) => column(page, stage).locator(`[data-deal-id="${id}"]`);

  // Bottom card to the top.
  const last = start[start.length - 1];
  await drag(page, cardById(last), cardById(start[0]), "above");
  await expect.poll(() => columnIds(page, stage)).toEqual([last, ...start.slice(0, -1)]);

  // The top card to the bottom.
  let now = await columnIds(page, stage);
  await drag(page, cardById(now[0]), cardById(now[now.length - 1]), "below");
  await expect.poll(() => columnIds(page, stage)).toEqual([...now.slice(1), now[0]]);

  // The top card into the middle, below the second.
  now = await columnIds(page, stage);
  await drag(page, cardById(now[0]), cardById(now[1]), "middle");
  await expect.poll(() => columnIds(page, stage)).toEqual([now[1], now[0], ...now.slice(2)]);

  const shown = await columnIds(page, stage);
  await expect.poll(async () => byPosition(await apiAll<Deal>(page, "/deals"), stage)).toEqual(shown);
  await page.reload();
  await expect.poll(() => columnIds(page, stage)).toEqual(shown);
});

test("[P2] [P6] a card dropped into an empty column lands there", async ({ page }) => {
  // Empty the Negotiation column first.
  for (const deal of await apiAll<Deal>(page, "/deals?stage=negotiation")) {
    const response = await page.request.patch(`/api/v1/deals/${deal.id}`, { data: { stage: "proposal" } });
    expect(response.ok()).toBe(true);
  }
  await openBoard(page);
  await expect(cards(page, "negotiation")).toHaveCount(0);
  const moving = cards(page, "new").first();
  const id = (await moving.getAttribute("data-deal-id"))!;
  await drag(page, moving, column(page, "negotiation"));
  await expect(cards(page, "negotiation")).toHaveCount(1);
  await page.reload();
  await expect.poll(() => columnIds(page, "negotiation")).toEqual([id]);
  expect(await apiGet<Deal>(page, `/deals/${id}`)).toMatchObject({ stage: "negotiation", probability: 75 });
});

test("[P3] [P4] the strip and column totals match the open deals", async ({ page }) => {
  await openBoard(page);
  const deals = await apiAll<Deal & { value: { amount: number } }>(page, "/deals");
  for (const stage of ["new", "qualified", "proposal", "negotiation"]) {
    const count = deals.filter((d) => d.stage === stage).length;
    await expect(cards(page, stage)).toHaveCount(count);
    expect(await stripText(page, stage)).toContain(String(count));
  }
  const open = deals.filter((d) => ["new", "qualified", "proposal", "negotiation"].includes(d.stage));
  await expect(page.getByTestId("strip-total")).toContainText(`All open deals · ${open.length}`);
  void rows;
});
