// Claude Code PreToolUse hook: blocks any edit to .env, which holds local secrets.
// Covers the file tools by path, and any shell command that names a .env file.
// .env.example is a template with no secrets, so it stays editable.

import { readFileSync } from "node:fs";
import path from "node:path";

const ENV_FILE = /^\.env(\..+)?$/;
// A .env file named in a shell command: .env or .env.local, alone or at the end of a path.
const ENV_IN_COMMAND = /(^|[\s"'=/<>:])\.env(\.[\w-]+)?(?=$|[\s"';|&)<>])/g;

function isProtected(name) {
  return ENV_FILE.test(name) && name !== ".env.example";
}

function blockedFile(toolInput) {
  const filePath = toolInput.file_path ?? toolInput.notebook_path;
  if (typeof filePath !== "string") return null;
  return isProtected(path.basename(filePath.replaceAll("\\", "/"))) ? filePath : null;
}

function blockedCommand(toolInput) {
  if (typeof toolInput.command !== "string") return null;
  const names = [...toolInput.command.matchAll(ENV_IN_COMMAND)].map((match) => `.env${match[2] ?? ""}`);
  return names.find(isProtected) ?? null;
}

const input = JSON.parse(readFileSync(0, "utf8"));
const toolInput = input.tool_input ?? {};
const target = blockedFile(toolInput) ?? blockedCommand(toolInput);
if (target) {
  console.error(
    `Blocked: ${target} holds local secrets and agents may not change it. ` +
      "Tell the user what to change and let them edit it themselves.",
  );
  process.exit(2);
}
