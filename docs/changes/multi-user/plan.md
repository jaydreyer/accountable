# Plan: sign-in, search and a user menu

This plan builds what `intent.md` asks for, as `docs/spec.md` and its area files describe it. Most of it is in `docs/specs/sign-in.md` and `docs/specs/search.md`, with the rest spread across `data.md`, `architecture.md`, `shell.md`, `visual-design.md` and `quality.md`. Where this plan and the spec disagree, the spec wins and this plan is fixed.

The work comes in three phases: sign-in and the database, then search, then the user menu. Each phase ends with `npm run check` passing and a commit.

## Files that change

Within a phase, every file belongs to exactly one part, so each part can be given to a different agent and no two of them edit the same file. A file can belong to different parts in different phases, because the phases run one after another. Tests belong to the part whose code they test.

### Shared contracts

The parts of a phase meet at these points. They're fixed here so the parts can be built side by side.

- **The signed-in person.** `auth.Person` holds `id`, `email` and `display_name` (or `None`). `auth.signed_in` is a FastAPI dependency that returns the `Person` or refuses with 401 "Sign in first." `main.py` puts it on every `/api` router, and a route that needs the person also takes it as a parameter. FastAPI runs a dependency once per request, so asking for it twice costs nothing.
- **Recording people.** `users.remember(conn, person)` writes the person's row if it's missing or out of date. `users.name_of(display_name, email)` and `users.initials(display_name, email)` follow U9. Every write that changes a record passes `person.id` as `created_by` or `updated_by`.
- **Reply fields.** Organizations, contacts, deals and activities in replies gain `created_at`, `created_by_name`, `updated_at` and `updated_by_name`. A blank name means "Sample data". Activity entries in a timeline gain `added_by_name`.
- **The test sign-in.** With `ACCOUNTABLE_TEST_SIGN_IN=1`, the backend serves the stand-in under `/test-auth/auth/v1/`. The scripts set `SUPABASE_URL` to `http://127.0.0.1:<web port>/test-auth`, and Vite passes `/test-auth` to the backend. The made-up people and their made-up password are in `e2e/people.json`.
- **Search reply.** `GET /api/search?q=` returns `{organizations, contacts, deals}`, each as `{total, matches}`. A match is `{id, name}` plus `industry` for an organization, `organization_name` for a contact, and `organization_name`, `value` and `stage` for a deal.
- **Me.** `GET /api/me` returns `{id, name, email, initials}`.

### Phase 1: sign-in and the database

**1.0 Groundwork.** Built alone, before the other parts, because every part needs it.

| File | Change |
|---|---|
| `pyproject.toml`, `uv.lock` | Add `psycopg[binary]` 3 and `PyJWT[crypto]` |
| `frontend/package.json`, `package-lock.json` | Add `@supabase/supabase-js` 2 |
| `package.json` | Add the `dev:local` and `start` scripts, and `--local` for seed and empty |
| `.env.example` | New: `DATABASE_URL`, `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, with no values |
| `e2e/people.json` | New: the two made-up people and their made-up password |

These are the three new dependencies, and the reason for each:

- **supabase-js:** it signs in, renews the session before it runs out, keeps it across restarts and signs out, and would otherwise be rebuilt by hand.
- **psycopg:** SQLAlchemy can't reach Postgres without a driver.
- **PyJWT with `crypto`:** checking a token's ES256 or RS256 signature against Supabase's published keys needs a JWT library with the crypto backend. The other way, asking Supabase about every request, would add a trip across the internet to each one.

Each is the usual choice for its job and is kept up.

**1.1 Database.**

| File | Change |
|---|---|
| `backend/accountable/db.py` | Postgres engine from `DATABASE_URL`, with its scheme turned into `postgresql+psycopg`. A transaction-level advisory lock inside `writing()` on Postgres. `prepare_database` on Postgres: new means there's no `alembic_version` table, and migrations plus sample data run in one transaction. A helper that turns on row level security with a SQLAlchemy `DDL` statement, called by the migration. This is the one raw SQL statement the project owner allowed. All Postgres-specific code stays here, as STANDARDS asks of SQLite's. |
| `backend/accountable/migrations/env.py` | Register the `users` table as well as the CRM tables |
| `backend/accountable/migrations/versions/0002_ids_are_never_reused.py` | Do nothing on Postgres, which never reuses ids |
| `backend/accountable/migrations/versions/0003_people.py` | New: the `users` table, `created_by` and `updated_by` on four tables with their indexes, and row level security on every table on Postgres |
| `backend/accountable/crm/tables.py` | `created_by` and `updated_by` on organizations, contacts, deals and activities |
| `backend/accountable/users.py` | New: the `users` table, `remember`, `name_of` and `initials`. `remember` keeps the last row it wrote for each person in memory, so it writes only when a name or email changes. |
| `backend/accountable/cli.py` | Name the database before asking: host and database name, never the password. Say it's the whole team's data on Postgres. Take `--local`. |
| `scripts/data.mjs` | Load `.env`, and pass `--local` on |
| `backend/tests/test_db.py`, `test_migrations.py`, `test_cli.py`, new `test_users.py` | See Proof |

**1.2 Token check and server.**

| File | Change |
|---|---|
| `backend/accountable/auth.py` | New: `Person` and `signed_in`. It reads the Bearer token, checks it against the keys from `SUPABASE_URL/auth/v1/.well-known/jwks.json`, kept in memory and fetched again for an unknown key at most once a minute, and checks expiry, issuer, audience and role. It answers 401 or 503 as the spec says, and calls `users.remember`. Also the test sign-in stand-in: password sign-in, renewing, signing out, reading the user and the keys, with a key made at start. It refuses to start with `DATABASE_URL` set or `RENDER` set. |
| `backend/accountable/main.py` | `signed_in` on every `/api` router. Trusted hosts plus `RENDER_EXTERNAL_HOSTNAME`. Mount the stand-in when the test sign-in is on. Serve `frontend/dist` with `index.html` for unknown non-`/api` addresses, and an `/api` address that doesn't exist still gets a JSON 404. The content security policy on the built pages, with the hash of `index.html`'s inline script worked out from the file as it starts. |
| `backend/tests/conftest.py` | A key pair made once per run, a signed-in `client` fixture that every existing test uses, and a check that fails any test taking a second or more |
| `backend/tests/test_auth.py` (new), `test_every_route.py`, `test_security.py` | See Proof |
| `e2e/security.spec.ts` | Signed-out requests are refused. The trusted host list. |

**1.3 Scripts and test harness.**

| File | Change |
|---|---|
| `scripts/setup.mjs` | Read `.env` with Node's own `process.loadEnvFile`, with no new package, and a helper that removes the three settings from a child's environment |
| `scripts/dev.mjs` | `npm run dev` checks the three settings (C1). `npm run dev:local` removes them and turns on the test sign-in. |
| `scripts/start.mjs` | New: `npm start`, which builds the frontend, then starts Uvicorn as `render.yaml` does, on 127.0.0.1:8765 |
| `scripts/test.mjs`, `scripts/test-servers.mjs` | Remove the three settings, and turn on the test sign-in for every server started. Vitest's limit is one second a test. |
| `scripts/setup.test.mjs` | Cases for reading `.env` and removing settings |
| `playwright.config.ts`, `e2e/fixtures.ts`, `e2e/helpers.ts` | A worker fixture that signs in once through the screen as Alex Rivera and saves the browser storage for the worker's tests. A `signedOut` option for the sign-in tests. |
| `render.yaml` | New: one free web service. Build and start commands, `sync: false` for the three settings, `TZ: America/Chicago`, and deploys after CI passes on `main`. |
| `.claude/agents/ui-check.md` | Run against `npm run dev:local`, signed in as a made-up person |

**1.4 Frontend sign-in.**

| File | Change |
|---|---|
| `frontend/src/lib/session.ts` | New: the one supabase-js client, the current session as a hook, and sign-in |
| `frontend/src/lib/api.ts` | Add the token to every request. A 401 signs out in this browser. The new connection message (N5). |
| `frontend/src/components/SignIn.tsx` | New: the sign-in screen, as `sign-in.md` describes |
| `frontend/src/App.tsx`, `frontend/src/main.tsx` | Show the sign-in screen in place of every page while signed out (U1) |
| `frontend/src/test-utils.tsx`, `frontend/src/test-setup.ts` | Render as signed in by default, with a stub session and no supabase-js network |
| `frontend/vite.config.ts` | Build `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY` into the app, pass `/test-auth` to the backend, add supabase-js to `optimizeDeps`, and set `testTimeout` to 1000ms, or 5000ms on CI |
| `frontend/src/lib/api.test.ts`, `App.test.tsx`, `main.test.tsx`, `components/SignIn.test.tsx` (new), `components/ConnectionMessage.test.tsx` | See Proof |
| `e2e/sign-in.spec.ts` | New: U1 to U5 and U7 |

**1.5 Who added it, backend.** Starts once 1.1 and 1.2 are in.

| File | Change |
|---|---|
| `backend/accountable/crm/schemas.py` | The four reply fields on each record and on activity timeline entries |
| `backend/accountable/crm/rules.py` | The stage change takes the person and records them (S7, step 6) |
| `backend/accountable/crm/timeline.py` | `added_by_name` on activity entries |
| `backend/accountable/crm/routers/organizations.py`, `contacts.py`, `deals.py`, `activities.py` | Take the person, set `created_by` and `updated_by`, and join `users` for the names |
| `backend/tests/test_records_api.py`, `test_rules.py`, `test_move.py`, `test_timeline.py` | See Proof |

**1.6 Who added it, frontend.** Starts with 1.5, against the reply fields above.

| File | Change |
|---|---|
| `frontend/src/crm/queries.ts` | The new fields on the record and timeline types |
| `frontend/src/crm/RecordLayout.tsx` | The "Added by" and "Last changed by" lines under the details (R6) |
| `frontend/src/crm/pages/Organization.tsx`, `Contact.tsx`, `Deal.tsx` | Pass the record's people to `RecordLayout` |
| `frontend/src/crm/Timeline.tsx` | Who added each activity (A4) |
| `frontend/src/crm/pages/records.test.tsx`, `frontend/src/crm/Timeline.test.tsx` | See Proof |
| `e2e/records.spec.ts`, `e2e/activities.spec.ts` | The sample's "Sample data", and a record added in the test showing Alex Rivera |

### Phase 2: search

**2.1 Search, backend.**

| File | Change |
|---|---|
| `backend/accountable/crm/routers/search.py` | New: `GET /api/search`, matching in Python with `casefold`, as `search.md` describes |
| `backend/accountable/crm/schemas.py` | The search reply |
| `backend/accountable/main.py` | Add the router |
| `backend/tests/test_search.py` (new), `backend/tests/test_limits.py` | See Proof |

**2.2 Search, frontend.**

| File | Change |
|---|---|
| `frontend/src/components/SearchBox.tsx` | New: the box and its list, with `cmdk` and a Radix Popover. "Search all" links to the table with `?q=`, which the tables already read. |
| `frontend/src/components/Shell.tsx` | Put the box in the top bar |
| `frontend/src/crm/queries.ts` | `useSearch`, asked once typing pauses for 150ms |
| `frontend/src/components/SearchBox.test.tsx` (new) | See Proof |
| `e2e/search.spec.ts` (new), `e2e/stress.spec.ts` | See Proof |

### Phase 3: the user menu

**3.1 Menu, backend.**

| File | Change |
|---|---|
| `backend/accountable/users.py` | `GET /api/me` |
| `backend/accountable/main.py` | Add the router |
| `backend/tests/test_users.py` | `/api/me` cases |

**3.2 Menu, frontend.**

| File | Change |
|---|---|
| `frontend/src/components/UserMenu.tsx` | New: the initials button and the Radix dropdown menu, with the theme choice and Sign out |
| `frontend/src/components/ModeButton.tsx`, `ModeButton.test.tsx` | Removed |
| `frontend/src/components/Shell.tsx` | The menu in place of the mode button |
| `frontend/src/lib/mode.ts` | `system` as a stored choice, following `prefers-color-scheme` and its change event |
| `frontend/src/lib/session.ts` | Sign-out, which also clears TanStack Query's cache (U6) |
| `frontend/index.html` | The first-paint script also handles `system` |
| `frontend/src/styles.css`, `frontend/src/tokens.test.ts` | The Avatar token |
| `frontend/src/crm/queries.ts` | `useMe` |
| `frontend/src/components/UserMenu.test.tsx` (new), `frontend/src/lib/mode.test.ts` | See Proof |
| `e2e/mode.spec.ts`, `e2e/sign-in.spec.ts` | Themes through the menu, and signing out |

### At the end

| File | Change |
|---|---|
| `docs/STATUS.md` | What was built, how to set up Supabase and `.env`, add people with sign-ups off, use `dev:local`, `npm start`, and set up Render |
| `docs/specs/*.md` | Only where the build shows the spec was wrong, raised with the project owner first |

## Order of work

### Phase 1: sign-in and the database

1. **Groundwork (1.0),** alone. `npm run check` passes, with nothing using the new packages yet.
2. **Database (1.1), token check (1.2), scripts (1.3) and frontend sign-in (1.4),** side by side. Each part passes `npm run check:quick` on its own branch, with its own tests. The end-to-end tests can't pass until all four are in, because 1.2 makes every route refuse a request without a token, and only 1.3 and 1.4 together can sign in. Merge the four, then run `npm run check` and fix what fails.
3. **Who added it, backend (1.5) and frontend (1.6),** side by side, then `npm run check`.
4. **Check by hand:** with `npm run dev:local`, sign in as both made-up people, add and change records, and watch the names. Then the project owner fills in `.env` and runs `npm start` against Supabase, signs in with their own account, and checks the sample data loaded, a record shows their name, and the Data API refuses with the publishable key. The agent checks the tables and row level security through the read-only Supabase MCP server. Commit: "Build: sign-in and the database".

### Phase 2: search

1. **Search backend (2.1) and frontend (2.2),** side by side, against the reply in the shared contracts.
2. `npm run check`, then try it by hand with `npm run dev:local`, including the keyboard. Commit: "Build: search".

### Phase 3: the user menu

1. **Menu backend (3.1) and frontend (3.2),** side by side.
2. `npm run check`. By hand: each theme, System while the device's setting changes, a refresh in each, signing out and back in, and the menu by keyboard alone. Commit: "Build: the user menu".

### At the end

Run ui-check against `npm run dev:local`. Then the full check by hand from `quality.md`, at 1440 by 900 and 1280 by 720 in both themes. The project owner then runs `npm start` against Supabase once more. Update `docs/STATUS.md`, then the Deploy stage: the reviewer, fixes, `docs/IMPROVE.md`, the merge, and the owner setting up Render from `render.yaml`.

## Risks

- **Postgres only meets the code by hand.** CI and the tests use SQLite, so a query or migration that only works on SQLite would get through. Known traps:
  - 0002 rebuilds every table with `recreate="always"`, which would run on Postgres too, so it must do nothing there.
  - Naive `DateTime` columns must stay naive on Postgres.
  - The `follow_up_done` check and the activities check constraint must create cleanly.
  - Explicit ids would leave Postgres sequences behind, but the sample data takes the ids it's given back, so it doesn't use them.

  Mitigation: keep every query in SQLAlchemy Core, read each migration for dialect-specific calls, and have the project owner run `npm start` against Supabase at the end of each phase.
- **Row level security needs a statement SQLAlchemy Core has no construct for.** `ALTER TABLE … ENABLE ROW LEVEL SECURITY` is written as a SQLAlchemy `DDL` string in `db.py`. The project owner agreed this one exception to STANDARDS' rule against raw SQL on 2026-12-10. It stays the only SQL string in the code, it runs on Postgres only, and a test compiles it for the Postgres dialect. The by-hand check against Supabase confirms it took effect.
- **Supabase and Render go against STANDARDS' rule against reaching outside the computer.** C2 needs an internet connection, and STANDARDS forbids requests to the internet and any loosening of the local-only security. The project owner agreed this exception on 2026-12-10, and it covers only these:
  - The browser signs in through Supabase Auth at `SUPABASE_URL`, and the content security policy adds that origin to `connect-src` and nothing else.
  - The backend reads and writes the team's data in Postgres at `DATABASE_URL`, and fetches Supabase's public keys from `SUPABASE_URL`.
  - The app is hosted on Render, so the trusted hosts add `RENDER_EXTERNAL_HOSTNAME` when Render sets it.

  Everything else in the rule still holds: no fonts, scripts or other requests from the internet. `npm run dev:local` and the tests remove the three settings and use the test sign-in, so they never reach Supabase or anywhere else.
- **supabase-js may call parts of Supabase Auth the stand-in doesn't serve.** It would show as a console error or an outside request, which fails every end-to-end test. Mitigation: read supabase-js's current docs through Context7 before writing the stand-in, and match its replies to Supabase Auth's shapes.
- **One end-to-end sign-in per worker.** A saved session that runs out mid-run would sign tests out. The stand-in's tokens last an hour, longer than a run, and the browser storage is per worker because each worker has its own port.
- **Unit tests under a second.** Making a key pair is slow. It's made once per run in `conftest.py`, and signing one token takes well under a millisecond. The conftest check and Vitest's `testTimeout` catch any slow test as soon as it's written.
- **The content security policy only applies to the built app.** Vite's dev server runs inline scripts of its own, so `npm run dev` and the end-to-end tests don't send the policy. A backend test reads the policy from FastAPI's reply for the built `index.html`, and `npm start` checks it in a real browser.
- **Render's runtime has to provide Node 24 and uv.** Before writing `render.yaml`, check Render's docs for what the Python runtime provides. If it lacks either, install uv with its standalone installer in the build, or use the Node runtime and install uv the same way.
- **gitleaks and `e2e/people.json`.** A made-up password could look like a secret to gitleaks. Use a plain, low-entropy phrase. If gitleaks still flags it, ask the project owner rather than adding an ignore.
- **Two writers through the session pooler.** Transaction-level advisory locks work through Supabase's session pooler, and are released at commit, so one that stops partway can't leave a lock behind. Its transaction pooler on port 6543 would also work, but the course setup uses the session pooler.
- **Free plans.** Render sleeps after 15 minutes and Supabase pauses unused projects. Neither affects the tests, and decision 17 covers both.
- **Existing local data.** `data/accountable.db` gains the new columns, blank, so its records show "Sample data" under `dev:local`. That's a smaller call in the spec.

## Proof

### Unit tests

Every unit test runs in under a second on the project owner's computer, and the runners fail any that don't. On CI, where GitHub sets `CI`, the runners allow 5 seconds instead, because the first CI run of this branch found its machine 6 to 10 times slower and failed tests that take a tenth of a second here. The project owner agreed this on 2026-12-10.

**Backend (pytest)**

| File | What it proves |
|---|---|
| `test_auth.py` (new) | A token signed by a key made in the test passes and gives the right `Person`. Each of these is refused with 401: no header, a header that isn't `Bearer`, a malformed token, a wrong signature, an unknown key after one refetch, an expired token, and the wrong issuer, audience or role. Refetching keys at most once a minute. Keys that can't be fetched give 503. The stand-in signs in the made-up people, refuses a wrong password with Supabase's error shape, and renews and ends sessions. It refuses to start with `DATABASE_URL` or `RENDER` set. |
| `test_users.py` (new) | `name_of` and `initials` for the cases in U9, including no name, one word, dots, dashes and underscores. `remember` writes a new person, writes nothing when nothing changed, and updates a changed name. `/api/me` (phase 3). |
| `test_every_route.py` | Every `/api` route refuses with 401 and "Sign in first." when signed out, and works signed in |
| `test_security.py` | The trusted hosts include `RENDER_EXTERNAL_HOSTNAME` only when it's set. The policy and headers on the built `index.html`. An unknown `/api` address is a JSON 404, not the app's page. |
| `test_db.py` | `DATABASE_URL` turned into the psycopg URL. The row level security statement, compiled for Postgres, names each table and does nothing on SQLite. The advisory lock is taken on the Postgres dialect, checked by compiling what's sent. SQLite is still used when it isn't set. |
| `test_migrations.py` | The migrations build the same tables as `tables.py` and `users.py`. 0003 adds the columns to an existing database with data, which then shows as "Sample data". |
| `test_cli.py` | The database is described by host and name with no password, and "whole team" on Postgres. `--local` uses the file. `users` is left alone by seed and empty. |
| `test_records_api.py` | Adding sets `created_by` and `updated_by` to the signed-in person, and editing changes only `updated_by`. Replies carry the four fields, with a blank name for sample records. |
| `test_rules.py`, `test_move.py` | A stage change records the mover on the deal, and on Won on the main contact (S7, U11) |
| `test_timeline.py` | Activity entries carry `added_by_name`, and stage-change entries carry no person |
| `test_search.py` (new) | Any case. "zoë" finds "ZOË". `%` and `_` match only themselves. Names that start with the text come first, then name order. 5 at most per group, with the full totals. Empty and space-only text returns nothing. Text past 100 characters is cut. |
| `test_limits.py` | Search at the Q1 limits replies in under 200ms |

**Frontend (Vitest)**

| File | What it proves |
|---|---|
| `lib/api.test.ts` | The token is on every request. A 401 signs out. The connection message reads as N5 says. |
| `components/SignIn.test.tsx` (new) | Fields, focus, Enter, "Signing in" while waiting, the wrong-password and can't-reach messages, the typed email kept and the password cleared (U2, U3) |
| `App.test.tsx`, `main.test.tsx` | Signed out, every address shows the sign-in screen. After signing in, the address asked for opens (U1). |
| `crm/pages/records.test.tsx`, `crm/Timeline.test.tsx` | "Added by", "Last changed by" only when different, and "Sample data" (R6, A4, U13) |
| `components/SearchBox.test.tsx` (new) | Groups and their order, empty groups left out, "Search all" and its link, arrow keys across groups, Enter, Escape, `/` to focus but not inside a text field, no matches, a failed search |
| `components/UserMenu.test.tsx` (new) | Initials, the label and tooltip, name and email, the three theme choices with the chosen one checked, Sign out, and the keyboard (U14, U15) |
| `lib/mode.test.ts` | `system` stored and read back. System follows a change to the media query. Anything unknown counts as Light. Storage that throws still works for the visit. |
| `tokens.test.ts` | The Avatar token meets On bright fill's contrast in both themes |
| `scripts/setup.test.mjs` | `.env` read, settings removed from a child's environment, and the missing-settings message |

### End-to-end tests (Playwright)

Every test still fails on a console error or a request leaving the computer, which proves the tests never reach Supabase. Each test starts signed in as Alex Rivera unless it says otherwise.

| File | What it proves |
|---|---|
| `e2e/sign-in.spec.ts` (new) | Signed out, a deep link shows the sign-in screen with no top bar, and after signing in that record opens (U1). A wrong password (U3). A refresh keeps you signed in (U4). A session ended on the server returns to the sign-in screen at the same address (U5). The sign-in screen in dark theme. The second made-up person, who has no display name, shows by email, `jordan@accountable.test`, with the initial J. Phase 3 adds signing out, which clears what was showing and keeps the theme (U6). |
| `e2e/security.spec.ts` | Every `/api` route through Vite refuses without a token, plus the existing host and file checks |
| `e2e/records.spec.ts`, `e2e/activities.spec.ts` | A sample record shows "Sample data". A record added by Alex Rivera and edited by the second made-up person shows "Alex Rivera" and `jordan@accountable.test`, and a new activity shows its author on every timeline it appears on. |
| `e2e/search.spec.ts` (new) | L1 to L7: an organization, a contact and a deal found by part of a name in any case. Opening a match, "Search all" landing on the searched table, keyboard only, `/`, and no matches. |
| `e2e/mode.spec.ts` | N7 and N8 through the menu: each theme, System following an emulated device change, the choice kept across a refresh and signing out, and no flash on first paint |
| `e2e/stress.spec.ts` | The top-bar search's reply at the Q1 limits |
| Every other existing spec | Unchanged, now signed in through the worker fixture, which proves "signed in, everything works as before" |

### By hand

- `npm run dev:local` with the network off: sign in, use every section, search and the menu.
- The project owner runs `npm start` against Supabase with their own account. Through the read-only Supabase MCP server, the agent checks the tables, the `users` row, `created_by` on a new record, and that row level security is on. This proves success criterion 6.
- `npm run check` with `.env` filled in and with it removed, which proves criterion 1.

The agent never types a real password: the owner does each Supabase sign-in.
