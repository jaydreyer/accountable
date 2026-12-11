import { act, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { App, currentQueryClient } from "./App";
import { MODE_KEY } from "./lib/mode";
import { fakeAuth, signOutForTest } from "./test-session";
import { META, mockApi, user } from "./test-utils";

// A link someone shared. The router reads the address when the module loads, so it's set first.
vi.hoisted(() => window.history.replaceState(null, "", "/shared-link"));

describe("signed out", () => {
  it("shows the sign-in screen with no top bar and asks nothing of the backend", async () => {
    const calls = mockApi({ "GET /meta": META });
    act(() => signOutForTest());
    render(<App />);

    expect(screen.getByRole("heading", { name: "Sign in" })).toBeTruthy();
    expect(screen.queryByRole("navigation")).toBeNull();
    expect(window.location.pathname).toBe("/shared-link");
    expect(calls).toEqual([]);
  });

  it("opens the address that was asked for once signed in", async () => {
    mockApi({ "GET /meta": META });
    act(() => signOutForTest());
    render(<App />);

    await user().type(screen.getByLabelText("Email"), "alex@accountable.test");
    await user().type(screen.getByLabelText("Password"), "a made up password{Enter}");

    expect(await screen.findByRole("heading", { name: "This page no longer exists" })).toBeTruthy();
    expect(screen.getByRole("navigation", { name: "Sections" })).toBeTruthy();
    expect(fakeAuth.signIns).toHaveLength(1);
  });

  it("keeps following the device on System while the sign-in screen shows", () => {
    const listeners = new Set<(event: MediaQueryListEvent) => void>();
    const query = {
      matches: false,
      addEventListener: (_: string, listener: (event: MediaQueryListEvent) => void) => listeners.add(listener),
      removeEventListener: (_: string, listener: (event: MediaQueryListEvent) => void) => listeners.delete(listener),
    };
    vi.stubGlobal("matchMedia", () => query);
    localStorage.setItem(MODE_KEY, "system");
    act(() => signOutForTest());
    render(<App />);
    expect(document.documentElement.dataset.theme).toBe("light");

    act(() => listeners.forEach((listener) => listener({ matches: true } as MediaQueryListEvent)));
    expect(document.documentElement.dataset.theme).toBe("dark");

    localStorage.clear();
    vi.unstubAllGlobals();
  });

  it("forgets every record it was showing", () => {
    const before = currentQueryClient();
    before.setQueryData(["organizations"], [{ id: 1, name: "Harbor & Pine" }]);
    act(() => signOutForTest());
    expect(before.getQueryData(["organizations"])).toBeUndefined();
    expect(currentQueryClient()).not.toBe(before);
    expect(currentQueryClient().getQueryData(["organizations"])).toBeUndefined();
  });

  it("keeps what a write puts back after sign-out away from the next person", () => {
    const before = currentQueryClient();
    act(() => signOutForTest());
    // As a deal move that settles after sign-out does with its snapshot.
    before.setQueryData(["deals"], [{ id: 7, name: "Annual support" }]);
    expect(currentQueryClient().getQueryData(["deals"])).toBeUndefined();
  });
});
