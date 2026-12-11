import { act, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { App, queryClient } from "./App";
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

  it("forgets every record it was showing", () => {
    queryClient.setQueryData(["organizations"], [{ id: 1, name: "Harbor & Pine" }]);
    act(() => signOutForTest());
    expect(queryClient.getQueryData(["organizations"])).toBeUndefined();
  });
});
