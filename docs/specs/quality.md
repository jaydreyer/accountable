# Quality, security and testing

Speed, accessibility, security and how it's all tested. Part of the Accountable spec: read [docs/spec.md](../spec.md) first, because its terms and [Not in Accountable yet](../spec.md#not-in-accountable-yet) apply here too.

## Quality

- **Q1.** At 1,000 contacts, 500 deals and 5,000 activities: the dashboard's data arrives in under 200ms, a table opens in under a second, a search keystroke updates within 100ms, the top-bar search's reply arrives in under 200ms, and dragging a card stays smooth. These are measured on this computer against SQLite. On Render and Supabase each request also crosses the internet, and a sleeping service first takes about a minute to wake.
- **Q2.** No errors in the browser's console, on any screen, at any time.
- **Q3.** All controls can be reached by keyboard, with a visible focus ring. Animations respect the system's reduced motion setting.
- **Q4.** Chrome is the supported browser.

## Security

Accountable is on the public internet, so signing in is what keeps the team's records private:

- Every API route needs a valid Supabase token, checked on every request, as [How the backend knows who's signed in](sign-in.md#how-the-backend-knows-whos-signed-in) describes. The person comes from the token and nothing else in the request.
- The browser holds only the publishable key, which Supabase means to be public. `DATABASE_URL`, which holds the database password, stays in `.env`, which git ignores, and in Render's settings. It's never logged, shown in a message or sent to the browser, and the wipe commands name the database without it.
- Row level security is on for every table in Supabase, with no policies, so Supabase's Data API, which anyone with the publishable key can reach, can't read or change any record.
- Sign-ups are turned off in Supabase, so nobody can add themselves.
- Tokens travel in the `Authorization` header, never in cookies, so another website can't make the browser send a signed-in request.
- No cross-origin access is allowed, and the backend's trusted host check accepts only `localhost`, `127.0.0.1` and the `onrender.com` address Render gives in `RENDER_EXTERNAL_HOSTNAME`.
- On this computer, the backend and Vite listen on the local machine only. On Render, the backend listens on all addresses at Render's port, behind Render's HTTPS.
- Vite's CORS support stays off, since by default it trusts pages on other local ports, and it serves only `frontend/` and the packages, since by default it serves the whole repo, database included.
- When FastAPI serves the built app, as on Render and with `npm start`, every page is sent with a content security policy that allows scripts, styles, fonts and images only from the app's own address, plus the theme script in `index.html` by its hash, allows connections only to the app and `SUPABASE_URL`, and stops other sites from showing the app in a frame. A script injected into a page then has nowhere to send a stolen session.
- The API accepts only JSON request bodies.
- Website links must be `http` or `https`, so a saved value can't run a script when clicked.
- The test sign-in can't start beside the team's data (see [Test sign-in](sign-in.md#test-sign-in)).
- The local database file stays out of git, which `.gitignore` already handles.

## Testing

`npm test` runs a TypeScript type check, because Vite doesn't check types, then all three layers, and uses a database of its own. It never reaches Supabase: it removes the Supabase settings from everything it starts, and signs in through the test sign-in. Every unit test, old and new, runs in under a second on the project owner's computer, and `npm test` counts a slower one as a failure. CI runs on a machine 6 to 10 times slower, so where `CI` is set, as GitHub sets it, the limit is 5 seconds.

**Backend (pytest)**, on a fresh temporary database each test:

- Every row of the stage rules, with today's date fixed, including hand-set probabilities and blank main contacts
- Delete outcomes and the counts in `delete-impact`
- Required fields, and the rules on blank links
- Dashboard figures against a small dataset with known answers, including month boundaries, an edited close date and a reopened deal
- The funnel, including skipped stages, a deal moved backwards, a lost deal and a deal added at Won
- All three timelines, with no duplicates
- Sample data meets every line of M3, including when seeded on the 1st of a month
- An emptied database stays empty after a restart
- Migrations build the same tables as `tables.py`
- The token check: no token, a malformed one, a wrong signature, an unknown key, an expired token, the wrong issuer, audience or role, and keys that can't be fetched, with keys made in the test rather than fetched
- Every route refuses a request with no valid token
- Names and initials (U9), the `users` table being written only when a name or email changes, and every write recording who made it, side effects included (U11)
- Search: any case, accented letters, wildcard characters typed as plain text, the order of matches, the cap of 5 and the full counts
- The test sign-in refuses to start with `DATABASE_URL` set or on Render
- The wipe commands' description of a Postgres `DATABASE_URL` names its host and database and never its password

**Frontend (Vitest):** money and date formatting, including dates near midnight, expected revenue and board totals using the same cases as the backend, the deal form's stage behavior, the table's search and sort, the theme's three choices, including System following a change to the device's setting, the search box's keyboard handling, and the fetch client's handling of a 401.

**End to end (Playwright Test)**, with the installed Chrome:

- Each test starts signed in as one of the made-up people in `e2e/people.json`, through the test sign-in. Each worker signs in through the screen once and saves the session for its tests, and the sign-in tests start signed out.
- Each Playwright worker has its own servers, on ports from 5200 and 8800, and its own temporary database, with `reuseExistingServer` off. If they reused a server, they could attach to a running copy of the app and change real data.
- Every test fails on any console error, and on any request to an address outside the computer. The second check proves that the tests never reach Supabase or anything else outside the computer.
- Drags use `page.mouse` with several small moves, because dnd-kit needs to see the pointer travel.
- A stress run fills a test database to the limits in Q1 and checks the timings. It runs last and alone, because timings need a quiet machine.
- Tests reach the app at 127.0.0.1, so a slow lookup of the name `localhost` can't stall them, and Chrome runs with `--disable-gpu`, because browsers compiling shaders side by side can hang on macOS.

| What it proves | Requirements | Where |
|---|---|---|
| Start and land on the dashboard | C1, C2, C7, N1 to N5, M1 to M5 | `e2e/start.spec.ts` |
| Tables, delete, reset, empty | T1 to T9, F1 to F9, D1 to D3, C3 to C6 | `e2e/records.spec.ts`, `e2e/data.spec.ts` |
| Filter and record pages | T6, R1 to R6 | `e2e/records.spec.ts` |
| Sign-in, signing out, who added it, the user menu | U1 to U15, M6 | `e2e/sign-in.spec.ts`, `backend/tests/test_auth.py` |
| Search | L1 to L7 | `e2e/search.spec.ts`, `backend/tests/test_search.py` |
| Pipeline | P1 to P9, S1 to S7 | `e2e/pipeline.spec.ts` |
| Activities and timelines | A1 to A5, S2, H6 | `e2e/activities.spec.ts` |
| Dashboard figures | H1 to H8, S1 | `e2e/dashboard.spec.ts` |
| Look and brand | Visual design | Checked by eye against the chosen mockup, and in dark mode against the dark tokens |
| Themes | N7, N8 | `e2e/mode.spec.ts` |
| Five answers, two clicks | H9 | `e2e/problem.spec.ts`, then by hand (decision 7) |
| Real use | Everything | By hand, below |
| Layout, console, keyboard, Chrome | N3, Q2, Q3, Q4 | `e2e/quality.spec.ts` |
| Speed at the limits | Q1 | `e2e/stress.spec.ts` |
| Keeping the team's data private | Security | `e2e/security.spec.ts`, `backend/tests/test_every_route.py`, `backend/tests/test_security.py` |
| When things go wrong | N4, N6, F10, F11, D1, P4 | `e2e/failures.spec.ts`, `frontend/src/crm/forms/forms.test.tsx`, `frontend/src/crm/queries.test.tsx` |
| Layout rules | Layout rules | `backend/tests/test_layout.py`, `frontend/src/layout.test.ts` |

**By hand:** before a change is called done, the agent uses every section and action in a real browser at 1440 by 900 and 1280 by 720, the way a salesperson would. That includes an emptied database, a restart, signing in and out as both made-up people, and starting `npm run dev:local` with the network off. Then, once before the merge, the project owner runs `npm start` and signs in against Supabase with their own account, which is the only time the migrations and queries meet Postgres. The agent never types a real password. It uses ui-check with `npm run dev:local`, never against Supabase. It looks at each screen in both light and dark mode, compares it with the chosen mockup and the color tokens, and fixes what it finds, with no errors in the console. Then the project owner uses it and has the final say, including on how it looks. Passing tests is necessary, but it isn't enough.
