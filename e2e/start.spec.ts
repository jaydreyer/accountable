import { expect, test } from "./fixtures";

test("[G1] [DB1] the app opens on the Dashboard with data in every panel", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveTitle("Dashboard · Accountable");
  await expect(page.getByRole("navigation", { name: "Sections" }).getByRole("link")).toHaveText([
    "Dashboard",
    "Organizations",
    "Contacts",
    "Deals",
    "Pipeline",
  ]);
  await expect(page.getByText(/\$[\d.,]+[KM]? USD/).first()).toBeVisible();
  for (const heading of ["Revenue won", "Deals won and lost", "Sales funnel", "Pipeline by stage", "Follow-ups", "Recent activity"]) {
    await expect(page.getByRole("heading", { name: heading })).toBeVisible();
  }
});

test("[G1] [G7] every section loads with data at its own URL", async ({ page }) => {
  await page.goto("/");
  const nav = page.getByRole("navigation", { name: "Sections" });
  for (const [label, url] of [
    ["Organizations", "/organizations"],
    ["Contacts", "/contacts"],
    ["Deals", "/deals"],
  ] as const) {
    await nav.getByRole("link", { name: label }).click();
    await expect(page).toHaveURL(url);
    await expect(page.getByRole("heading", { level: 1, name: label })).toBeVisible();
    await expect(page.locator("table.data-table tbody tr").nth(5)).toBeVisible();
  }
  await nav.getByRole("link", { name: "Pipeline" }).click();
  await expect(page).toHaveURL("/pipeline");
  await expect(page.getByTestId("pipeline-card").nth(5)).toBeVisible();
});

test("[G7] a record page reloads at its own URL and the back button returns to the table", async ({ page }) => {
  await page.goto("/deals");
  const first = page.locator("table.data-table tbody tr").first().getByRole("link").first();
  const name = await first.textContent();
  await first.click();
  await expect(page).toHaveURL(/\/deals\/deal_/);
  await expect(page.getByRole("heading", { level: 1, name: name! })).toBeVisible();
  await page.reload();
  await expect(page.getByRole("heading", { level: 1, name: name! })).toBeVisible();
  await page.goBack();
  await expect(page).toHaveURL("/deals");
  await expect(page.getByRole("heading", { level: 1, name: "Deals" })).toBeVisible();
});

test("[G7] an unknown URL shows the not-found page", async ({ page }) => {
  await page.goto("/no-such-page");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("We couldn't find that page");
  await expect(page.getByRole("link", { name: /dashboard/i }).last()).toBeVisible();
});
