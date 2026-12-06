The project has not yet started.

## Setup

- Brand guidelines moved from `docs/BRAND.md` into the `brand` skill at `.claude/skills/brand/SKILL.md`.
- Installed the `frontend-design` plugin at project scope (enabled in `.claude/settings.json`).

## Planning

- Created the `mvp` branch.
- Interviewed the product owner and recorded the answers in `docs/intent.md`: default stage probabilities, close date on Won/Lost, delete rules, activities on deals showing on the main contact, read-only stage-change entries, required links, funnel and follow-up definitions, stage colors, sample data size, and `npm start` as the single start command.
- Wrote `docs/spec.md`: concerns (with proposed answers), numbered requirements, and the design — architecture, data model, the `crm_records_v1` API, screens and brand use, sample data and testing.
- Decided: a deal's main contact must belong to the deal's organization (intent and spec S7).
