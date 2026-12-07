// X1: install dependencies only when they're missing or older than their lock file.
import { mkdirSync, statSync, utimesSync } from "node:fs";
import path from "node:path";

function mtime(file) {
  try {
    return statSync(file).mtimeMs;
  } catch {
    return null;
  }
}

/** True when `dir` is missing or older than `lockFile`. */
export function needsInstall(dir, lockFile) {
  const installed = mtime(dir);
  if (installed === null) return true;
  const locked = mtime(lockFile);
  return locked !== null && locked > installed;
}

export function installPlan(root) {
  return {
    npm: needsInstall(path.join(root, "node_modules"), path.join(root, "package-lock.json")),
    uv: needsInstall(path.join(root, ".venv"), path.join(root, "uv.lock")),
  };
}

/** Run what's needed. `run(command, args)` must throw on failure. */
/** Mark an install as newer than its lock file, since npm and uv don't always touch the folder.
 *  Never earlier than the lock file's own time: the file system's clock can run a little ahead of Date.now(). */
function touch(dir, lockFile) {
  mkdirSync(dir, { recursive: true });
  const when = new Date(Math.ceil(Math.max(Date.now(), mtime(lockFile) ?? 0)) + 1);
  utimesSync(dir, when, when);
}

export function installIfNeeded(root, run, log = console.log) {
  const plan = installPlan(root);
  if (plan.npm) {
    log("Installing the frontend's packages…");
    run("npm", ["install", "--no-audit", "--no-fund"]);
    touch(path.join(root, "node_modules"), path.join(root, "package-lock.json"));
  }
  if (plan.uv) {
    log("Installing the backend's packages…");
    run("uv", ["sync"]);
    touch(path.join(root, ".venv"), path.join(root, "uv.lock"));
  }
  return plan;
}
