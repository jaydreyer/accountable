# Sign-in, people and the user menu

Signing in and out, who can use Accountable, the record of who added and last changed each record, and the menu under your initials. Part of the Accountable spec: read [docs/spec.md](../spec.md) first, because its terms and [Not in Accountable yet](../spec.md#not-in-accountable-yet) apply here too.

## Requirements

### Signing in

- **U1.** Signed out, every address shows the sign-in screen in place of the page, with no top bar. After signing in, the page at that address opens, so a link someone shared still lands where it points.
- **U2.** The sign-in screen asks for an email and a password, and signs in through Supabase Auth. There's no sign-up, magic link, password reset or sign-in with Google. People are added in Supabase's dashboard, and a line under the button says so.
- **U3.** A wrong email or password says "Email or password is wrong." without saying which. If Supabase can't be reached, the screen says "Can't reach the sign-in service. Check your internet connection." What was typed stays, apart from the password.
- **U4.** Signing in is remembered in this browser, across a refresh and a restart, until the person signs out. The session renews itself while the app is open, so nobody is signed out in the middle of their work. If renewing fails for a reason that may pass, such as no connection, the session is kept and the request fails with "Can't reach the sign-in service. Check your internet connection.", so it can be tried again.
- **U5.** If the session ends anyway, for example because the person was removed in Supabase, the sign-in screen shows at the same address once the backend refuses a request. The backend checks tokens without asking Supabase, so the access token the browser already holds keeps working until it runs out, at most an hour later, and renewing it then fails. Anything typed into an open dialog is lost.
- **U6.** Signing out ends the session, clears everything the app holds in memory about the team's records, and shows the sign-in screen. A reply that arrives after signing out, to a request the last person sent, is thrown away, and can neither show its records to the next person nor sign them out. The theme choice stays, because it belongs to the browser.
- **U7.** Every API route refuses a request with no valid token with 401 and "Sign in first.", and the app then shows the sign-in screen. The backend takes the person from the token and never from anything else in the request.

### People

- **U8.** Everyone who can sign in can do everything: there are no roles or permissions.
- **U9.** A person's name is the display name in their Supabase user metadata if it's set, otherwise their email. Their initials come from the same: the first letters of the first and last words of the name, or, with no name, the first letter of the email and the letter after its first dot, dash or underscore before the @, if there is one. `jay.dreyer@example.com` gives JD, and `sam@example.com` gives S.
- **U10.** A person who is removed in Supabase can no longer sign in, and is signed out within the hour (U5), but the records they added keep showing their name.

### Who added it

- **U11.** Each organization, contact, deal and activity records who added it and who last changed it, taken from the signed-in person. A change made as a side effect counts too: winning a deal records the person who moved it as the last to change the main contact, and deleting an organization or contact records the person who deleted it as the last to change each contact and deal it was taken off.
- **U12.** Every record page shows who added the record and when, and who last changed it and when, if that's different from when it was added. Every activity on a timeline shows who added it.
- **U13.** Records nobody added, such as the sample data, show "Sample data" in place of a name.

### The user menu

- **U14.** At the far right of the top bar, a round button holds the signed-in person's initials. It opens a menu that shows their name and email, then the theme choice, Light, Dark or System, then Sign out. See N7 and N8 for the theme.
- **U15.** The menu works by keyboard: Enter or Space opens it, the arrow keys move through it, Enter chooses, and Escape closes it and returns focus to the button.

## Design

### The sign-in screen

```
                 +-------------------------------------+
                 | Accountable                          |
                 |                                      |
                 | Sign in                              |
                 | Email     [                       ]  |
                 | Password  [                       ]  |
                 |                                      |
                 | [            Sign in             ]  |
                 | People are added by whoever runs     |
                 | Accountable.                         |
                 +-------------------------------------+
```

One panel, 400px wide, centered on the page background, in the panel color with a 16px radius, like every other panel. The wordmark sits at its top in Instrument Sans, then "Sign in" as a page title, then the two fields with their labels above them, then the Primary button across the panel's width. The note under the button is in muted ink at body size. Errors appear above the button in the same style as form errors (F2). The screen follows the theme remembered in this browser, so it's dark in dark mode, and it has no menu of its own. The email field is focused when the screen opens, and Enter in either field signs in. While signing in, the button reads "Signing in" and can't be pressed again.

### The menu button and menu

The button is a 32px circle in Marigold with the initials in On bright fill, set in the label style. Marigold keeps it apart from the current section's Sea Green pill. Its label for screen readers is "Your account", and its tooltip is the person's name. It's reached by keyboard like any other control and gets the usual focus ring.

The menu is a Radix dropdown menu on the panel color, with the Shadow token and an 8px radius, opening under the button and aligned to its right edge:

```
+------------------------------+
| Alex Rivera                  |
| alex@accountable.test        |
|------------------------------|
| Theme                        |
|   Light                      |
|   Dark                    ✓  |
|   System                     |
|------------------------------|
| Sign out                     |
+------------------------------+
```

The name is in ink at body size and the email under it in muted ink, with the email in JetBrains Mono because it's an identifier. "Theme" is a label in muted ink, and the three choices are radio items, with a check beside the one chosen. The highlighted item uses the Hover token. Dividers are 1px lines in the Grid color. Dialogs are modal, so the menu can't be opened while one is open.

### How the backend knows who's signed in

The browser signs in with `@supabase/supabase-js`, using only `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY`. supabase-js keeps the session in the browser's storage and renews it before it runs out. Every API request carries the current access token in an `Authorization: Bearer` header. The app uses no cookies, so another website can't make the browser send a signed-in request.

On every request, the backend checks the token's signature against the public keys Supabase publishes at `SUPABASE_URL/auth/v1/.well-known/jwks.json`, and checks that it hasn't expired, that its issuer is `SUPABASE_URL/auth/v1`, and that its audience and role are `authenticated`. It never asks Supabase whether the session is still open, so a token stays good until it expires, Supabase's default being an hour (U5). It keeps the keys in memory and fetches them again when a token names a key it doesn't have, at most once a minute, counting a fetch that failed. A token whose key is already in hand never waits on a fetch. If it can't fetch them, it answers 503 with "Can't check your sign-in right now.", which the app shows as a failed read (N6). The person is the token's `sub`, with their email and display name from its `email` and `user_metadata` claims.

The backend keeps a `users` table of everyone who has signed in, so it can show other people's names. It writes a person's row the first time they make a request, and again only when their name or email has changed. Each record's `created_by` and `updated_by` point at this table, and a blank one shows "Sample data" (U13).

`GET /api/me` returns the signed-in person's id, name, email and initials, worked out in one place in the backend (U9), and the menu shows those.

### Test sign-in

The end-to-end tests, `npm run dev:local` and ui-check sign in without anyone's real password and never reach Supabase. When `ACCOUNTABLE_TEST_SIGN_IN` is set, the backend also serves a stand-in for the parts of Supabase Auth that supabase-js uses, under `/test-auth/auth/v1/`: signing in with a password, renewing and ending a session, reading the user, and the public keys. It signs its tokens with a key it makes when it starts, and `SUPABASE_URL` points the browser and the backend's token check at it, so everything else runs exactly as it does against Supabase. Vite passes `/test-auth` to the backend as it does `/api`.

The stand-in knows two made-up people, listed with their made-up password in `e2e/people.json`: Alex Rivera, `alex@accountable.test`, with a display name, and `jordan@accountable.test`, with none, so the email fallback is tested too. The backend refuses to start with `ACCOUNTABLE_TEST_SIGN_IN` set if `DATABASE_URL` is set or it's running on Render, so the stand-in can never sit in front of the team's data.
