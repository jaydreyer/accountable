import path from "node:path";

import { expect, test as base, type APIRequestContext } from "@playwright/test";

import { ALEX, signInThroughScreen, stack } from "./helpers";

const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);

type Fixtures = {
  /** Names a console error this test expects. Anything else fails it. */
  expectConsoleError: (pattern: RegExp) => void;
  appChecks: void;
};

type WatchState = { allowed: RegExp[]; problems: string[] };

type Options = {
  /** Starts the test signed out, for the sign-in tests. Every other test starts signed in as Alex Rivera. */
  signedOut: boolean;
};

type WorkerFixtures = {
  /** Alex Rivera's session, signed in once through the screen for this worker's tests. */
  workerSession: { file: string; token: string };
};

const APP = `http://127.0.0.1:${stack.webPort}`;

export const test = base.extend<Fixtures & Options & { watchState: WatchState }, WorkerFixtures>({
  baseURL: APP,
  signedOut: [false, { option: true }],

  workerSession: [
    async ({ browser }, use) => {
      // Each worker has its own servers and port, so its own browser storage.
      const file = path.join(path.dirname(stack.database), "signed-in.json");
      const context = await browser.newContext({ baseURL: APP });
      const page = await context.newPage();
      await page.goto("/");
      const token = await signInThroughScreen(page, ALEX.email);
      await expect(page.getByRole("navigation", { name: "Sections" })).toBeVisible();
      await context.storageState({ path: file });
      await context.close();
      await use({ file, token });
    },
    { scope: "worker" },
  ],

  storageState: async ({ signedOut, workerSession }, use) => {
    await use(signedOut ? { cookies: [], origins: [] } : workerSession.file);
  },

  /** Calls the API as the signed-in person, or as nobody when signed out. */
  request: async ({ playwright, signedOut, workerSession }, use) => {
    const request: APIRequestContext = await playwright.request.newContext({
      baseURL: APP,
      extraHTTPHeaders: signedOut ? {} : { Authorization: `Bearer ${workerSession.token}` },
    });
    await use(request);
    await request.dispose();
  },

  watchState: async ({}, use) => {
    await use({ allowed: [], problems: [] });
  },

  expectConsoleError: async ({ watchState }, use) => {
    await use((pattern) => watchState.allowed.push(pattern));
  },

  appChecks: [
    async ({ page, watchState }, use) => {
      const isAllowed = (text: string) => watchState.allowed.some((pattern) => pattern.test(text));

      page.on("console", (message) => {
        if (message.type() !== "error") return;
        const where = message.location().url;
        const text = `${message.text()} ${where}`;
        if (!isAllowed(text)) watchState.problems.push(`Console error: ${text}`);
      });
      page.on("pageerror", (error) => {
        if (!isAllowed(error.message)) watchState.problems.push(`Page error: ${error.message}`);
      });
      page.on("request", (request) => {
        const url = new URL(request.url());
        if (!["http:", "https:", "ws:", "wss:"].includes(url.protocol)) return;
        if (!LOCAL_HOSTS.has(url.hostname)) watchState.problems.push(`Left the computer: ${request.url()}`);
      });

      await use();

      expect(watchState.problems, "Console errors or outside requests").toEqual([]);
    },
    { auto: true },
  ],
});

export { expect };
