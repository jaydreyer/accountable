import { apiAll, expect, localToday, test } from "./fixtures";
import { panel, submitPanel } from "./support/ui";

test("[A1] [A2] [R4] [R5] [R2] log a call with a follow-up on a deal; it shows on the deal and main contact; edit and delete it", async ({ page }) => {
  const deal = (await apiAll<{ id: string; name: string; main_contact_id: string }>(page, "/deals?stage=proposal"))[0];
  await page.goto(`/deals/${deal.id}`);
  await expect(page.getByRole("heading", { level: 1, name: deal.name })).toBeVisible();

  await page.getByRole("button", { name: "Log activity" }).click();
  await panel(page).getByRole("radio", { name: "Call" }).check();
  await submitPanel(page, { Description: "Called about the rollout plan", "Follow-up date (optional)": localToday(3) }, "Log activity");

  const first = page.getByTestId("timeline-entry").first();
  await expect(first).toContainText("Called about the rollout plan");
  await expect(first.getByRole("img", { name: "Call" })).toBeVisible();
  await expect(first.getByRole("checkbox", { name: "Done" })).not.toBeChecked();

  await page.goto(`/contacts/${deal.main_contact_id}`);
  await expect(page.getByTestId("timeline-entry").first()).toContainText("Called about the rollout plan");
  await expect(page.getByTestId("timeline-entry").first().getByRole("link", { name: deal.name })).toBeVisible();

  await page.getByTestId("timeline-entry").first().getByRole("button", { name: "Edit “Called about the rollout plan”" }).click();
  await submitPanel(page, { Description: "Called about the rollout plan and pricing" }, "Save");
  await expect(page.getByTestId("timeline-entry").first()).toContainText("Called about the rollout plan and pricing");

  await page.getByTestId("timeline-entry").first().getByRole("button", { name: /^Delete “/ }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Delete activity" }).click();
  await expect(page.getByText("Called about the rollout plan and pricing")).toHaveCount(0);
  await page.goto(`/deals/${deal.id}`);
  await expect(page.getByTestId("timeline-entry").first()).not.toContainText("rollout plan");
});

test("[R4] [R5] [S3] timelines are newest first and stage changes have no edit or delete", async ({ page }) => {
  const deal = (await apiAll<{ id: string }>(page, "/deals?stage=negotiation"))[0];
  await page.goto(`/deals/${deal.id}`);
  const entries = page.getByTestId("timeline-entry");
  await expect(entries.first()).toBeVisible();
  const times = await entries.locator("time").evaluateAll((els) => els.map((e) => e.getAttribute("datetime")!));
  expect(times).toEqual([...times].sort().reverse());
  const stageChanges = entries.filter({ has: page.getByRole("img", { name: "Stage change" }) });
  expect(await stageChanges.count()).toBeGreaterThan(0);
  await expect(stageChanges.getByRole("button")).toHaveCount(0);
});
