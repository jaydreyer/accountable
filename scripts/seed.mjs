#!/usr/bin/env node
// npm run seed [-- --yes]: reset the data to the sample data (X3).
import { createInterface } from "node:readline/promises";
import { dbPath, ROOT } from "./lib/paths.mjs";
import { runSync } from "./lib/run.mjs";
import { isYes, runSeed } from "./lib/seed.mjs";

async function confirm(question) {
  if (!process.stdin.isTTY) {
    console.log("Run `npm run seed -- --yes` to reset without being asked.");
    return false;
  }
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  try {
    return isYes(await rl.question(question));
  } finally {
    rl.close();
  }
}

try {
  process.exitCode = await runSeed({
    args: process.argv.slice(2),
    db: dbPath(),
    confirm,
    reseed: () => runSync("uv", ["run", "python", "-m", "backend.seed"], { cwd: ROOT }),
  });
} catch (error) {
  console.error(error.message);
  process.exitCode = error.exitCode ?? 1;
}
