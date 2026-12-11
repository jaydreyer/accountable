# Shell and light and dark mode

The top bar, addresses, error screens and the Light, Dark and System themes. Part of the Accountable spec: read [docs/spec.md](../spec.md) first, because its terms and [Not in Accountable yet](../spec.md#not-in-accountable-yet) apply here too.

## App shell

- **N1.** Once signed in, a top bar on every screen links to the five sections: Dashboard, Organizations, Contacts, Deals and Pipeline, and holds the search box (L1) and the user menu (U14). The app opens on the Dashboard. Signed out, every screen shows the sign-in screen instead (U1).
- **N2.** Every section and record has its own address, so refresh, back and forward all work.
- **N3.** The app is designed for light and dark mode at 1280px wide and up. There's no phone layout.
- **N4.** Opening a record that no longer exists shows "This deal no longer exists" (or the matching word) with a link back to its section. So does an address that couldn't be a record, such as `/deals/abc`. An unknown address shows "This page no longer exists" with a link to the Dashboard, and keeps the top bar.
- **N5.** If the backend can't be reached, the app says so and says to check the internet connection and that Accountable is still running. It never shows a blank screen.
- **N6.** If a screen's data can't be read for any other reason, the screen says so and offers Try again. What's already showing stays, and a failed read never shows figures or an empty list as if they were real.
- **N7.** The user menu (U14) offers three themes, Light, Dark and System, on every signed-in screen, including the not-found pages. System follows the device's own light or dark setting, and changes the moment the device's setting does. Every section, chart, dialog, picker, tooltip, menu and message follows the theme at once, with no reload. Dialogs are modal, so the menu can't be opened while one is open.
- **N8.** The app opens in Light until another theme is chosen. The choice is remembered in this browser, not for the person, so it survives a refresh, a restart, signing out, and `npm run seed` or `npm run empty`, and the sign-in screen follows it too. If the browser can't store it, the menu still works for the visit and the app opens in Light next time, with no error. A remembered Dark, or System on a device set to dark, shows from the first paint, with no flash of light mode.

## Screen

A rounded bar in the panel color across the top holds the Accountable wordmark, set in Instrument Sans, then the five sections with icons and labels, then the search box (see [Search](search.md)), then today's date, and the user menu's button at the far right (see [the menu button](sign-in.md#the-menu-button-and-menu)). The current section is a Sea Green pill with Midnight text, in both modes.

The theme choice lives in that menu. The bar floats on the page background with space around it, so there's no line across the top of the page. There's no logo yet: `assets/accountable.jpg` is the course illustration.
