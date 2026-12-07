import { expect, test } from "./fixtures";

test("[G1] every screen renders with the brand fonts and nothing fetched from outside this computer", async ({ page, baseURL }) => {
  const outside: string[] = [];
  const host = new URL(baseURL!).host;
  await page.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (url.host === host || url.hostname === "127.0.0.1" || url.protocol === "data:") return route.continue();
    outside.push(url.href);
    return route.fulfill({ status: 204 });
  });

  for (const [path, ready] of [
    ["/", "Revenue won"],
    ["/organizations", "Organizations"],
    ["/contacts", "Contacts"],
    ["/deals", "Deals"],
    ["/pipeline", "Pipeline"],
  ] as const) {
    await page.goto(path);
    await expect(page.getByRole("heading", { name: ready }).first()).toBeVisible();
    const fonts = await page.evaluate(async () => {
      await document.fonts.ready;
      return [...document.fonts].filter((f) => f.status === "loaded").map((f) => f.family.replace(/"/g, ""));
    });
    expect(fonts, path).toContain("Instrument Sans");
    expect(fonts, path).toContain("JetBrains Mono");
    const body = await page.evaluate(() => getComputedStyle(document.body).fontFamily);
    expect(body).toContain("Instrument Sans");
  }
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Revenue won" })).toBeVisible();
  const serif = await page.evaluate(async () => {
    await document.fonts.ready;
    return [...document.fonts].some((f) => f.status === "loaded" && f.family.replace(/"/g, "") === "Instrument Serif");
  });
  expect(serif).toBe(true);
  expect(outside).toEqual([]);
});
