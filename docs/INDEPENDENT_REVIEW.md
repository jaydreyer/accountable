# Independent review of `multi-user`

Compared `0f1a62d` with `main` at `84431f4` using the merge-base diff. The review covered bugs, security, agreement with the spec and plan, coding standards, and behavior missing from the spec. The branch adds sign-in, shared Supabase data, search, and the user menu for a small sales team.

## Important findings

### 1. The SQLite upgrade can make old record links open different records

**Must fix · Confidence 5/5.** Migration `0003` rebuilds four tables. It retains their `AUTOINCREMENT` declarations but loses the saved sequence high-water marks. In a disposable database at revision `0002`, deleting the highest organization ID before upgrading let the next organization take the deleted ID. This breaks N4 and the data spec's ID guarantee. Preserve the sequence values across the rebuild through a SQLite helper in `db.py`. Add a migration test that deletes the highest ID before upgrading.

[Migration](../backend/accountable/migrations/versions/0003_people.py#L42) · [Existing test](../backend/tests/test_migrations.py#L202) · [Data spec](specs/data.md#L107)

### 2. Postgres cannot store the full supported deal-value range

**Must fix · Confidence 5/5.** The API accepts whole-dollar values up to $1 trillion. The migration and table definition use `Integer`, which Postgres stores as a signed 32-bit integer. Creating or updating a deal above $2,147,483,647 therefore fails on the shared database after passing validation. Widen the column through a migration and test the accepted maximum on Postgres.

[Initial migration](../backend/accountable/migrations/versions/0001_first_tables.py#L58) · [Table](../backend/accountable/crm/tables.py#L69) · [Validator](../backend/accountable/crm/schemas.py#L144)

### 3. The direct index response omits the built app's security headers

**Must fix · Confidence 5/5.** FastAPI serves `/index.html` through its generic asset branch. That response omits Content Security Policy, frame protection, the referrer policy, and HTML cache controls. The same document served through the SPA fallback gets those headers. Apply the HTML response policy to both paths and cover the direct index in the response-header test.

[Built frontend](../backend/accountable/main.py#L130) · [Quality spec](specs/quality.md#L24)

### 4. A pending deal move can put CRM records back into the cache after sign-out

**Must fix · Confidence 5/5.** Sign-out clears a query client reused by every session. A pending pipeline move retains its deal snapshot independently and can write it back when the move succeeds or fails. The next sign-in can render stale deals before a fresh read, contrary to U6. Give each session its own client and invalidate pending callbacks and snapshots at sign-out. Cover a move that settles after sign-out.

[Shared client](../frontend/src/App.tsx#L26) · [Move state and callbacks](../frontend/src/crm/queries.ts#L330) · [U6](specs/sign-in.md#L15)

### 5. A delayed 401 can sign out a newer session

**Must fix · Confidence 5/5.** The API reads a token when it sends a request and unconditionally signs out the current session on a 401. If a previous session's request returns 401 after someone signs in again, the new session is cleared and any open work is lost. Associate responses with the session that sent the request and act only if it is still current. Cover a delayed rejection across sign-out and sign-in.

[Token lookup](../frontend/src/lib/api.ts#L77) · [401 handler](../frontend/src/lib/api.ts#L101)

### 6. A temporary Auth outage can discard a recoverable session

**Must fix · Confidence 5/5.** When an access token has expired and its refresh temporarily fails, the installed Supabase client can return a session error while retaining the refreshable session in storage. `accessToken()` drops the error and sends the request anonymously. The healthy API replies 401, and the browser clears the recoverable session and unmounts open forms. Preserve the refresh error, surface a retryable failure, and clear the session only after a definitive rejection.

[Session lookup](../frontend/src/lib/session.ts#L51) · [Request and 401 handling](../frontend/src/lib/api.ts#L77) · [U4–U5](specs/sign-in.md#L13)

### 7. Reset and empty can delete records added after the confirmation preview

**Must fix · Confidence 5/5.** C4 requires the commands to show how many records will be lost, and C6 allows running them while the service is active. The CLI reads counts, waits for confirmation, and only then takes the write lock. A teammate can add a record during the prompt and have that record wiped despite its omission from the preview. A disposable local database confirmed the sequence. Revalidate the preview under the write lock and request fresh confirmation when it has changed. Keep the prompt outside the transaction.

[CLI](../backend/accountable/cli.py#L75) · [C4 and C6](specs/data.md#L29)

### 8. A failed user commit can block later CRM writes

**Should fix · Confidence 4/5.** `remember()` caches the user's details before the surrounding transaction commits. If a first insert is rolled back at commit, subsequent requests skip creating that user row in the same process. CRM creates and updates can then fail on their attribution foreign keys. Publish the cache entry only after the transaction succeeds and test a failed first commit followed by a successful retry.

[User cache and transaction](../backend/accountable/users.py#L106)

### 9. Deleting a linked record leaves incorrect attribution on surviving records

**Should fix · Confidence 5/5.** Deleting an organization clears links on contacts and deals. Deleting a contact clears its link on deals. These changes come from `ON DELETE SET NULL`, so the surviving records keep their previous `updated_by` and `updated_at` even though U11 includes side effects. Clear the links and record the actor and time in the same transaction as the delete. Cover both delete paths with two users.

[Organization delete](../backend/accountable/crm/routers/organizations.py#L115) · [Contact delete](../backend/accountable/crm/routers/contacts.py#L91) · [U11](specs/sign-in.md#L25)

### 10. Enter can open a result for the previous search

**Should fix · Confidence 5/5.** The search keeps the previous response during the 150 ms debounce and the next request. The list checks that results match the current input only before displaying the empty message. The old options remain active, so typing a new query and pressing Enter while it is pending can open the previous query's record. Hide or disable old options while the query changes and test with a delayed response.

[Search query](../frontend/src/crm/queries.ts#L150) · [Selectable results](../frontend/src/components/SearchBox.tsx#L142) · [L2 and L5](specs/search.md#L8)

### 11. “Search all” can drop Unicode matches

**Should fix · Confidence 5/5.** Top-bar search folds Unicode case, so `STRASSE` matches `Straße`. “Search all” forwards the raw query to a table whose filter lowercases without case folding. With six organizations containing `Straße`, the top bar can show five results and “Search all,” then open a table that shows none. The two matching results were verified against Python and the installed table filter. Make the handoff preserve top-bar name matches and add a Unicode overflow test.

[Backend matching](../backend/accountable/crm/routers/search.py#L32) · [Search-all link](../frontend/src/crm/Search.tsx#L8) · [Table filtering](../frontend/src/components/DataTable.tsx#L326) · [L3](specs/search.md#L9)

### 12. The theme stops updating when the signed-in shell unmounts

**Should fix · Confidence 5/5.** Signing out unmounts the only theme hook. The System theme then stops responding to device changes on the sign-in screen. If local storage is blocked, signing in again in the same tab also resets the in-memory selection to Light. Keep the theme state and media-query listener above the session switch. Test both a device theme change while signed out and sign-out/sign-in with storage blocked.

[Theme hook](../frontend/src/lib/mode.ts#L51) · [Shell](../frontend/src/components/Shell.tsx#L29) · [Session switch](../frontend/src/App.tsx#L58) · [N7–N8](specs/shell.md#L13)

### 13. The network requirement conflicts with the coding standard

**Should fix · Confidence 5/5.** The intended web deployment and Supabase calls are required by C2, while `STANDARDS.md` explicitly prohibits internet requests and loosening local-only security. The plan records an owner exception for row-level security DDL. Record the owner's resolution for the approved Supabase connections and Render hosting as well.

[Coding standard](STANDARDS.md#L20) · [C2](specs/data.md#L27) · [Plan](changes/multi-user/plan.md#L198)

## Spec and setup gaps

- **Could fix · Confidence 5/5.** Setup instructions omit the requirement for Supabase to issue tokens with a published asymmetric signing key. A project still issuing legacy HS256 tokens can accept a password and immediately return the browser to sign-in when the API refuses the token. Document the prerequisite and how to recognize that setup failure. [Token verification](../backend/accountable/auth.py#L148) · [Setup](STATUS.md#L163) · [Supabase signing keys](https://supabase.com/docs/guides/auth/signing-keys)
- **Could fix · Confidence 5/5.** The test stand-in deliberately keeps previously issued refresh tokens usable until the session ends so multiple test pages can share a session. `STATUS.md` mentions the difference, and the sign-in spec describes renewal without this behavior. Add the exception to the test sign-in contract. [Stand-in](../backend/accountable/auth.py#L286) · [Test sign-in spec](specs/sign-in.md#L86)

## Verification

`git diff --check main...HEAD` passed. `npm run check` passed in a temporary checkout with local test servers enabled and the project's `.env` absent. All 1,888 tests passed, including 970 backend, 663 frontend, 247 end-to-end, and 8 speed tests. Both gitleaks scans passed.

**Request changes.** Live Supabase, a Render deployment, and the full manual browser check remain unverified.
