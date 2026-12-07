# Spec: the Accountable MVP

This spec turns [`intent.md`](intent.md) into requirements and a design. Read it with [`TECH_STACK.md`](TECH_STACK.md) and the `brand` skill. Where this spec and the intent disagree, the intent wins. Fix this spec to match.

## Concerns

These were settled before the build. Each answer below is decided, and the rest of the spec follows it.

1. **A deal's main contact must belong to the deal's organization.** *Decided:* yes (see S7). The deal form only offers contacts from the chosen organization, and the API rejects a mismatch with `422`. If a contact moves to another organization, any deal that names them as main contact is flagged on the deal's page until it's fixed. The move itself isn't blocked.
2. **`npm start` and the tech stack doc don't match.** `TECH_STACK.md` lists `npm run dev`, but the intent now makes `npm start` the one command. *Decided:* keep both. `npm start` checks for Node.js and uv, installs dependencies if needed, starts the app and opens the browser. `npm run dev` is for developers. Add `npm start` to `TECH_STACK.md`.
3. **Working offline vs Google Fonts.** The brand fonts come from Google Fonts, but the app must work with no internet connection. *Decided:* bundle the fonts with `@fontsource` packages, which are installed with npm and served locally.
4. **End-to-end tests need Google Chrome installed.** Playwright Test is set up to use the installed Chrome, so `npm test` fails on a computer without it. *Decided:* document Chrome as a prerequisite for running the tests only, not for using the app.
5. **The team's REST standards vs tables that sort and search in the browser.** The standards call for cursor pagination on every collection, with a maximum of 100 per page. Tables sort and search in the browser, so they need every record. *Decided:* the API follows the standards. The frontend fetches all pages before it shows a table. With about 40 contacts and 35 deals this is one request each. It's worth revisiting when the data grows.
6. **Won and Lost columns keep growing.** Over time, the Won and Lost columns would hold far more deals than the open columns. *Decided (mockup D):* Won and Lost each keep their own column, shown as a compact list of the 10 most recently closed deals, newest first. A "+ N earlier" link at the bottom opens the Deals table filtered to that stage.
7. **Requiring every link makes deletes heavy.** Deleting one organization can delete many contacts, deals and activities, with no undo. *Decided:* the confirmation dialog states the counts and the delete button names the action, for example "Delete organization, 4 contacts and 3 deals". No undo in the MVP.
8. **Sea Green and Marigold text on white is hard to read.** Both are too bright for small text. *Decided:* define darker text versions (see [Colors](#colors)). The colored chips and bars keep the brand colors, with Midnight text on them.
9. **What counts as "today".** Lateness, overdue follow-ups and the month-by-month charts all depend on the date. *Decided:* "today" and months are taken from the computer's local time zone. Timestamps are stored in UTC. The frontend works out what's late or overdue, so it always matches the computer's own date.
10. **The funnel needs past stages for every deal.** A lost deal's furthest stage before Lost can only come from its stage-change entries. *Decided:* the sample data creates a full stage history for every deal, so the funnel works on the first run. A deal with no history counts only at its current stage.
11. **Deleting a contact could delete a deal's history.** The intent says stage-change entries go only when their deal is deleted, but deleting a contact deleted every activity linked to them, including entries on deals they used to be the main contact of. *Decided:* deleting a contact deletes the activities linked only to that contact. Activities also linked to a deal stay on the deal, with the contact link cleared (D2).
12. **Won and Lost are sorted by date, but cards could be reordered by dragging.** *Decided:* dropping a card on Won or Lost changes its stage only. Those lists are always ordered by close date, newest first. Reordering within a column applies to the open columns only (P2).
13. **A deal's history when its main contact changes.** *Decided:* past activities stay linked to the contact they were logged against. New activities, including stage changes, link to the new main contact (S8).
14. **Reopening a won or lost deal.** Its close date is the day it closed, so it would show as late at once. *Decided:* a deal moved from Won or Lost back to an open stage gets a close date 30 days from today, which can be edited. A toast says so (S4).

## Requirements

Each requirement has an ID so tests and status notes can refer to it.

### General

- **G1** The app opens on the Dashboard. A sidebar gives the five sections: Dashboard, Organizations, Contacts, Deals and Pipeline.
- **G2** Every change is saved straight away to a local SQLite database. It's still there after a refresh or a restart.
- **G3** `npm run seed` deletes all data and loads the sample data. A brand-new database is filled with the sample data on first start.
- **G4** Money is shown in whole US dollars with the currency, for example `$48,200 USD`. On the dashboard figures and pipeline totals it's shortened, for example `$1.2M USD`.
- **G5** Dates are shown as `Mar 14, 2026`. Timeline entries also show the time.
- **G6** Errors from the API show as a short, plain message near what caused them: next to the form field, or as a toast for anything else. The browser console stays free of errors.
- **G7** Every page has its own URL, for example `/deals/deal_8f2k`, so refresh and the back button work.

### Tables (Organizations, Contacts, Deals)

- **T1** A search box filters rows as you type. It matches any text column without regard to case.
- **T2** Clicking a column heading sorts by that column. Clicking again reverses the order. An arrow shows which column is sorted and in which direction.
- **T3** An "Add" button opens a form in a side panel. Saving adds the record and shows it in the table.
- **T4** Each row has Edit, which opens the same form filled in, and Delete. Clicking anywhere else on the row opens the record's page.
- **T5** Delete opens a confirmation that says what else will happen (see D1–D3). Nothing is deleted until it's confirmed.
- **T6** Forms check fields before saving: required fields are filled in, emails look valid, values are 0 or more, and probabilities are 0–100.
- **T7** An empty table, or a search with no results, says so in one line.

| Table | Columns |
|---|---|
| Organizations | Name, Industry, Website, Contacts (count), Open deals (count), Open value |
| Contacts | Name, Organization, Job title, Email, Phone, Status |
| Deals | Name, Organization, Main contact, Stage, Value, Probability, Close date |

- **T8** The Contacts table has a status filter with All, Lead, Qualified and Customer. It works together with the search box.
- **T9** On the Deals table, a deal that's still open after its close date has a Raspberry "Late" tag beside the close date.

### Record pages

- **R1** **Organization page:** its details (editable), a list of its contacts, and a list of its deals with their stages. A contact or deal can be added from here, with the organization already filled in.
- **R2** **Contact page:** its details (editable), its organization as a link, its deals, and its timeline. It has a "Log activity" button.
- **R3** **Deal page:**
  - Its details (editable): stage, value, probability, expected revenue, close date, organization and main contact.
  - Its timeline, and a "Log activity" button.
  - The stage can be changed here as well as on the board, with the same rules.
- **R4** **Timelines** show activities newest first. Each entry has an icon for its type (note, call, email or stage change), its description, when it happened, and its follow-up date and whether it's done.
- **R5** Note, call and email entries can be edited and deleted. A follow-up can be marked done or not done from the entry. Stage-change entries have no edit or delete.

### Activities

- **A1** The activity form has: type (note, call or email), description, when it happened (defaults to now), and an optional follow-up date.
- **A2** An activity logged on a contact links to that contact. One logged on a deal links to the deal and to its main contact, so it shows on both timelines.
- **A3** A follow-up stays open until it's marked done. A follow-up is overdue if its date is before today and it isn't done.

### Deals and stages

- **S1** The stages, in order, with their usual probability of close:

  | Stage | Probability |
  |---|---|
  | New | 10% |
  | Qualified | 25% |
  | Proposal | 50% |
  | Negotiation | 75% |
  | Won | 100% |
  | Lost | 0% |

  New, Qualified, Proposal and Negotiation are the open stages.
- **S2** A new deal takes its stage's probability. The probability can be changed by hand, and it's kept until the stage changes. When the stage changes, the deal takes the new stage's probability.
- **S3** When the stage changes, a stage-change activity "Moved from {old} to {new}" is added to the deal's timeline, linked to the deal and its main contact.
- **S4** When a deal moves to Won or Lost, its close date becomes today. When a deal moves from Won or Lost back to an open stage, its close date becomes 30 days from today, and a toast says so. Moving between Won and Lost sets the close date to today again.
- **S5** A deal is late if it's in an open stage and its close date is before today.
- **S6** A deal's expected revenue is its value times its probability.
- **S7** A deal's main contact must belong to the deal's organization. The deal form only offers that organization's contacts and clears the main contact when the organization changes. If a contact later moves to another organization, their deals show a Raspberry "Main contact is no longer at this organization" notice on the deal page until it's fixed.
- **S8** When a deal's main contact changes, its past activities stay linked to the contact they were logged against, so they stay on that contact's timeline. Activities logged after the change, including stage changes, link to the new main contact. The deal's own timeline shows all of them.

### Pipeline

- **P1** One column per stage, in stage order. Cards in the open columns show:
  - the deal name
  - the organization
  - the value and the probability of close
  - the close date
  - the main contact's initials, on a dot in the stage's color
  - a "Late" tag beside the value if the deal is late.

  Won and Lost are narrower columns. Each shows its deals as a compact list in one white panel: name, organization, value and close date, newest first. Only the 10 most recent show, with a "+ N earlier" link to the Deals table filtered to that stage. Clicking a card or a row opens the deal.
- **P2** Dragging a card to another column changes the deal's stage, following S2–S4. Dragging within an open column changes its place. A card can be dropped anywhere in an open column, including the top, the bottom and an empty column. The new order is saved and is the same after a refresh. Dropping on Won or Lost changes the stage only: those lists are always ordered by close date, newest first, so there is no drop position to show there, and the whole column highlights instead. A card dragged out of Won or Lost into an open column lands where it's dropped.
- **P3** Above the board is a strip of arrow-shaped segments, one per open stage in the same order as the columns, each in its stage color. Each segment shows the stage name, its number of deals, their total value and their expected revenue. Column headers show the stage name, a color dot (a stage chip for Won and Lost), the number of deals and the "+" button.
- **P4** The strip's last segment, in Midnight, shows the number, total value and expected revenue of all open deals.
- **P5** The figures and the card update the moment a card is dropped, before the save finishes. If the save fails, the card goes back to where it was and a toast says why. Saves for moves are sent one at a time, in the order they were made. If one fails, the board reloads from the server, so a later move never rolls back to a stale board.
- **P6** Each column has a "+" button that opens the deal form with the stage already set. The new deal goes at the top of that column.
- **P7** Cards can also be moved with the keyboard, as the drag-and-drop library supports.

### Dashboard

- **DB1** **Figures:** four figures in the dark top panel (see Layout).
  - **Open pipeline:** the value and count of open deals.
  - **Expected revenue:** the sum of the open deals' expected revenue.
  - **Revenue won this month:** with the change from last month.
  - **Deals won this month:** with the win rate over the last 90 days, which is won ÷ (won + lost) by close date.
- **DB2** **Line chart, "Revenue won":** revenue won per month for the last 12 months, by close date.
- **DB3** **Bar chart, "Deals won and lost":** the count of deals won and lost per month for the last 12 months, as two bars side by side.
- **DB4** **Funnel, "Sales funnel":** a tapered funnel, one band per stage from New to Won in the stage colors, each showing the total value of every deal that ever reached that stage. That means deals now at that stage or a later one, plus lost deals that got that far before being lost (from their stage history). A legend beside the funnel gives each stage's deal count and the percentage of value carried on from the stage before.
- **DB5** **Pipeline by stage:** one horizontal bar of open value split by stage, and a table of each open stage's deals, value and expected revenue, with a total row.
- **DB6** **Recent activity:** the 10 latest activities of any kind, stage changes included, each linked to its contact or deal.
- **DB7** **Follow-ups:** open follow-ups that are overdue (in Raspberry, oldest first), then those due in the next 7 days (soonest first). Each one has a checkbox to mark it done, which removes it from the list.
- **DB8** Every figure is worked out from the data each time the dashboard loads. It reflects any change made elsewhere without a restart.

### Deleting

- **D1** **Deleting an organization** deletes its contacts, its deals, its deals' activities and its contacts' activities that aren't on a deal. The confirmation shows the count of each. As in D2, a contact's activities on another organization's deal stay on that deal with the contact link cleared, and the confirmation says how many stay. It's refused while one of its contacts is the main contact of a deal at another organization (a contact who moved here), and the message lists those deals with links.
- **D2** **Deleting a contact** deletes the activities linked only to that contact. It's refused while the contact is the main contact of any deal, and the message lists those deals with links. An activity linked to the contact and to a deal stays on the deal, with its contact link cleared, so stage-change entries go only when their deal is deleted. The confirmation shows how many activities are deleted and how many stay on deals.
- **D3** **Deleting a deal** deletes its activities, including its stage-change entries.

### Running

- **X1** `npm start` checks that Node.js 24+ and uv are installed. If either is missing, it says which one, with the install link, and stops. Otherwise it installs dependencies if needed, builds and starts the app, and opens `http://localhost:8000` in the browser.
  - If Accountable is already running on `:8000`, it opens the browser there and exits instead of starting a second copy.
  - If something else is using port 8000, it says so in plain words and stops. `ACCOUNTABLE_PORT` sets another port.
  - It rebuilds the frontend only when the source has changed since the last build.
  - Ctrl+C stops the app cleanly.
- **X2** `npm run dev` starts the backend and the frontend with live reload.
- **X3** `npm run seed` resets the data to the sample data. It asks for confirmation unless it's given `--yes`. Before it deletes anything it copies the database to `data/accountable.db.bak`, replacing the previous copy, and says where the copy is. If the app is running, the reset takes effect on the next page load.
- **X5** The database records its schema version. If the app finds a database from an older or newer version it can't use, it stops with a plain message that says to run `npm run seed` (after making the backup above). There are no migrations in the MVP.
- **X4** `npm test` runs the frontend unit tests, the backend unit tests and the end-to-end tests, using a database of their own. It fails if any test fails.

## Design

### Architecture

```
Browser ── React (Vite, :5173) ──/api──▶ FastAPI (:8000) ──SQLAlchemy Core──▶ SQLite (data/accountable.db)
```

- **Frontend:** in `frontend/`.
  - React and TypeScript, built with Vite.
  - The Vite dev server forwards `/api` to the backend.
  - For `npm start`, the backend serves the built frontend itself, so there is one process and one port, `:8000`. The browser opens there.
- **Backend:** in `backend/`. FastAPI, Pydantic models and SQLAlchemy Core, with no raw SQL. The database file is `data/accountable.db`, which git ignores. The `ACCOUNTABLE_DB_PATH` environment variable sets another location, and the tests use it.
- **Libraries.** These are popular, well-supported libraries. Check the current docs for each when building.

  | Need | Library |
  |---|---|
  | Routing | React Router |
  | Server data and caching | TanStack Query |
  | Tables | TanStack Table |
  | Charts | Recharts |
  | Drag and drop | dnd-kit (core and sortable) |
  | Forms | React Hook Form with Zod |
  | Dialogs, menus, selects, toasts | Radix UI primitives |
  | Dates | date-fns |
  | Fonts | @fontsource |
  | Running two processes | concurrently |

- **Root scripts:** in `package.json`, with `frontend/` as an npm workspace. `npm start` is a small Node script in `scripts/start.mjs`, so it works the same on Mac, Linux and Windows.

### Data model

Each kind of record has its own SQLite table. IDs are strings with a prefix, such as `org_`, `con_`, `deal_` and `act_`, followed by a random part. `created_at` and `updated_at` are UTC timestamps on every table. Foreign keys are turned on, and the delete rules above are applied in the service layer, inside one transaction.

**organizations**

| Column | Type | Notes |
|---|---|---|
| id | text, primary key | `org_…` |
| name | text, required | |
| website | text | |
| industry | text | |
| notes | text | |

**contacts**

| Column | Type | Notes |
|---|---|---|
| id | text, primary key | `con_…` |
| first_name, last_name | text, required | |
| email | text | |
| phone | text | |
| job_title | text | |
| organization_id | text, required, foreign key | |
| status | text, required | `lead`, `qualified` or `customer` |

**deals**

| Column | Type | Notes |
|---|---|---|
| id | text, primary key | `deal_…` |
| name | text, required | |
| organization_id | text, required, foreign key | |
| main_contact_id | text, required, foreign key | |
| stage | text, required | `new`, `qualified`, `proposal`, `negotiation`, `won` or `lost` |
| value_cents | integer, required | 0 or more |
| probability | integer, required | 0–100 |
| close_date | date, required | expected while open, actual once won or lost |
| position | real, required | order within the stage column (see below) |
| stage_changed_at | timestamp | |

**activities**

| Column | Type | Notes |
|---|---|---|
| id | text, primary key | `act_…` |
| type | text, required | `note`, `call`, `email` or `stage_change` |
| contact_id | text, foreign key | at least one of `contact_id` and `deal_id` is set |
| deal_id | text, foreign key | |
| description | text, required | |
| occurred_at | timestamp, required | |
| follow_up_date | date | |
| is_follow_up_done | boolean, default false | |
| from_stage, to_stage | text | only for `stage_change` |

**Card order.** `position` is a fractional rank. A card dropped between two others gets the midpoint of their positions. One dropped at the top gets the first card's position minus 1, and one dropped at the bottom gets the last card's position plus 1. If two positions get closer than 1e-6, the server renumbers that column 1, 2, 3… in the same transaction. `position` orders the open columns only. Won and Lost are ordered by `close_date`, newest first, then by `stage_changed_at`, newest first. A deal moved into Won or Lost keeps whatever position it had, and the API ignores a `position` sent with it.

**app_meta**

| Column | Type | Notes |
|---|---|---|
| key | text, primary key | `schema_version` |
| value | text, required | an integer, starting at `1` (X5) |

### API

- **Name:** `crm_records_v1`.
- **Base URL:** `http://localhost:8000/api/v1`. This is the only entry in the OpenAPI `servers` list for now.
- **Status:** pre-production. Breaking changes are allowed within v1 until the MVP ships.
- **Conventions:** snake_case everywhere and no verbs in paths. Responses carry an `X-Request-Id` header.
- **Collections:** returned as `{ "data": [...], "pagination": { "next_cursor", "has_more" } }`, with `cursor` and `limit` query parameters (default 20, maximum 100).
- **Money:** `{ "amount": 4820000, "currency": "USD" }`, where the amount is in cents. Only `USD` is accepted.
- **Hosts:** the server answers only requests addressed to `localhost` or `127.0.0.1`, and refuses any other `Host` with `400`, so a web page can't reach the data through DNS rebinding.
- **Rate-limit headers:** left out, because the app runs locally with one user. This is a known departure from the team's REST standards, to revisit when the app is hosted.
- **Dates and times:** timestamps are ISO 8601 UTC (`2026-03-14T15:30:00Z`). `close_date` and `follow_up_date` are calendar dates (`2026-03-14`) with no time zone.
- **Default order:** organizations by name, contacts by last name then first name, deals by stage order then position (Won and Lost by close date, newest first), activities by `occurred_at`, newest first. There are no sort parameters, because tables sort in the browser (concern 5).
- **Side effects:** every rule that changes more than the fields sent (S2–S4, S8, A2, D1–D3) is written out in that operation's OpenAPI description, so nothing happens that the docs don't mention.

| Method | Path | Purpose |
|---|---|---|
| GET | `/stages` | The stages in order, with each one's label, default probability and whether it's open (S1). The frontend reads these instead of keeping its own copy. |
| GET | `/organizations` | List; `q` |
| POST | `/organizations` | Create |
| GET | `/organizations/{organization_id}` | One, with counts of contacts, deals and open value |
| PATCH | `/organizations/{organization_id}` | Update |
| DELETE | `/organizations/{organization_id}` | Delete with cascade (D1) |
| GET | `/contacts` | List; `q`, `status`, `organization_id` |
| POST, GET, PATCH, DELETE | `/contacts`, `/contacts/{contact_id}` | As for organizations; DELETE returns `409` under D2 |
| GET | `/deals` | List; `q`, `stage`, `organization_id`, `main_contact_id`, `is_open` |
| POST | `/deals` | Create; probability defaults from the stage; position is the top of the column |
| GET | `/deals/{deal_id}` | One |
| PATCH | `/deals/{deal_id}` | Update. A change to `stage` applies S2–S4 and writes a stage-change activity linked to the current main contact. `position` moves the card within an open stage and is ignored for Won and Lost. A change to `main_contact_id` follows S8. |
| DELETE | `/deals/{deal_id}` | Delete with its activities (D3) |
| GET | `/activities` | List, newest first; `contact_id`, `deal_id`, `has_open_follow_up`, `follow_up_before` |
| POST | `/activities` | Create a note, call or email. If `deal_id` is set and `contact_id` isn't, `contact_id` is filled in from the deal. |
| PATCH, DELETE | `/activities/{activity_id}` | Return `409 activity_read_only` for a stage change |
| GET | `/deletion_previews/{record_type}/{record_id}` | Counts of what a delete would remove, or why it would be refused. `record_type` is `organization`, `contact` or `deal`. For a contact it also counts the activities that stay on deals (D2). |
| GET | `/dashboard_metrics` | Everything the dashboard needs in one object (DB1 to DB6). `today`, the computer's local date, is a required query parameter. Every figure is worked out from calendar dates (`close_date`, `follow_up_date`) and `today`, so the backend needs no time zone. |

**Errors** use the team's error model: `{ "error": { "code", "message", "details": [{ "field", "issue" }], "request_id" } }`.

| Code | Status | When |
|---|---|---|
| `validation_failed` | 422 | A field is missing or invalid, or the main contact isn't in the deal's organization |
| `not_found` | 404 | No record with that ID. A DELETE of a missing record still returns `204`. |
| `contact_in_use` | 409 | D1 (a contact here leads a deal elsewhere), D2 |
| `activity_read_only` | 409 | R5 |
| `internal_error` | 500 | Anything unexpected |

FastAPI's OpenAPI document, at `/api/v1/openapi.json` with docs at `/api/v1/docs`, must include examples of requests and responses for each endpoint, as the team's REST standards ask. Each operation lists the error codes it can return.

**Test-only route.** When the backend starts with `ACCOUNTABLE_TEST_MODE=1`, it adds `POST /api/v1/test_resets`, which reloads the sample data in place and returns `204`. It doesn't exist otherwise and is left out of the OpenAPI document. The end-to-end tests use it between tests. It refuses to run if the database is the default `data/accountable.db`.

### Screens and look

These follow the `brand` skill, light mode only, designed for screens 1280px wide and up. Mockup D, in `docs/mockups/d-mix-dashboard.html` and `d-mix-pipeline.html` with screenshots beside them, is the reference design. Mockups A, B and C are the earlier options it was mixed from.

#### Fonts

- **Instrument Sans** for all UI text.
- **JetBrains Mono** for money, counts, percentages, dates in tables, and IDs. Use tabular figures so columns line up.
- **Instrument Serif** once only, for a short greeting line in the dashboard's top panel ("Here's where sales stand today."). Nowhere else.

All three are bundled with the app, so they work offline.

#### Colors

| Use | Color | Text on it |
|---|---|---|
| Page background | `#F0F4F5` | |
| Panels and cards | White, 12px corners (14px for pipeline cards), no outline, a soft shadow | |
| Dashboard top panel | Midnight, 16px corners | Sea Mist labels, white figures, lightened Sea Green and Coral for small accents |
| Ink | Midnight `#073B4C` | |
| Secondary text | Midnight at 65% | |
| Primary buttons | Sea Green `#06D6A0` | Midnight |
| Destructive buttons | Raspberry `#EF476F` | White |
| Links and focus rings | Cerulean `#118AB2` | |
| Stage New | Sea Green | Midnight |
| Stage Qualified | Marigold `#FFC145` | Midnight |
| Stage Proposal | Coral `#F78C6B` | Midnight |
| Stage Negotiation | Cerulean | White |
| Stage Won | Midnight | Sea Mist |
| Stage Lost | Sea Mist `#CDD8DB` | Midnight |
| Late, overdue | Raspberry tag | White |

- **Small text in green or yellow:** use darker versions on white, Sea Green ink `#03795A` and Marigold ink `#8A5D00`. Check them with a contrast tool, aiming for 4.5:1 or better.
- **Charts:** use the same order of colors.
- **Gradients:** one soft fade under the revenue line in the top panel, and nowhere else.
- **Borders:** no single-edge borders on panels, and no rule along the top of the page. The current item in the sidebar is shown as a filled Sea Green pill.

#### Layout

- **Sidebar:** fixed, 240px wide, Midnight background with Sea Mist text. It has the Accountable wordmark at the top and the five sections with icons.
- **Header bar:** the page title, and the primary action on the right, for example "Add deal". No line beneath it.
- **Dashboard:**
  - the header bar, with today's date beside "Add deal"
  - a dark Midnight top panel, the only dark panel in the app: on the left the greeting line and the four figures in a two-by-two grid, on the right the revenue line chart in Sea Green on Midnight
  - a row of three white panels: the tapered funnel, the deals won and lost bars, and open pipeline by stage
  - a row with Follow-ups and Recent activity side by side
  - charts have tooltips with exact amounts
- **Tables:** a white panel with search and filters at the top. Rows are 48px tall, with faint dividers between rows only. Row actions show on hover and are always reachable by keyboard.
- **Record pages:**
  - a header panel with the name, key facts as chips, and Edit and Delete
  - below it, two columns: linked records on the left and the timeline on the right
  - the timeline is a list of white cards with type icons, not a vertical rule
- **Pipeline:**
  - the header bar with a search box and "Add deal"
  - the stage totals strip (P3, P4)
  - four open columns sharing the width, then narrower Won and Lost columns
  - columns sit on the page background; white cards with 14px corners lift and tilt slightly while dragged
  - the drop position is shown by a dashed gap opening up
  - late cards carry the Raspberry tag beside the value
- **Forms:** a panel slides in from the right. Labels sit above fields. Save is a Sea Green button and Cancel is plain text.

#### Tone

Short labels: "Add deal", "Log activity", "Mark done". No exclamation marks. Confirmations say what happens in plain words, for example "This deletes Acme Corp, its 4 contacts and 3 deals, and their 27 activities. This can't be undone."

### Sample data

The data comes from a script in `backend/seed.py`, using a fixed random seed so every reset gives the same data. Dates are set relative to the day it runs.

- **Organizations:** about 12, across software, manufacturing, healthcare, retail, logistics and professional services.
- **Contacts:** about 40, every one with an organization, a mix of all three statuses, with realistic names, titles, emails and phone numbers.
- **Deals:** about 35, all with a main contact from their own organization.
  - Won and lost deals spread over the last 12 months, so every month has some.
  - Open deals at every stage, with close dates over the next 4 months.
  - 3–4 open deals already late.
  - Values from $5,000 to $250,000 USD.
  - Each deal has a full set of stage-change entries leading to its current stage.
- **Activities:** about 120 notes, calls and emails, plus the stage-change entries.
  - Some follow-ups are overdue, some are due this week and some are later.
  - Some follow-ups are already done.

### Testing

Every test name starts with the requirement IDs it proves, for example `[S4] moving to Won sets the close date to today`. `npm run trace` lists each requirement with its tests, so a requirement with no test is easy to see. The table in `docs/plan.md` says which requirements are checked by hand instead.

- **Backend (pytest):**
  - S2–S4 stage rules and the stage-change activity
  - card ordering and renumbering
  - D1–D3 cascades and the `409` refusals
  - each dashboard figure checked against hand-worked examples
  - validation and the error format
  - the seed loads and passes its own checks
- **Frontend (Vitest):**
  - money and date formatting
  - the late and overdue logic around midnight
  - table search and sort
  - working out positions for each kind of drop
  - updating the board before the save finishes, and putting the card back if the save fails
- **End to end (Playwright Test with installed Chrome):** these start the app on a temporary database.
  - one run through each success criterion in the intent
  - drag across columns and within a column, then refresh
  - add a deal from a column
  - log a follow-up, then mark it done from the dashboard
  - each delete path
  - the browser console checked for errors
  - an accessibility scan (axe) of each screen, with no serious or critical issues
  - the tests run one at a time against one server, and each starts from freshly reloaded sample data
- **By hand before calling it done:** success criterion 8. Someone uses every section in a real browser and checks each screen by eye against this spec and the brand.
