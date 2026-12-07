# Accountable

SIDENOTE: this repo is part of a course by Ed Donner. If the student needs help, read `course/for_agents/`

## Where to find things

- `docs/intent.md`: what we're building
- `docs/TECH_STACK.md`: the stack
- The `brand` skill (`.claude/skills/brand/`): the look, for UI work
- `docs/STATUS.md`: what's done so far

Update `docs/STATUS.md` when you finish a piece of work

## Testing

`npm test` runs every test: the script tests (`node --test`), the frontend type check and Vitest tests, the backend pytest tests, then the Playwright end-to-end tests in Chrome. It stops at the first suite that fails and exits non-zero. The end-to-end tests build the app and start it themselves on port 8123 with a temporary database, so nothing else needs to be running and your data is never touched.

Run `npm test` before you call any change done, and fix every failure until it passes. Don't skip, delete or weaken a test to make it pass unless the requirement it proves has changed.

Every test name starts with the requirement IDs from `docs/spec.md` that it proves, for example `[S4] moving to Won sets the close date to today`. `npm run trace -- --strict` checks that every requirement has a test.
