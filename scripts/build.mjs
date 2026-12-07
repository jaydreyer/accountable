#!/usr/bin/env node
// npm run build [-- --force]: build the frontend when its source has changed since the last build.
import { rmSync } from "node:fs";
import { buildIfNeeded } from "./lib/build.mjs";
import { BUILD_STAMP, DIST, FRONTEND, ROOT } from "./lib/paths.mjs";
import { runSync } from "./lib/run.mjs";

if (process.argv.includes("--force")) rmSync(BUILD_STAMP, { force: true });
try {
  const built = buildIfNeeded({
    frontendDir: FRONTEND,
    stampFile: BUILD_STAMP,
    distDir: DIST,
    run: () => runSync("npm", ["run", "build", "-w", "frontend"], { cwd: ROOT }),
  });
  if (!built) console.log("The app is already built and up to date.");
} catch (error) {
  console.error(error.message);
  process.exitCode = error.exitCode ?? 1;
}
