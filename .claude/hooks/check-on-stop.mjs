// Claude Code Stop hook: runs npm run check:quick when the agent finishes a turn.
// If it fails, the hook blocks the stop and hands the output back to the agent to fix.
// It blocks only once: when the agent is already continuing because of this hook
// (stop_hook_active), it lets the agent stop, so a check it can't fix never loops.

import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";

// Enough of the end of the output to show what failed, without flooding the agent.
const MAX_LINES = 150;

const input = JSON.parse(readFileSync(0, "utf8"));
if (input.stop_hook_active) process.exit(0);

const result = spawnSync("npm", ["run", "check:quick"], {
  cwd: process.env.CLAUDE_PROJECT_DIR || input.cwd,
  encoding: "utf8",
  env: { ...process.env, NO_COLOR: "1", FORCE_COLOR: "0" },
  maxBuffer: 64 * 1024 * 1024,
});
if (result.status === 0) process.exit(0);

const output = `${result.stdout ?? ""}${result.stderr ?? ""}${result.error ? String(result.error) : ""}`;
const tail = output.trimEnd().split("\n").slice(-MAX_LINES).join("\n");
const reason =
  "npm run check:quick failed. Fix the code (never the rule) so it passes, then finish. " +
  `The end of its output:\n\n${tail}`;

console.log(JSON.stringify({ decision: "block", reason }));
