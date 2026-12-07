import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, utimesSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { installIfNeeded, installPlan } from "./install.mjs";

function repo() {
  const root = mkdtempSync(path.join(os.tmpdir(), "acc-install-"));
  writeFileSync(path.join(root, "package-lock.json"), "{}");
  writeFileSync(path.join(root, "uv.lock"), "");
  return root;
}
const at = (file, seconds) => utimesSync(file, seconds, seconds);

test("[X1] installs both when node_modules and .venv are missing", () => {
  assert.deepEqual(installPlan(repo()), { npm: true, uv: true });
});

test("[X1] skips both when they're newer than their lock files", () => {
  const root = repo();
  mkdirSync(path.join(root, "node_modules"));
  mkdirSync(path.join(root, ".venv"));
  at(path.join(root, "package-lock.json"), 1_000);
  at(path.join(root, "uv.lock"), 1_000);
  at(path.join(root, "node_modules"), 2_000);
  at(path.join(root, ".venv"), 2_000);
  assert.deepEqual(installPlan(root), { npm: false, uv: false });
});

test("[X1] reinstalls when a lock file is newer than what's installed", () => {
  const root = repo();
  mkdirSync(path.join(root, "node_modules"));
  mkdirSync(path.join(root, ".venv"));
  at(path.join(root, "node_modules"), 1_000);
  at(path.join(root, "package-lock.json"), 2_000);
  at(path.join(root, ".venv"), 2_000);
  at(path.join(root, "uv.lock"), 1_000);
  assert.deepEqual(installPlan(root), { npm: true, uv: false });
});

test("[X1] runs only the installs that are needed", () => {
  const root = repo();
  mkdirSync(path.join(root, ".venv"));
  at(path.join(root, "uv.lock"), 1_000);
  at(path.join(root, ".venv"), 2_000);
  const ran = [];
  installIfNeeded(root, (command, args) => ran.push([command, ...args].join(" ")), () => {});
  assert.deepEqual(ran, ["npm install --no-audit --no-fund"]);
  assert.deepEqual(installPlan(root), { npm: false, uv: false }, "the next start installs nothing");
});
