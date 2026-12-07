import { existsSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { defineConfig } from "@playwright/test";

/** The end-to-end tests drive the Google Chrome installed on this computer. */
function chromeInstalled(): boolean {
  const candidates =
    process.platform === "darwin"
      ? ["/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", path.join(os.homedir(), "Applications/Google Chrome.app/Contents/MacOS/Google Chrome")]
      : process.platform === "win32"
        ? [process.env.PROGRAMFILES, process.env["PROGRAMFILES(X86)"], process.env.LOCALAPPDATA]
            .filter(Boolean)
            .map((dir) => path.join(dir as string, "Google", "Chrome", "Application", "chrome.exe"))
        : ["/opt/google/chrome/chrome", "/usr/bin/google-chrome", "/usr/bin/google-chrome-stable"];
  return candidates.some((file) => existsSync(file));
}

if (!chromeInstalled()) {
  throw new Error(
    "The end-to-end tests need Google Chrome, and it isn't installed on this computer. " +
      "Install it from https://www.google.com/chrome/ and run the tests again.",
  );
}

export const E2E_PORT = 8123;

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 30_000,
  expect: { timeout: 7_000 },
  reporter: [["list"]],
  forbidOnly: true,
  use: {
    baseURL: `http://localhost:${E2E_PORT}`,
    channel: "chrome",
    headless: true,
    viewport: { width: 1440, height: 1000 },
    locale: "en-US",
    trace: "retain-on-failure",
  },
  webServer: {
    command: "node e2e/support/serve.mjs",
    url: `http://localhost:${E2E_PORT}/api/v1/stages`,
    reuseExistingServer: false,
    timeout: 120_000,
    stdout: "ignore",
    stderr: "pipe",
    env: { ACCOUNTABLE_PORT: String(E2E_PORT), ACCOUNTABLE_TEST_MODE: "1" },
  },
});
