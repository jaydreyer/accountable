import { apiAll, expect, test } from "./fixtures";
import { card, cards, column, openBoard } from "./support/board";
import { panel, rows, submitPanel } from "./support/ui";

test("[P6] the + in a column adds a deal at that stage, at the top", async ({ page }) => {
  const contact = (await apiAll<{ full_name: string; organization_name: string }>(page, "/contacts"))[0];
  await openBoard(page);
  await page.getByRole("button", { name: "Add deal at Proposal" }).click();
  await expect(panel(page).getByLabel("Stage", { exact: true })).toHaveValue("proposal");
  await submitPanel(page, { Name: "Cold-chain retrofit", Organization: contact.organization_name, "Main contact": contact.full_name, "Value (USD)": "80000" }, "Add deal");
  await expect(cards(page, "proposal").first()).toContainText("Cold-chain retrofit");
  await page.reload();
  await expect(cards(page, "proposal").first()).toContainText("Cold-chain retrofit");
});

test("[P1] + N earlier opens the Deals table filtered to Won", async ({ page }) => {
  const won = await apiAll<unknown>(page, "/deals?stage=won");
  await openBoard(page);
  await column(page, "won").getByRole("link", { name: `+ ${won.length - 10} earlier` }).click();
  await expect(page).toHaveURL("/deals?stage=won");
  await expect(rows(page)).toHaveCount(won.length);
});

test("[P1] clicking a card or a Won row opens the deal", async ({ page }) => {
  await openBoard(page);
  const first = cards(page, "qualified").first();
  const id = await first.getAttribute("data-deal-id");
  await first.locator(".o").click();
  await expect(page).toHaveURL(`/deals/${id}`);
  await page.goBack();
  const row = column(page, "won").getByTestId("closed-row").first();
  const name = (await row.getByRole("link").first().textContent())!;
  await row.getByRole("link").first().click();
  await expect(page.getByRole("heading", { level: 1, name })).toBeVisible();
});

test("[P1] the board's search narrows the cards", async ({ page }) => {
  await openBoard(page);
  const name = (await cards(page, "proposal").first().getByRole("link").first().textContent())!;
  await page.getByRole("searchbox", { name: "Search deals" }).fill(name.slice(0, 8).toUpperCase());
  await expect(card(page, name)).toBeVisible();
  const visible = await page.getByTestId("pipeline-card").count();
  const all = await apiAll<{ name: string; organization_name: string; stage: string }>(page, "/deals");
  const q = name.slice(0, 8).toLowerCase();
  const expected = all.filter((d) => ["new", "qualified", "proposal", "negotiation"].includes(d.stage) && (d.name.toLowerCase().includes(q) || d.organization_name.toLowerCase().includes(q)));
  expect(visible).toBe(expected.length);
});
