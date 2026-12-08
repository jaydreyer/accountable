# Coding standards

How code is written in this repo. `docs/spec.md` says what Accountable does. This file says how its code should read.

## What I like

- **Plain, boring code.** The obvious way to do something, written so the next person understands it on first read. A clear name beats a comment, and a comment says why, not what.
- **Mature libraries over custom code.** If a popular, well-supported library does the job, use it. Don't hand-roll tables, charts, drag and drop, forms or dates.
- **Small, focused changes.** A change does one thing, and a diff holds nothing that the change doesn't need.
- **One place for each rule.** Stage rules, usual probabilities and expected revenue live in one place in the backend. The frontend reads them or shares the same test cases, never a second copy that can drift.
- **Errors that are handled and said out loud.** Every failure ends in a plain message to the person using the app. Nothing fails silently, and nothing shows a blank screen.
- **Tests that prove behavior.** Test what a person or the API sees, not how the code is arranged inside. A bug fix comes with a test that fails without the fix.

## What I won't accept

- **Raw SQL.** Use SQLAlchemy Core. SQLite-specific code stays in `backend/accountable/db.py`.
- **A table change without a migration.** People keep real data in the database, so every change to the tables comes with an Alembic migration that keeps their rows.
- **Breaking the layout.** `crm/` holds everything specific to the sales CRM. `components/`, `lib/` and `db.py` never import from `crm/`, and only `main.py`, `cli.py` and the migrations name it. The frontend talks to the backend only through `lib/api.ts`.
- **Extra layers.** No service or repository classes, base classes or generic route builders. Split a file when it's become hard to work in, not before.
- **Anything that reaches outside the computer.** No fonts, scripts or requests from the internet, and no loosening of the local-only security in the spec.
- **Secrets, personal data or real customer data** in code, tests, sample data or logs. Sample data is fictional and uses `.example` domains.
- **`any` or `@ts-ignore` in app code, skipped tests or a leftover `.only`** to get something to pass. Fix the cause.
- **Console errors or warnings** in the browser, on any screen.
- **Dead code**, commented-out code or unused dependencies.
- **New dependencies without a reason.** Say why in the plan, and prefer one that's popular and still maintained.

## What good looks like

- `npm test` passes, and new behavior has tests at the right level: pytest for backend rules, Vitest for frontend logic, Playwright for what a person does in the browser.
- The code matches `docs/spec.md`, and the spec describes everything the code does.
- Screens follow the brand skill and the chosen design, and the words follow the spec: plain business English, sentence case, no exclamation marks.
- Someone reading the diff can tell what changed and why without asking.
