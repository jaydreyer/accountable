#!/usr/bin/env node
// npm start: check what's needed, install and build when needed, start Accountable and open it (X1).
import { spawn } from "node:child_process";
import { buildIfNeeded } from "./lib/build.mjs";
import { installIfNeeded } from "./lib/install.mjs";
import { openBrowser } from "./lib/open-browser.mjs";
import { BUILD_STAMP, DIST, FRONTEND, ROOT } from "./lib/paths.mjs";
import { configuredPort, inUseMessage, portStatus, waitForAccountable } from "./lib/port.mjs";
import { checkPrereqs } from "./lib/prereqs.mjs";
import { runSync } from "./lib/run.mjs";

async function main() {
  const problems = checkPrereqs();
  if (problems.length > 0) {
    for (const problem of problems) console.error(problem);
    return 1;
  }

  const port = configuredPort();
  const url = `http://localhost:${port}`;
  const status = await portStatus(port);
  if (status === "accountable") {
    console.log(`Accountable is already running at ${url}`);
    await openBrowser(url);
    return 0;
  }
  if (status === "in_use") {
    console.error(inUseMessage(port));
    return 1;
  }

  installIfNeeded(ROOT, (command, args) => runSync(command, args, { cwd: ROOT }));
  buildIfNeeded({
    frontendDir: FRONTEND,
    stampFile: BUILD_STAMP,
    distDir: DIST,
    run: () => runSync("npm", ["run", "build", "-w", "frontend"], { cwd: ROOT }),
  });

  console.log("Starting Accountable…");
  const server = spawn("uv", ["run", "python", "-m", "backend.main"], {
    cwd: ROOT,
    stdio: "inherit",
    env: { ...process.env, ACCOUNTABLE_PORT: String(port) },
    shell: process.platform === "win32",
  });

  let stopping = false;
  const stop = () => {
    if (stopping) return;
    stopping = true;
    console.log("\nStopping Accountable…");
    server.kill("SIGINT");
  };
  process.on("SIGINT", stop);
  process.on("SIGTERM", stop);

  const exited = new Promise((resolve) => server.once("exit", (code, signal) => resolve(stopping ? 0 : (code ?? (signal ? 1 : 0)))));
  const ready = await Promise.race([waitForAccountable(port, { timeoutMs: 120_000 }), exited.then(() => false)]);
  if (ready) {
    console.log(`Accountable is running at ${url}`);
    await openBrowser(url);
    console.log("Press Ctrl+C to stop it.");
  } else if (!stopping) {
    console.error("Accountable didn't start. The messages above say why.");
    server.kill();
  }
  return exited;
}

try {
  process.exitCode = await main();
} catch (error) {
  console.error(error.message);
  process.exitCode = error.exitCode ?? 1;
}
