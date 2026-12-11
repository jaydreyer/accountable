# Data, sample data and running

The data model, the sample data, where the data lives, and the commands that run, seed and empty Accountable. Part of the Accountable spec: read [docs/spec.md](../spec.md) first, because its terms and [Not in Accountable yet](../spec.md#not-in-accountable-yet) apply here too.

## Sample data

- **M1.** A new database is filled with sample data. "New" means the database was only just created, not that its tables are empty, so an emptied database stays empty after a restart. On Postgres, new means Accountable's tables didn't exist yet when it started.
- **M2.** Sample dates are worked out from the day of seeding, so a fresh copy always looks current. Running `npm run seed` later refreshes it.
- **M3.** The content is fictional, realistic and the same each time, in these rough amounts:

| Record | About | Must include |
|---|---|---|
| Organizations | 24 | At least 6 industries |
| Contacts | 75 | Every status, with the main contact of every won deal a Customer |
| Deals | 80 | 36 open across all four open stages, at least 5 of them late, and some closing in each of the next 3 months |
| | | 32 won and 12 lost across the past 12 months, with a win in every month and an upward trend |
| | | At least 2 wins dated this month, even on the 1st |
| Activities | 300 | All three types, at least 6 overdue follow-ups and at least 10 upcoming |

- **M4.** Every sample deal has a full stage history, so timelines and the funnel look right from the start.
- **M5.** Emails and websites use the reserved `.example` domain, so nothing points at a real company.
- **M6.** Nobody added the sample records, so they show "Sample data" in place of a name (U13).

## Running and keeping data

- **C1.** `npm run dev` starts the app for everyday work, on the team's Supabase database named in `.env`. With Node and uv installed, it fetches what's missing, starts the app and prints its address. If `.env` is missing any of `DATABASE_URL`, `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY`, it names what's missing, mentions `npm run dev:local`, and stops.
- **C2.** Accountable needs an internet connection to reach Supabase, for signing in and for the data. It loads nothing else from outside its own address, including fonts. `npm run dev:local` and the tests need no connection after the first run: they use a SQLite file and the test sign-in, and never reach Supabase.
- **C3.** Every change survives a browser refresh and a restart.
- **C4.** `npm run seed` resets to the sample data. `npm run empty` removes every record. Both work on the Supabase database named in `.env`, or on `data/accountable.db` with `--local`. Before asking, they name the database by its host and database name, never its password, say that it holds the whole team's data when it's Supabase, and show how many of each record will be lost. They go ahead only if `yes` is typed. If someone changes the records while the question waits, they change nothing, show the new counts and ask again, so nothing is lost that wasn't shown. Neither removes anyone from the `users` table.
- **C5.** After `npm run empty`, every screen still works and invites the first record.
- **C6.** Both commands are safe to run while the app is running, here or on Render. A refresh shows the result.
- **C7.** `npm run dev:local` starts the app on `data/accountable.db` with the test sign-in (see [Test sign-in](sign-in.md#test-sign-in)), whatever `.env` holds. It's for trying things out without touching the team's data, and it's what ui-check runs against.
- **C8.** `npm start` builds the frontend and runs the app the way Render runs it: one FastAPI server serving the built frontend and the API at `http://localhost:8765`, on the Supabase database named in `.env`. If port 8765 is taken, it stops before building and says "Port 8765 is in use. Is Accountable already running?", as `npm run dev` does.

## Data model

Every table also has `id` and `created_at`, and all but `stage_changes` have `updated_at`. Organizations, contacts, deals and activities also have `created_by` and `updated_by`, each pointing at `users`, and blank for records nobody added (U13).

**organizations**

| Column | Type | Notes |
|---|---|---|
| name | text | required |
| website, industry, notes | text | optional |

**contacts**

| Column | Type | Notes |
|---|---|---|
| name | text | required |
| email, phone, job_title | text | optional |
| organization_id | foreign key | set to blank when the organization is deleted |
| status | text | `lead`, `qualified` or `customer` |

**deals**

| Column | Type | Notes |
|---|---|---|
| name | text | required |
| organization_id | foreign key | set to blank when the organization is deleted |
| main_contact_id | foreign key | set to blank when the contact is deleted |
| stage | text | one of the six stages |
| value | big integer | whole US dollars, 0 to $1 trillion. Postgres's plain integer stops at about $2.1 billion. |
| probability | integer | 0 to 100 |
| close_date | date | expected if open, actual if closed |
| position | integer | place in its column, lowest at the top |

**activities**

| Column | Type | Notes |
|---|---|---|
| type | text | `note`, `call` or `email` |
| contact_id | foreign key | deleted with the contact |
| deal_id | foreign key | deleted with the deal |
| description | text | required |
| occurred_at | datetime | stored in UTC |
| follow_up_date | date | optional |
| follow_up_done | boolean | false by default |

A check constraint makes sure exactly one of `contact_id` and `deal_id` is set.

**stage_changes**

| Column | Type | Notes |
|---|---|---|
| deal_id | foreign key | deleted with the deal |
| from_stage, to_stage | text | |
| changed_at | datetime | stored in UTC |

Stage changes get their own table because they aren't activities: they have no type or description, can't be edited, and give the funnel its history.

**users**

| Column | Type | Notes |
|---|---|---|
| id | text | the person's Supabase user id, used as is |
| email | text | required |
| display_name | text | optional, from the person's Supabase user metadata |

The backend adds a person the first time they make a request, and updates their row only when their name or email has changed (see [How the backend knows who's signed in](sign-in.md#how-the-backend-knows-whos-signed-in)). Nothing deletes a row, so a removed person's records keep their name.

Notes for the build:

- **Where the data lives:** with `DATABASE_URL` set, in Postgres on Supabase, reached through Supabase's session pooler with psycopg. Without it, in `data/accountable.db`. Everything else, including every query, goes through SQLAlchemy Core and works the same on both.
- **Links:** required links are enforced by the API, not the database, because deletes have to be able to blank them. The database columns allow blank.
- **New database:** a first start builds the database under a temporary name and renames it once the migrations and sample data are done, so an interrupted first start can't leave an empty database behind. On Postgres, the migrations and sample data run in one transaction instead, to the same end.
- **Ids:** never used twice, so an old address can't open a different record. SQLite would otherwise give the newest record's id to the next one after a delete. Postgres never reuses them. Every table gets `TABLE_OPTIONS` from `db.py`. A migration that rebuilds a SQLite table wraps the rebuild in `db.keeping_id_counters`, because the new table would otherwise start counting from the highest id still in it.
- **Foreign keys:** SQLite turns these off by default. Turn them on for each connection with `connection.setconfig(sqlite3.SQLITE_DBCONFIG_ENABLE_FKEY, True)` in a SQLAlchemy connect event. This keeps to the "no raw SQL" rule, and it has been checked on Python 3.12.
- **Migrations:** these run with foreign keys off, all in one transaction. SQLite makes most table changes by rebuilding the table, and dropping the old table with foreign keys on would run its delete rules, blanking links and deleting activities. On Postgres they also turn on row level security on every table, with no policies, so Supabase's Data API, which anyone with the publishable key can reach, can read and change nothing. The backend's own connection is the tables' owner, so it isn't affected.
- **Writes one at a time:** on SQLite, a lock in the backend makes writes happen one at a time. On Postgres, every write transaction first takes one transaction-level advisory lock, so writes from any number of servers, such as Render and someone's `npm start`, still happen one at a time. With a small team, the wait is too short to notice.
- **Indexes:** on every foreign key, `deals (stage, position)`, `activities (occurred_at)`, `activities (follow_up_date)` and `stage_changes (changed_at)`.
- **Dates:** close dates and follow-up dates are plain dates. In the frontend, always read them with date-fns `parseISO`. `new Date("2026-10-31")` reads as UTC and shows the day before in US time zones.
- **Probabilities:** the six usual probabilities live in one place in the backend. The frontend reads them from `GET /api/meta`.

## Reset and empty

Reset and empty delete rows inside a transaction and leave the file and tables in place, on Postgres as on SQLite. This is why they're safe while the app is running, and why an emptied database isn't treated as new.

## Commands and first run

| Command | What it does |
|---|---|
| `npm run dev` | Sets up if needed, starts the app on Supabase, prints its address |
| `npm run dev:local` | The same, on `data/accountable.db` with the test sign-in |
| `npm start` | Builds the frontend and runs the app as Render does, on Supabase |
| `npm test` | Sets up if needed, runs the type check and all tests, fails if any fail |
| `npm run seed` | Resets to the sample data, after naming the database and asking |
| `npm run empty` | Empties the database, after naming it and asking |

`npm run dev` can't depend on any npm package, because on the first run none are installed. So `scripts/dev.mjs` uses only what comes with Node:

1. Check that Node is version 24 or later and that uv is installed. If not, say which is missing and how to get it, then stop. Then, for `npm run dev`, check the three settings in `.env` (C1).
2. Run `npm install` if `node_modules` is missing, or if `package-lock.json` is more than 2 seconds newer than `node_modules/.package-lock.json`. Compare that file and not the folder, because the folder's date doesn't reliably change and a needless install would break offline starts. npm writes the two files less than a millisecond apart, hence the margin. If an install fails with `node_modules` already there, warn and carry on.
3. Run `uv sync --frozen` on every start, with no date check. With nothing to do it takes about a millisecond and reaches no network. uv fetches Python 3.12 if needed.
4. Start the backend and frontend with concurrently, using `uv run --no-sync`, so nothing but Supabase is reached after the first run.
5. When both answer, print `Accountable is running at http://localhost:5173` and to keep the window open while using it.
6. Ctrl+C stops both servers on every platform.

If a port is taken, stop and say "Port 5173 is in use. Is Accountable already running?". Scripts run through Node, with no shell-specific syntax, so they behave the same on all three platforms.

`npm run seed` and `npm run empty` run the same setup first, so they work before the first `npm run dev`. They accept `--yes` for tests. Without it, they ask, and if there's no one at the keyboard to answer, they stop without wiping anything.

`.env` holds the three settings, `DATABASE_URL`, `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY`, and git ignores it. `.env.example` lists them with no values. With no `DATABASE_URL`, `data/accountable.db` is the database, and the `ACCOUNTABLE_DB` setting overrides its path for tests. `npm test` and `npm run dev:local` remove all three settings from what they start, so whatever `.env` holds, they can't reach Supabase.

`docs/STATUS.md` is where the run instructions live, because `README.md` is the course's own guide. Written for someone non-technical, it covers installing Node and uv, setting up Supabase and filling in `.env`, adding people in Supabase's dashboard with sign-ups turned off, running `npm run dev` and `npm run dev:local`, keeping the window open, stopping with Ctrl+C, the seed and empty commands, copying `data/accountable.db` as a backup, and deploying to Render.
