# Plan: the Accountable MVP

This plan builds what [`intent.md`](intent.md) asks for, as designed in [`spec.md`](spec.md). Requirement IDs (G1, T3, S2…) refer to the spec. Where this plan and the spec disagree, the spec wins, and where the spec and the intent disagree, the intent wins.

**Decisions this plan relies on.**

- Every concern in the spec is decided. In particular: contact deletes keep deal activities (D2), Won and Lost are ordered by close date only (P2), past activities keep their contact when a deal's main contact changes (S8), reopening a closed deal sets its close date 30 days ahead (S4), and there is no undo on deletes (concern 7).
- The API was checked against the team's REST standards. It complies except for the rate-limit headers, which are left out on purpose and noted in the spec.
- The clean install is tried on a Mac only. Linux and Windows are written for but not tried (see Risks).
- The product owner does the criterion 8 run by hand at the end of phase 7.
- Every spec requirement maps to a phase and to its proof in [Traceability](#traceability), and tests are tagged with the requirement IDs they prove.

## Files that change

Nothing exists yet besides docs and mockups, so almost every file is new. `README.md` stays as it is.

### Repo root

| File | Change |
|---|---|
| `package.json` | New. npm workspace with `frontend/`. Scripts: `start`, `dev`, `seed`, `build`, `trace`, `test` (runs `test:scripts`, `test:frontend`, `test:backend`, `test:e2e` in turn), and each of those. Dev dependencies: `concurrently`, `@playwright/test`, `@axe-core/playwright`. `engines.node >= 24`. |
| `package-lock.json` | New, generated. |
| `pyproject.toml`, `uv.lock` | New. Python 3.12; FastAPI, Uvicorn, SQLAlchemy, Pydantic; dev group with pytest and httpx. |
| `.gitignore` | Add `data/`, `frontend/dist/`, `node_modules/`, `.venv/`, `test-results/`, `playwright-report/`, `.build-stamp`. |
| `scripts/start.mjs` | New. X1. A thin entry that calls the helpers below in order and handles Ctrl+C. |
| `scripts/lib/prereqs.mjs` | New. Checks Node 24+ and `uv --version`; returns which is missing with its install link. |
| `scripts/lib/install.mjs` | New. Runs `npm install` when `node_modules` is missing or older than `package-lock.json`, and `uv sync` when `.venv` is missing or older than `uv.lock`. |
| `scripts/lib/build.mjs` | New. Hashes `frontend/src`, `frontend/index.html` and the frontend config; rebuilds only when the hash differs from `.build-stamp`. |
| `scripts/lib/port.mjs` | New. Asks `GET /api/v1/stages` on the port: an Accountable answer means "already running", any other listener means "port in use". Reads `ACCOUNTABLE_PORT`. |
| `scripts/lib/open-browser.mjs` | New. `open` on Mac, `start ""` on Windows, `xdg-open` on Linux; prints the URL if it fails. |
| `scripts/seed.mjs` | New. X3: asks for confirmation unless `--yes`, copies the database to `data/accountable.db.bak`, runs `uv run python -m backend.seed`. |
| `scripts/trace.mjs` | New. `npm run trace`: reads every requirement ID from `docs/spec.md`, finds the tests tagged with each, and prints a table of IDs with their tests. IDs listed in its by-hand list (for example "visually stunning") are reported as such. With `--strict` it fails if any other ID has no test. |
| `scripts/lib/*.test.mjs` | New. Tests run with `node --test`. See Proof. |
| `playwright.config.ts` | New. `channel: "chrome"`, `workers: 1`, `fullyParallel: false`. A `webServer` that starts the built app on port 8123 with `ACCOUNTABLE_TEST_MODE=1` and `ACCOUNTABLE_DB_PATH` set to a file in the system temp folder. A clear error if Chrome isn't installed. |

### Backend (`backend/`)

| File | Change |
|---|---|
| `backend/__init__.py` | New. |
| `backend/main.py` | New. FastAPI app factory. `/api/v1` router, OpenAPI at `/api/v1/openapi.json` with one `servers` entry, docs at `/api/v1/docs`. `X-Request-Id` middleware. Error handlers for the team's error model, including FastAPI's own validation errors and unexpected errors (no stack traces in responses). The schema-version check and first-start seeding (G3, X5). Serves `frontend/dist` with an `index.html` fallback for client routes (G7). Mounts the test-only router when `ACCOUNTABLE_TEST_MODE=1`. |
| `backend/config.py` | New. `ACCOUNTABLE_DB_PATH` (default `data/accountable.db`), `ACCOUNTABLE_PORT` (default 8000), `ACCOUNTABLE_TEST_MODE`. |
| `backend/db.py` | New. SQLAlchemy Core engine, `PRAGMA foreign_keys=ON` and WAL mode on every connection. Tables `organizations`, `contacts`, `deals`, `activities`, `app_meta`. `SCHEMA_VERSION = 1`, and `check_schema()` that creates a new database or raises a plain error on a mismatch. |
| `backend/ids.py` | New. Prefixed random IDs. |
| `backend/stages.py` | New. The single source of stage order, labels, default probabilities and open stages (S1). |
| `backend/schemas.py` | New. Pydantic models for create, update and read, `Money`, the pagination envelope, the error model, all with OpenAPI examples and field descriptions. |
| `backend/errors.py` | New. `ApiError` and its codes. |
| `backend/pagination.py` | New. Opaque cursors over each collection's default order; `limit` default 20, maximum 100. |
| `backend/services/organizations.py` | New. CRUD, search, counts and open value, cascade delete (D1). |
| `backend/services/contacts.py` | New. CRUD, search and filters. Delete: refused with `contact_in_use` while a main contact; deletes contact-only activities; clears `contact_id` on deal-linked ones (D2). |
| `backend/services/deals.py` | New. CRUD; S2 probability; S3 stage-change activity linked to the current main contact; S4 close dates, including the 30-day reopen rule; S7 check; S8 on a main-contact change; positions, top-of-column on create, renumbering; ignores `position` for Won and Lost; cascade delete (D3). |
| `backend/services/activities.py` | New. CRUD, contact filled in from the deal (A2), read-only stage changes (R5), follow-up filters. |
| `backend/services/deletion_previews.py` | New. Counts for each record type, the blocking deals for a contact, and the count of activities that stay on deals. Shares its queries with the delete code so the numbers can't disagree. |
| `backend/services/dashboard.py` | New. DB1–DB6 from `today` and calendar dates only, including the funnel from stage history. |
| `backend/services/sample_data.py` | New. `load_sample_data(conn, today)`: deletes everything and loads the seed in one transaction. Used by the seed command, first start and the test reset. |
| `backend/routers/stages.py`, `organizations.py`, `contacts.py`, `deals.py`, `activities.py`, `deletion_previews.py`, `dashboard_metrics.py` | New. Thin routes over the services, with each operation's summary, side effects and possible error codes. |
| `backend/routers/test_resets.py` | New. `POST /test_resets`, test mode only, left out of the OpenAPI document, refuses the default database path. |
| `backend/seed.py` | New. The sample data definitions (fixed random seed, dates relative to today) and a `__main__` that calls `load_sample_data` and then the seed's own checks. |
| `backend/tests/conftest.py` | New. A temporary database per test, a guard that fails if the path is the default, a `TestClient`, record builders, a fixed `today`. |
| `backend/tests/test_*.py` | New. See Proof. |

### Frontend (`frontend/`)

| File | Change |
|---|---|
| `frontend/package.json` | New. React, React Router, TanStack Query, TanStack Table, Recharts, dnd-kit core and sortable, React Hook Form, Zod, `@hookform/resolvers`, Radix UI primitives, date-fns, `@fontsource` for Instrument Sans, Instrument Serif and JetBrains Mono. Dev: Vite, TypeScript, Vitest, Testing Library, jsdom. |
| `frontend/index.html`, `vite.config.ts`, `tsconfig*.json` | New. Vite proxies `/api` to the backend port. |
| `frontend/src/main.tsx`, `App.tsx`, `routes.tsx` | New. Router, Query client, toast provider, layout, a "not found" page. |
| `frontend/src/styles/tokens.css`, `global.css` | New. Brand colors as variables, including Sea Green ink `#03795A` and Marigold ink `#8A5D00`; font faces; panels, buttons, chips. |
| `frontend/src/lib/api.ts` | New. Fetch wrapper, error model to message and field errors, `fetchAll` that follows cursors. |
| `frontend/src/lib/format.ts` | New. Money (full and short), dates, date with time, percentages (G4, G5). |
| `frontend/src/lib/dates.ts` | New. Local `today()` as a `YYYY-MM-DD` string, `isLate` (S5), `isOverdue` (A3), "due in the next 7 days". Takes `today` as an argument so tests can pin it. |
| `frontend/src/api/stages.ts` | New. Loads `/stages` once at start-up and caches it forever; stage colors are keyed by the stage IDs it returns. No stage list is hard-coded in the frontend. |
| `frontend/src/lib/positions.ts` | New. Position for a drop at the top, bottom, between two cards or in an empty column. |
| `frontend/src/lib/pipeline.ts` | New. Column and strip totals and expected revenue (P3, P4); Won and Lost ordering. |
| `frontend/src/lib/moveQueue.ts` | New. Sends deal moves one at a time in order; on a failure, drops the queued moves and asks the board to reload (P5). |
| `frontend/src/api/*.ts` | New. TanStack Query hooks per resource; the optimistic deal move on top of `moveQueue`. |
| `frontend/src/components/layout/Sidebar.tsx`, `HeaderBar.tsx` | New. G1 and the layout rules. |
| `frontend/src/components/DataTable.tsx` | New. Search, sort with arrows, empty and no-results line, row actions on hover and by keyboard (T1, T2, T4, T7). |
| `frontend/src/components/SidePanel.tsx`, `ConfirmDelete.tsx`, `Toast.tsx`, `StageChip.tsx`, `LateTag.tsx`, `MoneyText.tsx` | New. Shared pieces. `ConfirmDelete` names the action on its button and says "This can't be undone." |
| `frontend/src/components/forms/OrganizationForm.tsx`, `ContactForm.tsx`, `DealForm.tsx`, `ActivityForm.tsx` | New. React Hook Form with Zod (T6). The deal form offers only the chosen organization's contacts and clears the main contact when it changes (S7). |
| `frontend/src/components/Timeline.tsx` | New. R4, R5. |
| `frontend/src/pages/Dashboard.tsx` and `pages/dashboard/*` | New. DB1–DB8. |
| `frontend/src/pages/Organizations.tsx`, `OrganizationPage.tsx` | New. Tables rules, R1. |
| `frontend/src/pages/Contacts.tsx`, `ContactPage.tsx` | New. T8, R2. |
| `frontend/src/pages/Deals.tsx`, `DealPage.tsx` | New. T9, R3, the S7 notice, the reopen toast, a `stage` filter read from the URL for "+ N earlier". |
| `frontend/src/pages/Pipeline.tsx` and `pages/pipeline/*` | New. Strip, open columns, Won and Lost lists that highlight as a whole on drag-over, cards, drag and keyboard moves, "+" per column (P1–P7). |
| `frontend/src/**/*.test.ts(x)` | New. See Proof. |

### End to end (`e2e/`)

| File | Change |
|---|---|
| `e2e/fixtures.ts` | New. Before each test: `POST /api/v1/test_resets`. During each test: collect console errors and failed requests, and fail the test if there are any. An `axe` helper. |
| `e2e/support/server.ts` | New. Starts and stops a second copy of the app on its own port and temporary database, for the restart and `npm start` tests. |
| `e2e/*.spec.ts` | New. See Proof. |

### Docs

| File | Change |
|---|---|
| `docs/intent.md` | Done in this round: the contact delete, Won and Lost ordering, and reopen wording now match spec concerns 11–14. |
| `docs/spec.md` | Done before the build: every concern decided; concerns 11–14, S4, S8, P2, P5, D2, X1, X3, X5, `app_meta`, the API notes, `/stages`, the test-only route, `today` without a time zone, the test tagging rule. Later: fix anything the build shows to be wrong. |
| `docs/TECH_STACK.md` | Add `npm start` as the one command for users (concern 2). |
| `docs/STATUS.md` | Install steps for Mac, Linux and Windows (Node.js, uv, and Chrome for tests only), how to run, reset and test, where the backup goes, what's done after each phase, and the result of the criterion 8 check. |

## Order of work

The work is built in thin slices from the database to the screen, so something real can be seen and tested from phase 2 on. Each phase ends with every test passing, `docs/STATUS.md` updated, and a commit. The phases run in this order because each needs the one before it.

Before writing code against a library (React Router, TanStack Query and Table, Recharts, dnd-kit, React Hook Form, Radix, FastAPI, SQLAlchemy, Playwright), check its current docs.

### Phase 1: Skeleton, tooling and test harness

1. Root `package.json` with the workspace, `pyproject.toml`, `.gitignore`.
2. FastAPI app with the request-ID middleware, the error handlers, `app_meta` and the schema check, `/stages`, and the test-only reset route (with nothing to reset yet).
3. Vite React app with the brand tokens, bundled fonts, the sidebar, the five empty routes and a not-found page.
4. `npm run dev`. `npm test` running `node --test`, Vitest, pytest and Playwright, with one real test of each kind. Playwright: one worker, its own port and temporary database, the reset fixture and the console check.
5. `scripts/start.mjs` and its helpers: prerequisites, install when needed, build when the source changed, already-running and port-in-use handling, open the browser, Ctrl+C.
6. `scripts/trace.mjs` and the tagging rule: every test name starts with the IDs it proves, for example `[S4] moving to Won sets the close date to today`.

*Done when:* `npm start` on a clean checkout opens an empty branded app; running it again opens the browser on the same app; `npm test` passes; the reset route refuses the default database; `npm run trace` prints the table.

Every later phase also ends with `npm run trace` showing a test for each requirement that phase lists in [Traceability](#traceability).

### Phase 2: First slice, organizations

1. `organizations` service and routes: CRUD, search, pagination, OpenAPI examples. Counts and open value return zero until deals exist.
2. Organizations in `sample_data.py`; first-start seeding; `npm run seed` with confirmation, `--yes` and the backup.
3. Frontend foundations: API client and `fetchAll`, toasts, formatting, `DataTable`, `SidePanel`, `ConfirmDelete`.
4. Organizations table, form, page, and delete with a preview.

*Done when:* organizations can be added, searched, sorted, edited and deleted in the browser, and survive a refresh, a restart and a reseed, with end-to-end tests for each.

### Phase 3: Contacts and deals

1. Contacts and deals services and routes, with S1–S8, positions and renumbering.
2. Contacts and deals in the sample data, each deal with a full stage history (stage-change activities are written here, before other activities exist).
3. Contacts table with the status filter, Deals table with the Late tag and the `stage` filter from the URL, both forms with S7, contact and deal pages (details and linked records; timelines come in phase 4), the main-contact notice, the reopen toast.
4. The organization page's contacts and deals lists, adding them from the page, and its counts and open value.

*Done when:* success criteria 2 and 3 hold for all three tables, and the stage rules work from the deal page.

### Phase 4: Activities, timelines and deletes

1. Activities service and routes (A1–A3, R5).
2. About 120 activities in the sample data, with follow-ups overdue, due this week, later, and done.
3. `Timeline` and `ActivityForm` on contact and deal pages; edit, delete and mark done.
4. Deletes and previews for contacts and deals, including the D2 refusal and kept deal activities, and the full D1 cascade.

*Done when:* success criterion 5 holds apart from the dashboard part, and every delete path works and is tested.

### Phase 5: Pipeline

1. Board layout following mockup D: strip, four open columns, Won and Lost lists.
2. dnd-kit drag across and within open columns, whole-column drop on Won and Lost, keyboard moves, the dashed drop gap and lifted card.
3. Position maths, `moveQueue`, optimistic update with rollback and reload, totals that change as the card moves.
4. "+" per column; search on the board; "+ N earlier" links.

*Done when:* success criterion 4 holds after a refresh, including two quick drags in a row with the second failing.

### Phase 6: Dashboard

1. `dashboard_metrics` service and route, tested against hand-worked data.
2. Top panel: greeting, four figures, revenue line with its one gradient.
3. Funnel, won and lost bars, pipeline by stage bar and table, with tooltips.
4. Follow-ups with mark done, and recent activity.

*Done when:* the figures match the backend tests, and success criteria 6 and 7 hold against mockup D.

### Phase 7: Finish and check

1. Run the full suite, including the axe scans, and fix what it finds. `npm run trace -- --strict` passes.
2. Check each screen against the brand skill and mockup D, and check the darker text colors reach 4.5:1. Walk the by-hand rows of [Traceability](#traceability) and tick each one in `docs/STATUS.md`.
3. Install on the Mac from a clean folder (no `node_modules`, `.venv`, `data` or `frontend/dist`) following only `docs/STATUS.md`.
4. Criterion 8, first pass: I drive Chrome through every section and action with the console open, and list anything that looks wrong.
5. Criterion 8, second pass: the product owner uses it the way a salesperson would and judges each screen by eye. Their notes become fixes before it's called done.
6. Update `docs/TECH_STACK.md`, `docs/spec.md` and `docs/STATUS.md`.

## Risks

| Risk | Why it matters | What we do |
|---|---|---|
| Drag-and-drop ordering | P2 needs drops at the top, bottom, between cards and into empty columns to survive a refresh. dnd-kit across several containers has edge cases. | Position maths is a pure function with its own tests. Won and Lost take no position, which removes half the cases. Every drop kind is tested end to end with a refresh. |
| Two quick moves, one fails | Rolling back the first move after a second one would show a stale board. | `moveQueue` sends moves in order. On a failure it drops the rest and reloads the board from the server, then shows the toast. Tested in Vitest and end to end. |
| "Today" and time zones | Lateness, overdue follow-ups and months all depend on the local date. | The backend never uses the server's clock for these. The browser sends its local `today`, and every figure uses calendar dates. Frontend date logic takes `today` as an argument and is tested either side of midnight. This also removes the need for time zone data on Windows. |
| Funnel maths | Lost deals count up to their furthest stage from history. Easy to double-count. | Hand-worked tests: straight from New to Won, lost at Proposal, no history, moved backwards, reopened after Lost. |
| Contact deletes and history | Kept deal activities lose their contact, which the timeline and recent activity must handle. | Timeline and recent activity tolerate a missing contact and link to the deal instead. Tested in pytest and end to end. |
| `npm start` on Linux and Windows is never tried | The intent asks for Mac, Linux and Windows, but only a Mac is available. Spawning, paths and opening the browser differ by platform. | Plain Node helpers using `path` and `child_process`, no shell scripts, the platform branches in `open-browser.mjs` covered by `node --test` with the platform stubbed. `docs/STATUS.md` says plainly that Linux and Windows are untested. Running the suite on hosted Linux and Windows machines would close the gap (see the note at the end of this plan). |
| Port 8000 already in use, or the app started twice | Confusing failures for a non-technical user. | `port.mjs` tells the two cases apart. Already running opens the browser; anything else stops with a plain message and the `ACCOUNTABLE_PORT` tip. |
| Schema changes | `create_all` doesn't change existing tables, so a changed column quietly breaks an old database. | `app_meta.schema_version` and a check at start-up with a plain message. Bump the version on any table change during the build. Alembic is left for the Supabase move. |
| Reset wipes real data | `npm run seed` has no undo. | Confirmation, plus a copy at `data/accountable.db.bak` before every reset. |
| Cascade deletes with no undo | One mistaken click removes a lot. | Exact counts from the same queries the delete uses, a button that names the action, one transaction. Tested per path. No undo, as the product owner decided. |
| Building something the spec asked for but never proving it | A requirement can be coded and still have no test, so a later change breaks it unseen. | Requirement IDs on every test, `npm run trace` after every phase, and `--strict` in phase 7. |
| Tests touching real data | `npm test` must never change the user's database. | Every suite uses a temporary database. A pytest guard and the reset route both refuse the default path. Playwright runs on its own port, so it can't reach a running copy of the app. |
| End-to-end tests interfering | Parallel tests on one database flake. | One worker, a reset before each test, and its own server for the restart test. Slower, but the suite is small. |
| Phase too big, nothing to see | A large API-first phase hides integration problems. | Vertical slices from phase 2, each with end-to-end tests. |
| Stage rules in two places | The frontend and backend copies would drift. | The backend is the only source; the frontend reads `/stages`. Only colors live in the frontend, keyed by stage ID, and a test checks every stage has one. |
| Offline use | Fonts or any CDN script would break with no connection. | `@fontsource` and npm packages only. An end-to-end test blocks every request not to localhost. |
| Fetch-all vs pagination | Tables need every record; pages are capped at 100. | `fetchAll` follows cursors. Fine at this size; noted in the spec. |
| Accessibility | The spec promises keyboard row actions and card moves. | Radix primitives, dnd-kit's keyboard sensor, axe scans of every screen, and a keyboard-only end-to-end test. |
| Chrome missing | Playwright uses the installed Chrome. | Documented as a test-only prerequisite, with a clear message from the config. |
| "Visually stunning" can't be tested | Easy to drift from mockup D. | Build each screen with mockup D open beside it, use the brand skill, and leave the final call to the product owner in phase 7. |
| Library APIs moved on | Majors change between releases. | Check current docs for each library before using it. |

## Proof

`npm test` runs the four suites in turn, each on its own temporary database, and fails if any test fails (X4).

### Script tests (`node --test`, `scripts/lib/`)

- `prereqs.test.mjs`: Node below 24 and missing uv each give their install link; both present passes.
- `install.test.mjs`: installs only when `node_modules` or `.venv` is missing or older than its lock file.
- `build.test.mjs`: rebuilds when a source file changes, skips when nothing changed.
- `port.test.mjs`: a free port; a fake Accountable on the port is "already running"; any other server is "in use"; `ACCOUNTABLE_PORT` is read.
- `seed.test.mjs`: no confirmation means nothing happens; `--yes` makes the backup before reseeding.
- `open-browser.test.mjs`: the right command for each platform, with the platform stubbed; the URL is printed when opening fails.
- `trace.test.mjs`: finds every ID in a sample spec, matches tagged tests, reports by-hand IDs, and `--strict` fails on an untested ID.

### Backend unit tests (pytest, `backend/tests/`)

- `test_stages.py`: `/stages` order, labels, probabilities and open flags match S1.
- `test_organizations.py`: create, read with counts and open value, update, list with `q` and pagination, required name, default order.
- `test_contacts.py`: required organization, status values, filters by `status` and `organization_id`, invalid email rejected, moving to another organization is allowed.
- `test_deals.py`
  - a new deal takes its stage's probability (S2)
  - a hand-set probability is kept on other edits and replaced on a stage change (S2)
  - a stage change writes "Moved from Proposal to Negotiation", linked to the deal and its current main contact (S3)
  - moving to Won or Lost sets the close date to today; it can be edited after (S4)
  - moving from Won or Lost to an open stage sets the close date 30 days ahead; Won to Lost sets it to today (S4)
  - a main contact from another organization is rejected with `422 validation_failed` (S7)
  - changing the main contact leaves past activities on the old contact; the next stage change links to the new one (S8)
  - value below 0, probability outside 0–100, and a currency other than USD are rejected
- `test_positions.py`: a new deal goes to the top of its column; a drop between two cards takes the midpoint; positions closer than 1e-6 renumber the column in the same transaction; a move to another open stage at a position; a `position` sent with Won or Lost is ignored; Won and Lost list by close date, newest first.
- `test_activities.py`: newest first; `deal_id` alone fills in `contact_id` (A2); edit and delete of a stage change return `409 activity_read_only` (R5); follow-up filters; mark done.
- `test_deletes.py`
  - D1: an organization delete removes its contacts, deals and all their activities
  - D2: refused with `409 contact_in_use` listing the deals while the contact is a main contact
  - D2: once allowed, contact-only activities go; deal-linked activities, stage changes included, stay with `contact_id` cleared
  - D3: a deal delete removes its activities, including stage changes
  - previews give the same counts as each delete, including the "stay on deals" count
  - deleting a missing record returns `204`
- `test_dashboard.py`: each figure against a small hand-built data set and a fixed `today`
  - open pipeline value and count; expected revenue
  - revenue won this month and the change from last month; deals won this month; 90-day win rate, including no closed deals
  - revenue won and won and lost counts per month for 12 months, including an empty month and the first and last day of a month
  - the funnel: deals at or past each stage, lost deals up to their furthest stage, no history, moved backwards, reopened; each stage's deal count and the percentage of value carried on from the stage before
  - pipeline by stage; the 10 latest activities, including one with its contact cleared
  - `today` is required; a missing or badly formed one gives `422`
- `test_errors.py`: the error model shape for our errors, FastAPI's validation errors and an unexpected exception; `request_id` matches `X-Request-Id`; no stack trace in a `500`.
- `test_pagination.py`: default 20, maximum 100, `limit` over 100 gives `422`, `has_more` and `next_cursor` walk the whole collection.
- `test_schema.py`: a new database gets version 1; a database with another version stops start-up with the plain message.
- `test_test_resets.py`: the route doesn't exist without test mode; with it, it reloads the sample data; it refuses the default path; it isn't in the OpenAPI document.
- `test_seed.py`: loads into an empty database; counts near the spec's; all six industries; all three contact statuses; deals at every stage; values between $5,000 and $250,000; open close dates within the next 4 months apart from the late ones; every contact has an organization; every deal's main contact is in its organization; every one of the last 12 months has won or lost deals; 3–4 open deals are late; follow-ups overdue, due this week, later and done; every deal's history ends at its current stage; two runs give the same data.
- `test_openapi.py`: every operation has a summary, request and response examples, and its error codes; one `servers` entry.

### Frontend unit tests (Vitest, next to the code)

- `format.test.ts`: `$48,200 USD`, `$1.2M USD`, `$950K USD`, zero; `Mar 14, 2026`; date with time.
- `dates.test.ts`: `isLate` and `isOverdue` with `today` either side of midnight, on the date itself, and for Won and Lost deals; "next 7 days" at its edges.
- `stages.test.ts`: every stage from `/stages` has a color; the frontend has no stage list of its own.
- `positions.test.ts`: top, bottom, between two cards, empty column, back onto its own place.
- `pipeline.test.ts`: column and strip totals for open deals only; Won and Lost ordering and the "+ N earlier" count.
- `moveQueue.test.ts`: moves are sent in order; a failure drops the rest and asks for a reload.
- `api.test.ts`: `fetchAll` follows cursors; an error response becomes a message with its field.
- `DataTable.test.tsx`: case-insensitive search across text columns; sort toggles and shows the arrow; empty and no-results lines.
- `Contacts.test.tsx`: the status filter works with search (T8).
- `DealForm.test.tsx`: only the chosen organization's contacts are offered; changing the organization clears the main contact; messages for required fields, negative value and probability over 100.
- `useMoveDeal.test.tsx`: the board updates before the save; a failed save puts the card back and shows a toast (P5).
- `Timeline.test.tsx`: newest first; an icon for each of the four types; the date and time; the follow-up date and done state; stage changes have no edit or delete; follow-up done toggle; an entry with no contact still shows.
- `ContactForm.test.tsx`: required names and organization; an invalid email is rejected; status choices.
- `ActivityForm.test.tsx`: type choices; "when it happened" defaults to now; the follow-up date is optional; a description is required.
- `FormErrors.test.tsx`: a `422` from the server shows its message next to the field it names, and any other error shows as a toast (G6).
- `PipelineCard.test.tsx`: name, organization, value and probability, close date, the main contact's initials on a dot in the stage's color, and the Late tag only when late (P1).
- `DealPage.test.tsx`: expected revenue is value times probability, updated as either changes (R3, S6).

### End-to-end tests (Playwright Test with installed Chrome, `e2e/`)

One worker. Each test starts from freshly reloaded sample data and fails on any console error or failed request (G6).

- `start.spec.ts`: the app opens on the Dashboard with data in every panel; every section loads with data; a record page reloads at its own URL; the back button returns to the table; an unknown URL shows the not-found page (criterion 1, G1, G7).
- `organizations.spec.ts`: the table shows the spec's columns; add, search, sort, edit; clicking a row opens the page with its contacts and deals; add a contact and a deal from the page with the organization filled in; refresh (criteria 2, 3, T3, T4, R1).
- `contacts.spec.ts`: add a lead, filter by each status, edit to customer, open the page with its organization link and timeline, refresh (criteria 2, 3).
- `deals.spec.ts`: add a deal and see the default probability; change it by hand; change the stage on the deal page and see probability, close date and timeline entry; reopen a won deal and see the toast and new close date; late tags; the S7 contact list and notice (criteria 2, 4).
- `pipeline-drag.spec.ts`: drag to another column and see stage, probability and totals change at once; drop on Won and see today's date at the top of the list; drag within a column to the top, middle and bottom; drop into an empty column; refresh and see every card where it was dropped; the Deals table shows the new stage and probability (criterion 4, P2–P5).
- `pipeline-failure.spec.ts`: make the server fail one move (route interception), drag twice quickly, and see the board match the server afterwards with a toast (P5).
- `pipeline-keyboard.spec.ts`: move a card with the keyboard only (P7).
- `pipeline-add.spec.ts`: "+" adds a deal at that stage, at the top (P6); "+ N earlier" opens Deals filtered to Won; clicking a card and a Won row each open the deal (P1); the board's search narrows the cards.
- `activities.spec.ts`: log a call with a follow-up on a deal, see it on the deal's and main contact's timelines, newest first; edit and delete it; a stage change has no edit or delete (criterion 5).
- `follow-ups.spec.ts`: log a follow-up due tomorrow, see it on the dashboard, mark it done there; overdue ones come first in Raspberry (criterion 5, DB7).
- `dashboard.spec.ts`: mark a deal won and see revenue won this month, deals won and the charts change; the figures match totals worked out from the API; hovering a chart shows a tooltip with the exact amount; recent activity entries link to their deal or contact (criterion 6, DB1–DB8).
- `deletes.spec.ts`: delete an organization and check the dialog's counts and that everything's gone; try to delete a main contact and follow the deal links; change those deals, delete the contact, and see the deals' timelines keep their stage changes; delete a deal and its timeline goes (criterion 2, D1–D3).
- `persistence.spec.ts`: on its own server, make a change, stop and restart the server, see it still there; reseed with `--yes`, see the sample data back and the backup file present (criteria 2, G2, G3, X3).
- `npm-start.spec.ts`: on its own port, run `npm start` with the browser opening turned off; it serves the app; a second run reports "already running"; a foreign server on the port gives the "in use" message (X1).
- `offline.spec.ts`: block every request not to localhost and check every screen renders with the brand fonts.
- `accessibility.spec.ts`: axe on every screen and on the open form and delete dialog, with no serious or critical issues; table row actions reachable by Tab.

### By hand

Criterion 8, in phase 7: a first pass by me in Chrome with the console open, then the product owner's own run through every section and action, judging each screen by eye against mockup D and the brand. The result goes in `docs/STATUS.md`. Passing tests is necessary but not enough.

## Traceability

Every requirement in the spec, the phase that builds it, and what proves it. Test names carry the same IDs, and `npm run trace` checks that each one has at least one test. Rows marked *by hand* are checked in phase 7 and ticked in `docs/STATUS.md`.

### Requirements

| ID | Phase | Proof |
|---|---|---|
| G1 | 1 | `start.spec` |
| G2 | 2 | `persistence.spec`, every e2e "refresh" step |
| G3 | 2 | `test_seed`, `persistence.spec` |
| G4 | 2 | `format.test` |
| G5 | 2, 4 | `format.test`, `Timeline.test` |
| G6 | 2 | `FormErrors.test`, `api.test`, `test_errors`, the console check in every e2e test |
| G7 | 1 | `start.spec` |
| T1, T2, T7 | 2 | `DataTable.test`, `organizations.spec`, `contacts.spec` |
| T3, T4 | 2 | `organizations.spec`, `contacts.spec`, `deals.spec` |
| T5 | 2, 4 | `deletes.spec`, `test_deletes` |
| T6 | 2, 3 | `DealForm.test`, `ContactForm.test`, `test_deals`, `test_contacts` |
| Table columns | 2, 3 | `organizations.spec`, `test_organizations`; *by hand* for contacts and deals |
| T8 | 3 | `Contacts.test`, `contacts.spec` |
| T9 | 3 | `dates.test`, `deals.spec` |
| R1 | 2, 3 | `organizations.spec` |
| R2 | 3, 4 | `contacts.spec`, `activities.spec` |
| R3 | 3, 4 | `DealPage.test`, `deals.spec` |
| R4, R5 | 4 | `Timeline.test`, `test_activities`, `activities.spec` |
| A1 | 4 | `ActivityForm.test`, `activities.spec` |
| A2 | 4 | `test_activities`, `activities.spec` |
| A3 | 4 | `dates.test`, `follow-ups.spec` |
| S1 | 1, 3 | `test_stages`, `stages.test` |
| S2, S3, S4 | 3 | `test_deals`, `deals.spec`, `pipeline-drag.spec` |
| S5 | 3 | `dates.test`, `deals.spec` |
| S6 | 3 | `DealPage.test`, `pipeline.test`, `test_dashboard` |
| S7 | 3 | `test_deals`, `DealForm.test`, `deals.spec` |
| S8 | 3 | `test_deals` |
| P1 | 5 | `PipelineCard.test`, `pipeline.test`, `pipeline-add.spec` |
| P2 | 5 | `test_positions`, `positions.test`, `pipeline-drag.spec` |
| P3, P4 | 5 | `pipeline.test`, `pipeline-drag.spec` |
| P5 | 5 | `moveQueue.test`, `useMoveDeal.test`, `pipeline-failure.spec` |
| P6 | 5 | `pipeline-add.spec`, `test_positions` |
| P7 | 5 | `pipeline-keyboard.spec` |
| DB1–DB6 | 6 | `test_dashboard`, `dashboard.spec` |
| DB7 | 6 | `follow-ups.spec` |
| DB8 | 6 | `dashboard.spec` |
| D1, D2, D3 | 2, 4 | `test_deletes`, `deletes.spec` |
| X1 | 1 | `prereqs`, `install`, `build`, `port`, `open-browser` script tests, `npm-start.spec`, the clean install |
| X2 | 1 | *by hand*: `npm run dev` with an edit on each side reloading |
| X3 | 2 | `seed.test`, `persistence.spec` |
| X4 | 1 | `npm test` itself, with one deliberately failing test tried once in phase 1 |
| X5 | 1 | `test_schema` |
| API conventions, errors, OpenAPI | 1–6 | `test_errors`, `test_pagination`, `test_openapi`, `test_test_resets` |
| Fonts | 1 | `offline.spec`; *by hand* that Instrument Serif appears once only |
| Colors, layout, tone | 2–6 | *by hand* against mockup D and the brand skill; contrast check in phase 7 |
| Sample data | 2–4 | `test_seed` |
| Concerns 1–14 | — | Each is covered through the requirement it names |

### Intent success criteria

| Criterion | Proved by |
|---|---|
| 1. Install, `npm start`, land on the dashboard with data | X1, G1, G3; the clean install on the Mac in phase 7 |
| 2. Add, search, sort, edit, delete; persistence; reset | T1–T7, D1–D3, G2, X3 |
| 3. Contact status filter; linked records on each page | T8, R1–R3 |
| 4. Drag changes stage and probability; Won and Lost close dates; order kept; totals; add in a column; late deals | P1–P7, S2–S5, T9 |
| 5. Activities and follow-ups on timelines; stage-change entries; follow-ups on the dashboard | R4, R5, A1–A3, S3, DB7 |
| 6. Dashboard figures match the data and update | DB1–DB8 |
| 7. Sharp, modern, on brand; line chart, bar chart, pipeline visual | DB2–DB5 tests for the charts' presence; *by hand* for the look |
| 8. Used end to end in a real browser, checked by eye, no console errors | The product owner's run in phase 7 |

## Decided by the product owner

1. Spec concerns 2–5 and 7–10 are agreed as written.
2. No undo on deletes.
3. Reopened deals get a close date 30 days ahead.
4. The clean install is tried on a Mac only.
5. The product owner does the criterion 8 run by hand at the end of phase 7.

*Possible follow-up:* if the repo is on GitHub, a GitHub Actions workflow could run `npm test` on hosted Linux and Windows machines. That would prove the intent's three-platform constraint without needing those computers. It isn't in this plan.
