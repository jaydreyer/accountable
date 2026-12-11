// npm run seed and npm run empty: setup, then cli.py with the keyboard attached.
// They work on the Supabase database named in .env, or on data/accountable.db with --local.

import { loadEnv, runSync, setup, withoutSupabase } from "./setup.mjs";

setup();

const local = process.argv.includes("--local");
if (!local) loadEnv();

const command = ["run", "--no-sync", "python", "-m", "accountable.cli", ...process.argv.slice(2)];
const env = local ? withoutSupabase(process.env) : process.env;
process.exit(runSync("uv", command, { env }).status ?? 1);
