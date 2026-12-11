The MVP is built and its automated tests pass. `docs/spec.md` describes the whole product as it stands today, and `docs/TECH_STACK.md` has the stack. The MVP's intent and the build plan that was followed are in `docs/changes/mvp/`. Stage 6 is complete. `npm test` runs 1,597 tests as of 2026-12-08, and the counts further down are what it ran at each earlier step.

The docs are now organized for future changes: each change gets a folder `docs/changes/<branch name>/` with its own `intent.md` and `plan.md`, and updates `docs/spec.md` to describe the product once it's merged. `docs/STANDARDS.md` sets how code is written, and every review checks changes against it.

## Dark mode

Built on the `dark-mode` branch, following `docs/changes/dark-mode/plan.md`. All four phases are done:

- **Phase 1, tokens:** every color now lives in `frontend/src/styles.css` as a token. Screenshots of 15 screens and states in light mode were compared pixel by pixel before and after, and all were identical.
- **Phase 2, the switch:** the Dark mode button sits at the far right of the top bar. The choice is kept in the browser under `accountable-mode`, and a short script in `index.html` shows a remembered dark mode before the page first paints.
- **Phase 3, every screen:** each screen, dialog, picker, message and chart was checked in dark mode at 1440 by 900 and 1280 by 720. An end-to-end test checks every piece of text on every screen for 4.5:1 contrast. The revenue chart's money labels get a thin black outline in dark mode, because they can sit on the Sea Green fill or on the black panel.
- **Phase 4, finish:** screenshots of the dashboard and the pipeline in both modes are in `docs/changes/dark-mode/`.

The review found that dark mode's shadows never applied, because Tailwind copied the light shadow into each `shadow-…` class. Components now read the shadow tokens directly, and the dark-mode dialog test checks the shadows of the deal form, the picker and the delete dialog.

There's no flash of light mode under `npm run dev`: the first paint came at or after the dark colors arrived in every load measured.

## Build progress

- **Phase 1, a shell that runs:** done.
- **Phase 2, database, rules and sample data:** done.
- **Phase 3, the API:** done. At the 1,000 contacts, 500 deals and 5,000 activities limit, the dashboard's data arrives in about 22ms against a 200ms limit.
- **Phase 4, tables and forms:** done.
- **Phase 5, record pages and timelines:** done.
- **Phase 6, pipeline:** done. The first board used `@dnd-kit/sortable` and had a 241ms task at the limits, so it now has one draggable and a droppable per column, and slides the cards apart itself. The longest task while dragging into a 240-card column is about 70ms to 180ms, against the project owner's limit of about 250ms. `@dnd-kit/sortable` is gone and the spec says why.
- **Phase 7, dashboard:** done. It was checked against the mockup at both sizes with sample data, an empty database and data at the limits.
- **Phase 8, finish the build:** done.

## Compared with the chosen mockup

The app was compared with `docs/mockups/4-chosen-design.html` using Playwright, at 1440 by 900 and 1280 by 720, with the sample data seeded for the mockup's date of Oct 31, 2026. The Pipeline matches the mockup exactly. The Dashboard's layout, figures and charts match to within a pixel, and its Recent activity list holds different entries, because the mockup's are examples. Organizations, Contacts and Deals aren't in the mockup, and use the same shell, colors and type.

## Review findings

The `mvp` branch was reviewed against `main` using `docs/REVIEW.md`. `npm test` passed at the time (657 tests), so none of these were caught by a test. Each was reproduced on a throwaway copy of the app. All of them are now fixed, with tests.

### Important

1. **Other local pages could reach the data.** Vite's default CORS setting trusts localhost origins, so a page on another local port could read and change every record through `/api`, and download `data/accountable.db` through `/@fs/`. Outside websites were still blocked. (Spec: Security) Fixed: CORS is off in Vite, and it serves only `frontend/` and the packages.
2. **Show more blanked the timeline at 500 entries.** The list asked for a growing `limit`, the API caps `limit` at 500, and the 422 that followed emptied the list. (A5) Fixed: timelines load a page at a time, and a failed Show more keeps what's showing.
3. **Changing the stage overwrote a typed close date.** Moving between open stages cleared it when adding a deal and put back the saved date when editing one. (S1, F8) Fixed.
4. **Deleting the only row on the last page left an empty table with no paging.** The page number stayed in the address, so a refresh didn't help. (T5) Fixed: an address past the end moves to the last page.
5. **Overlapping moves lost their messages.** Only the latest move showed its message, and a failed first move said nothing. (P4, P8) Fixed: the messages run for every move, even after leaving the board.
6. **A failed read showed a blank page with no message.** This covered the dashboard, the tables, the pipeline, the record pages and the timelines. Fixed: each says so and offers Try again. (N6)

### Nits

1. **Bad addresses:** `/deals/abc` and very large ids showed a blank page, a very large id was a 500 from the backend, and an unknown address showed React Router's developer error page with no top bar. (N4, Q2) Fixed.
2. **Invisible save error:** an error on a field the form doesn't show, such as logging an activity on a deal that has since been deleted, showed nothing. Fixed: it shows as a message.
3. **The dashboard's won links used a text search for "won"**, so an open deal called "Wonderland rollout" appeared among the wins. (H2) Fixed: they filter on the stage.
4. **The activity delete dialog didn't name the activity.** (D1) Fixed.
5. **`components/Shell.tsx` imported from `crm/`**, which the plan's layout rules don't allow. Fixed, and a test now enforces the rule.

### Found while testing the same ideas elsewhere

Applying each failure above to other features turned up these, all fixed:

- **A failed read looked like real data:** the Pipeline showed $0 totals and Contacts showed zero counts.
- **Forms hid failed reads:** the contact form offered "No organizations match" and an Add button, the deal form's button did nothing, and a delete dialog stayed on "Checking what's linked" for good.
- **Input the backend couldn't store crashed it with a 500:** text with no valid encoding in any text field, and an activity time at the very start or end of the calendar.
- **The When box dropped the seconds:** an activity logged just now sorted below things that happened moments earlier, and any edit quietly moved its time.
- **A double click sent twice:** in Chrome, an instant double click logged an activity twice, and sent a delete twice, which could leave the dialog open with an error. Saving an organization, contact or deal was already safe.

### What the tests now cover

`backend/tests/test_every_route.py` takes the list of routes from the app, so a new route gets its checks automatically. `e2e/security.spec.ts` goes through the Vite address, because the old security tests only reached the backend. `e2e/failures.spec.ts` runs each failure across every screen it applies to.

That brought `npm test` to 1,291 tests. The new ones were also run against the code as it was before the fixes: 123 backend, 64 frontend and 54 end-to-end tests fail there. The rest pass on both, because they guard behavior that was already right.

## Second review

A second review of the `mvp` branch against `main` using `docs/REVIEW.md` found these, with all 1,291 tests passing. Each was reproduced in Chrome or with a test before the fix, and all are now fixed, with tests.

### Important

1. **A failed refresh said nothing.** A screen only reported a failed read if it had nothing to show, so the dashboard could keep showing $84,500 with $184,500 on the server. A test asserted this on all 11 screens, which is why nothing caught it. (N6) Fixed: the screen keeps what it has, says "Couldn't refresh this, so it may be out of date" and offers Try again.
2. **Two failed moves could leave a card in the wrong place.** Each failure put back a copy of the whole board, and the later copy still held the earlier move. With the backend gone, a card stayed in Won under a message saying it was back, with the wrong board total. Ticks did the same. (P4) Fixed: the board shows what the server has confirmed plus the moves still on their way, and a failed tick puts back only its own follow-up.
3. **The first load could stay blank.** Any good reply cleared the connection message without reading again what had failed, which left no message and no Try again. (N5) Fixed: whichever reply shows the connection is back, what failed is read again.
4. **Ids were reused.** Deleting the newest record freed its id for the next one, so an old address opened a different record. (N4) Fixed: the `0002` migration rebuilds every table so ids are never reused, and `data/accountable.db` picks this up by itself at the next start, keeping every row. Migrations now run in one transaction with foreign keys off, because rebuilding a table with them on deletes linked activities and blanks links.

### Nits

1. **Ticks could flicker back:** two quick ticks read everything again after the first, which brought the second back for a moment. Fixed: it reads once, after the last.
2. **Empty-looking picker:** while its list loaded, the contact form said "No organizations match" and offered Add. Fixed: the form waits, as the deal form does.
3. **Timeline paging:** a change in another window could repeat or skip an entry on Show more. Fixed: each entry shows once, and the timeline reads again if the list moved.
4. **Website checks disagreed:** the browser passed `http:example.com` and the backend refused it. Fixed: both now run the same cases from `shared/website-cases.json`.
5. **Raw SQL:** the check constraint was a SQL string. Fixed: it's a SQLAlchemy expression, and a test now enforces that.

Three smaller points from the same review are fixed too:

- **Stale error:** adding a contact from the deal form filled in the organization but left "Choose an organization" showing.
- **A card moved above itself:** an API call that moved a card across columns with itself as the place left it unplaced, tied with another card. It now goes to the end. The app can't send this.
- **The spec's file tree** now lists `test-plan.mjs`, `test-report.mjs` and `test-servers.mjs`.

That brought `npm test` to 1,352 tests.

## Third review

A third review of the `mvp` branch against `main` using `docs/REVIEW.md` found these, with all 1,352 tests passing.

### Important

1. **"Today" froze in an open tab.** The top bar's date and the Late and Overdue chips read the clock once while drawing. A tab left open overnight kept yesterday's date until a full reload, and a deal due yesterday didn't show as late on the Pipeline. Reproduced in Chrome by moving the clock past midnight. (T8, P6) Fixed: `lib/useToday.ts` checks the clock every minute and whenever the window is used again, because timers stop while a laptop sleeps. The dashboard reads its figures again when the day changes, because the backend works them out for one day. The 16 new tests were also run against the code before the fix, and all but the one guarding against needless reads fail there.
2. **The fixes from the first two reviews weren't committed.** Now committed: `frontend/vite.config.ts` has `cors: false` and `fs.allow`, and the `0002` migration is tracked.

### Nits

1. **Clear search also clears the filter:** with a status or stage filter on, it drops the filter as well as the search. Resolved: T7 in the spec now says so.
2. **SQLite handling outside `db.py`:** `crm/timeline.py` works around SQLite returning union columns as text, and the plan keeps SQLite-specific code in `db.py`. Still open, and harmless today.

That brought `npm test` to 1,368 tests.

## Checks on the code

`npm run check` runs Prettier and ESLint on the frontend, ruff format and ruff check on the backend, a complexity limit of 15 per function on both, tsc and ty, gitleaks on the files and the history, and then `npm test`, which now fails if either side's unit tests cover less than 80%. `npm run check:quick` leaves out the end-to-end tests, and `npm run format` fixes the formatting.

The first run found 17 ESLint problems, 71 ty diagnostics, 1 ruff finding and 56% frontend unit test coverage. All are fixed in the code, with no rule weakened:

- The six functions over the complexity limit were split up, the largest being the deal form at 42.
- The frontend now uses React Hook Form's `useWatch`, sets the board's refs in layout effects, and gives the record picker's combobox its required ARIA attributes.
- The backend's edit bodies are honestly optional, the routers return the models they declare, and inserts read back their id with `RETURNING`.
- New unit tests cover the pages, the board and the charts. Frontend coverage is now about 98% of statements and 95% of branches, and the backend's about 99%. That brought `npm test` to 1,518 tests.

`typescript` is now TypeScript 6, because typescript-eslint doesn't support 7. The type check uses TypeScript 7, installed as `typescript7`. ESLint stays on version 9, because the accessibility plugin doesn't support 10 yet.

One bug turned up, and it was there before these checks: when a card moved into another column with the arrow keys (P9), the gap showing where it would land stayed one key press behind. The card still dropped in the right place. The board only updated the gap on dnd-kit's `onDragMove`, which reports the column the card was over before the move. Fixed: the board also updates the gap on `onDragOver`, which dnd-kit sends as soon as the card is over a new column. A unit test and an end-to-end test both fail without the fix, and it was checked by hand in Chrome.

## Hooks

- **Git pre-commit, through lefthook** (`lefthook.yml`): formats the staged files with Prettier and ruff format and stages the result, then runs ESLint and ruff check on the staged files, tsc and ty on the whole project, and gitleaks on the staged changes. It leaves out the tests, so a commit takes about a second. `npm install` installs it, through the `prepare` script, because npm 11 skips lefthook's own install script.
- **Claude Code, when a turn ends** (`.claude/hooks/check-on-stop.mjs`): runs `npm run check:quick`, and if it fails, keeps the agent working with the output. It blocks only once a turn, so a failure the agent can't fix doesn't loop.
- **Claude Code, before an edit** (`.claude/hooks/protect-env.mjs`): blocks the file tools from changing `.env` or `.env.*` (except `.env.example`), and blocks shell commands that write to one: a redirect into it, a command that changes files (`cp`, `mv`, `rm`, `tee`, `sed -i` and the like) naming it, or an inline script (`python -c`, `node -e` and the like) naming it. A command that only mentions `.env`, such as a commit message or a `grep`, is allowed.

## Continuous integration

`.github/workflows/ci.yml` runs one job, `check`, on every push to any branch. It installs gitleaks and scans the files and the whole history first, so a leaked secret fails the run before anything else is installed. Then it installs Node 24 and the latest uv and runs `npm run check:quick`: every check except the end-to-end and speed tests, which took most of each 15-minute run. It uses no secrets. The end-to-end tests now run only on a developer's computer, with `npm run check`, so run it before every merge.

The first CI runs turned up two problems, both fixed:

- **A unit test ran out of time.** "can be read to the end however long it is" in `Timeline.test.tsx` reads ten pages, which took over Vitest's 5s default on the runner. That test alone now has 20s.
- **Dragging the last card of a column could scroll it a few pixels.** While a card was dragged, its hidden place slid down with the cards it passed, past the end of a column that fit, so the column had room to scroll. With the pointer still in the bottom 20% of the column, auto-scroll moved it 4 to 9px. That made "within a column, only the cards it passes move" fail about one run in twenty on a Mac under load, and on CI. Now the dragged card's hidden place never moves. A new end-to-end test checks that the column can't scroll, and fails every time without the fix.

## Ideas for later

From a walk through the running app with the sample data, in both modes, at 1440 by 900. None of these are planned yet.

- **Narrow windows:** below 1280px the dashboard's panels overlap and the revenue chart's month labels pile on top of each other. Scrolling sideways would be better than overlapping.
- **Deals opens on old news:** the Deals table starts sorted by close date with the oldest first, so the first screen is January's won and lost deals. Open deals, soonest close date first, would be more useful.
- **A stage filter on Deals:** Contacts has buttons to filter by status, but Deals has nothing similar for stages, apart from links from the dashboard.
- **Email and phone as links:** contact emails and phone numbers are plain text in the table and on the record page. They could open the mail app or dial.
- **Cut-off emails:** the Contacts table cuts most email addresses off at 1440px wide, so the column could be wider.
- **All follow-ups in one place:** the dashboard lists 6 overdue and 10 upcoming in a small scrolling panel, and there's no page that lists them all.
- **Fix a late deal in one step:** a late deal's close date can only be moved through the full Edit form. A quick "move close date" on the deal page or its card would help.
- **Won and Lost keep growing:** the Pipeline's Won column already holds 32 deals from all time. Showing this quarter by default, with a way to see older ones, would keep it short.
- **Find a card on the Pipeline:** there's no search or filter on the board, such as by organization.
- **Timeline filter:** busy contact pages mix calls, emails, notes and stage changes. A filter by type would make them easier to scan.
- **Heavy chart labels in dark mode:** the black outline on the revenue chart's money labels looks heavy on the Sea Green fill. Midnight text with no outline, where a label sits on the fill, might read more cleanly.

## Running Accountable

`npm run dev` and `npm start` use the team's data on Supabase. `npm run dev:local` runs everything on your own computer instead, with the local file `data/accountable.db`, and nothing you enter leaves it.

### Set up Supabase, once

1. In a Supabase project, open **Connect** and copy the **Session pooler** connection string, with the database password filled in. It works from networks that only have IPv4, such as Render's.
2. Copy `.env.example` to `.env` and fill in its three settings: `DATABASE_URL` is that connection string, `SUPABASE_URL` is the project URL, and `SUPABASE_PUBLISHABLE_KEY` is the project's publishable key. `.env` is never committed.
3. In Authentication's sign-in settings, turn off new sign-ups, so only the people you add can sign in.
4. Add each person in Authentication's Users list, with an email and a password. A person's name shows from `display_name` in their user metadata, or their email if that's blank.

The first start creates the tables in Supabase, and `npm run seed` fills them with the sample data.

### Without Supabase

`npm run dev:local` needs no `.env`. Sign in as one of the made-up people in `e2e/people.json`, with the password written there. `npm run seed -- --local` and `npm run empty -- --local` work on the local file.

### Like Render does

`npm start` builds the frontend and runs it and the API as one server at <http://localhost:8765>, against Supabase, the way Render runs it.

### Render

`render.yaml` describes one free web service. In Render, create a Blueprint from this repository, and Render asks for the three settings in `.env`. It deploys `main` once CI passes. A free service sleeps when nobody's used it for a while, so the first visit after that takes about a minute.

### Install two things, once

1. **Node**, version 24 or later: get the LTS installer from <https://nodejs.org>.
2. **uv**: follow the steps at <https://docs.astral.sh/uv/getting-started/installation/>.

You'll also need Google Chrome, which is the one browser Accountable is tested with.

### Start it

Open a terminal in this folder and run:

```
npm run dev
```

The first time, this downloads what Accountable needs, so it takes a few minutes and needs an internet connection. After that it starts in seconds and works with no connection at all. When it's ready it prints an address:

```
Accountable is running at http://localhost:5173
```

Open that address in Chrome. Keep the terminal window open while you use Accountable.

If it says a port is in use, Accountable is probably already running in another window.

### Stop it

Click on the terminal window and press Ctrl+C.

### Start again from the sample data, or start with your own

Accountable comes with made-up sample data so you can look around.

- `npm run seed` replaces everything with fresh sample data.
- `npm run empty` removes everything, so you can type in your own records.

Both tell you what will be lost and only go ahead if you type `yes`. Both are safe with the app running: refresh the browser to see the result.

### Back up your data

On Supabase, the team's data is in its Postgres database: check which backups your Supabase plan includes. Under `npm run dev:local`, everything lives in one file, `data/accountable.db`. Copy that file somewhere safe to back it up. There's no undo, and nothing backs that file up for you, so if it's lost or this folder is deleted, its records go with it.

### Not yet proven

Accountable has only been run on a Mac. It's built to work the same on Windows and Linux, but nobody has tried it there yet. Safari and Firefox may work, but only Chrome is checked.

## Running the tests

`npm test` runs the type check and every test: backend, frontend and end-to-end. It takes about two minutes on a 10-core Mac, and ends with a short summary. It keeps going if one part fails, names what failed at the end, and exits with an error. A leftover `.only` in a test also counts as a failure, because it would quietly skip other tests. It uses its own temporary databases, so it never touches your data.

The end-to-end tests run side by side, using a number of workers chosen from your computer's cores and memory, so a smaller computer runs fewer at once and takes longer. To set the number yourself, for example while the computer is busy, run `ACCOUNTABLE_TEST_WORKERS=2 npm test`. The speed tests always run last and alone, so their timings are fair.

## Subagents

Two project subagents live in `.claude/agents/`, built on the `subagents` branch:

- **reviewer** (Sonnet) reviews the current branch against `docs/REVIEW.md` and reports findings by severity. It has Read, Grep, Glob and Bash, and a hook, `.claude/hooks/reviewer-read-only.mjs`, lets its Bash run only commands that read, such as `git diff`, `git log`, `git show`, `git grep`, `grep`, `cat`, `ls` and `find`. Redirects into files, command substitution, `sed -i`, `find -exec` and anything not on its list are blocked.
- **ui-check** (Sonnet) opens the running app with the Playwright MCP server, takes a screenshot of every page in both modes, checks each against the brand skill and `docs/spec.md`, and reports what's broken or off-brand. It has no tools that edit files, saves its screenshots in `.playwright-mcp/`, which git ignores, and doesn't save anything in the app.

Claude Code loads new subagents when a session starts, and the reviewer's hook only runs once the folder is trusted.

## Spec split by area

On the `multi-user` branch, `docs/spec.md` became a short summary of the whole product with an index, and its detail moved word for word into one file per area in `docs/specs/`: decisions, shell, records, deals, activities, dashboard, data, architecture, visual design and quality. What the spec says didn't change. `AGENTS.md` now says to read the summary first, then only the area files a change touches, and to update the spec files a change affects in the same change. `docs/REVIEW.md`'s spec passes and the reviewer and ui-check subagents now cover the area files.

## Multi-user: design

On the `multi-user` branch, the spec now describes Accountable as it will be once sign-in, search and the user menu are merged. Two area files are new, `docs/specs/sign-in.md` and `docs/specs/search.md`, and the others gained Supabase, Render, who added each record, the System theme and the local and test sign-in.

## Multi-user: build

Built on the `multi-user` branch, following `docs/changes/multi-user/plan.md`. All three phases are built, and `npm run check` passes with 1,879 tests as of 2026-12-10. ui-check against `npm run dev:local` found nothing broken. Two things it raised are fixed: the search box now tells screen readers its list is closed after Escape (cmdk always marked it open), and in dark mode the pickers, the search list and the user menu have a 1px Float edge, because their shadow can't show on a black panel. `npm start` now checks its port before building and stops with the same plain "Port 8765 is in use" message as `npm run dev`, instead of the server's own error. Not yet done: the full check by hand from `quality.md`, and the project owner's run of `npm start` against Supabase.

- **Phase 1, sign-in and the database:** the backend reads Postgres on Supabase when `DATABASE_URL` is set, and the local SQLite file otherwise. Migrations take a Postgres advisory lock, and `0003` adds `users` plus `created_by` and `updated_by` on organizations, contacts, deals and activities, with row-level security on every table. Every API route checks the Supabase token against Supabase's published keys and answers 401 "Sign in first." without one. The sign-in screen signs in through Supabase Auth, and every record page and timeline says who added it, with "Sample data" for the records nobody added. The tests and `npm run dev:local` use a stand-in for Supabase Auth inside the backend, with the made-up people in `e2e/people.json`, so they never reach Supabase. `render.yaml` describes the Render service.
- **Phase 2, search:** the top bar's search box finds organizations, contacts and deals by any part of their name. At the Q1 limits its reply arrives in about 4ms.
- **Phase 3, the user menu:** the round button with your initials opens a menu with your name and email, the Light, Dark and System themes, and Sign out. The Dark mode button is gone.

Three things in the build differ from the plan's wording, and may want a line in the spec:

- The route dependency that writes the `users` row is `users.signed_in`, not `auth.signed_in`, because `auth.py` checks tokens and must not import `users.py`.
- A new record's `updated_at` is set to its `created_at` exactly, so "Last changed by" shows only once the record has really changed.
- The stand-in keeps a refresh token good until the session ends, unlike Supabase, because the end-to-end tests share one session across pages.

The backend fetches Supabase's keys directly, past any proxy, when they're on this computer, as the stand-in's are. That keeps `dev:local` working with every proxy pointed at a dead port.

## Multi-user: review

The reviewer agent checked `multi-user` against `main` and found two important problems, both now fixed:

- **A removed person kept access until their token ran out.** The backend checks tokens without asking Supabase, as the plan chose, so `sign-in.md` U5 and U10 now say a removed person is signed out within the hour, not on their next request.
- **Made-up tokens could stall the API while Supabase was out of reach.** A failed fetch of Supabase's keys didn't count towards the once-a-minute limit, and the fetch held the lock every token check waited on. A failed fetch now counts, and a token whose key is already in hand never waits on a fetch. `test_auth.py` covers both.

Left open from the same review: the user cache in `users.remember` is set before the commit, signing out doesn't end the session in Supabase (`scope: "local"`), legacy HS256 projects get a plain 401, Render's health check against the trusted hosts, and a request in flight at sign-out refilling the cleared cache.

## Multi-user: independent review

`docs/INDEPENDENT_REVIEW.md` found 13 important problems. Twelve are fixed, each with tests, and the thirteenth was a decision for the project owner, now recorded:

1. **Upgrading SQLite could give out a deleted record's id again.** Migration `0003` rebuilt four tables and lost their id counters. `db.keeping_id_counters` now keeps them across a rebuild, and two migration tests delete the highest id before upgrading.
2. **Postgres couldn't store deals over about $2.1 billion.** Migration `0004` widens `deals.value` to a big integer. An organization's open value is cast back to a whole number, because Postgres sums a big integer as a decimal.
3. **`/index.html` asked for by name had none of the page's security headers.** It now gets the same headers as every other address.
4. **A deal move finishing after sign-out could put the last person's deals back.** Each sign-in now gets its own query client, so anything a write puts back afterwards goes into a client nobody shows.
5. **A late 401 could sign out the next person.** Each sign-in gets a new number, and a reply to an earlier one is thrown away before it can sign anyone out or reach the screen.
6. **A failed renewal could sign someone out.** supabase-js keeps the session when renewing fails for a reason that may pass, so the request now fails with "Can't reach the sign-in service." instead of going out with no token.
7. **`npm run seed` and `npm run empty` could delete records added while the question waited.** They count again under the write lock, and if anything changed they change nothing, show the new counts and ask again.
8. **A person's row that failed to commit was never written again.** The remembered-people cache is now set only after the commit.
9. **Deleting an organization or contact left its contacts and deals saying they were last changed by someone else.** The links are now blanked by the API, recording who did it and when.
10. **Enter could open a match from the last search.** Its matches stay in view while the new search is on its way, but can't be chosen.
11. **"Search all" could open a table showing fewer matches than the list counted.** The tables now fold case as the top-bar search does, so "STRASSE" finds "Straße".
12. **The theme stopped following the device once signed out.** The app follows it above the sign-in screen, and a theme the browser wouldn't store now survives signing out and in again.

Number 13, the network requirement against `docs/STANDARDS.md`, is settled: the project owner agreed an exception for Supabase and Render, recorded under Risks in `docs/changes/multi-user/plan.md`. Still open: the review's two smaller gaps, setup notes for asymmetric signing keys and the stand-in's refresh tokens in the spec, are also open. A Postgres database was never available here, so the `0004` migration and the cast sum are tested on SQLite and by the Postgres type in the table definition only.

## Multi-user: CI test limit

The first CI run of this branch failed five tests that went over the one-second limit, although each takes well under it here: the two `DataTable` paging tests take 117ms and 211ms here, and took 1.1s and 1.2s on CI. The project owner decided the limit stays one second on this computer and is 5 seconds on CI, where GitHub sets `CI`. Both `backend/tests/conftest.py` and `frontend/vite.config.ts` read it.

The second CI run passed those five, and failed "can be read to the end however long it is" in `Timeline.test.tsx`, at 21.4s against its own 20s. It had taken 16s to 18s on every earlier run, and 1.6s here, over the one-second rule. Timeline entries are now memoized with handlers that never change, so Show more draws only the new page, and the test finds the button and counts entries without Testing Library's whole-page queries. It now takes about 0.6s here.
