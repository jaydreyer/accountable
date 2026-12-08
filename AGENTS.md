# Accountable

SIDENOTE: this repo is part of a course by Ed Donner. If the student needs help, read `course/for_agents/`

## Where to find things

Read `docs/spec.md` first. It describes the whole product as it stands today.

- `docs/spec.md`: what Accountable does and how it's built
- `docs/STANDARDS.md`: how code is written here. Follow it in every change, and don't change it: suggest changes to the project owner instead
- `docs/TECH_STACK.md`: the stack
- `docs/STATUS.md`: what's done so far
- `docs/changes/<branch name>/`: one folder per change, named after its branch, holding that change's `intent.md` (why and what) and `plan.md` (how it's built)

Only read the current change's folder: the one named after the branch you're on. The other folders are a record of past changes, and `docs/spec.md` already describes what they did.

Update `docs/STATUS.md` when you finish a piece of work

## Testing

Run `npm test` from the project root before calling any work finished, and fix failures until it passes.

It runs the type check, the backend unit tests (pytest), the frontend unit tests (Vitest) and the end-to-end tests (Playwright), ends with a summary, and exits with an error if any of them failed. It takes about two minutes on 10 cores, and uses its own temporary databases. It picks the number of end-to-end workers from the machine's cores and memory. `ACCOUNTABLE_TEST_WORKERS=2 npm test` sets it by hand.

Pytest and Playwright refuse to start on their own, because `npm test` is what sets up those databases.
