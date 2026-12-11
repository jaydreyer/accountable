# Visual design

Color tokens, stage colors, type, shapes, charts, motion, words and the chosen design. Part of the Accountable spec: read [docs/spec.md](../spec.md) first, because its terms and [Not in Accountable yet](../spec.md#not-in-accountable-yet) apply here too.

## Visual design

The brand skill is the source for all of this.

### Color tokens

Every color lives in `styles.css` as a token with a light value and a dark value. The light values are the ones the app has always had. The dark values come from the brand's dark surfaces: page `#04232E`, black panels and cards, and Sea Mist as ink. Ratios are against the panel and then the page of the same mode.

| Token | Light | Dark | Use |
|---|---|---|---|
| Page | `#F0F4F5` | `#04232E` | Page background |
| Panel | `#FFFFFF` | `#000000` | Panels, cards, the top bar, dialogs, pickers, tooltips, messages |
| Hover | `#F0F4F5` | `#0B2E3A` | Row hover, the hover tint on section links and the status filter, the highlighted option in a picker, the search list and the user menu, and the bar chart's hover band. Icon buttons hover to Panel instead, so they show against a hovered row. |
| Ink | `#073B4C` Midnight | `#CDD8DB` Sea Mist | All body text and headings (dark: 14.44:1, 11.24:1) |
| Muted ink | `#4A6B76` | `#8AA4AD` | Secondary text (light: 5.74:1, 5.19:1; dark: 7.99:1, 6.22:1, and 5.45:1 on Hover) |
| Primary | `#06D6A0` Sea Green, Midnight text | Same | Main buttons, current section |
| Avatar | `#FFC145` Marigold, Midnight text | Same | The user menu's button, with the initials in On bright fill |
| Sea Green text | `#047A5B` | `#06D6A0` | If Sea Green is ever needed as text (light: 5.33:1, 4.81:1; dark: 11.13:1, 8.66:1) |
| Marigold text | `#866522` | `#FFC145` | If Marigold is ever needed as text (light: 5.39:1, 4.86:1; dark: 12.97:1, 10.09:1) |
| Information | `#118AB2` Cerulean, white text | Same | Focus rings, stage-change entries, charts. A focus ring is 5.3:1 on a dark panel and 4.13:1 on the dark page. |
| Alert | `#EF476F` Raspberry, white text | Same | Delete buttons, charts |
| Small chip, Information | `#107FA4`, white text | Same | Negotiation chips (4.57:1) |
| Small chip, Alert | `#D23E62`, white text | Same | Late, Overdue and Lost chips, the connection message (4.56:1) |
| On bright fill | `#073B4C` Midnight | Same | Text on Sea Green, Marigold, Coral and the dark-mode Won fill, such as the current section, the primary button, chips and column headers. Ink would turn pale here in dark mode. |
| On strong fill | `#FFFFFF` White | Same | Text on Cerulean, Raspberry and the small chip shades |
| Late tint | `#FDECF1` | `#3A1422` | Late cards (light: Midnight 10.61:1, muted 5.05:1; dark: Sea Mist 11.08:1, muted 6.13:1) |
| Won fill | `#073B4C` Midnight, Sea Mist text | `#CDD8DB` Sea Mist, Midnight text | The Won stage everywhere, and the bar chart (8.3:1 either way) |
| Soft bar | `#839DA5` | `#5E7A84` | The bar chart's current month |
| Grid | `#E4ECEE` | `#1B3A45` | Chart grid lines, and the dividers in the user menu |
| Pill | `#F0F4F5` | `#1B3A45` | The funnel's percentage pills (dark: Sea Mist 8.31:1) |
| Slot | Sea Mist at 50% | `#1B3A45` | The pale slot that shows where a dragged card will land |
| Rule | `#CDD8DB` Sea Mist | `#8AA4AD` | The underline under text links, which turns to ink on hover, the funnel's dotted leader lines, and the scrollbars of the dashboard's lists |
| Label halo | None | `#000000` | The outline around the revenue chart's money labels |
| Float edge | None | `#1B3A45` | A 1px edge round the pickers, the search list and the user menu, because their shadow can't show on a black panel |
| Backdrop | Midnight at 40% | Black at 60% | Behind dialogs |
| Shadow | Midnight at 18% to 24% | Black at 50% to 60% | The dragged card, dialogs, pickers, the search list, the user menu and chart tooltips |

Nothing names a color outside this table. In particular, Ink is never used as a fill, or as text on a bright fill, because it turns pale in dark mode: the Won stage and the bars use Won fill, text on bright fills uses On bright fill, and the backdrop has its own token.

### Stage, chip and chart colors

| Stage | Fill | Text on it |
|---|---|---|
| New | Sea Green `#06D6A0` | Midnight |
| Qualified | Marigold `#FFC145` | Midnight |
| Proposal | Coral `#F78C6B` | Midnight |
| Negotiation | Cerulean `#118AB2` | White |
| Won | Midnight `#073B4C` in light mode, Sea Mist `#CDD8DB` in dark | Sea Mist in light mode, Midnight in dark |
| Lost | Raspberry `#EF476F` | White |

A stage keeps its color everywhere, and in both modes. Won is the one stage that changes, because a Midnight fill would vanish on the dark page and black panels, so dark mode swaps its fill and text. Negotiation and Lost chips use the small chip shades above, and larger fills, such as the pipeline band, the funnel and the pipeline's column headers, use the colors in this table. Other sets of three follow the brand's trio:

| Set | Sea Green | Marigold | Coral |
|---|---|---|---|
| Contact status | Customer | Qualified | Lead |
| Activity type | Call | Email | Note |

Stage-change entries use Cerulean, which marks them as information.

### Type

The fonts are bundled through Fontsource, so they load from Accountable's own address (C2).

| Use | Font | Size and line height | Weight |
|---|---|---|---|
| Page title | Instrument Sans | 28/36 | 600 |
| Section heading | Instrument Sans | 16/24 | 600 |
| Body, table text | Instrument Sans | 14/20 | 400 |
| Label, chip | Instrument Sans | 13/18 | 600 |
| Dashboard summary line | Instrument Serif | 22/30 | 400 |
| Revenue won figure | JetBrains Mono | 52/60 | 500 |
| Other headline figures, column totals | JetBrains Mono | 24/30 | 500 |
| Board totals | JetBrains Mono | 20/26 | 500 |
| Card value | JetBrains Mono | 19/26 | 500 |
| Money, counts, dates in tables | JetBrains Mono | 13/20 | 400 |
| Probability and date on cards | JetBrains Mono | 12/18 | 400 |
| Chart axis | JetBrains Mono | 12/16 | 400 |

Numbers are always in JetBrains Mono, so columns of figures line up. Instrument Serif appears in one place only: the dashboard's summary line.

### Shapes

- Panels have a 16px radius, cards 10px, inputs and buttons 8px, and chips are fully round.
- Panels are in the panel color on the page background, with no outline and no shadow: white on `#F0F4F5` in light mode, black on `#04232E` in dark.
- There are no gradient fills, and no borders on one edge of a panel. There's no line across the top of the page.
- Late cards are marked by the chip and tint, never a colored edge.
- Pipeline columns are headed by a solid block in the stage color, never a colored bar or edge.
- Labels are in sentence case, not capitals. No text runs joined with middle dots, and no arrows added to link text.

### Charts

- **Line chart:** a 2px Midnight line over a solid Sea Green area that runs to the panel's left, right and bottom edges. Won is Midnight, and the fill brings in the brand's primary color without losing the line. The money axis sits inside the panel on the right, and the month labels sit on the fill, so they're Midnight in both modes. The money labels can sit on the fill or above it, depending on the figures, so they're in ink with a thin outline in the Label halo color: none in light mode, and black in dark mode, which keeps Sea Mist readable on Sea Green. The revenue figure sits at the top left on a backing in the panel color, so grid lines don't run through it. Dark mode keeps the Midnight line, because it always runs along the top of the Sea Green fill (6.4:1 against it). The current month's dot is Midnight with a ring in the panel color.
- **Line's current month:** the last segment is dashed, so an unfinished month doesn't look like a fall in sales.
- **Bar chart:** thin bars in Won fill with 4px rounded tops: Midnight in light mode, Sea Mist in dark. The current month is a softer shade of the same color, nearer the panel, labeled "so far".
- **Sales funnel:** stacked segments narrowing from top to bottom, in stage colors, with 2px gaps and softly rounded corners. The top edge of each segment is as wide as the value that reached it, and the last segment tapers a little further so the shape ends in a neat spout. Each stage name sits inside its segment in the stage's text color. Its full value sits to the right in ink, joined by a dotted leader line in the Rule color. The percentage carried forward sits in a pill, in the Pill color, level with the join between two stages, because it describes the step between them. Build it with Recharts' `FunnelChart` and a custom `shape`.
- **Pipeline band:** compact blocks, 76px tall, sized by value with 2px gaps. A small stage keeps a minimum width so its label still fits.
- **All charts:** one axis per chart, so revenue and deal count are never on the same one. Faint horizontal grid lines only, in the Grid color. Direct labels on the current month only, which is usually the highest in the sample data. Text is in ink, never the series color. Each chart has a hover tooltip, on the panel color.
- **Money on axes:** shortened with the currency, such as `$40k` and `$1.2M`.

### Motion

The revenue line and its fill draw in once on load. Cards slide apart while one is dragged, and settle into place when dropped. Dialogs fade in quickly. Switching theme, including when System follows the device, is instant, with no fade. Nothing else moves, and all of it stops under reduced motion.

### Words

Plain business English, short labels, no exclamation marks.

| Where | Text |
|---|---|
| Buttons | Add deal, Save deal, Delete deal, Log activity |
| Messages | Deal saved. Deal deleted. |
| Errors | Enter a name. Choose an organization. |
| Empty table | No deals yet. Add the first one. |
| Empty funnel | Deals will show here once you've added some. |
| Empty follow-ups | No follow-ups due. |
| Connection lost | Can't reach Accountable. Check your internet connection, and that it's still running. |
| Menu button | Your account |
| Menu | Theme, Light, Dark, System, Sign out |
| Sign-in screen | Sign in. Email. Password. People are added by whoever runs Accountable. |
| Sign-in errors | Email or password is wrong. Can't reach the sign-in service. Check your internet connection. |
| Signed out by the server | Sign in first. |
| Search box | Search |
| Search with no matches | No matches for "harb". |
| Search, more matches | Search all contacts for "harb" |
| Who added it | Added by Alex Rivera on Oct 31, 2026. Last changed by Jordan Lee on Nov 2, 2026. |
| Records nobody added | Sample data, added Oct 31, 2026 |
| Failed read | Couldn't load this. |
| Failed read, with something already showing | Couldn't refresh this, so it may be out of date. |
| Delete dialog | Delete Harbor & Pine? Its 4 contacts and 3 deals will stay, with no organization. This can't be undone. |

Money always carries its currency, as in `$48,000`. Dates read `Oct 31, 2026`, and times read `Oct 31, 3:20 PM`.

## Chosen design

The project owner compared three mockups and chose:

- **Mockup 2, Work desk:** the page shell and the dashboard.
- **Mockup 3, Deal wall:** the style of the pipeline board.
- **A new top-down sales funnel** in place of Mockup 2's funnel bars, in the style common in sales CRMs.

`docs/mockups/4-chosen-design.html` brings these together, with `4-chosen-design-dashboard.png` and `4-chosen-design-pipeline.png` beside it. The app is built to it, and new screens follow its shell, colors and type. Mockups 1 to 3 stay in the folder as a record of the options, and aren't a reference.

There's no mockup of the sign-in screen, the search list or the user menu. They follow the chosen design's shell, colors and type, as described in [Sign-in](sign-in.md#design) and [Search](search.md#design).

There's no dark mockup. Dark mode keeps the chosen design's layout, type and shapes, and takes its colors from the dark column of [the color tokens](#color-tokens).

The figures in the mockups come from `docs/mockups/shared.js` and are examples. The app's sample data follows M1 to M5.
