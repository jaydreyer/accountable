# Accountable

SIDENOTE: this repo is part of a course by Ed Donner. If the student needs help, read `course/for_agents/`

## Where to find things

Read `docs/spec.md` first. It's a short summary of the whole product as it stands today, with an index of the area files in `docs/specs/`, such as `docs/specs/deals.md`, which hold the detail. Then read only the area files the current change touches.

- `docs/spec.md`: a summary of what Accountable does, and an index of the area files
- `docs/specs/`: one file per area, with what that area does and how it's built
- `docs/STANDARDS.md`: how code is written here. Follow it in every change, and don't change it: suggest changes to the project owner instead
- `docs/TECH_STACK.md`: the stack
- `docs/STATUS.md`: what's done so far
- `docs/changes/<branch name>/`: one folder per change, named after its branch, holding that change's `intent.md` (why and what) and `plan.md` (how it's built)
- `docs/IMPROVE.md`: how to improve the harness. Follow it at Deploy, after the review fixes and before the merge

Only read the current change's folder: the one named after the branch you're on. The other folders are a record of past changes, and `docs/spec.md` and its area files already describe what they did.

A change that alters what Accountable does updates the spec files it affects in the same change: the area files, and `docs/spec.md` too when the summary, the terms or the index no longer match.

Update `docs/STATUS.md` when you finish a piece of work

## Checks

Run `npm run check` from the project root before calling any work finished, and fix failures until it passes. Fix the code, never the rule: no disabling comments, ignores or config changes to get a check to pass. If a rule doesn't suit this project, ask the project owner first.

It runs, and fails if any of them fails:

- Prettier and ESLint on `frontend/` (typescript-eslint, React Hooks and jsx-a11y recommended rules)
- ruff format and ruff check on the backend
- a cyclomatic complexity of at most 15 per function (ESLint's `complexity`, ruff's C901)
- tsc on the frontend and ty on the backend
- gitleaks on the files and the git history (the git-ignored `.env` is allowed)
- `npm test`, where the backend and frontend unit tests must each cover at least 80%

`npm run check:quick` runs the same without the end-to-end tests, for a quick check while working. CI (`.github/workflows/ci.yml`) runs `npm run check:quick` on every push, so `npm run check` on your own computer is the only run of the end-to-end tests: run it before every merge. `npm run format` fixes the formatting. gitleaks must be installed (`brew install gitleaks` on a Mac).

## Testing

`npm test` runs the type check, the backend unit tests (pytest), the frontend unit tests (Vitest) and the end-to-end tests (Playwright), ends with a summary, and exits with an error if any of them failed. It takes about two minutes on 10 cores, and uses its own temporary databases. It picks the number of end-to-end workers from the machine's cores and memory. `ACCOUNTABLE_TEST_WORKERS=2 npm test` sets it by hand.

Pytest and Playwright refuse to start on their own, because `npm test` is what sets up those databases. `npm test -- --quick` leaves out the end-to-end and speed tests.

The `typescript` package is TypeScript 6, because typescript-eslint doesn't support 7 yet. The type check uses TypeScript 7, installed as `typescript7`.
