#!/usr/bin/env node
// npm run trace [-- --strict]: each requirement ID in docs/spec.md and the tests that prove it.
import { readFileSync } from "node:fs";
import path from "node:path";
import { ROOT } from "./lib/paths.mjs";
import { collectTests, exitCode, formatReport, specIds, trace } from "./lib/trace.mjs";

const ids = specIds(readFileSync(path.join(ROOT, "docs", "spec.md"), "utf8"));
const tests = collectTests(ROOT, ["backend/tests", "frontend/src", "scripts", "e2e"]);
const result = trace(ids, tests);
console.log(formatReport(result));
process.exitCode = exitCode(result, process.argv.includes("--strict"));
