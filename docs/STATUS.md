The project has not yet started.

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
