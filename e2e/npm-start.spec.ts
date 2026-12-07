import http from "node:http";
import { expect, test } from "./fixtures";
import { npmStart, tempDb, waitForExit } from "./support/server";

const PORT = 8125;
const FOREIGN_PORT = 8126;

async function waitForText(output: () => string, text: string, timeoutMs = 90_000) {
  const until = Date.now() + timeoutMs;
  while (Date.now() < until) {
    if (output().includes(text)) return;
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  throw new Error(`Never saw "${text}". Output:\n${output()}`);
}

test("[X1] npm start serves the app; a second run reports it's already running", async ({ page }) => {
  test.setTimeout(150_000);
  const first = npmStart(PORT, tempDb());
  try {
    await waitForText(first.output, "Press Ctrl+C to stop it.");
    expect(first.output()).toContain(`Accountable is running at http://localhost:${PORT}`);
    await page.goto(`http://localhost:${PORT}/`);
    await expect(page.getByRole("heading", { name: "Revenue won" })).toBeVisible();

    const second = npmStart(PORT, tempDb());
    expect(await waitForExit(second.child)).toBe(0);
    expect(second.output()).toContain(`Accountable is already running at http://localhost:${PORT}`);
  } finally {
    first.child.kill("SIGINT");
    await waitForExit(first.child);
  }
});

test("[X1] npm start explains when something else is using the port", async () => {
  const foreign = http.createServer((_req, res) => res.end("another app"));
  await new Promise<void>((resolve) => foreign.listen(FOREIGN_PORT, "127.0.0.1", resolve));
  try {
    const run = npmStart(FOREIGN_PORT, tempDb());
    expect(await waitForExit(run.child)).toBe(1);
    expect(run.output()).toContain(`Something else is already using port ${FOREIGN_PORT}`);
  } finally {
    foreign.close();
  }
});
