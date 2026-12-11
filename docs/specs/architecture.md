# Architecture

How the backend and frontend are put together: the layout, libraries, API, frontend rules and deployment. Part of the Accountable spec: read [docs/spec.md](../spec.md) first, because its terms and [Not in Accountable yet](../spec.md#not-in-accountable-yet) apply here too.

## Architecture

```
Browser
  React app  ---- /api ---->  Vite dev server, http://localhost:5173 (npm run dev)
     |                        or FastAPI serving the built app (npm start, Render)
     |                              |
     |                        FastAPI: checks the token on every /api request
     |                              |
     |                        SQLAlchemy Core + Alembic
     |                              |
     |                        Postgres on Supabase (DATABASE_URL)
     |                        or data/accountable.db (npm run dev:local, tests)
     |
     +---- sign-in -------->  Supabase Auth (SUPABASE_URL)
                              or the test sign-in stand-in (npm run dev:local, tests)
```

The browser talks to two addresses: Accountable's own, for the app and its API, and Supabase Auth, for signing in. The API is on the app's own address, so the backend still needs no cross-origin setup. The browser never reaches the database.

```
package.json, package-lock.json   root scripts, npm workspace for frontend/
render.yaml                       the Render web service
.env.example                      the three settings, with no values
pyproject.toml, uv.lock           backend/accountable/ as an installable package
playwright.config.ts
shared/                           expected-revenue-cases.json and website-cases.json, read by both unit test suites
scripts/
  setup.mjs                       shared setup, used by the scripts below that start things, Node built-ins only
  dev.mjs                         npm run dev and npm run dev:local
  start.mjs                       npm start
  test.mjs                        npm test
  data.mjs                        npm run seed and npm run empty
  test-plan.mjs                   how npm test shares out the machine, and where each worker's servers are
  test-servers.mjs                starts one backend and one Vite server for each Playwright worker
  test-report.mjs                 turns what each test runner wrote into the summary that ends npm test
  setup.test.mjs, test-plan.test.mjs, test-report.test.mjs
backend/accountable/
  main.py                         app, trusted hosts, JSON-only check, security headers, startup, routers, the built frontend
  db.py                           SQLite or Postgres engine, metadata, foreign keys, write lock, migrations on start
  auth.py                         token check, the signed-in person, the test sign-in stand-in
  users.py                        the users table, names and initials, GET /api/me
  cli.py                          seed and empty commands
  migrations/                     Alembic, with batch mode on
  crm/
    tables.py                     SQLAlchemy Core tables
    schemas.py                    Pydantic request and reply models
    rules.py                      stage-change rules, usual probabilities, expected revenue
    timeline.py                   merged timelines and last-activity queries
    sample_data.py                sample records, dated from a given day
    routers/                      meta, organizations, contacts, deals, activities, dashboard, search
backend/tests/
frontend/src/
  main.tsx, App.tsx, styles.css   styles.css holds every color token, for both modes
  lib/                            fetch client, the Supabase session, money and date formatting, the theme
  components/                     Shell, SignIn, SearchBox, UserMenu, DataTable, RecordPicker, ConfirmDelete, LoadFailed, Chip and others
  crm/
    queries.ts, deals.ts, Timeline.tsx
    forms/                        organization, contact, deal and activity forms
    board/                        Board, Column, DealCard
    charts/                       RevenueChart, DealsWonChart, SalesFunnel, PipelineBand
    pages/                        one file per screen
e2e/                              people.json holds the test sign-in's made-up people
data/                             created on first run, the *.db file is git-ignored
```

`crm/` holds everything specific to the sales CRM, on both sides, so a later business area gets a folder beside it. `crm/` can import `db.py`, `auth.py` and `users.py`, but none of them imports `crm/`. Sign-in and people aren't part of the CRM, so `auth.py` and `users.py` sit beside `db.py`. Search covers CRM records, so its router lives in `crm/`. Only `main.py`, `cli.py` and the migrations name `crm/`. The dashboard's figures and funnel live in its router.

## Libraries

Versions were checked on 2026-10-31. All of them accept React 19.3, and Tailwind's Vite plugin and Vitest both accept Vite 8. Several are recent major versions, so check their current docs when building rather than relying on memory, especially TanStack Table 9, React Router 8, Vite 8, Vitest 5 and Zod 4.

| Job | Library |
|---|---|
| UI, build | React 19, Vite 8 |
| Pages | React Router 8 |
| Server data | TanStack Query 5 |
| Tables | TanStack Table 9 |
| Charts | Recharts 3 |
| Drag and drop | `@dnd-kit/core` 6 |
| Dialogs | Radix UI |
| Searchable pickers | `cmdk` with Radix Popover, because Radix has no combobox |
| Styling | Tailwind CSS 4, with the brand as theme tokens |
| Forms | React Hook Form 7, Zod 4, `@hookform/resolvers` to connect them |
| Dates | date-fns |
| Messages | Sonner 2 |
| Icons | The chosen design's own icons in `components/Icon.tsx`, and lucide-react for any it doesn't show |
| Fonts | `@fontsource-variable/instrument-sans`, `@fontsource/instrument-serif`, `@fontsource-variable/jetbrains-mono` (OFL-1.1, the font files ship in the packages) |
| Running both servers | concurrently |
| Signing in, in the browser | `@supabase/supabase-js` 2 |
| Backend | FastAPI, Uvicorn, SQLAlchemy Core, Alembic, Pydantic |
| Postgres driver | psycopg 3 |
| Checking tokens | PyJWT, with its `crypto` extra for Supabase's signing keys |
| Frontend tools | `typescript`, `@vitejs/plugin-react`, `@tailwindcss/vite` |
| Test tools | Vitest, `@testing-library/react`, `@testing-library/dom`, `@testing-library/user-event`, `jsdom`, `pytest`, `httpx`, `@playwright/test` |

Sign-in added the three new libraries, and the plan makes the case for each: supabase-js, because signing in, renewing the session and signing out by hand would repeat what it already does; psycopg, because SQLAlchemy needs a driver to reach Postgres; and PyJWT, because checking a token's signature needs a JWT library, and asking Supabase about every request instead would add a trip across the internet to each one. Check their current docs when building.

Alembic is here because people will have real data in the database from day one, and later features will change the tables. Without migrations, the only way to pick up a new column would be a reset that wipes that data. Migrations run by themselves when the backend starts.

## API

All routes are under `/api` and use JSON. Every route needs a valid token (U7): without one it returns 401 with "Sign in first.", and when the backend can't fetch Supabase's keys it returns 503. Validation errors return 422 with a message per field, and a missing record returns 404. An id that couldn't be a record, such as one too large for SQLite, is a validation error, and so is text with no valid encoding.

| Method and path | Purpose |
|---|---|
| `GET /me` | The signed-in person's id, name, email and initials |
| `GET /search?q=` | Up to 5 matching organizations, contacts and deals, with each group's full count |
| `GET /meta` | Stages in order with usual probabilities, statuses, activity types |
| `GET /organizations` | All rows, with contact count, open deal count, open value, last activity |
| `POST /organizations` | Add |
| `GET /organizations/{id}` | One record with its contacts and deals |
| `PATCH /organizations/{id}` | Edit the fields sent |
| `DELETE /organizations/{id}` | Delete |
| `GET /organizations/{id}/delete-impact` | The counts for the delete dialog |
| `GET /organizations/{id}/timeline?limit&offset` | Timeline |
| `/contacts`, `/contacts/{id}` and so on | The same set of routes |
| `/deals`, `/deals/{id}` and so on | The same set of routes |
| `POST /deals/{id}/move` | Body: `stage`, `before_deal_id` (null for the end of the column). Returns the deal and what else changed. |
| `POST /activities` | Add, with `contact_id` or `deal_id` |
| `PATCH /activities/{id}` | Edit, including marking a follow-up done |
| `DELETE /activities/{id}` | Delete |
| `GET /dashboard` | Everything on the dashboard, in one reply |

The list routes return every row, and the table does its searching, sorting and paging in the browser. At these limits that's small and quick, and it makes typing in the search box feel instant.

Organizations, contacts, deals and activities in every reply carry `created_at`, `created_by_name`, `updated_at` and `updated_by_name`, with a blank name for records nobody added, which the frontend shows as "Sample data".

Outside `/api`, when `frontend/dist` exists, FastAPI serves the built frontend: its files by name, and `index.html` for any other address, so every address in the app opens it (N2). `npm run dev` leaves that to Vite.

A timeline merges activities and stage changes in the backend, removes duplicates and sorts them newest first. Each entry says what it is, so the frontend can show the right controls: stage-change entries have no Edit or Delete.

## Frontend

- **Data:** TanStack Query holds all server data, and it refetches when the window regains focus. After any write, invalidate everything. With a small team and this little data, that's still simple and hard to get wrong. Other people's changes show when the window regains focus, or on a refresh.
- **Today:** the page can stay open for days, so anything on screen that depends on the date uses `useToday`, which checks the clock every minute and whenever the window is used again. The dashboard reads its figures again when the day changes.
- **Sign-in:** one supabase-js client holds the session. The fetch client adds its access token to every request, and a 401 signs out in this browser and shows the sign-in screen. Signing out clears TanStack Query's cache, so the next person to sign in on this browser sees nothing of the last one's screens.
- **Settings:** Vite reads `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY` from the environment and builds them into the app. The publishable key is meant to be public. `DATABASE_URL` never reaches the frontend.
- **Themes:** the mode is a `data-theme` attribute on the page's root element, and `styles.css` gives every color token a light value and a dark one, in one place. Components, charts and messages only ever name tokens, never a color, so nothing else knows which mode is showing. Shadows and the dialog backdrop are tokens too. The dark values also set the browser's `color-scheme`, so scrollbars and the browser's own controls, such as date pickers, turn dark with the rest. A small script in `index.html` reads the remembered choice before the page first paints, which is what stops the flash of light mode (N8). The choice is stored under `accountable-mode` as `light`, `dark` or `system`, and anything else counts as light. For System, the script and the app read the `prefers-color-scheme` media query, and a listener on it changes the theme the moment the device's setting does (N7). This needs no new dependency.
- **Instant updates:** only the pipeline move and the follow-up tick update the screen before the server replies, and both roll back on failure.
- **Board figures:** worked out in the browser from the deals list, so they change as a card lands. They use the same formula as the backend, with a unit test on each side using the same cases.
- **Dragging:** a 6px move starts a drag, so a click still opens the deal. Keyboard dragging comes from dnd-kit's keyboard sensor. Cards are memoized to stay smooth at 500 deals. Columns aren't virtualized, because that conflicts with dropping a card anywhere. Each column is a droppable, and the board has one draggable that's pointed at a card as it's picked up. While a card is dragged, the others slide apart around a pale slot showing where it will land, and the gap closes behind it. The dragged card's own hidden place doesn't move, so a column whose cards fit never gets room to scroll during a drag. `@dnd-kit/sortable` was dropped: its per-card hooks re-render every card each time a drag crosses a card, which took 241ms at 500 deals. The longest task on this board is about 70ms to 180ms, slowest on the first drags after loading.

## Deployment

Accountable runs on Render's free plan as one web service, described by `render.yaml` at the root, and answers at the `onrender.com` address Render gives it.

- **Build:** install the Node packages, build the frontend, and run `uv sync --frozen`. Vite builds `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY` into the frontend at this step, so Render needs them at build time as well as when running. The runtime has to provide both Node 24 and uv. The plan confirms which of Render's runtimes does, or installs uv in the build.
- **Start:** one Uvicorn process on all addresses, at the port Render gives in `PORT`. The migrations run as the backend starts, as they do everywhere else, and a new database gets the sample data (M1). FastAPI serves the built frontend and the API from the one address.
- **Settings:** `DATABASE_URL`, `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY` are listed in `render.yaml` with `sync: false`, so Render asks for their values when the service is first set up and the file holds none. Render only asks the first time, so a setting added later is entered by hand in Render's dashboard. `TZ`, the team's time zone, isn't secret, so `render.yaml` sets it to `America/Chicago`.
- **Deploys:** Render deploys `main` each time CI passes on it.
- **Asleep when idle:** Render's free plan stops a service after 15 minutes with no visits, and the next visit waits about a minute while it starts again, behind a loading page Render shows.

`npm start` runs the same build and start on this computer, at `http://localhost:8765`, so the built app can be checked against Supabase before a merge (C8).
