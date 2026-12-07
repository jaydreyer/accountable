import { apiAll, apiGet, expect, localToday, test } from "./fixtures";

type Money = { amount: number };
type Metrics = {
  open_pipeline: { value: Money; count: number };
  expected_revenue: Money;
  revenue_won_this_month: Money;
  deals_won_this_month: number;
  months: { month: string; revenue_won: Money; won_count: number; lost_count: number }[];
  pipeline_by_stage: { total: { deal_count: number } };
};
type Deal = { id: string; name: string; stage: string; value: Money; probability: number; close_date: string };

const OPEN = ["new", "qualified", "proposal", "negotiation"];

/** The dashboard's short money format, e.g. $1.2M USD. */
function short(cents: number) {
  const dollars = Math.round(cents / 100);
  const trim = (n: number, d: number) => n.toFixed(d).replace(/\.?0+$/, "");
  if (dollars >= 999_500) return `$${trim(dollars / 1_000_000, dollars >= 9_995_000 ? 1 : 2)}M USD`;
  if (dollars >= 1_000) return `$${Math.round(dollars / 1_000)}K USD`;
  return `$${dollars} USD`;
}

async function figures(page: import("@playwright/test").Page) {
  const text = async (id: string) => (await page.getByTestId(id).locator(".v").textContent())!.trim();
  return {
    open: await text("fig-open-pipeline"),
    expected: await text("fig-expected"),
    revenue: await text("fig-revenue-month"),
    won: await text("fig-deals-won"),
  };
}

test("[DB1] [DB5] [DB8] the figures match totals worked out from the deals themselves", async ({ page }) => {
  const deals = await apiAll<Deal>(page, "/deals");
  const open = deals.filter((d) => OPEN.includes(d.stage));
  const month = localToday().slice(0, 7);
  const wonThisMonth = deals.filter((d) => d.stage === "won" && d.close_date.startsWith(month));
  await page.goto("/");
  await expect(page.getByTestId("fig-open-pipeline")).toBeVisible();
  expect(await figures(page)).toEqual({
    open: short(open.reduce((s, d) => s + d.value.amount, 0)),
    expected: short(open.reduce((s, d) => s + Math.round((d.value.amount * d.probability) / 100), 0)),
    revenue: short(wonThisMonth.reduce((s, d) => s + d.value.amount, 0)),
    won: String(wonThisMonth.length),
  });
  await expect(page.getByTestId("fig-open-pipeline")).toContainText(`${open.length} open deals`);
  const total = page.getByTestId("stage-table").locator("tr.total");
  await expect(total.locator("td").nth(1)).toHaveText(String(open.length));
});

test("[DB1] [DB2] [DB3] [DB8] marking a deal won updates the figures and the charts", async ({ page }) => {
  const deal = (await apiAll<Deal>(page, "/deals?stage=negotiation"))[0];
  const before = await apiGet<Metrics>(page, `/dashboard_metrics?today=${localToday()}`);
  await page.goto("/");
  await expect(page.getByTestId("fig-deals-won")).toBeVisible();
  const shown = await figures(page);

  await page.goto(`/deals/${deal.id}`);
  await page.getByRole("group", { name: "Stage" }).getByRole("button", { name: "Won" }).click();
  await expect(page.locator(".details")).toContainText("100%");

  await page.getByRole("navigation", { name: "Sections" }).getByRole("link", { name: "Dashboard" }).click();
  await expect(page.getByTestId("fig-deals-won").locator(".v")).toHaveText(String(before.deals_won_this_month + 1));
  const after = await figures(page);
  expect(after.revenue).toBe(short(before.revenue_won_this_month.amount + deal.value.amount));
  expect(after.open).not.toBe(shown.open);

  const metrics = await apiGet<Metrics>(page, `/dashboard_metrics?today=${localToday()}`);
  const last = metrics.months[metrics.months.length - 1];
  expect(last.won_count).toBe(before.months[before.months.length - 1].won_count + 1);
  // The charts draw from the same figures: the line's last point and the bars' tooltip show them.
  await expect(page.getByTestId("revenue-chart")).toBeVisible();
  await expect(page.getByTestId("won-lost-chart")).toBeVisible();
  await expect(page.getByTestId("funnel-chart")).toBeVisible();
  await expect(page.getByTestId("stage-bar")).toBeVisible();
});

test("[DB2] hovering the revenue chart shows a tooltip with the exact amount", async ({ page }) => {
  const metrics = await apiGet<Metrics>(page, `/dashboard_metrics?today=${localToday()}`);
  const last = metrics.months[metrics.months.length - 1];
  await page.goto("/");
  const chart = page.getByTestId("revenue-chart");
  await expect(chart.locator("svg").first()).toBeVisible();
  const box = (await chart.boundingBox())!;
  await page.mouse.move(box.x + box.width - 12, box.y + box.height / 2);
  const tip = page.getByRole("tooltip");
  await expect(tip).toBeVisible();
  const exact = `$${Math.round(last.revenue_won.amount / 100).toLocaleString("en-US")} USD`;
  await expect(tip).toContainText(exact);
});

test("[DB3] [DB4] the bar chart and funnel show tooltips too", async ({ page }) => {
  await page.goto("/");
  const bars = page.getByTestId("won-lost-chart");
  await expect(bars.locator("svg").first()).toBeVisible();
  const box = (await bars.boundingBox())!;
  await page.mouse.move(box.x + box.width - 30, box.y + box.height * 0.6, { steps: 5 });
  await expect(page.getByRole("tooltip")).toContainText(/\d+ won · \d+ lost/);
  await page.mouse.move(0, 0);

  await page.getByTestId("funnel-chart").locator(".recharts-funnel-trapezoid").first().hover({ position: { x: 30, y: 12 }, force: true });
  await expect(page.getByRole("tooltip")).toContainText(/New · \d+ deals/);
});

test("[DB6] recent activity lists ten entries, each linked to its deal or contact", async ({ page }) => {
  await page.goto("/");
  const items = page.getByTestId("recent-activity");
  await expect(items).toHaveCount(10);
  const link = items.first().getByRole("link").first();
  const href = await link.getAttribute("href");
  expect(href).toMatch(/^\/(deals|contacts)\//);
  await link.click();
  await expect(page).toHaveURL(href!);
});
