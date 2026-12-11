# Decisions

They cover every area. Part of the Accountable spec: read [docs/spec.md](../spec.md) first, because its terms and [Not in Accountable yet](../spec.md#not-in-accountable-yet) apply here too.

These are the decisions the project owner has made where the product could have gone more than one way.

## Agreed

1. **Six stages, five brand colors: the stages keep the brand's order.** New is Sea Green, Qualified is Marigold, Proposal is Coral and Negotiation is Cerulean. Lost takes the fifth color, Raspberry, and Won is Midnight. The colors can't carry meaning alone: the chart validator puts Marigold and Coral just under its line for telling colors apart (14.5 against 15), and Sea Green, Marigold and Coral are all below 3:1 on white. So every stage color in this spec has the stage's name beside it.
2. **Small chips use slightly darker Raspberry and Cerulean.** White text on the brand colors is 3.62:1 and 3.96:1, below the usual 4.5:1 minimum for small text. Small chips use `#D23E62` and `#107FA4` instead, which reach 4.5:1 and look almost the same. This is an agreed exception to the brand, for small chips only. See [the color tokens](visual-design.md#color-tokens). The pipeline band, the funnel, the pipeline's column headers and the delete buttons keep the exact brand colors, so small white text on their Cerulean and Raspberry fills stays at 3.96:1 and 3.62:1.
3. **No undo on the pipeline.** It isn't needed yet. Dropping a card on Won replaces the expected close date and any hand-set probability, and makes the main contact a customer. Dragging it back restores none of these, but a message after the drop says exactly what changed.
4. **No backups or export.** The team's records live in Supabase, and Accountable makes no copies of them. What Supabase keeps depends on its plan. The two wipe commands name the database, show what will be lost and require typing `yes`. With `npm run dev:local`, everything lives in `data/accountable.db`, so `git clean -x`, deleting the folder or losing the laptop loses it, and `docs/STATUS.md` explains that copying the file is the backup.
5. **Windows and Linux stay untested for now.** The same command is meant to work on Mac, Linux and Windows. The code avoids anything platform-specific, but it has only been run on a Mac, so the other two are unproven until someone tries them.
6. **Chrome only for now.** It's the one supported and tested browser. Safari and Firefox may work, but nobody will have checked.
7. **The project owner checks the five answers by hand.** The end-to-end tests prove each answer to [the problem](../spec.md#the-problem) is within two clicks of the dashboard, and the project owner checks that someone new can find them with no instructions.
8. **The theme is a choice made in the app, and kept in the browser.** The choice is Light, Dark or System, and Light is the default. It lives in the browser's own storage, not the database or the person's account, so `npm run seed` and `npm run empty` leave it alone, it stays after signing out, and another browser starts in Light. System follows the device's own setting.
9. **Dark mode uses the brand's dark surfaces and keeps decision 2's exceptions.** The page is `#04232E` and panels are black, as the brand sets out, with Sea Mist ink. The stage colors stay as fills. Midnight would vanish on these surfaces, so where Midnight is a fill (the Won stage, the bar chart) dark mode uses Sea Mist with Midnight text instead. The pipeline band, the funnel, the pipeline's column headers and the delete buttons keep the exact brand fills in both modes. Everything else reaches 4.5:1. See [the color tokens](visual-design.md#color-tokens).
10. **A small team shares one Accountable on the web.** It runs on Render's free plan with its data in Postgres on Supabase, and everyone signs in with an email and password through Supabase Auth. Everyone can do everything. People are added in Supabase's dashboard, with sign-ups turned off. The records in an existing `data/accountable.db` aren't moved: Supabase starts with the sample data.
11. **`npm run dev` works on the team's data.** It uses the Supabase database in `.env`, and so do `npm run seed` and `npm run empty`, which name the database and say it's the whole team's before asking for `yes`. `npm run dev:local` is the way to try things without touching it.
12. **A person is shown by name, or by email if they have none.** The name is the display name in their Supabase user metadata. Records nobody added, such as the sample data, show "Sample data".
13. **The top-bar search finds records by name only.** It shows up to 5 of each kind as you type, grouped by kind, and the tables keep their own search boxes for everything else.

## Worth knowing

14. **The fonts come from npm packages, not Google Fonts.** The brand skill says Google Fonts. The packages hold the same fonts, so they look the same, load from Accountable's own address and work offline with `npm run dev:local`.
15. **The stable drag-and-drop package has gone quiet.** `@dnd-kit/core` was last released in December 2024, though it's still by far the most used, at about 40 million downloads a week. Its successor, `@dnd-kit/react`, is active but still at 0.5.3. This spec uses the stable package, whose React range covers React 19.
16. **The Won and Lost columns only get longer.** One could reach hundreds of cards. Every deal stays on the board, each column scrolls by itself, and a test drags cards at the 500-deal limit.
17. **Render's free plan sleeps.** A service with no visits for 15 minutes stops, and the next visit waits about a minute for it to start again. Supabase's free plan also pauses a project that goes unused for long enough, and it has to be restarted in Supabase's dashboard. Both are fine for a small team trying Accountable out, and both go away on a paid plan.
18. **Postgres is only proven by hand.** The tests keep their own SQLite databases and CI has no secrets, so the migrations and queries meet Postgres only when the project owner runs `npm start` against Supabase before each merge. Everything goes through SQLAlchemy Core, and search matches in Python, to keep the two the same.
19. **Today depends on where the backend runs.** Render's computers keep UTC, so without the `TZ` setting a deal won in a US evening would get tomorrow's date. `TZ` holds the team's time zone, `America/Chicago`, and `render.yaml` sets it.

## Smaller calls

Say if you want any of these changed.

- Automatic stage-change entries can't be edited or deleted. They go only when their deal is deleted.
- A reopened deal keeps its close date, so it shows as late from the next day until someone sets a new date.
- A won or lost deal's close date can't be in the future, because its revenue would then be missing from the dashboard.
- A deal added straight into Won counts as a win, so its main contact becomes a customer. It gets no stage-change entry because nothing moved.
- The Won and Lost columns show their deal count and total value, but no expected revenue, because it would just repeat the value or show zero.
- Moving a deal to another stage from anywhere but the board puts it at the top of the new column. New deals go there too.
- Deal values are whole dollars, which keeps every total exact.
- The organization and contact pickers can add a missing record without leaving the form. Required links would otherwise mean cancelling a half-filled form to go and add it.
- The deal form narrows main contacts to the chosen organization, but nothing forces a match, because people change companies.
- A timeline follows the deal: changing a deal's main contact moves its entries to the new contact's timeline.
- Moving a deal to Qualified doesn't change the contact's Qualified status. They share a word and nothing else. Only Won changes a contact's status.
- The dashboard covers the last 12 months with no date filter, and the funnel covers every deal there has ever been.
- This month's figures sit beside last month's instead of showing a percentage change. Early in a month, any percentage would look like a collapse.
- The Stage column sorts in pipeline order, and the Status column sorts Lead, Qualified, Customer.
- Overdue follow-ups list oldest first.
- An activity's contact or deal can't be changed once it's logged, so the activity form needs no contact-or-deal picker.
- Sample Won and Lost columns start newest first.
- `npm test` runs the end-to-end tests on several workers, chosen from the machine's cores and memory. This one is the project owner's own call, so the suite can be run often.
- At 500 deals, a task of up to about 250ms while dragging counts as smooth, so that cards can slide apart during a drag. This one is the project owner's own call.
- The dashboard's won figures link to Deals showing Won deals only. Deals has no stage filter of its own, so this one only shows after following those links, with a button to show every stage.
- Moving between open stages in the deal form leaves the close date alone, including one that's just been typed. A trip through Won or Lost and back restores it.
- Leaving the When box untouched keeps an activity's exact time. The box only holds minutes.
- The last save wins when two people edit the same record at once. Nothing warns either of them.
- Other people's changes show when the window regains focus or on a refresh. Nothing updates live.
- Stage-change entries don't show who moved the deal. The deal's "Last changed by" does, until the next change.
- Who added a record shows on its page and on timelines, not in the tables, on pipeline cards or on the dashboard.
- Signing out signs out this browser only.
- Records added before sign-in existed, in a local file, show "Sample data", because nobody is recorded against them.
