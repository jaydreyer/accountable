// X1: check that Node.js 24+ and uv are installed, and say which is missing with its install link.
import { spawnSync } from "node:child_process";

export const NODE_LINK = "https://nodejs.org/en/download";
export const UV_LINK = "https://docs.astral.sh/uv/getting-started/installation/";
export const MIN_NODE_MAJOR = 24;

export function nodeMajor(version = process.versions.node) {
  return Number.parseInt(String(version).replace(/^v/, "").split(".")[0], 10);
}

export function hasUv(run = spawnSync) {
  try {
    const result = run("uv", ["--version"], { encoding: "utf8", shell: process.platform === "win32" });
    return result.status === 0;
  } catch {
    return false;
  }
}

/** Returns the problems as plain sentences; an empty list means everything is there. */
export function checkPrereqs({ nodeVersion = process.versions.node, uvInstalled = hasUv() } = {}) {
  const problems = [];
  if (!(nodeMajor(nodeVersion) >= MIN_NODE_MAJOR)) {
    problems.push(
      `Accountable needs Node.js ${MIN_NODE_MAJOR} or later, and this computer has ${nodeVersion}. Install it from ${NODE_LINK}`,
    );
  }
  if (!uvInstalled) {
    problems.push(`Accountable needs uv, which runs its Python backend. Install it from ${UV_LINK}`);
  }
  return problems;
}
