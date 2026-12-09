# Improve the harness

Run this at Deploy, after the review fixes and before the merge.

1. Look at what went wrong on this change: the review's findings, what the person corrected and what the checks caught, including checks that failed while the agent was working. Add each one to [the mistakes seen](#mistakes-seen) below as one line, with the branch, in general terms, so the next change can be compared with it.
2. For a mistake that has happened twice, which means it already has a line below, add the correction to AGENTS.md or docs/REVIEW.md, or suggest a change to docs/STANDARDS.md for the person to make. If a tool can catch it, add it to the checks instead. Mark its line with what was done.
3. Remove anything out of date: in AGENTS.md, docs/REVIEW.md and docs/STATUS.md, check each "still open" item and each claim about the project against the code before keeping it.
4. Improve this file, so that the next round makes a better change. Keep this as the last step.

## Mistakes seen

Count a mistake as happened before only if it's the same kind of mistake, not just the same area of the code.

- `dark-mode`: a test checked the source text (token values in `styles.css`) and passed while the browser showed something else, because Tailwind copies `@theme` shadow values into the `shadow-…` classes. Caught by review. Fixed with an end-to-end check of the computed style.
- `dark-mode`: an end-to-end assertion compared a whole computed `box-shadow` and failed, because Tailwind adds empty ring layers in front. Caught by `npm test`.
