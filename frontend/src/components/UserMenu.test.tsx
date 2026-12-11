import { render, screen } from "@testing-library/react";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";

import type { Theme } from "../lib/mode";
import { user } from "../test-utils";
import { UserMenu } from "./UserMenu";

const ALEX = { name: "Alex Rivera", email: "alex@accountable.test", initials: "AR" };

function Harness({ onSignOut = () => {} }: { onSignOut?: () => void }) {
  const [theme, setTheme] = useState<Theme>("light");
  return (
    <>
      <UserMenu person={ALEX} theme={theme} onThemeChange={setTheme} onSignOut={onSignOut} />
      <output data-testid="theme">{theme}</output>
    </>
  );
}

function button() {
  return screen.getByRole("button", { name: "Your account" });
}

describe("the user menu", () => {
  it("is a button with the person's initials, and their name as its tooltip", () => {
    render(<Harness />);
    expect(button().textContent).toBe("AR");
    expect(button().getAttribute("title")).toBe("Alex Rivera");
  });

  it("shows the name and email, then the three themes with the chosen one checked, then Sign out", async () => {
    render(<Harness />);
    await user().click(button());
    const menu = screen.getByRole("menu");
    expect(menu.textContent).toMatch(/^Alex Rivera.*alex@accountable\.test.*Theme.*Light.*Dark.*System.*Sign out$/);
    expect(screen.getByRole("menuitemradio", { name: "Light" }).getAttribute("aria-checked")).toBe("true");
    expect(screen.getByRole("menuitemradio", { name: "Dark" }).getAttribute("aria-checked")).toBe("false");
  });

  it("chooses a theme", async () => {
    render(<Harness />);
    await user().click(button());
    await user().click(screen.getByRole("menuitemradio", { name: "System" }));
    expect(screen.getByTestId("theme").textContent).toBe("system");
  });

  it("signs out", async () => {
    const signOut = vi.fn();
    render(<Harness onSignOut={signOut} />);
    await user().click(button());
    await user().click(screen.getByRole("menuitem", { name: "Sign out" }));
    expect(signOut).toHaveBeenCalledOnce();
  });

  it("works by keyboard: Enter opens it, arrows move, Enter chooses, Escape closes it and returns focus", async () => {
    render(<Harness />);
    button().focus();
    await user().keyboard("{Enter}");
    expect(screen.getByRole("menu")).toBeTruthy();
    // Opening by keyboard highlights the first item, Light.
    expect(document.activeElement).toBe(screen.getByRole("menuitemradio", { name: "Light" }));
    await user().keyboard("{ArrowDown}");
    expect(document.activeElement).toBe(screen.getByRole("menuitemradio", { name: "Dark" }));
    await user().keyboard("{Enter}");
    expect(screen.getByTestId("theme").textContent).toBe("dark");
    expect(screen.queryByRole("menu")).toBeNull();

    await user().keyboard(" ");
    expect(screen.getByRole("menu")).toBeTruthy();
    await user().keyboard("{Escape}");
    expect(screen.queryByRole("menu")).toBeNull();
    expect(document.activeElement).toBe(button());
  });

  it("shows an empty button until the person is known", () => {
    render(<UserMenu person={undefined} theme="light" onThemeChange={() => {}} onSignOut={() => {}} />);
    expect(button().textContent).toBe("");
  });
});
