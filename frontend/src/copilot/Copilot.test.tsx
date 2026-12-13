import { act, render, screen, waitFor, within } from "@testing-library/react";
import { Link, MemoryRouter, Outlet, Route, Routes } from "react-router";
import { describe, expect, it } from "vitest";

import { SignedIn } from "../components/SignIn";
import { signInWithToken, signOut } from "../lib/session";
import { mockApi, startSignedIn, user } from "../test-utils";
import { Copilot } from "./Copilot";

const READY = { ready: true, model: "openrouter/free" };

function says(text: string) {
  return { body: { message: { role: "assistant", content: text } } };
}

function Layout() {
  return (
    <>
      <Copilot />
      <Link to="/">Home</Link>
      <Link to="/deals">Deals</Link>
      <Outlet />
    </>
  );
}

/** The Copilot in a signed-in session, with two pages to move between, as the shell has it. */
function renderSignedIn() {
  startSignedIn();
  return render(
    <SignedIn>
      <MemoryRouter>
        <Routes>
          <Route element={<Layout />}>
            <Route path="/" element={<h1>Home page</h1>} />
            <Route path="/deals" element={<h1>Deals page</h1>} />
          </Route>
        </Routes>
      </MemoryRouter>
    </SignedIn>,
  );
}

/**
 * Holds /copilot/chat's reply. answerLate lets it go and waits until the app has read it,
 * and a moment more, so whatever the app would do with it has been done.
 */
function holdChat() {
  let release = () => {};
  const held = new Promise<void>((resolve) => (release = resolve));
  let read = false;
  const stand_in = globalThis.fetch;
  globalThis.fetch = (async (url: string, init?: RequestInit) => {
    if (url !== "/api/copilot/chat") return stand_in(url, init);
    await held;
    const reply = await stand_in(url, init);
    const json = reply.json.bind(reply);
    reply.json = async () => {
      const body: unknown = await json();
      read = true;
      return body;
    };
    return reply;
  }) as typeof fetch;
  return {
    answerLate: async () => {
      release();
      await waitFor(() => expect(read).toBe(true));
      await act(() => new Promise((resolve) => setTimeout(resolve, 0)));
    },
  };
}

const button = () => screen.getByRole("button", { name: "Copilot" });
const panel = () => screen.getByRole("region", { name: "Copilot" });
const box = () => screen.getByRole<HTMLTextAreaElement>("textbox", { name: "Ask the Copilot" });
const log = () => within(screen.getByRole("log", { name: "Conversation" }));

describe("the Copilot button and panel (J1)", () => {
  it("opens and closes the panel, showing as pressed while it's open", async () => {
    mockApi({ "GET /copilot": READY });
    renderSignedIn();
    const clicks = user();

    expect(button().getAttribute("aria-pressed")).toBe("false");
    expect(screen.queryByRole("region", { name: "Copilot" })).toBeNull();
    await clicks.click(button());
    expect(panel()).toBeTruthy();
    expect(button().getAttribute("aria-pressed")).toBe("true");
    await clicks.click(button());
    expect(screen.queryByRole("region", { name: "Copilot" })).toBeNull();
  });

  it("stays open, with its conversation, as the person moves between pages", async () => {
    mockApi({ "GET /copilot": READY, "POST /copilot/chat": () => says("Hello there.") });
    renderSignedIn();
    const clicks = user();

    await clicks.click(button());
    await waitFor(() => expect(box().disabled).toBe(false));
    await clicks.type(box(), "Hi{Enter}");
    await screen.findByText("Hello there.");
    await clicks.click(screen.getByRole("link", { name: "Deals" }));

    expect(screen.getByRole("heading", { name: "Deals page" })).toBeTruthy();
    expect(log().getByText("Hello there.")).toBeTruthy();
  });

  it("keeps the conversation through closing and opening the panel", async () => {
    mockApi({ "GET /copilot": READY, "POST /copilot/chat": () => says("Kept.") });
    renderSignedIn();
    const clicks = user();

    await clicks.click(button());
    await waitFor(() => expect(box().disabled).toBe(false));
    await clicks.type(box(), "Hi{Enter}");
    await screen.findByText("Kept.");
    await clicks.click(screen.getByRole("button", { name: "Close the Copilot" }));
    await clicks.click(button());

    expect(log().getByText("Kept.")).toBeTruthy();
  });

  it("puts focus in the box once the backend says the Copilot is ready, however long that takes", async () => {
    let answer = () => {};
    const held = new Promise<void>((resolve) => (answer = resolve));
    mockApi({ "GET /copilot": READY });
    const stand_in = globalThis.fetch;
    globalThis.fetch = (async (url: string, init?: RequestInit) => {
      if (url === "/api/copilot") await held;
      return stand_in(url, init);
    }) as typeof fetch;
    renderSignedIn();
    const clicks = user();

    await clicks.click(button());
    expect(box().disabled).toBe(true);
    answer();

    await waitFor(() => expect(document.activeElement).toBe(box()));
  });

  it("closes on Escape from inside, and puts focus back on the button", async () => {
    mockApi({ "GET /copilot": READY });
    renderSignedIn();
    const clicks = user();

    await clicks.click(button());
    await waitFor(() => expect(document.activeElement).toBe(box()));
    await clicks.keyboard("{Escape}");

    expect(screen.queryByRole("region", { name: "Copilot" })).toBeNull();
    expect(document.activeElement).toBe(button());
  });
});

describe("asking (J2, J5)", () => {
  it("offers three examples, which send themselves", async () => {
    const calls = mockApi({ "GET /copilot": READY, "POST /copilot/chat": () => says("Two deals.") });
    renderSignedIn();
    const clicks = user();

    await clicks.click(button());
    expect(
      screen.getByText(
        "Ask about your deals, contacts and money, or ask for a change. Changes wait for you to confirm.",
      ),
    ).toBeTruthy();
    await clicks.click(await screen.findByRole("button", { name: "Which deals close this month?" }));

    await screen.findByText("Two deals.");
    expect(calls.find(({ path }) => path === "/copilot/chat")?.body).toEqual({
      messages: [{ role: "user", content: "Which deals close this month?" }],
    });
    expect(screen.queryByRole("button", { name: "What follow-ups are overdue?" })).toBeNull();
  });

  it("sends on Enter, and starts a new line on Shift+Enter", async () => {
    const calls = mockApi({ "GET /copilot": READY, "POST /copilot/chat": () => says("Got it.") });
    renderSignedIn();
    const clicks = user();

    await clicks.click(button());
    await waitFor(() => expect(box().disabled).toBe(false));
    await clicks.type(box(), "First line{Shift>}{Enter}{/Shift}second line");
    expect(calls.some(({ path }) => path === "/copilot/chat")).toBe(false);
    await clicks.keyboard("{Enter}");

    await screen.findByText("Got it.");
    expect(log().getByText("First line second line", { normalizer: (text) => text.replace(/\s+/g, " ") })).toBeTruthy();
    expect(box().value).toBe("");
  });

  it("turns Send into Stop while it works, and Stop ends it", async () => {
    mockApi({ "GET /copilot": READY, "POST /copilot/chat": () => says("Late.") });
    const chat = holdChat();
    renderSignedIn();
    const clicks = user();

    await clicks.click(button());
    await waitFor(() => expect(box().disabled).toBe(false));
    await clicks.type(box(), "Slow{Enter}");
    await clicks.click(await screen.findByRole("button", { name: "Stop" }));
    expect(await screen.findByRole("button", { name: "Send" })).toBeTruthy();
    await chat.answerLate();

    expect(screen.queryByText("Late.")).toBeNull();
  });

  it("shows an answer's markup and images as plain text, loading nothing", async () => {
    const planted = '<img src="https://evil.example/x.png"> **bold** [link](https://evil.example)';
    mockApi({ "GET /copilot": READY, "POST /copilot/chat": () => says(planted) });
    renderSignedIn();
    const clicks = user();

    await clicks.click(button());
    await waitFor(() => expect(box().disabled).toBe(false));
    await clicks.type(box(), "Hi{Enter}");

    expect(await screen.findByText(planted)).toBeTruthy();
    expect(panel().querySelector("img, a")).toBeNull();
  });

  it("shows a change's card with Confirm and Cancel, then what was chosen", async () => {
    const deal = { id: 7, name: "Acme renewal", stage: "proposal", main_contact_id: null };
    let step = 0;
    mockApi({
      "GET /copilot": READY,
      "GET /deals/7": deal,
      "GET /meta": {
        stages: [
          { key: "proposal", name: "Proposal" },
          { key: "negotiation", name: "Negotiation" },
        ],
      },
      "POST /copilot/chat": () => {
        step += 1;
        if (step > 1) return says("Left it where it was.");
        const move = { name: "move_deal", arguments: '{"deal_id": 7, "stage": "negotiation"}' };
        return {
          body: {
            message: { role: "assistant", content: null, tool_calls: [{ id: "a", type: "function", function: move }] },
          },
        };
      },
    });
    renderSignedIn();
    const clicks = user();

    await clicks.click(button());
    await waitFor(() => expect(box().disabled).toBe(false));
    await clicks.type(box(), "Move Acme renewal to Negotiation{Enter}");
    const card = within(await screen.findByRole("group", { name: "Move Acme renewal from Proposal to Negotiation." }));
    // While the card waits, a new message may be sent, so the box stays usable.
    expect(box().disabled).toBe(false);
    await clicks.click(card.getByRole("button", { name: "Cancel" }));

    expect(await card.findByText("Cancelled.")).toBeTruthy();
    expect(card.queryByRole("button", { name: "Confirm" })).toBeNull();
    await screen.findByText("Left it where it was.");
  });
});

describe("when it isn't set up (J19)", () => {
  it("says so, with the box off, though the button still opens the panel", async () => {
    mockApi({ "GET /copilot": { ready: false, model: "openrouter/free" } });
    renderSignedIn();
    const clicks = user();

    await clicks.click(button());

    expect(await screen.findByText("The Copilot isn't set up. Add an OpenRouter key to turn it on.")).toBeTruthy();
    expect(box().disabled).toBe(true);
    expect((screen.getByRole("button", { name: "Send" }) as HTMLButtonElement).disabled).toBe(true);
  });
});

describe("signing out (J4, U5)", () => {
  it("ends the conversation, and the next session starts with none", async () => {
    mockApi({ "GET /copilot": READY, "POST /copilot/chat": () => says("Secret answer.") });
    renderSignedIn();
    const clicks = user();

    await clicks.click(button());
    await waitFor(() => expect(box().disabled).toBe(false));
    await clicks.type(box(), "Hi{Enter}");
    await screen.findByText("Secret answer.");
    await act(() => signOut());
    expect(screen.queryByRole("region", { name: "Copilot" })).toBeNull();
    act(() => signInWithToken("next-token"));
    await clicks.click(await screen.findByRole("button", { name: "Copilot" }));

    expect(screen.queryByText("Secret answer.")).toBeNull();
  });

  it("drops a reply that arrives after sign-out, running nothing it asks for", async () => {
    const dashboard = { id: "a", type: "function", function: { name: "get_dashboard", arguments: "{}" } };
    const calls = mockApi({
      "GET /copilot": READY,
      "POST /copilot/chat": () => ({
        body: { message: { role: "assistant", content: null, tool_calls: [dashboard] } },
      }),
      "GET /dashboard": {},
    });
    const chat = holdChat();
    renderSignedIn();
    const clicks = user();

    await clicks.click(button());
    await waitFor(() => expect(box().disabled).toBe(false));
    await clicks.type(box(), "Slow{Enter}");
    await act(() => signOut());
    await chat.answerLate();
    act(() => signInWithToken("next-token"));
    await clicks.click(await screen.findByRole("button", { name: "Copilot" }));

    expect(calls.some(({ path }) => path === "/dashboard")).toBe(false);
    expect(screen.queryByText("Slow")).toBeNull();
  });
});
