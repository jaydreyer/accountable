// Claude Code PreToolUse hook for the reviewer subagent: lets its Bash run only
// commands that read, such as git diff, git log, git show, git grep, grep, cat and ls.
// Each part of a pipeline or && chain must be one of them. Anything that could write
// or run other code is blocked: redirects into files, command substitution, sed -i,
// find -exec or -delete, and every command not on the list.

import { readFileSync } from "node:fs";

const READERS = new Set([
  "cat",
  "head",
  "tail",
  "wc",
  "ls",
  "pwd",
  "cd",
  "grep",
  "egrep",
  "rg",
  "find",
  "sed",
  "sort",
  "uniq",
  "cut",
  "tr",
  "diff",
  "file",
  "stat",
  "tree",
  "jq",
  "echo",
  "basename",
  "dirname",
  "realpath",
  "which",
  "true",
]);
const GIT_READERS = new Set([
  "diff",
  "log",
  "show",
  "status",
  "grep",
  "blame",
  "ls-files",
  "ls-tree",
  "rev-parse",
  "rev-list",
  "merge-base",
  "cat-file",
  "shortlog",
  "describe",
  "name-rev",
  "for-each-ref",
]);
// git branch only lists with these flags; anything else could create or delete one.
const GIT_BRANCH_LIST_FLAGS = new Set(["--show-current", "-a", "-r", "-v", "-vv", "--list", "--all", "--remotes"]);
const FIND_WRITERS = new Set(["-exec", "-execdir", "-ok", "-okdir", "-delete", "-fprint", "-fprint0", "-fprintf", "-fls"]);
const QUOTED = /'[^']*'|"(?:[^"\\]|\\.)*"/g;
const SEGMENT_BREAK = /&&|\|\||[;|\n]/;
// A redirect into a file. 2>&1, >&2 and redirects to /dev/null are allowed.
const FILE_REDIRECT = /(?:^|[^<>&\d])\d?>>?\|?\s*(?!&\d|\/dev\/null)\S/;

function words(segment) {
  return segment
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((word) => word.replace(/^["']|["']$/g, ""));
}

function gitProblem(args) {
  // Skip git's own options such as -C dir or --no-pager before the subcommand.
  let index = 0;
  while (index < args.length && args[index].startsWith("-")) index += args[index] === "-C" ? 2 : 1;
  const [subcommand, ...rest] = args.slice(index);
  if (subcommand === "branch") {
    return rest.every((arg) => GIT_BRANCH_LIST_FLAGS.has(arg)) ? null : "git branch with arguments other than listing";
  }
  if (!GIT_READERS.has(subcommand)) return `git ${subcommand ?? ""}`.trim();
  if (rest.some((arg) => arg === "--output" || arg.startsWith("--output="))) return `git ${subcommand} --output`;
  return null;
}

function segmentProblem(segment) {
  const [name, ...args] = words(segment);
  if (name === undefined) return null;
  if (name === "git") return gitProblem(args);
  if (!READERS.has(name)) return name;
  if (name === "sed" && args.some((arg) => /^-[a-zA-Z]*i/.test(arg) || arg.startsWith("--in-place"))) return "sed -i";
  if (name === "find" && args.some((arg) => FIND_WRITERS.has(arg))) return "find with an action that runs or writes";
  if ((name === "sort" || name === "uniq") && args.some((arg) => arg === "-o" || arg.startsWith("--output"))) {
    return `${name} -o`;
  }
  return null;
}

function commandProblem(command) {
  if (/\$\(|`|<\(|>\(/.test(command)) return "command substitution";
  // Quoted text, such as a grep pattern with | or >, is an argument, not shell syntax.
  const unquoted = command.replace(QUOTED, '""');
  if (FILE_REDIRECT.test(unquoted)) return "a redirect into a file";
  for (const segment of unquoted.split(SEGMENT_BREAK)) {
    const problem = segmentProblem(segment);
    if (problem) return problem;
  }
  return null;
}

const input = JSON.parse(readFileSync(0, "utf8"));
const command = input.tool_input?.command;
const problem = typeof command === "string" ? commandProblem(command) : null;
if (problem) {
  console.error(
    `Blocked: the reviewer only runs commands that read, and this uses ${problem}. ` +
      "Use git diff, git log, git show, git grep, grep, cat, ls or find, or the Read and Grep tools.",
  );
  process.exit(2);
}
