import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { test } from "node:test";
import { browserCommand, openBrowser } from "./open-browser.mjs";

const URL = "http://localhost:8000";

test("[X1] the right command for each platform", () => {
  assert.deepEqual(browserCommand(URL, "darwin"), { command: "open", args: [URL] });
  assert.deepEqual(browserCommand(URL, "win32"), { command: "cmd", args: ["/c", "start", '""', URL] });
  assert.deepEqual(browserCommand(URL, "linux"), { command: "xdg-open", args: [URL] });
});

function fakeSpawn(outcome) {
  const calls = [];
  const spawnImpl = (command, args) => {
    calls.push([command, ...args]);
    const child = new EventEmitter();
    setImmediate(() => (outcome === "error" ? child.emit("error", new Error("ENOENT")) : child.emit("exit", outcome)));
    return child;
  };
  return { calls, spawnImpl };
}

test("[X1] opening uses the platform's command", async () => {
  const delete_ = process.env.ACCOUNTABLE_NO_BROWSER;
  delete process.env.ACCOUNTABLE_NO_BROWSER;
  try {
    const { calls, spawnImpl } = fakeSpawn(0);
    const lines = [];
    assert.equal(await openBrowser(URL, { platform: "linux", spawnImpl, log: (l) => lines.push(l) }), true);
    assert.deepEqual(calls, [["xdg-open", URL]]);
  } finally {
    if (delete_ !== undefined) process.env.ACCOUNTABLE_NO_BROWSER = delete_;
  }
});

test("[X1] the URL is printed when opening fails", async () => {
  const saved = process.env.ACCOUNTABLE_NO_BROWSER;
  delete process.env.ACCOUNTABLE_NO_BROWSER;
  try {
    for (const outcome of ["error", 1]) {
      const { spawnImpl } = fakeSpawn(outcome);
      const lines = [];
      assert.equal(await openBrowser(URL, { platform: "darwin", spawnImpl, log: (l) => lines.push(l) }), false);
      assert.deepEqual(lines, [`Open ${URL} in your browser.`]);
    }
  } finally {
    if (saved !== undefined) process.env.ACCOUNTABLE_NO_BROWSER = saved;
  }
});
