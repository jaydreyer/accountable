import { waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { META, mockApi } from "../test-utils";
import { Conversation, MOST_STEPS, TOO_MANY_STEPS, type Item, type Message } from "./conversation";

type Reply = { status?: number; body: unknown };

const DEAL = {
  id: 7,
  name: "Acme renewal",
  stage: "proposal",
  main_contact_id: 4,
  close_date: "2026-11-15",
  value: 12000,
};

function call(id: string, name: string, args: object) {
  return { id, type: "function", function: { name, arguments: JSON.stringify(args) } };
}

function asks(...calls: ReturnType<typeof call>[]): Reply {
  return { body: { message: { role: "assistant", content: null, tool_calls: calls } } };
}

function says(text: string): Reply {
  return { body: { message: { role: "assistant", content: text } } };
}

/** Stands in for /copilot/chat, answering each step in turn, and keeps what each step sent. */
function model(...replies: Reply[]) {
  const sent: Message[][] = [];
  const route = (body: unknown) => {
    sent.push(structuredClone((body as { messages: Message[] }).messages));
    return replies[sent.length - 1] ?? says("Done.");
  };
  return { sent, route };
}

function newConversation() {
  const afterChange = vi.fn();
  return { conversation: new Conversation(afterChange), afterChange };
}

function shown(conversation: Conversation) {
  return conversation.snapshot().items.map((item: Item) => {
    const rest: Partial<Item> = { ...item };
    delete rest.id;
    return rest;
  });
}

function lastResult(messages: Message[]) {
  const last = messages.at(-1)!;
  return last.role === "tool" ? JSON.parse(last.content) : undefined;
}

async function cardWaiting(conversation: Conversation) {
  await waitFor(() => expect(conversation.snapshot().items.some((item) => item.kind === "card")).toBe(true));
  return conversation.snapshot().items.find((item) => item.kind === "card")!;
}

describe("a question (J2, J22)", () => {
  it("shows each tool as it runs and ends, then the answer, and sends the model the results", async () => {
    const steps = model(asks(call("a", "list_deals", { stages: ["won"] })), says("One deal was won."));
    const calls = mockApi({
      "POST /copilot/chat": steps.route,
      "GET /deals": [DEAL, { ...DEAL, id: 8, stage: "won" }],
    });
    const { conversation } = newConversation();

    await conversation.ask("Which deals were won?");

    expect(shown(conversation)).toEqual([
      { kind: "question", text: "Which deals were won?" },
      { kind: "tool", words: "Listed deals: 1", status: "done" },
      { kind: "answer", text: "One deal was won." },
    ]);
    expect(calls.map(({ method, path }) => `${method} ${path}`)).toEqual([
      "POST /copilot/chat",
      "GET /deals",
      "POST /copilot/chat",
    ]);
    expect(steps.sent[0]).toEqual([{ role: "user", content: "Which deals were won?" }]);
    expect(lastResult(steps.sent[1])).toEqual({ matched: 1, rows: [expect.objectContaining({ id: 8 })] });
    expect(conversation.snapshot().working).toBe(false);
  });

  it("shows a tool's row while it runs", async () => {
    let release = () => {};
    const held = new Promise<void>((resolve) => (release = resolve));
    const steps = model(asks(call("a", "get_dashboard", {})), says("Fine."));
    mockApi({ "POST /copilot/chat": steps.route, "GET /dashboard": {} });
    const answer = globalThis.fetch;
    vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
      if (url === "/api/dashboard") await held;
      return answer(url, init);
    });
    const { conversation } = newConversation();

    const asked = conversation.ask("How are we doing?");
    await waitFor(() =>
      expect(shown(conversation)).toContainEqual({ kind: "tool", words: "Reading dashboard", status: "running" }),
    );
    expect(conversation.snapshot().working).toBe(true);
    release();
    await asked;
    expect(shown(conversation)).toContainEqual({ kind: "tool", words: "Read the dashboard", status: "done" });
  });

  it("stops after the most steps a question can take", async () => {
    const steps = model(
      ...Array.from({ length: MOST_STEPS + 1 }, (_, index) => asks(call(`c${index}`, "get_dashboard", {}))),
    );
    mockApi({ "POST /copilot/chat": steps.route, "GET /dashboard": {} });
    const { conversation } = newConversation();

    await conversation.ask("Loop forever");

    expect(steps.sent).toHaveLength(MOST_STEPS + 1);
    expect(shown(conversation).at(-1)).toEqual({ kind: "answer", text: TOO_MANY_STEPS });
    // The last step's call is answered, so the next question can go on from here.
    mockApi({ "POST /copilot/chat": steps.route });
    await conversation.ask("Something else");
    expect(lastResult(steps.sent.at(-1)!.slice(0, -1))).toEqual({ stopped: true });
  });

  it("answers a call that doesn't fit the list with an error, and runs nothing", async () => {
    const steps = model(asks(call("a", "delete_deal", { deal_id: 7 })), says("I can't delete records."));
    const calls = mockApi({ "POST /copilot/chat": steps.route });
    const { conversation } = newConversation();

    await conversation.ask("Delete Acme renewal");

    expect(calls.map(({ path }) => path)).toEqual(["/copilot/chat", "/copilot/chat"]);
    expect(lastResult(steps.sent[1])).toEqual({ error: "There's no tool called delete_deal." });
    expect(shown(conversation).at(-1)).toEqual({ kind: "answer", text: "I can't delete records." });
  });

  it("shows a failed tool with the backend's message, and tells the model", async () => {
    const steps = model(asks(call("a", "get_deal", { deal_id: 99 })), says("That deal doesn't exist."));
    mockApi({
      "POST /copilot/chat": steps.route,
      "GET /deals/99": () => ({ status: 404, body: { detail: "Deal not found" } }),
    });
    const { conversation } = newConversation();

    await conversation.ask("Read deal 99");

    expect(shown(conversation)).toContainEqual({
      kind: "tool",
      words: "Couldn't read deal",
      status: "failed",
      message: "Deal not found",
    });
    expect(lastResult(steps.sent[1])).toEqual({ error: "Deal not found" });
  });
});

describe("a change (J10 to J13)", () => {
  function moveRoutes(steps: ReturnType<typeof model>) {
    return {
      "POST /copilot/chat": steps.route,
      "GET /deals/7": DEAL,
      "GET /meta": META,
      "PATCH /deals/7": () => ({ body: { ...DEAL, stage: "negotiation" } }),
    };
  }

  it("waits on its card, changes nothing until Confirm, then reads everything again", async () => {
    const steps = model(asks(call("a", "move_deal", { deal_id: 7, stage: "negotiation" })), says("Moved."));
    const calls = mockApi(moveRoutes(steps));
    const { conversation, afterChange } = newConversation();

    const asked = conversation.ask("Move Acme renewal to Negotiation");
    const card = await cardWaiting(conversation);
    expect(card).toMatchObject({ title: "Move Acme renewal from Proposal to Negotiation.", status: "waiting" });
    expect(calls.filter(({ method }) => method === "PATCH")).toEqual([]);
    expect(afterChange).not.toHaveBeenCalled();

    conversation.confirm(card.id);
    await asked;

    expect(calls.filter(({ method }) => method === "PATCH")).toEqual([
      { method: "PATCH", path: "/deals/7", body: { stage: "negotiation" } },
    ]);
    expect(afterChange).toHaveBeenCalledOnce();
    expect(shown(conversation).slice(1)).toEqual([
      expect.objectContaining({ kind: "card", status: "confirmed" }),
      { kind: "tool", words: "Moved Acme renewal to Negotiation", status: "done" },
      { kind: "answer", text: "Moved." },
    ]);
  });

  it("tells the model a cancelled change was declined, and changes nothing", async () => {
    const steps = model(asks(call("a", "move_deal", { deal_id: 7, stage: "lost" })), says("I left it."));
    const calls = mockApi(moveRoutes(steps));
    const { conversation, afterChange } = newConversation();

    const asked = conversation.ask("Move it to Lost");
    const card = await cardWaiting(conversation);
    conversation.cancel(card.id);
    await asked;

    expect(lastResult(steps.sent[1])).toEqual({ declined: true });
    expect(calls.filter(({ method }) => method === "PATCH")).toEqual([]);
    expect(afterChange).not.toHaveBeenCalled();
    expect(shown(conversation)[1]).toMatchObject({ kind: "card", status: "cancelled" });
  });

  it("gives each change a card of its own, decided on its own", async () => {
    const steps = model(
      asks(
        call("a", "move_deal", { deal_id: 7, stage: "lost" }),
        call("b", "move_deal", { deal_id: 7, stage: "negotiation" }),
      ),
      says("Done."),
    );
    const calls = mockApi(moveRoutes(steps));
    const { conversation } = newConversation();

    const asked = conversation.ask("Two moves");
    const first = await cardWaiting(conversation);
    conversation.cancel(first.id);
    await waitFor(() => expect(conversation.snapshot().items.filter((item) => item.kind === "card")).toHaveLength(2));
    const second = conversation.snapshot().items.findLast((item) => item.kind === "card")!;
    conversation.confirm(second.id);
    await asked;

    expect(calls.filter(({ method }) => method === "PATCH").map(({ body }) => body)).toEqual([
      { stage: "negotiation" },
    ]);
  });

  it("passes on the backend's refusal of a change", async () => {
    const steps = model(asks(call("a", "edit_deal", { deal_id: 7, name: " " })), says("The name can't be blank."));
    mockApi({
      ...moveRoutes(steps),
      "PATCH /deals/7": () => ({ status: 422, body: { detail: "Check the form.", fields: { name: "Enter a name" } } }),
    });
    const { conversation, afterChange } = newConversation();

    const asked = conversation.ask("Blank the name");
    conversation.confirm((await cardWaiting(conversation)).id);
    await asked;

    expect(lastResult(steps.sent[1])).toEqual({ error: "Check the form. Enter a name." });
    expect(afterChange).not.toHaveBeenCalled();
  });

  it("cancels a waiting card when a new message is sent", async () => {
    const steps = model(asks(call("a", "move_deal", { deal_id: 7, stage: "lost" })), says("Here's another answer."));
    const calls = mockApi(moveRoutes(steps));
    const { conversation } = newConversation();

    void conversation.ask("Move it to Lost");
    await cardWaiting(conversation);
    await conversation.ask("Actually, never mind");

    expect(calls.filter(({ method }) => method === "PATCH")).toEqual([]);
    expect(shown(conversation)[1]).toMatchObject({ kind: "card", status: "cancelled" });
    expect(steps.sent[1].slice(-2)).toEqual([
      { role: "tool", tool_call_id: "a", content: JSON.stringify({ declined: true }) },
      { role: "user", content: "Actually, never mind" },
    ]);
  });
});

describe("Stop and New conversation (J3, J4)", () => {
  it("Stop ends the question, cancels a waiting card, and drops a late reply", async () => {
    let answer: (reply: Reply) => void = () => {};
    const held = new Promise<Reply>((resolve) => (answer = resolve));
    const sent: Message[][] = [];
    mockApi({
      "POST /copilot/chat": (body: unknown) => (sent.push((body as { messages: Message[] }).messages), { body: null }),
    });
    const answerChat = globalThis.fetch;
    vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
      if (url === "/api/copilot/chat" && sent.length === 0) {
        await answerChat(url, init);
        const reply = await held;
        return new Response(JSON.stringify(reply.body), { headers: { "content-type": "application/json" } });
      }
      return answerChat(url, init);
    });
    const { conversation } = newConversation();

    const asked = conversation.ask("Slow question");
    await waitFor(() => expect(sent).toHaveLength(1));
    conversation.stop();
    expect(conversation.snapshot().working).toBe(false);
    answer(says("Too late."));
    await asked;

    expect(shown(conversation)).toEqual([{ kind: "question", text: "Slow question" }]);
  });

  it("Stop answers every call left open, so the conversation can go on", async () => {
    const steps = model(asks(call("a", "move_deal", { deal_id: 7, stage: "lost" }), call("b", "get_dashboard", {})));
    mockApi({ "POST /copilot/chat": steps.route, "GET /deals/7": DEAL, "GET /meta": META });
    const { conversation } = newConversation();

    const asked = conversation.ask("Move it");
    await cardWaiting(conversation);
    conversation.stop();
    await asked;

    expect(shown(conversation)[1]).toMatchObject({ kind: "card", status: "cancelled" });
    mockApi({ "POST /copilot/chat": steps.route });
    await conversation.ask("Next");
    expect(steps.sent[1].slice(1, 4)).toEqual([
      expect.objectContaining({ role: "assistant" }),
      { role: "tool", tool_call_id: "a", content: JSON.stringify({ declined: true }) },
      { role: "tool", tool_call_id: "b", content: JSON.stringify({ stopped: true }) },
    ]);
  });

  it("Stop during a confirmed change says it may have been made, and reads everything again", async () => {
    const steps = model(asks(call("a", "move_deal", { deal_id: 7, stage: "lost" })));
    const calls = mockApi({ "POST /copilot/chat": steps.route, "GET /deals/7": DEAL, "GET /meta": META });
    const answer = globalThis.fetch;
    // The change reaches the backend, and its reply is cut off by Stop, as a real fetch is.
    vi.stubGlobal("fetch", (url: string, init: RequestInit = {}) => {
      if (init.method !== "PATCH") return answer(url, init);
      calls.push({ method: "PATCH", path: url, body: undefined });
      return new Promise((_, reject) =>
        init.signal?.addEventListener("abort", () => reject(new DOMException("Aborted", "AbortError"))),
      );
    });
    const { conversation, afterChange } = newConversation();

    const asked = conversation.ask("Move it to Lost");
    conversation.confirm((await cardWaiting(conversation)).id);
    await waitFor(() => expect(calls.some(({ method }) => method === "PATCH")).toBe(true));
    conversation.stop();
    await asked;

    expect(shown(conversation).slice(1)).toEqual([
      expect.objectContaining({ kind: "card", status: "confirmed" }),
      expect.objectContaining({ kind: "tool", status: "failed", message: "Stopped. The change may have been made." }),
    ]);
    expect(afterChange).toHaveBeenCalledOnce();

    mockApi({ "POST /copilot/chat": steps.route });
    await conversation.ask("Did it move?");
    expect(steps.sent[1].slice(2)).toEqual([
      { role: "tool", tool_call_id: "a", content: JSON.stringify({ stopped: true, may_have_been_made: true }) },
      { role: "user", content: "Did it move?" },
    ]);
  });

  it("New conversation clears everything, and the model starts afresh", async () => {
    const steps = model(says("First."), says("Second."));
    mockApi({ "POST /copilot/chat": steps.route });
    const { conversation } = newConversation();

    await conversation.ask("One");
    conversation.clear();
    expect(conversation.snapshot().items).toEqual([]);
    await conversation.ask("Two");

    expect(steps.sent[1]).toEqual([{ role: "user", content: "Two" }]);
  });

  it("takes no new question while one is being worked out, unless a card waits", async () => {
    const steps = model(asks(call("a", "get_dashboard", {})), says("Done."));
    mockApi({ "POST /copilot/chat": steps.route, "GET /dashboard": {} });
    const { conversation } = newConversation();

    const first = conversation.ask("One");
    void conversation.ask("Two");
    await first;

    expect(shown(conversation).filter((item) => item.kind === "question")).toHaveLength(1);
  });
});

describe("when there's no answer (J19, J20, J21)", () => {
  it.each([
    [503, "The Copilot isn't set up. Add an OpenRouter key to turn it on."],
    [
      502,
      "OpenRouter's limit for this key has been reached. Try again in a minute, or tomorrow if today's free requests are used up.",
    ],
    [502, "Can't reach OpenRouter. Check the internet connection."],
  ])("shows the backend's words for a %s, and keeps the conversation", async (status, detail) => {
    mockApi({ "POST /copilot/chat": () => ({ status, body: { detail } }) });
    const { conversation } = newConversation();

    await conversation.ask("Hello");

    expect(shown(conversation)).toEqual([
      { kind: "question", text: "Hello" },
      { kind: "problem", text: detail },
    ]);
    expect(conversation.snapshot().working).toBe(false);
  });

  it("answers the calls left open when a step fails unexpectedly, so the conversation can go on", async () => {
    const steps = model(asks(call("a", "move_deal", { deal_id: 7, stage: "lost" })), says("Asked again."));
    // A reply the card can't be made from fails in the browser, not at the backend.
    mockApi({ "POST /copilot/chat": steps.route, "GET /deals/7": null, "GET /meta": META });
    const { conversation } = newConversation();

    await conversation.ask("Move it to Lost");
    expect(shown(conversation).at(-1)).toEqual({
      kind: "problem",
      text: "The Copilot couldn't get an answer. Try again.",
    });
    await conversation.ask("Try again");

    expect(steps.sent[1].slice(1)).toEqual([
      expect.objectContaining({ role: "assistant" }),
      { role: "tool", tool_call_id: "a", content: JSON.stringify({ error: "This step failed." }) },
      { role: "user", content: "Try again" },
    ]);
  });

  it("ends a read's row when it fails unexpectedly, leaving nothing running", async () => {
    const steps = model(asks(call("a", "get_dashboard", {})));
    mockApi({ "POST /copilot/chat": steps.route });
    const answer = globalThis.fetch;
    // A reply that isn't JSON fails in the browser, not at the backend.
    vi.stubGlobal("fetch", (url: string, init?: RequestInit) =>
      url === "/api/dashboard" ? Promise.resolve(new Response("not json")) : answer(url, init),
    );
    const { conversation } = newConversation();

    await conversation.ask("How are we doing?");

    expect(shown(conversation).slice(1)).toEqual([
      expect.objectContaining({ kind: "tool", status: "failed", message: "This step failed." }),
      { kind: "problem", text: "The Copilot couldn't get an answer. Try again." },
    ]);
  });

  it("says Accountable can't be reached when the connection is lost", async () => {
    vi.stubGlobal("fetch", async () => {
      throw new TypeError("Failed to fetch");
    });
    const { conversation } = newConversation();

    await conversation.ask("Hello");

    expect(shown(conversation).at(-1)).toEqual({
      kind: "problem",
      text: "Can't reach Accountable. Check that it's still running.",
    });
  });
});
