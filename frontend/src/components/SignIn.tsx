import { useEffect, useRef, useState, type FormEvent } from "react";

import { signIn } from "../lib/session";

/** Shown in place of every page while signed out (U1). There's no sign-up: people are added in Supabase. */
export function SignIn() {
  const [error, setError] = useState<string | null>(null);
  const [signingIn, setSigningIn] = useState(false);
  const email = useRef<HTMLInputElement>(null);
  const password = useRef<HTMLInputElement>(null);

  // The screen is only for signing in, so the email field takes the focus when it opens.
  useEffect(() => email.current?.focus(), []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (signingIn) return;
    const form = new FormData(event.currentTarget);
    setSigningIn(true);
    setError(null);
    const problem = await signIn(String(form.get("email") ?? "").trim(), String(form.get("password") ?? ""));
    // Signing in replaces this screen with the app, so only a problem needs showing.
    if (problem) {
      setError(problem);
      setSigningIn(false);
      if (password.current) password.current.value = "";
    }
  }

  return (
    <main className="grid min-h-screen place-items-center p-6">
      <title>Sign in | Accountable</title>
      <div className="w-[400px] rounded-panel bg-panel p-8">
        <p className="text-[19px] leading-6 font-semibold">Accountable</p>
        <h1 className="mt-6">Sign in</h1>
        <form noValidate onSubmit={submit} className="mt-4 flex flex-col gap-3.5">
          <div className="flex flex-col gap-1">
            <label htmlFor="sign-in-email" className="text-[13px] leading-[18px] font-semibold">
              Email
            </label>
            <input ref={email} id="sign-in-email" name="email" type="email" autoComplete="username" className="input" />
          </div>
          <div className="flex flex-col gap-1">
            <label htmlFor="sign-in-password" className="text-[13px] leading-[18px] font-semibold">
              Password
            </label>
            <input
              ref={password}
              id="sign-in-password"
              name="password"
              type="password"
              autoComplete="current-password"
              className="input"
            />
          </div>
          {error && (
            <p role="alert" className="text-[13px] leading-[18px] text-chip-alert">
              {error}
            </p>
          )}
          <button type="submit" className="btn btn-primary mt-2 w-full" disabled={signingIn}>
            {signingIn ? "Signing in" : "Sign in"}
          </button>
          <p className="text-muted">People are added by whoever runs Accountable.</p>
        </form>
      </div>
    </main>
  );
}
