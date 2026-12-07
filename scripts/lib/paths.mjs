import path from "node:path";
import { fileURLToPath } from "node:url";

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
export const FRONTEND = path.join(ROOT, "frontend");
export const DIST = path.join(FRONTEND, "dist");
export const BUILD_STAMP = path.join(ROOT, ".build-stamp");
export const DEFAULT_DB = path.join(ROOT, "data", "accountable.db");

/** The database file, as the backend works it out: ACCOUNTABLE_DB_PATH or data/accountable.db. */
export function dbPath(env = process.env) {
  return env.ACCOUNTABLE_DB_PATH ? path.resolve(ROOT, env.ACCOUNTABLE_DB_PATH) : DEFAULT_DB;
}
