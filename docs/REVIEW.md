# Review policy

Every change is reviewed against this policy before it merges. The reviewer reports its findings and doesn't change any code.

## Passes

Make a separate pass over every change for each of these:

- **Bugs:** the code does what it's meant to, including when something goes wrong.
- **Security:** no secrets or personal data are exposed, and nobody can do what they shouldn't.
- **Matches the spec and plan.md:** the change does what `docs/spec.md`, the area files in `docs/specs/` it touches and the current change's `docs/changes/<branch name>/plan.md` say, with nothing missing and nothing extra. If the change alters what Accountable does, the area files it affects, and `docs/spec.md` when its summary, terms or index no longer match, are updated in the same change.
- **Follows STANDARDS.md:** the change keeps to `docs/STANDARDS.md`, and anything it won't accept is reported.
- **Described by the spec:** flag any code whose behavior neither `docs/spec.md` nor its area files in `docs/specs/` describe, whether this change added it or it was already there. Use the index in `docs/spec.md` to find the area file for the code.

## Important

An Important finding must be fixed before the change merges. A finding is Important if the change breaks behavior that should work, leaks data or breaks a rule in AGENTS.md.

## Nits

A nit is a small point, such as style or naming, that doesn't block the merge. Report at most five per review.
