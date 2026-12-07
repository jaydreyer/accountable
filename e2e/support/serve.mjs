// The app for the end-to-end tests: test mode, on a fresh database in the system temp folder.
import { spawn } from "node:child_process";
import { mkdirSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const dir = path.join(os.tmpdir(), "accountable-e2e");
mkdirSync(dir, { recursive: true });
const db = path.join(dir, `main-${process.pid}.db`);
for (const suffix of ["", "-wal", "-shm"]) rmSync(db + suffix, { force: true });

const child = spawn("uv", ["run", "python", "-m", "backend.main"], {
  cwd: root,
  stdio: "inherit",
  env: { ...process.env, ACCOUNTABLE_TEST_MODE: "1", ACCOUNTABLE_DB_PATH: db },
  shell: process.platform === "win32",
});
const stop = () => child.kill("SIGINT");
process.on("SIGINT", stop);
process.on("SIGTERM", stop);
child.on("exit", (code) => {
  for (const suffix of ["", "-wal", "-shm"]) rmSync(db + suffix, { force: true });
  process.exit(code ?? 0);
});
