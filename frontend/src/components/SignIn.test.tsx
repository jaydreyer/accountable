import { act, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { CANT_REACH_SIGN_IN, WRONG_PASSWORD } from "../lib/session";
import { FakeAuthApiError, fakeAuth, signOutForTest } from "../test-session";
import { user } from "../test-utils";
import { SignIn } from "./SignIn";

function show() {
  act(() => signOutForTest());
  render(<SignIn />);
  return {
    email: screen.getByLabelText("Email") as HTMLInputElement,
    password: screen.getByLabelText("Password") as HTMLInputElement,
    button: screen.getByRole("button", { name: "Sign in" }),
  };
}

function waitForever<T>() {
  return new Promise<T>(() => undefined);
}

describe("the sign-in screen", () => {
  it("asks for an email and a password, with the email focused, and says who adds people", () => {
    const { email, password } = show();
    expect(screen.getByText("Accountable")).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Sign in" })).toBeTruthy();
    expect(email.type).toBe("email");
    expect(password.type).toBe("password");
    expect(document.activeElement).toBe(email);
    expect(screen.getByText("People are added by whoever runs Accountable.")).toBeTruthy();
    expect(screen.queryByRole("link")).toBeNull();
  });

  it.each(["Email", "Password"])(
    "signs in with what was typed when Enter is pressed in the %s field",
    async (field) => {
      const { email, password } = show();
      await user().type(email, " alex@accountable.test ");
      await user().type(password, "a made up password");
      await user().type(screen.getByLabelText(field), "{Enter}");
      expect(fakeAuth.signIns).toEqual([{ email: "alex@accountable.test", password: "a made up password" }]);
    },
  );

  it("reads Signing in and can't be pressed again while it waits", async () => {
    fakeAuth.signInReply = waitForever;
    const { email, password, button } = show();
    await user().type(email, "alex@accountable.test");
    await user().type(password, "secret{Enter}");
    expect(button.textContent).toBe("Signing in");
    expect((button as HTMLButtonElement).disabled).toBe(true);
    await user().type(password, "{Enter}");
    expect(fakeAuth.signIns).toHaveLength(1);
  });

  it("says a wrong email or password is wrong, keeps the email and clears the password", async () => {
    fakeAuth.signInReply = async () => ({
      data: { session: null },
      error: new FakeAuthApiError("Invalid login credentials", 400),
    });
    const { email, password } = show();
    await user().type(email, "alex@accountable.test");
    await user().type(password, "wrong{Enter}");

    expect((await screen.findByRole("alert")).textContent).toBe(WRONG_PASSWORD);
    expect(email.value).toBe("alex@accountable.test");
    expect(password.value).toBe("");
    expect(screen.getByRole("button", { name: "Sign in" })).toBeTruthy();
  });

  it.each([
    [
      "a network failure",
      async () => ({ data: { session: null }, error: Object.assign(new Error("fetch failed"), { status: 0 }) }),
    ],
    ["a server error", async () => ({ data: { session: null }, error: new FakeAuthApiError("down", 503) })],
    ["no session", async () => ({ data: { session: null }, error: null })],
    [
      "a thrown error",
      async () => {
        throw new Error("boom");
      },
    ],
  ])("says the sign-in service can't be reached after %s", async (_name, reply) => {
    fakeAuth.signInReply = reply;
    const { email, password } = show();
    await user().type(email, "alex@accountable.test");
    await user().type(password, "secret{Enter}");
    expect((await screen.findByRole("alert")).textContent).toBe(CANT_REACH_SIGN_IN);
    expect(email.value).toBe("alex@accountable.test");
    expect(password.value).toBe("");
  });
});
