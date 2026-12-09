# Intent: dark mode

## Problem

Accountable only has a light mode, and some people prefer a dark screen.

## Proposed outcome

A dark mode with a toggle on every page, across every section.

## Constraints

- Light mode stays the default, and the app remembers the choice in the browser's own storage, not the database. No backend change, and `npm run seed` and `npm run empty` leave it alone. Another browser starts in light mode.
- Light mode looks exactly as it does today, apart from the toggle.
- Colors stay in one place, as tokens, with no scattered overrides.
- The brand has no dark palette and there's no dark mockup, so plan.md proposes the dark colors, with their contrast ratios, and the project owner approves them before they're built. The dark page and panels come from Midnight, the stage colors stay as fills, and new dark shades appear only where Midnight would disappear, such as the Won stage, the revenue line and the bars.
- Text in dark mode meets the same contrast rules as spec.md, including the same agreed exceptions (decision 2): the pipeline band, the funnel, the pipeline's column headers and the delete buttons keep the exact brand fills. Everything else reaches 4.5:1.
- Charts, dialogs and messages follow the mode too.
- No new dependencies unless the plan makes the case for one.

## Not in this change

- Following the device's own dark mode setting.
- A layout for phones.

## Success criteria

1. npm run check passes.
2. A new end-to-end test proves that the toggle works and is remembered after a reload.
3. Screenshots of the dashboard and the pipeline in both modes are saved in docs/changes/dark-mode/.
