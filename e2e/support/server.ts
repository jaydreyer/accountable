/**
 * A second copy of Accountable on its own port and temporary database, for the tests that stop
 * and restart the app or run `npm start` itself.
 */
import { spawn, spawnSync, type ChildProcess } from "node:child_process";
import { mkdtempSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");

export function tempDb(): string {
  return path.join(mkdtempSync(path.join(os.tmpdir(), "accountable-e2e-")), "accountable.db");
}

export async function waitForApp(port: number, timeoutMs = 60_000): Promise<void> {
  const until = Date.now() + timeoutMs;
  while (Date.now() < until) {
    try {
      const response = await fetch(`http://127.0.0.1:${port}/api/v1/stages`);
      if (response.ok) return;
    } catch {
      // not up yet
    }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  throw new Error(`Accountable didn't start on port ${port}`);
}

export async function waitForExit(child: ChildProcess, timeoutMs = 20_000): Promise<number | null> {
  if (child.exitCode !== null) return child.exitCode;
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("the process didn't stop")), timeoutMs);
    child.once("exit", (code) => {
      clearTimeout(timer);
      resolve(code);
    });
  });
}

export interface RunningApp {
  port: number;
  url: string;
  output: () => string;
  stop: () => Promise<void>;
}

function collect(child: ChildProcess) {
  let text = "";
  child.stdout?.on("data", (chunk) => (text += chunk));
  child.stderr?.on("data", (chunk) => (text += chunk));
  return () => text;
}

/** The backend alone, as `npm start` runs it, on an existing build. */
export async function startServer(port: number, db: string): Promise<RunningApp> {
  const child = spawn("uv", ["run", "python", "-m", "backend.main"], {
    cwd: ROOT,
    env: { ...process.env, ACCOUNTABLE_PORT: String(port), ACCOUNTABLE_DB_PATH: db, ACCOUNTABLE_TEST_MODE: "" },
    stdio: ["ignore", "pipe", "pipe"],
    shell: process.platform === "win32",
  });
  const output = collect(child);
  await waitForApp(port);
  return {
    port,
    url: `http://localhost:${port}`,
    output,
    stop: async () => {
      child.kill("SIGINT");
      await waitForExit(child);
    },
  };
}

/** `npm start` itself (as `node scripts/start.mjs`), with the browser opening turned off. */
export function npmStart(port: number, db: string) {
  const child = spawn(process.execPath, ["scripts/start.mjs"], {
    cwd: ROOT,
    env: { ...process.env, ACCOUNTABLE_PORT: String(port), ACCOUNTABLE_DB_PATH: db, ACCOUNTABLE_NO_BROWSER: "1", ACCOUNTABLE_TEST_MODE: "" },
    stdio: ["ignore", "pipe", "pipe"],
  });
  return { child, output: collect(child) };
}

/** `npm run seed` (as `node scripts/seed.mjs`) against a database. */
export function seed(db: string, args: string[]) {
  return spawnSync(process.execPath, ["scripts/seed.mjs", ...args], {
    cwd: ROOT,
    env: { ...process.env, ACCOUNTABLE_DB_PATH: db },
    encoding: "utf8",
  });
}
