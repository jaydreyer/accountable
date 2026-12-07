// X3: reset the data to the sample data, after a confirmation and a backup.
import { copyFileSync, existsSync, mkdirSync, rmSync } from "node:fs";
import path from "node:path";

export function backupPath(db) {
  return `${db}.bak`;
}

/**
 * Copies the database to `<db>.bak`, replacing any earlier copy. Uses SQLite's own backup when
 * Node has it, so changes still in the write-ahead log are included; otherwise copies the file.
 */
export async function backupDatabase(db, target = backupPath(db)) {
  if (!existsSync(db)) return null;
  mkdirSync(path.dirname(target), { recursive: true });
  rmSync(target, { force: true });
  try {
    const sqlite = await import("node:sqlite");
    const source = new sqlite.DatabaseSync(db, { readOnly: true });
    try {
      await sqlite.backup(source, target);
    } finally {
      source.close();
    }
  } catch {
    copyFileSync(db, target);
  }
  return target;
}

/**
 * The seed command's steps, with each side effect passed in so tests can watch them.
 * Returns an exit code.
 */
export async function runSeed({ args, db, confirm, backup = backupDatabase, reseed, log = console.log }) {
  const yes = args.includes("--yes") || args.includes("-y");
  if (!yes) {
    const ok = await confirm(
      `This replaces everything in Accountable with the sample data. A copy of the current data is kept first.\nReset to the sample data? (y/N) `,
    );
    if (!ok) {
      log("Nothing changed.");
      return 0;
    }
  }
  const copy = await backup(db);
  if (copy) log(`Copied the current data to ${copy}`);
  await reseed();
  log("Accountable now has the sample data. If it's open in your browser, reload the page.");
  return 0;
}

export function isYes(answer) {
  return /^\s*y(es)?\s*$/i.test(answer ?? "");
}
