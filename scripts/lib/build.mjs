// X1: rebuild the frontend only when its source has changed since the last build.
import { createHash } from "node:crypto";
import { existsSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";

const CONFIG_FILES = ["index.html", "vite.config.ts", "tsconfig.json", "package.json"];

function walk(dir, out) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, out);
    else out.push(full);
  }
  return out;
}

/** A hash of frontend/src, frontend/public, index.html and the frontend config. */
export function sourceHash(frontendDir) {
  const files = [];
  for (const dir of ["src", "public"]) {
    const full = path.join(frontendDir, dir);
    if (existsSync(full)) walk(full, files);
  }
  for (const name of CONFIG_FILES) {
    const full = path.join(frontendDir, name);
    if (existsSync(full)) files.push(full);
  }
  const hash = createHash("sha256");
  for (const file of files.map((f) => path.relative(frontendDir, f).split(path.sep).join("/")).sort()) {
    hash.update(file);
    hash.update("\0");
    hash.update(readFileSync(path.join(frontendDir, file)));
    hash.update("\0");
  }
  return hash.digest("hex");
}

export function needsBuild({ frontendDir, stampFile, distDir }) {
  if (!existsSync(path.join(distDir, "index.html"))) return true;
  if (!existsSync(stampFile)) return true;
  return readFileSync(stampFile, "utf8").trim() !== sourceHash(frontendDir);
}

/** Build if needed. `run()` does the build and must throw on failure. Returns true if it built. */
export function buildIfNeeded({ frontendDir, stampFile, distDir, run, log = console.log }) {
  if (!needsBuild({ frontendDir, stampFile, distDir })) return false;
  log("Building the app…");
  run();
  writeFileSync(stampFile, `${sourceHash(frontendDir)}\n`);
  return true;
}

export function isFile(file) {
  try {
    return statSync(file).isFile();
  } catch {
    return false;
  }
}
