/**
 * Every end-to-end test starts from freshly loaded sample data and fails on any console error,
 * page error or failed request (G6). A test that makes a request fail on purpose matches it with
 * the `allowedErrors` pattern.
 */
import AxeBuilder from "@axe-core/playwright";
import { test as base, expect, type Page } from "@playwright/test";

export const API = "/api/v1";

type Options = { allowedErrors: RegExp | null };
type Fixtures = { resetData: void; consoleCheck: void };

export const test = base.extend<Options & Fixtures>({
  allowedErrors: [null, { option: true }],

  resetData: [
    async ({ request }, use) => {
      const response = await request.post(`${API}/test_resets`);
      expect(response.status(), "the test reset route answers").toBe(204);
      await use();
    },
    { auto: true },
  ],

  consoleCheck: [
    async ({ page, allowedErrors }, use) => {
      const problems: string[] = [];
      const allowed = (text: string) => allowedErrors?.test(text) ?? false;
      page.on("console", (message) => {
        if (message.type() === "error" && !allowed(message.text())) problems.push(`console error: ${message.text()}`);
      });
      page.on("pageerror", (error) => {
        if (!allowed(error.message)) problems.push(`page error: ${error.message}`);
      });
      page.on("requestfailed", (request) => {
        const text = `${request.method()} ${request.url()} ${request.failure()?.errorText ?? ""}`;
        // Requests cut off by leaving the page aren't failures of the app.
        if (request.failure()?.errorText === "net::ERR_ABORTED") return;
        if (!allowed(text)) problems.push(`request failed: ${text}`);
      });
      page.on("response", (response) => {
        const text = `${response.status()} ${response.request().method()} ${response.url()}`;
        if (response.status() >= 400 && !allowed(text)) problems.push(`failed request: ${text}`);
      });
      await use();
      expect(problems, "no console errors or failed requests").toEqual([]);
    },
    { auto: true },
  ],
});

export { expect };

/** Serious and critical accessibility issues on the page as it is now. */
export async function axeIssues(page: Page, include?: string) {
  // Colors are only final once fades have finished.
  await page.waitForFunction(() => document.getAnimations().every((a) => a.playState !== "running"));
  let builder = new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]);
  if (include) builder = builder.include(include);
  const results = await builder.analyze();
  return results.violations
    .filter((v) => v.impact === "serious" || v.impact === "critical")
    .map((v) => `${v.id}: ${v.help} (${v.nodes.map((n) => n.target.join(" ")).join("; ")})`);
}

/** The JSON body of a GET to the API. */
export async function apiGet<T>(page: Page, path: string): Promise<T> {
  const response = await page.request.get(`${API}${path}`);
  expect(response.ok(), `GET ${path}`).toBe(true);
  return (await response.json()) as T;
}

/** Every record of a collection, following cursors. */
export async function apiAll<T>(page: Page, path: string): Promise<T[]> {
  const out: T[] = [];
  let cursor: string | null = null;
  const join = path.includes("?") ? "&" : "?";
  do {
    const body: { data: T[]; pagination: { next_cursor: string | null; has_more: boolean } } = await apiGet(
      page,
      `${path}${join}limit=100${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ""}`,
    );
    out.push(...body.data);
    cursor = body.pagination.has_more ? body.pagination.next_cursor : null;
  } while (cursor);
  return out;
}

/** The local date as YYYY-MM-DD, the app's "today". */
export function localToday(offsetDays = 0): string {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
