// First-run setup, shared by dev, test, seed and empty.
// Node built-ins only: on the first run, no npm package is installed yet.

import { spawn, spawnSync } from "node:child_process";
import { existsSync, statSync } from "node:fs";
import net from "node:net";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
export const MIN_NODE_MAJOR = 24;

/** The three settings in .env that point Accountable at the team's Supabase project. */
export const SUPABASE_SETTINGS = ["DATABASE_URL", "SUPABASE_URL", "SUPABASE_PUBLISHABLE_KEY"];
/** Set for the tests, npm run dev:local and ui-check: sign in with the stand-in, never Supabase. */
export const TEST_SIGN_IN = "ACCOUNTABLE_TEST_SIGN_IN";

// npm writes package-lock.json and the hidden lockfile within a millisecond of
// each other, so a straight "is it newer" check could reinstall for no reason,
// and a needless install is what would break an offline start.
export const LOCKFILE_MARGIN_MS = 2000;

const UV_HELP = "Install uv from https://docs.astral.sh/uv/getting-started/installation/ and try again.";
const NODE_HELP = "Install the current LTS from https://nodejs.org and try again.";

export function nodeProblem(version) {
  const major = Number(String(version).replace(/^v/, "").split(".")[0]);
  if (Number.isInteger(major) && major >= MIN_NODE_MAJOR) return null;
  return `Accountable needs Node ${MIN_NODE_MAJOR} or later, and this computer has ${version}. ${NODE_HELP}`;
}

export function uvProblem(uvFound) {
  return uvFound ? null : `Accountable needs uv, which isn't installed. ${UV_HELP}`;
}

// Times are in milliseconds. installedTime is null when the hidden lockfile is missing.
export function needsInstall({ hasNodeModules, lockTime, installedTime }) {
  if (!hasNodeModules || installedTime === null) return true;
  return lockTime - installedTime > LOCKFILE_MARGIN_MS;
}

// What to do when npm install fails. With packages already there, the app can
// probably still run, so a dropped connection shouldn't stop it.
export function afterFailedInstall(hasNodeModules) {
  if (hasNodeModules) {
    return { stop: false, message: "Couldn't update the packages, so carrying on with the ones already installed." };
  }
  return { stop: true, message: "Couldn't install the packages. The first run needs an internet connection." };
}

/**
 * Reads .env into the environment, with Node's own reader. A setting already in the
 * environment wins. The tests and npm run dev:local never read it, so whatever it
 * holds, they can't reach Supabase.
 */
export function loadEnv(file = path.join(ROOT, ".env")) {
  if (process.env[TEST_SIGN_IN] || !existsSync(file)) return false;
  process.loadEnvFile(file);
  return true;
}

/** A copy of the environment with the Supabase settings taken out, for anything that must not reach it. */
export function withoutSupabase(env) {
  const copy = { ...env };
  for (const name of SUPABASE_SETTINGS) delete copy[name];
  return copy;
}

/** The Supabase settings that are missing or blank. */
export function missingSettings(env) {
  return SUPABASE_SETTINGS.filter((name) => !String(env[name] ?? "").trim());
}

export function missingSettingsMessage(missing) {
  const names = missing.join(", ");
  return (
    `.env is missing ${names}. Accountable needs all three to reach the team's data on Supabase. ` +
    "docs/STATUS.md says where to find them. To try Accountable on this computer instead, run npm run dev:local."
  );
}

/**
 * The environment for the stand-in sign-in. The backend checks tokens against the
 * stand-in on its own port. Vite sees the test sign-in is on and points the browser
 * at /test-auth on whatever address it was opened at, which it passes to the backend.
 */
export function testSignInEnv(env, apiPort) {
  return {
    ...withoutSupabase(env),
    [TEST_SIGN_IN]: "1",
    SUPABASE_URL: `http://127.0.0.1:${apiPort}/test-auth`,
    SUPABASE_PUBLISHABLE_KEY: "test-sign-in",
  };
}

// Windows can't run npm.cmd directly with spawn, so every process starts here.
export function commandFor(name, args, platform = process.platform) {
  if (platform === "win32" && name === "npm") return ["cmd.exe", ["/d", "/s", "/c", "npm", ...args]];
  return [name, args];
}

export function start(name, args, options = {}) {
  const [command, commandArgs] = commandFor(name, args);
  return spawn(command, commandArgs, { cwd: ROOT, stdio: "inherit", ...options });
}

export function runSync(name, args, options = {}) {
  const [command, commandArgs] = commandFor(name, args);
  return spawnSync(command, commandArgs, { cwd: ROOT, stdio: "inherit", ...options });
}

// "localhost" can reach either address, so another app on ::1 would take the
// browser's requests even though 127.0.0.1 looks free.
function portIsFree(port, host) {
  return new Promise((resolve) => {
    const server = net.createServer();
    server.once("error", (error) => resolve(error.code !== "EADDRINUSE"));
    server.listen(port, host, () => server.close(() => resolve(true)));
  });
}

/** Stops with a plain message if another app holds the port, so the start never ends in a server's own error. */
export async function stopIfTaken(port) {
  const free = (await portIsFree(port, "127.0.0.1")) && (await portIsFree(port, "::1"));
  if (!free) stop(`Port ${port} is in use. Is Accountable already running?`);
}

function timeOf(file) {
  return existsSync(file) ? statSync(file).mtimeMs : null;
}

function stop(message) {
  console.error(message);
  process.exit(1);
}

export function setup() {
  const nodeIssue = nodeProblem(process.versions.node);
  if (nodeIssue) stop(nodeIssue);

  const uvFound = runSync("uv", ["--version"], { stdio: "ignore" }).status === 0;
  const uvIssue = uvProblem(uvFound);
  if (uvIssue) stop(uvIssue);

  const nodeModules = path.join(ROOT, "node_modules");
  const hasNodeModules = existsSync(nodeModules);
  const install = needsInstall({
    hasNodeModules,
    lockTime: timeOf(path.join(ROOT, "package-lock.json")),
    installedTime: timeOf(path.join(nodeModules, ".package-lock.json")),
  });
  if (install) {
    console.log("Installing what Accountable needs. This only takes a while the first time.");
    if (runSync("npm", ["install", "--no-audit", "--no-fund", "--loglevel=error"]).status !== 0) {
      const next = afterFailedInstall(hasNodeModules);
      if (next.stop) stop(next.message);
      console.warn(next.message);
    }
  }

  if (runSync("uv", ["sync", "--frozen", "--quiet"]).status !== 0) {
    stop("Couldn't set up the backend. The first run needs an internet connection.");
  }
}
