import { apiAll, expect, localToday, test } from "./fixtures";
import { submitPanel } from "./support/ui";

test("[DB7] [A3] a follow-up due tomorrow shows on the dashboard and can be marked done there; overdue ones come first", async ({ page }) => {
  const contact = (await apiAll<{ id: string; full_name: string }>(page, "/contacts"))[0];
  await page.goto(`/contacts/${contact.id}`);
  await page.getByRole("button", { name: "Log activity" }).click();
  await submitPanel(page, { Description: "Send Rosa the pricing sheet", "Follow-up date (optional)": localToday(1) }, "Log activity");

  await page.goto("/");
  const followUps = page.getByRole("list", { name: "Follow-ups" });
  const item = followUps.getByRole("listitem").filter({ hasText: "Send Rosa the pricing sheet" });
  await expect(item).toBeVisible();

  const items = followUps.getByRole("listitem");
  const overdue = items.filter({ hasText: "Overdue" });
  const overdueCount = await overdue.count();
  expect(overdueCount).toBeGreaterThan(0);
  for (let i = 0; i < overdueCount; i += 1) await expect(items.nth(i)).toContainText("Overdue");
  const color = await overdue.first().getByText("Overdue").evaluate((el) => getComputedStyle(el).backgroundColor);
  expect(color).toBe("rgb(214, 58, 96)");

  await item.getByRole("checkbox", { name: "Mark done: Send Rosa the pricing sheet" }).click();
  await expect(item).toHaveCount(0);
  await page.reload();
  await expect(followUps.getByText("Send Rosa the pricing sheet")).toHaveCount(0);
});
