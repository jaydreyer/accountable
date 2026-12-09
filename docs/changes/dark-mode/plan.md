# Plan: dark mode

This plan turns the dark mode parts of `docs/spec.md` into build work. IDs such as N7 are the spec's requirements. The intent wins over the spec and the spec wins over this plan, The [spec corrections](#spec-corrections) below were approved by the project owner and are already made in the spec.

The work is all in the frontend. The backend, the database and the API don't change, and there are no new dependencies: Tailwind 4 already supports colors that change under a selector, Sonner's `Toaster` already takes a `theme` prop, and lucide-react already has the moon and sun icons.

## Files that change

### Documents

| File | Change |
|---|---|
| `docs/spec.md` | The corrections below, already made |
| `docs/STATUS.md` | Updated after each phase |
| `docs/changes/dark-mode/` | `dashboard-light.png`, `dashboard-dark.png`, `pipeline-light.png`, `pipeline-dark.png`, at 1440 by 900, in Phase 4 |

### Frontend

| File | Change |
|---|---|
| `frontend/index.html` | A short inline script in `<head>` that reads `accountable-mode` from the browser's storage and sets `data-theme="dark"` on `<html>` before anything paints. It catches a storage error and leaves light mode. |
| `frontend/src/styles.css` | The `@theme` block keeps every token with its light value. `[data-theme="dark"]`, in the base layer, redefines the tokens that change and sets `color-scheme: dark`, so the Tailwind utilities pick up the dark values with no second set of names. New tokens: `hover`, `won`, `on-won`, `on-bright` (Midnight in both modes), `on-strong` (white in both modes), `pill`, `slot`, `rule`, `backdrop`, `label-halo`, and the four shadows. `.btn-primary`, `.btn-danger` and `link` use tokens only. An unlayered rule points Sonner's own dark palette at the panel, ink and grid tokens. |
| `frontend/src/lib/mode.ts` | New. The storage key, `readMode()`, `saveMode()`, and `useMode()`, which holds the mode, sets `data-theme` and saves it. Reading or saving never throws: a storage error means light mode, and the switch still works for the visit (N8). |
| `frontend/src/components/ModeButton.tsx` | New. The icon button: moon in light mode, sun in dark, label and tooltip "Dark mode", `aria-pressed` set to whether dark mode is on. |
| `frontend/src/components/Shell.tsx` | Adds the button after the date. Passes the mode to Sonner's `Toaster` as `theme`, so light messages keep Sonner's own look and dark ones take the tokens from `styles.css`. The current section uses `on-bright` text and the hover uses `hover`. |
| `frontend/src/components/Chip.tsx` | `midnight` becomes `won`. Bright fills take `on-bright`, and Cerulean and Raspberry fills take `on-strong`. |
| `frontend/src/components/ConfirmDelete.tsx`, `FormDialog.tsx`, `RecordPicker.tsx` | Shadow and backdrop tokens in place of `rgba(7,59,76,…)` and `bg-ink/40`. The picker's highlighted option uses `hover` in place of `bg-page`. |
| `frontend/src/components/ConnectionMessage.tsx` | `on-strong` in place of `text-white` |
| `frontend/src/components/DataTable.tsx` | Row hover uses `hover` |
| `frontend/src/crm/Timeline.tsx` | Type icons take `on-bright` or `on-strong` |
| `frontend/src/crm/board/Column.tsx` | Won header uses `won` and `on-won`. Bright headers take `on-bright`. The drop slot uses `slot` in place of `bg-sea-mist/50`. |
| `frontend/src/crm/board/DealCard.tsx` | The drag shadow token |
| `frontend/src/crm/charts/stageColors.ts` | Won uses `won` and `on-won`. Bright stages take `on-bright` and white becomes `on-strong`. |
| `frontend/src/crm/charts/RevenueChart.tsx` | The line and the current month's dot stay Midnight through `on-bright`, and the dot's ring becomes the panel color. The month labels always sit on the Sea Green fill, so they use `on-bright`. The money labels can sit on the fill or the panel, so they use ink with a `label-halo` outline, which is invisible in light mode and black in dark. |
| `frontend/src/crm/charts/DealsWonChart.tsx` | Bars use `won`, and the current month uses `bar-soft`. The hover band uses `hover`. |
| `frontend/src/crm/charts/SalesFunnel.tsx` | The percentage pill uses `pill`, and the leader lines use `rule` |
| `frontend/src/crm/charts/ChartTooltip.tsx` | The tooltip shadow token |
| `frontend/src/crm/pages/Dashboard.tsx` | List scrollbars use `rule`. The revenue figure's backing is already `bg-panel`. |
| `frontend/src/crm/pages/Contacts.tsx` | The status filter's current option takes `on-bright`, and its hover uses `hover` |
| `frontend/src/lib/mode.test.ts`, `components/ModeButton.test.tsx`, `src/tokens.test.ts` | New unit tests, listed under [Proof](#proof) |
| `frontend/src/layout.test.ts` | New rules on where colors may be written |
| Existing unit tests that name a color class, such as `charts.test.tsx` and `board.test.tsx` | Updated to the new token names only |

### End-to-end tests

| File | Change |
|---|---|
| `e2e/mode.spec.ts` | New, see [Proof](#proof) |
| `e2e/helpers.ts` | `turnOnDarkMode(page)`, which clicks the button and waits for `data-theme` |
| `e2e/quality.spec.ts` | The console walk and the focus ring check also run in dark mode |

### Spec corrections

A close read of the code against the spec found these. The project owner approved them, and they're made in `docs/spec.md`.

1. **Text on bright fills stays Midnight in both modes.** Ink turns to Sea Mist in dark mode, which would put 1.3:1 text on Sea Green. The token table gets two rows that are the same in both modes: "On bright fill", Midnight, for text on Sea Green, Marigold, Coral and the dark Won fill; and "On strong fill", white, for text on Cerulean, Raspberry and the small chips.
2. **The funnel's pill is Page in light mode, not Sea Mist at 50%.** Sea Mist at 50% is the pipeline's drop slot. The Pill row's light value becomes `#F0F4F5`, and a new Slot row has Sea Mist at 50% in light and `#1B3A45` in dark.
3. **Link underline becomes Rule.** Sea Mist also draws the funnel's leader lines and the dashboard lists' scrollbars. One Rule token covers all three, with the same values.
4. **Hover is for rows, section links and the status filter.** Icon buttons already hover to Panel, which shows against a hovered row. They keep doing that, so light mode stays the same.
5. **N7 loses "nothing typed into an open form lost".** Dialogs are modal, so the mode button can't be reached while a form is open.
6. **The revenue chart's month labels sit on the fill, so they're Midnight in both modes.** The line chart bullet says so.

## Order of work

Each phase ends with `npm run check:quick` passing and `docs/STATUS.md` updated. Phase 4 ends with the full `npm run check`.

### Phase 1: tokens, with light mode unchanged

1. Before touching code, take a full-page screenshot of every screen in light mode at 1440 by 900 (the dashboard, the three tables, one record page of each kind, the pipeline, an open deal form, a delete dialog, an open picker, a message and the not-found page). Keep these in the session's scratch folder. They're for comparison, not for the repo.
2. Restructure `styles.css` so every color is a token, add the new tokens with their light values only, and move every color in the [files above](#frontend) onto a token. No dark values yet.
3. Add the layout rules and the light half of `tokens.test.ts`.
4. Take the same screenshots again and compare them pixel by pixel with step 1. Any difference is a bug in this phase. Phase 1 ships nothing a person can see.

### Phase 2: the switch

1. `lib/mode.ts` with its unit tests.
2. The inline script in `index.html`, using the same key.
3. `ModeButton` in the shell, and the `Toaster` theme.
4. The dark values in `styles.css`, as the spec's token table gives them, with `color-scheme: dark`.
5. `e2e/mode.spec.ts`, apart from the contrast walk.

At the end of this phase dark mode works but hasn't been looked at screen by screen.

### Phase 3: every screen in dark mode

1. Walk every screen and action in dark mode at 1440 by 900 and 1280 by 720, comparing with the spec's tokens: tables, record pages, the pipeline during a drag, the dashboard's charts and their tooltips, dialogs, pickers, messages, the date boxes' own pickers and the scrollbars.
2. Fix what's found by changing which token a component uses, never by adding a color.
3. The dark half of `tokens.test.ts`, the contrast walk in `mode.spec.ts`, and the dark runs in `quality.spec.ts`.

### Phase 4: finish

1. Save the four screenshots in `docs/changes/dark-mode/`, taken from the running app with the sample data.
2. The by-hand check the spec describes, in both modes, including a restart and `npm run seed` while dark mode is on.
3. `npm run check`, then `docs/STATUS.md`.

## Risks

1. **Ink is used for text on bright fills.** Several places set no text color on Sea Green and inherit ink, such as the current section and the status filter, so they'd turn pale in dark mode. *Mitigation:* spec correction 1, an explicit `on-bright` everywhere a bright fill is, and the contrast walk in `mode.spec.ts`, which finds any that are missed.
2. **A flash of light mode in development.** Under `npm run dev`, Vite delivers the CSS through JavaScript, so the page can paint before `styles.css` arrives, whatever `data-theme` says. *Mitigation:* measure it in Phase 2 with a slowed-down module request. If a flash shows, `index.html` gets one inline background color for `[data-theme="dark"]`, and a layout test keeps it equal to the Page token. That would be the only color outside `styles.css`, so the project owner is asked first. *Result:* measured in Phase 3 over three loads of the pipeline, the first paint came at or after the dark page color arrived, so no color was added to `index.html`.
3. **Light mode drifts.** Moving every color onto tokens could change a shade or an opacity without anyone noticing. *Mitigation:* the pixel comparison in Phase 1, and `tokens.test.ts`, which pins every light value.
4. **The storage key is written in two places**, `index.html` and `lib/mode.ts`, because the inline script runs before any module loads. *Mitigation:* a layout test fails if they differ.
5. **Sonner styles its own toasts.** Its `theme` prop switches its own light and dark palettes, which aren't the brand's, and its styles are unlayered. *Mitigation:* an unlayered rule in `styles.css` sets Sonner's own dark variables to the panel, ink and grid tokens. Light messages keep Sonner's look, as before.
6. **Native controls ignore the tokens.** Date and time boxes, their pop-up pickers and scrollbars are drawn by Chrome. *Mitigation:* `color-scheme: dark` under `[data-theme="dark"]`, checked by hand in Phase 3.
7. **The top bar gets one more control.** At 1280px it could crowd the date. *Mitigation:* the existing "no screen scrolls sideways" test runs at 1280 by 720, and Phase 3 looks at it.
8. **Each address keeps its own choice.** `localhost:5173` and `127.0.0.1:5173` are different origins to the browser. That's expected, and the tests rely on it: every Playwright test starts in a fresh context, so it starts in light mode.
9. **Coverage.** The new code is small and the unit tests below cover every branch of `mode.ts`, so the 80% floor holds.

## Proof

### Unit tests (Vitest)

`frontend/src/lib/mode.test.ts`

- Nothing stored reads as light.
- `dark` reads as dark, and any other stored value reads as light.
- Storage that throws on reading gives light, with nothing logged.
- Saving dark writes `accountable-mode` and sets `data-theme="dark"` on `<html>`. Saving light sets it back.
- Storage that throws on saving still changes `data-theme`, with nothing logged.

`frontend/src/components/ModeButton.test.tsx`

- In light mode the button is labeled "Dark mode", shows the moon and isn't pressed.
- Clicking it presses it, shows the sun and turns dark mode on. Clicking again turns it off.
- It works from the keyboard with Enter and Space.

`frontend/src/tokens.test.ts`, which reads `styles.css`

- Every light value is exactly the one the app had before this change, for every token that already existed.
- Every token has a light value and a dark value, and the dark ones match the spec's token table.
- Each text pair in the spec's table reaches its stated ratio in both modes: ink and muted ink on Panel, Page and Hover; Sea Green and Marigold text on Panel and Page; ink and muted ink on the late tint; `on-won` on `won`; `on-bright` on Sea Green, Marigold, Coral and Sea Mist; white on both small chip colors. The decision 2 exceptions are listed by name, so a new exception can't slip in.

`frontend/src/layout.test.ts`, new rules

- No file under `src/` apart from `styles.css` holds a hex color, `rgb(`, `rgba(`, or Tailwind's `white` or `black` color classes.
- No file uses `bg-ink`, `fill="var(--color-ink)"` on a shape, or `bg-ink/…`, because Ink isn't a fill.
- `index.html`'s inline script and `lib/mode.ts` use the same storage key.

### End-to-end tests (Playwright)

`e2e/mode.spec.ts`

- **Light by default.** A fresh browser opens the dashboard in light mode: no `data-theme="dark"`, the page is `#F0F4F5`, and the button isn't pressed.
- **The toggle works and is remembered.** Turning on dark mode changes the page to `#04232E` and the top bar to black, at once. After a reload it's still dark, and after turning it off and reloading it's light again. This is the intent's success criterion 2.
- **No flash.** With dark mode remembered, the request for `main.tsx` is held back, and the page is checked before it's released: `<html>` already has `data-theme="dark"`.
- **On every screen.** The button is in the top bar on the dashboard, each table, a record page of each kind, the pipeline and the not-found page, and works on each.
- **Storage that refuses.** With the browser's storage made to throw, the button still switches modes for the visit, the console stays clean, and a reload opens in light mode.
- **Seed and empty leave it alone.** With dark mode on, running `seed --yes` and then `empty --yes` through `dataCommand`, as `data.spec.ts` does, and reloading after each, still shows dark mode.
- **Charts, dialogs and messages follow.** In dark mode: the Won column header, the Won chip and the bars are Sea Mist; an open deal form and a delete dialog are black; an organization picker's list is black; a saved-deal message is black with Sea Mist text.
- **Contrast.** In dark mode, on the dashboard, a table, a record page, the pipeline and an open form, every visible piece of HTML text is checked against the nearest solid background behind it. Each one reaches 4.5:1, apart from the decision 2 exceptions, which are named.

`e2e/quality.spec.ts`

- The walk through every screen and main action logs no console errors, now in light and in dark mode.
- Every control, the mode button included, can be reached by Tab and shows a focus ring, in both modes.
- No screen scrolls sideways at 1280 by 720 with the new button in the top bar (the existing test, unchanged).

### By hand

- The Phase 1 pixel comparison shows no change in light mode apart from the button.
- Phase 3's screen-by-screen walk in dark mode, and Phase 4's full by-hand check in both modes, as the spec describes.
- The four screenshots are in `docs/changes/dark-mode/`. That's the intent's success criterion 3.
- `npm run check` passes. That's success criterion 1.
