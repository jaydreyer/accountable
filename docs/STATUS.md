The MVP is built and its automated tests pass. What's left is the by-hand list below, ending with the product owner's own run (criterion 8).

## Install

You need three things. Chrome is only for the tests.

| | Mac | Linux | Windows |
|---|---|---|---|
| Node.js 24 or later | [nodejs.org/en/download](https://nodejs.org/en/download) (or `brew install node`) | [nodejs.org/en/download](https://nodejs.org/en/download) | [nodejs.org/en/download](https://nodejs.org/en/download) |
| uv | `curl -LsSf https://astral.sh/uv/install.sh \| sh` | `curl -LsSf https://astral.sh/uv/install.sh \| sh` | `powershell -ExecutionPolicy ByPass -c "irm https://astral.sh/uv/install.ps1 \| iex"` |
| Google Chrome (tests only) | [google.com/chrome](https://www.google.com/chrome/) | [google.com/chrome](https://www.google.com/chrome/) | [google.com/chrome](https://www.google.com/chrome/) |

uv fetches Python 3.12 by itself. Only the Mac has been tried; Linux and Windows are untested.

## Run

```bash
npm start
```

The first run installs the packages, builds the app and fills a new database with the sample data, then opens http://localhost:8000. Later runs skip whatever is already done. Press Ctrl+C to stop. If Accountable is already running, `npm start` just opens it again; if another program has port 8000, it says so. To use another port: `ACCOUNTABLE_PORT=8001 npm start` (Windows: `set ACCOUNTABLE_PORT=8001 && npm start`).

The data lives in `data/accountable.db`.

## Reset to the sample data

```bash
npm run seed
```

It asks first (`npm run seed -- --yes` skips the question), copies the current database to `data/accountable.db.bak`, replacing the last copy, then reloads the sample data. If the app is open, reload the page. To get the old data back, stop the app and copy `data/accountable.db.bak` over `data/accountable.db`.

## Develop

```bash
npm run dev
```

Runs the backend on port 8000 and the Vite dev server on http://localhost:5173, each reloading when its code changes.

## Test

```bash
npm test
```

Runs, in turn: the script tests (`node --test`), the frontend's type check and Vitest tests, the backend's pytest tests, and the Playwright tests in Chrome (which build the app and start it on port 8123 with a database in the system temp folder, so your data is never touched). It fails if any test fails.

```bash
npm run trace -- --strict
```

Lists each requirement ID in `docs/spec.md` with the tests that carry it, and fails if any requirement other than the by-hand ones has no test or a test carries an unknown ID.

## Build

All seven phases of `docs/plan.md` are built:

1. **Skeleton and harness:** FastAPI app under `/api/v1` with request IDs, the error model, `app_meta` and the schema check (X5), `/stages`, and the test-only reset route; the Vite React app with the brand tokens and bundled fonts; `npm start`, `npm run seed`, `npm run build` and `npm run trace`.
2. **Organizations:** service, routes, OpenAPI examples, sample data and first-start seeding; the API client, toasts, formatting, `DataTable`, `SidePanel` and `ConfirmDelete`; the organizations table, form, page and delete.
3. **Contacts and deals:** the stage rules S1–S8, positions and renumbering; tables with the status filter, the Late tag and the `?stage=` filter; forms, record pages, the main-contact notice and the reopen toast.
4. **Activities and deletes:** activities and follow-ups, timelines with edit, delete and done; deletion previews, the D2 refusal and kept deal activities, the full D1 cascade.
5. **Pipeline:** the mockup D board with drag and keyboard moves, the drop gap and lifted card, whole-column drops on Won and Lost, moves saved one at a time with rollback, live totals, "+" per column, search and "+ N earlier".
6. **Dashboard:** the metrics route; the top panel, revenue line, funnel, won and lost bars, pipeline by stage, follow-ups and recent activity.
7. **Finish:** the full suite passes, including the axe scans; `npm run trace -- --strict` passes.

Test counts at the last `npm test` (all passing, 2026-12-06): 30 script tests, 72 frontend tests in 17 files, 73 backend tests, 43 end-to-end tests.

### Bugs the tests found, now fixed

- Dragging a card into an empty pipeline column crashed the board ("maximum update depth"): after a card jumped columns, the drop target flipped on every re-measure. The board now holds the last target for one frame after a column change, the dnd-kit multi-container pattern.
- Keyboard moves (P7) only lifted the card: the lifted card's tilt widened its box, so its own column counted as "to the right". The arrow keys now look a few pixels past the card.
- Two stage changes in the same second could show in the wrong order on the timeline. The backend now keeps milliseconds, and the frontend sorts timestamps by time rather than as text.
- A blank optional email gave a 500; blank optional text now saves as empty.

### Fixed after review against `docs/REVIEW.md`

- Deleting an organization deleted its contacts' activities on other organizations' deals, including stage changes. Those now stay on their deals with the contact cleared, as D2 does, and the confirmation counts them.
- The server answered requests for any `Host`, so a web page could use DNS rebinding to read or change the data. It now answers only `localhost` and `127.0.0.1`.
- The spec now describes the organization delete's refusal when one of its contacts leads a deal elsewhere (D1 and the error table).

### Choices that differ from the spec or brand

- Text contrast: plain Cerulean on white is 3.96:1, so link text and the Negotiation chips and strip segment use a darker Cerulean ink, `#0E7598`. Late and Overdue tags and delete buttons use a stronger Raspberry, `#D63A60` (4.53:1). Secondary text is Midnight at 74% opacity.
- Drop-downs are native `<select>` elements rather than Radix Select: they are keyboard- and screen-reader-friendly as they are, and simpler to test.
- The pipeline's screen-reader announcements name the deal and the column ("Dropped Fleet telematics pilot in the Qualified column.").

## By-hand checks

Not yet done:

- [ ] X2: `npm run dev`, then an edit in `frontend/src` and one in `backend/` each reload.
- [ ] Table columns on Contacts and Deals match the spec (Organizations is covered by a test).
- [ ] Colors, layout and tone against the brand skill on every screen, including the contrast of the darker text colors. The dashboard and pipeline have been compared with mockup D in Playwright screenshots at 1440px (see below).
- [ ] Instrument Serif appears once only (the dashboard greeting).
- [ ] Clean install on the Mac from a fresh clone (no `node_modules`, `.venv`, `data` or `frontend/dist`), following only this file.
- [ ] Criterion 8, first pass: every section and action in Chrome with the console open.
- [ ] Criterion 8, second pass: the product owner uses it as a salesperson would and judges each screen by eye.

### Compared with mockup D

The built dashboard and pipeline were screenshotted with Playwright at 1440px and compared with `docs/mockups/d-mix-*.png`. Fixed:

- Funnel: bands now taper from full width to no less than 45%, as in the mockup, so the labels on the bottom bands fit. The labels and tooltips still give the real values.
- Won and lost bars: the y-axis stops at the first round number at or above the busiest month, instead of always showing five ticks.
- Revenue line: the y-axis uses round steps ($50K, not $55K).
- Pipeline: Won and Lost columns are 172px, as in the mockup, which gives the open columns room; card and row titles no longer keep space for the drag handle, which now has a white background when it shows; the Late tag sits beside the probability, as in the mockup.

Left as is: the sidebar stops at the first screen in a full-page screenshot, but it is sticky, so it fills the window when the page is scrolled. The sample data has fewer won deals than the mockup's, so the bars and funnel look sparser.

Also fixed while running the suite: a timing race in the X1 install test (the file system's clock can run ahead of `Date.now()`, so a fresh install could look older than its lock file), and a race in the P2/P6 empty-column drag test, which read the board before it reloaded. Note: `npm test` needs Node 24 or later on the PATH; with Node 22 first, the two `npm start` tests fail at the version check.

## Setup

- Brand guidelines moved from `docs/BRAND.md` into the `brand` skill at `.claude/skills/brand/SKILL.md`.
- Installed the `frontend-design` plugin at project scope (enabled in `.claude/settings.json`).

## Planning

- Created the `mvp` branch.
- Interviewed the product owner and recorded the answers in `docs/intent.md`: default stage probabilities, close date on Won/Lost, delete rules, activities on deals showing on the main contact, read-only stage-change entries, required links, funnel and follow-up definitions, stage colors, sample data size, and `npm start` as the single start command.
- Wrote `docs/spec.md`: concerns (with proposed answers), numbered requirements, and the design — architecture, data model, the `crm_records_v1` API, screens and brand use, sample data and testing.
- Decided: a deal's main contact must belong to the deal's organization (intent and spec S7).
- Wrote `docs/plan.md`: the files that change, eight build phases (skeleton, API and rules, sample data, shared frontend, tables and record pages, pipeline, dashboard, finish and check), risks, and the unit and end-to-end tests that prove each requirement. It takes the spec's proposed answers to its concerns as decided.
- Reviewed the plan and resolved four contradictions (spec concerns 11–14, with matching wording in `docs/intent.md`): a contact delete keeps that contact's activities that are also on deals (D2); Won and Lost are always ordered by close date (P2); past activities stay with their contact when a deal's main contact changes (S8); a reopened deal gets a close date 30 days ahead (S4).
- Checked the API against the team's REST standards; added `/stages`, a test-only reset route, default orders, documented side effects, and `today` without a time zone for dashboard metrics.
- Added to the spec: `npm start` handling of a running app and a busy port (X1), a backup before reseeding (X3), a schema-version check (X5), and saving pipeline moves one at a time (P5).
- Product owner decisions: all spec concerns agreed as written, no undo on deletes, reopened deals 30 days ahead, clean install tried on a Mac only, and they do the criterion 8 run themselves.
- Added traceability: a table in `docs/plan.md` mapping every spec requirement and intent success criterion to its phase and proof, requirement IDs on every test, and an `npm run trace` check. Closing the gaps it found added tests for timeline times and icons, server errors next to fields, the back button, row clicks, contact and activity forms, pipeline card contents, deal page expected revenue, chart tooltips, the funnel legend and the sample data's spread.
- Reworked `docs/plan.md` into seven vertical-slice phases, with the test harness, script tests, accessibility scans and the new rules covered in Proof, and a list of open items for the product owner.

## Mockups

- `docs/mockups/` has three design directions for the dashboard and pipeline, each as HTML with a full-page Playwright screenshot (PNG) beside it, at 1440px wide:
  - **A · Ledger** (`a-ledger-*`): the spec's baseline. Midnight sidebar, four figure tiles, bar-style funnel, stage table.
  - **B · Command** (`b-command-*`): icon rail, a Midnight hero panel with the figures and revenue line, a tapered funnel, colored column headers and probability meters on cards.
  - **C · Studio** (`c-studio-*`): floating white sidebar, one headline figure, a step funnel, diverging won/lost bars, chevron stage totals, Won and Lost stacked in one "Closed" column.
- Shared sample data, formatters and charts are in `docs/mockups/shared/`. To view, serve the folder (for example `python3 -m http.server` inside it) and open a page.
- **D · Mix** (`d-mix-*`), the chosen direction: A's sidebar; B's dark top panel (greeting, four figures, revenue line) and tapered funnel, with won/lost bars and open pipeline by stage beside the funnel, then A's follow-ups and recent activity; C's pipeline (chevron stage totals, compact cards) with Won and Lost each in their own column as compact lists. `docs/spec.md` (screens, P1, P3, P4, DB1, DB4, DB5, concern 6) and the brand skill (one Midnight panel allowed on the dashboard) now match D.
