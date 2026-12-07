// Requirement tracing: which tests prove each requirement ID in docs/spec.md.
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";

/** IDs checked by hand rather than by a test (plan, Traceability). */
export const BY_HAND = { X2: "`npm run dev` with an edit on each side reloading" };

/** Tags that aren't spec requirement IDs but are allowed in test names. */
export const EXTRA_TAGS = ["API"];

/** Requirement IDs are written in bold at the start of a list item: `- **S4** When a deal…`. */
export function specIds(text) {
  const ids = [];
  for (const match of text.matchAll(/^\s*-\s+\*\*([A-Z]{1,2}\d+)\*\*/gm)) {
    if (!ids.includes(match[1])) ids.push(match[1]);
  }
  return ids;
}

const TAGS = /^((?:\[[A-Z]{1,3}\d*\]\s*)+)(.*)$/;

function parseTags(title) {
  const match = TAGS.exec(title.trim());
  if (!match) return null;
  return { tags: [...match[1].matchAll(/\[([A-Z]{1,3}\d*)\]/g)].map((m) => m[1]), title: match[2] };
}

/**
 * Tests in one file and the IDs they carry. JavaScript and TypeScript: `test("[S4] …")` or
 * `it("[S4] …")`. Python: a `test_…` function whose docstring starts with the tags.
 */
export function testsIn(file, text) {
  const found = [];
  if (file.endsWith(".py")) {
    const re = /def\s+(test_\w+)\s*\([^)]*\)[^:]*:\s*\n\s*(?:r|u)?("""|''')([\s\S]*?)\2/g;
    for (const match of text.matchAll(re)) {
      const parsed = parseTags(match[3].split("\n")[0]);
      if (parsed) found.push({ file, name: match[1], ...parsed });
    }
  } else {
    const re = /\b(?:test|it)(?:\.(?:only|skip|fixme|fail))?\(\s*(["'`])((?:\[[A-Z]{1,3}\d*\])+[^"'`]*)\1/g;
    for (const match of text.matchAll(re)) {
      const parsed = parseTags(match[2]);
      if (parsed) found.push({ file, name: parsed.title, ...parsed });
    }
  }
  return found;
}

const TEST_FILE = /(^test_.*\.py$)|(\.test\.(ts|tsx|mjs|js)$)|(\.spec\.ts$)/;

export function findTestFiles(root, dirs) {
  const files = [];
  const walk = (dir) => {
    let entries;
    try {
      entries = readdirSync(dir);
    } catch {
      return;
    }
    for (const name of entries) {
      if (name === "node_modules" || name.startsWith(".")) continue;
      const full = path.join(dir, name);
      if (statSync(full).isDirectory()) walk(full);
      else if (TEST_FILE.test(name)) files.push(full);
    }
  };
  for (const dir of dirs) walk(path.join(root, dir));
  return files.sort();
}

export function collectTests(root, dirs) {
  return findTestFiles(root, dirs).flatMap((file) =>
    testsIn(path.relative(root, file).split(path.sep).join("/"), readFileSync(file, "utf8")),
  );
}

/** Each ID with its tests; the untested IDs; tags that match no ID. */
export function trace(ids, tests, byHand = BY_HAND) {
  const rows = ids.map((id) => ({
    id,
    tests: tests.filter((t) => t.tags.includes(id)),
    byHand: byHand[id] ?? null,
  }));
  const known = new Set([...ids, ...EXTRA_TAGS]);
  const unknownTags = [...new Set(tests.flatMap((t) => t.tags).filter((tag) => !known.has(tag)))];
  return {
    rows,
    untested: rows.filter((r) => r.tests.length === 0 && !r.byHand).map((r) => r.id),
    unknownTags,
  };
}

export function formatReport(result) {
  const lines = [];
  const width = Math.max(...result.rows.map((r) => r.id.length), 2);
  for (const row of result.rows) {
    const id = row.id.padEnd(width);
    if (row.byHand && row.tests.length === 0) {
      lines.push(`${id}  by hand: ${row.byHand}`);
    } else if (row.tests.length === 0) {
      lines.push(`${id}  NO TEST`);
    } else {
      const files = [...new Set(row.tests.map((t) => path.basename(t.file)))];
      lines.push(`${id}  ${String(row.tests.length).padStart(3)} tests  ${files.join(", ")}`);
    }
  }
  lines.push("");
  const tested = result.rows.filter((r) => r.tests.length > 0).length;
  const byHand = result.rows.filter((r) => r.byHand && r.tests.length === 0).length;
  lines.push(`${tested} of ${result.rows.length} requirements have tests; ${byHand} checked by hand; ${result.untested.length} untested.`);
  if (result.untested.length) lines.push(`Untested: ${result.untested.join(", ")}`);
  if (result.unknownTags.length) lines.push(`Tags that match no requirement: ${result.unknownTags.join(", ")}`);
  return lines.join("\n");
}

/** Exit code for `npm run trace [-- --strict]`. */
export function exitCode(result, strict) {
  return strict && (result.untested.length > 0 || result.unknownTags.length > 0) ? 1 : 0;
}
