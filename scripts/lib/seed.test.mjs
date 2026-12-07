import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { backupDatabase, backupPath, isYes, runSeed } from "./seed.mjs";

function steps() {
  const done = [];
  return {
    done,
    backup: async (db) => {
      done.push("backup");
      return backupPath(db);
    },
    reseed: async () => done.push("reseed"),
    log: () => {},
  };
}

test("[X3] without confirmation nothing happens", async () => {
  const s = steps();
  await runSeed({ args: [], db: "/x/accountable.db", confirm: async () => false, ...s });
  assert.deepEqual(s.done, []);
});

test("[X3] confirming makes the backup, then reseeds", async () => {
  const s = steps();
  let asked = false;
  await runSeed({ args: [], db: "/x/accountable.db", confirm: async () => (asked = true), ...s });
  assert.equal(asked, true);
  assert.deepEqual(s.done, ["backup", "reseed"]);
});

test("[X3] --yes skips the question and makes the backup before reseeding", async () => {
  const s = steps();
  await runSeed({ args: ["--yes"], db: "/x/accountable.db", confirm: async () => assert.fail("asked"), ...s });
  assert.deepEqual(s.done, ["backup", "reseed"]);
});

test("[X3] the backup sits beside the database as accountable.db.bak and replaces the last one", async () => {
  const dir = mkdtempSync(path.join(os.tmpdir(), "acc-seed-"));
  const db = path.join(dir, "accountable.db");
  assert.equal(await backupDatabase(db), null, "no database yet means no backup");
  const { DatabaseSync } = await import("node:sqlite");
  const conn = new DatabaseSync(db);
  conn.exec("CREATE TABLE t (v TEXT); INSERT INTO t VALUES ('first');");
  conn.close();
  writeFileSync(path.join(dir, "accountable.db.bak"), "an older copy");
  const copy = await backupDatabase(db);
  assert.equal(copy, path.join(dir, "accountable.db.bak"));
  assert.ok(existsSync(copy));
  assert.notEqual(readFileSync(copy, "utf8"), "an older copy");
  const check = new DatabaseSync(copy, { readOnly: true });
  assert.deepEqual(check.prepare("SELECT v FROM t").all().map((r) => r.v), ["first"]);
  check.close();
});

test("[X3] only y or yes confirms", () => {
  assert.equal(isYes("y"), true);
  assert.equal(isYes(" YES "), true);
  assert.equal(isYes(""), false);
  assert.equal(isYes("no"), false);
});
