// Run a command and wait for it, with output shown. Throws if it fails.
import { spawnSync } from "node:child_process";

export function runSync(command, args, options = {}) {
  const result = spawnSync(command, args, { stdio: "inherit", shell: process.platform === "win32", ...options });
  if (result.error) throw result.error;
  if (result.status !== 0) {
    const error = new Error(`${command} ${args.join(" ")} failed (exit code ${result.status}).`);
    error.exitCode = result.status ?? 1;
    throw error;
  }
}
