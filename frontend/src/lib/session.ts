import { createClient, isAuthApiError, type Session } from "@supabase/supabase-js";
import { useSyncExternalStore } from "react";

/**
 * The one supabase-js client. It signs in, keeps the session in this browser's
 * storage across refreshes and restarts, and renews it before it runs out.
 * A SUPABASE_URL that's only a path, as the test sign-in gives, is on the app's own address.
 */
const client = createClient(
  new URL(import.meta.env.SUPABASE_URL, window.location.origin).href,
  import.meta.env.SUPABASE_PUBLISHABLE_KEY,
  { auth: { detectSessionInUrl: false } },
);

export type SessionState = "loading" | "signed-out" | "signed-in";

let state: SessionState = "loading";
// Goes up each time someone signs in, so a reply can tell whether the session that
// sent its request is still the one signed in.
let generation = 0;
const listeners = new Set<() => void>();
const signOutListeners = new Set<() => void>();

function setState(next: SessionState) {
  if (next === state) return;
  const wasSignedIn = state === "signed-in";
  state = next;
  if (next === "signed-in") generation += 1;
  // Before the screens change, so they never show the last person's records.
  if (wasSignedIn && next === "signed-out") signOutListeners.forEach((listener) => listener());
  listeners.forEach((listener) => listener());
}

/** Which sign-in this is. It changes each time someone signs in. */
export function sessionGeneration() {
  return generation;
}

client.auth.onAuthStateChange((_event, session) => {
  setState(session ? "signed-in" : "signed-out");
});

export function useSessionState() {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => state,
  );
}

/** Runs each time this browser signs out, however that happened. */
export function onSignedOut(listener: () => void) {
  signOutListeners.add(listener);
  return () => {
    signOutListeners.delete(listener);
  };
}

/** Renewing the session failed for now, but it's still kept in this browser. */
export class SessionUnavailable extends Error {
  constructor() {
    super("Can't renew the session right now.");
    this.name = "SessionUnavailable";
  }
}

/**
 * The current access token, renewed first if it's about to run out, or null when
 * signed out. If renewing fails for a reason that may pass, such as no connection,
 * supabase-js keeps the session and returns an error, so this throws
 * SessionUnavailable rather than sending the request with no token, which would sign
 * the person out.
 */
export async function accessToken(): Promise<string | null> {
  const { data, error } = await client.auth.getSession();
  if (error) throw new SessionUnavailable();
  return data.session?.access_token ?? null;
}

export const WRONG_PASSWORD = "Email or password is wrong.";
export const CANT_REACH_SIGN_IN = "Can't reach the sign-in service. Check your internet connection.";

/** Signs in, or says why not in words the sign-in screen shows. */
export async function signIn(email: string, password: string): Promise<string | null> {
  let session: Session | null = null;
  try {
    const { data, error } = await client.auth.signInWithPassword({ email, password });
    if (error) return isAuthApiError(error) && error.status < 500 ? WRONG_PASSWORD : CANT_REACH_SIGN_IN;
    session = data.session;
  } catch {
    return CANT_REACH_SIGN_IN;
  }
  return session ? null : CANT_REACH_SIGN_IN;
}

/** Signs out this browser only, without waiting on the network. */
export async function signOut() {
  await client.auth.signOut({ scope: "local" });
}
