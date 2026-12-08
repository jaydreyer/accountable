// npm run check: every check on the code, then npm test. Fails if any of them fails.
//
// npm run check:quick passes --quick, which leaves out the end-to-end and speed tests.
// npm run format passes --fix, which only rewrites the formatting.

import path from "node:path";

import { ROOT, runSync, setup } from "./setup.mjs";

const quick = process.argv.includes("--quick");
const fix = process.argv.includes("--fix");

setup();

const node = process.execPath;
const bin = (...parts) => path.join(ROOT, "node_modules", ...parts);
const frontendBin = (...parts) => path.join(ROOT, "frontend", "node_modules", ...parts);
const folder = (cwd) => (cwd ? path.join(ROOT, cwd) : ROOT);
const uv = (...args) => ["uv", ["run", "--no-sync", ...args]];

// ESLint 9 sits in frontend/, because the accessibility plugin doesn't support ESLint 10 yet.
const eslint = frontendBin("eslint", "bin", "eslint.js");
const prettier = bin("prettier", "bin", "prettier.cjs");

if (fix) {
  const steps = [
    ["Prettier", node, [prettier, "--write", "."], "frontend"],
    ["ruff format", ...uv("ruff", "format", ".")],
  ];
  const failed = steps.filter(([name, command, args, cwd]) => {
    console.log(`\n${name}`);
    return runSync(command, args, { cwd: folder(cwd) }).status !== 0;
  });
  process.exit(failed.length === 0 ? 0 : 1);
}

const checks = [
  ["Prettier", node, [prettier, "--check", "."], "frontend"],
  ["ESLint", node, [eslint, "--max-warnings=0", "."], "frontend"],
  ["ruff format", ...uv("ruff", "format", "--check", ".")],
  ["ruff check", ...uv("ruff", "check", ".")],
  ["ty", ...uv("ty", "check")],
  // The working tree, including files not committed yet, then the history.
  ["gitleaks files", "gitleaks", ["dir", "--config", ".gitleaks.toml", "--no-banner", "--redact", "."]],
  ["gitleaks history", "gitleaks", ["git", "--config", ".gitleaks.toml", "--no-banner", "--redact", "."]],
];

if (runSync("gitleaks", ["version"], { stdio: "ignore" }).status !== 0) {
  console.error("npm run check needs gitleaks. Install it from https://github.com/gitleaks/gitleaks#installing and try again.");
  process.exit(1);
}

const results = [];
for (const [name, command, args, cwd] of checks) {
  console.log(`\n${name}`);
  const began = performance.now();
  const status = runSync(command, args, { cwd: folder(cwd) }).status;
  results.push({ name, passed: status === 0, ms: performance.now() - began });
}

console.log(`\nTests${quick ? ", without the end-to-end tests" : ""}`);
const began = performance.now();
const testStatus = runSync(node, [path.join(ROOT, "scripts", "test.mjs"), ...(quick ? ["--quick"] : [])]).status;
results.push({ name: "Tests", passed: testStatus === 0, ms: performance.now() - began });

const width = Math.max(...results.map((result) => result.name.length));
console.log("\nChecks");
for (const result of results) {
  const time = `${(result.ms / 1000).toFixed(1)}s`.padStart(7);
  console.log(`  ${result.name.padEnd(width)}  ${(result.passed ? "passed" : "FAILED").padEnd(6)}  ${time}`);
}

const failed = results.filter((result) => !result.passed);
if (failed.length > 0) {
  console.log(`\nFailed: ${failed.map((result) => result.name).join(", ")}.`);
  process.exit(1);
}
console.log("\nEvery check passed.");
