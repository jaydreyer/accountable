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
const listeners = new Set<() => void>();
const signOutListeners = new Set<() => void>();

function setState(next: SessionState) {
  if (next === state) return;
  const wasSignedIn = state === "signed-in";
  state = next;
  listeners.forEach((listener) => listener());
  if (wasSignedIn && next === "signed-out") signOutListeners.forEach((listener) => listener());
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

/** The current access token, renewed first if it's about to run out. */
export async function accessToken(): Promise<string | null> {
  const { data } = await client.auth.getSession();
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
