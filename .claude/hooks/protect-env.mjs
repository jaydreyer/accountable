// Claude Code PreToolUse hook: blocks any edit to .env, which holds local secrets.
// Covers the file tools by path, and shell commands that write to a .env file:
// a redirect into it, or a command that changes files (cp, mv, rm, tee, sed -i and
// the like) or runs an inline script (python -c, node -e and the like) naming it.
// A command that only mentions .env, such as a commit message, is allowed.
// .env.example is a template with no secrets, so it stays editable.

import { readFileSync } from "node:fs";
import path from "node:path";

const ENV_FILE = /^\.env(\..+)?$/;
// The target of a redirect such as > file, >> file, 2> file, &> file or >| file.
const REDIRECT_TARGET = /(?:^|[^<>])(?:\d|&)?>>?\|?\s*(["']?)([^\s"';|&<>()]+)\1/g;
const SEGMENT_BREAK = /&&|\|\||[;|\n]/;
// Commands that change the files they're given.
const WRITERS = new Set(["cp", "mv", "rm", "touch", "truncate", "tee", "ln", "install", "chmod", "chown", "dd", "rsync"]);
// Commands that change files only with -i.
const IN_PLACE_EDITORS = new Set(["sed", "gsed", "perl"]);
// Interpreters whose inline script could write any file.
const INLINE_SCRIPT_FLAGS = new Map([
  ["python", "-c"],
  ["python3", "-c"],
  ["node", "-e"],
  ["ruby", "-e"],
  ["perl", "-e"],
  ["bash", "-c"],
  ["sh", "-c"],
  ["zsh", "-c"],
]);
// Words that run the command after them, such as sudo or a VAR=value prefix.
const PREFIXES = new Set(["sudo", "env", "command", "exec", "nohup", "time"]);

function isProtected(filePath) {
  const name = path.basename(filePath.replaceAll("\\", "/"));
  return ENV_FILE.test(name) && name !== ".env.example";
}

function blockedFile(toolInput) {
  const filePath = toolInput.file_path ?? toolInput.notebook_path;
  if (typeof filePath !== "string") return null;
  return isProtected(filePath) ? filePath : null;
}

function unquote(word) {
  return word.replace(/^["']|["']$/g, "");
}

function commandWords(segment) {
  const words = segment.trim().split(/\s+/).filter(Boolean).map(unquote);
  while (words.length > 0 && (PREFIXES.has(words[0]) || /^\w+=/.test(words[0]))) words.shift();
  return words;
}

function writesTo(words) {
  const [name, ...args] = words;
  const files = args.map((arg) => arg.replace(/^of=/, ""));
  const writes =
    WRITERS.has(name) ||
    (IN_PLACE_EDITORS.has(name) && args.some((arg) => arg.startsWith("-i"))) ||
    args.includes(INLINE_SCRIPT_FLAGS.get(name));
  if (!writes) return null;
  // An inline script names the file inside its code, so look through every word of it.
  const found = files.flatMap((file) => file.split(/[^\w./\\-]+/)).find((file) => file && isProtected(file));
  return found ?? null;
}

function blockedCommand(toolInput) {
  const command = toolInput.command;
  if (typeof command !== "string") return null;
  const redirect = [...command.matchAll(REDIRECT_TARGET)].map((match) => match[2]).find(isProtected);
  if (redirect) return redirect;
  for (const segment of command.split(SEGMENT_BREAK)) {
    const target = writesTo(commandWords(segment));
    if (target) return target;
  }
  return null;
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
