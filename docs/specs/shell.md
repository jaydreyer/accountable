# Shell and light and dark mode

The top bar, addresses, error screens and the light and dark mode. Part of the Accountable spec: read [docs/spec.md](../spec.md) first, because its terms and [Not in Accountable yet](../spec.md#not-in-accountable-yet) apply here too.

## App shell

- **N1.** A top bar on every screen links to the five sections: Dashboard, Organizations, Contacts, Deals and Pipeline. The app opens on the Dashboard.
- **N2.** Every section and record has its own address, so refresh, back and forward all work.
- **N3.** The app is designed for light and dark mode at 1280px wide and up. There's no phone layout.
- **N4.** Opening a record that no longer exists shows "This deal no longer exists" (or the matching word) with a link back to its section. So does an address that couldn't be a record, such as `/deals/abc`. An unknown address shows "This page no longer exists" with a link to the Dashboard, and keeps the top bar.
- **N5.** If the backend can't be reached, the app says so and says to check that Accountable is still running. It never shows a blank screen.
- **N6.** If a screen's data can't be read for any other reason, the screen says so and offers Try again. What's already showing stays, and a failed read never shows figures or an empty list as if they were real.
- **N7.** A button in the top bar switches between light and dark mode, on every screen, including the not-found pages. Every section, chart, dialog, picker, tooltip and message follows the mode at once, with no reload. Dialogs are modal, so the button can't be pressed while one is open.
- **N8.** The app opens in light mode until dark mode is chosen. The choice is remembered in this browser, so it survives a refresh, a restart and `npm run seed` or `npm run empty`. If the browser can't store it, the button still works for the visit and the app opens in light mode next time, with no error. A remembered dark mode shows from the first paint, with no flash of light mode.

## Screen

A rounded bar in the panel color across the top holds the Accountable wordmark, set in Instrument Sans, then the five sections with icons and labels, then today's date, and the mode button at the far right. The current section is a Sea Green pill with Midnight text, in both modes.

The mode button is an icon button the size of the section links: a moon in light mode and a sun in dark mode, in muted ink, with the same hover tint as the sections. Its label for screen readers and its tooltip are "Dark mode", and it reports whether dark mode is on, so a screen reader hears it as a switch. It's reached by keyboard like any other control. Apart from this button, light mode looks exactly as it did before dark mode existed. The bar floats on the page background with space around it, so there's no line across the top of the page. There's no logo yet: `assets/accountable.jpg` is the course illustration.
