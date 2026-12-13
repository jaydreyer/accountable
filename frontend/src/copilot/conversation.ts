import { useSyncExternalStore } from "react";

import { ApiError, CONNECTION_MESSAGE, api } from "../lib/api";
import {
  type Call,
  type Card,
  Refusal,
  cardFor,
  checkCall,
  failedWords,
  failureOf,
  runChange,
  runRead,
  runningWords,
} from "./tools";

/** The most rounds of tools one question can take (J2). */
export const MOST_STEPS = 8;
export const TOO_MANY_STEPS = "That took too many steps. Try asking in smaller parts.";
const NO_ANSWER = "The Copilot couldn't get an answer. Try again.";
const STOPPED_ROW = "Stopped.";
/** Stop can come after the change reached the backend, so it may have been made (J3). */
const CHANGE_STOPPED = "Stopped. The change may have been made.";

type ToolCall = { id: string; type: "function"; function: { name: string; arguments: string } };

type ModelMessage = { role: "assistant"; content: string | null; tool_calls?: ToolCall[] };

/** The conversation as the backend passes it to the model (J22). */
export type Message =
  { role: "user"; content: string } | ModelMessage | { role: "tool"; tool_call_id: string; content: string };

/** What the panel shows, in order. */
export type Item =
  | { kind: "question"; id: number; text: string }
  | { kind: "answer"; id: number; text: string }
  | { kind: "tool"; id: number; words: string; status: "running" | "done" | "failed"; message?: string }
  | ({ kind: "card"; id: number; status: "waiting" | "confirmed" | "cancelled" } & Card)
  | { kind: "problem"; id: number; text: string };

export type State = {
  items: Item[];
  /** A question is being worked out. Only Stop, or a card's buttons, can be used. */
  working: boolean;
};

/** Stopped is Stop, a new message or New conversation, which leave the card cancelled (J13). */
type Decision = "confirmed" | "cancelled" | "stopped";

/** A card waiting for the person, and how to tell the step waiting on it. */
type Waiting = { cardId: number; callId: string; decide: (decision: Decision) => void };

/** Results the model is sent for a call that never ran. */
const DECLINED = JSON.stringify({ declined: true });
const STOPPED = JSON.stringify({ stopped: true });
const FAILED = JSON.stringify({ error: "This step failed." });
/** A confirmed change cut off by Stop may have reached the backend (J3). */
const STOPPED_MAYBE_MADE = JSON.stringify({ stopped: true, may_have_been_made: true });

/** A confirmed change on its way to the backend: its row, and the call it answers. */
type Changing = { rowId: number; callId: string };

class Stopped extends Error {}

/**
 * One conversation with the Copilot, kept while the page is open (J4). Each question's
 * steps run here: asking the backend, then running the tools the model asks for, a read at
 * once and a change once confirmed, until the model answers in words (J22).
 */
export class Conversation {
  private state: State = { items: [], working: false };
  private messages: Message[] = [];
  private listeners = new Set<() => void>();
  private run: AbortController | null = null;
  private waiting: Waiting | null = null;
  private changing: Changing | null = null;
  private nextId = 1;

  /** afterChange reads everything again, as after any save (J12). */
  constructor(private readonly afterChange: () => void) {}

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  snapshot = () => this.state;

  async ask(text: string) {
    const question = text.trim();
    if (!question || (this.state.working && !this.waiting)) return;
    this.stop();
    this.messages.push({ role: "user", content: question });
    this.add({ kind: "question", id: this.id(), text: question });
    const run = new AbortController();
    this.run = run;
    this.update({ working: true });
    try {
      await this.steps(run.signal);
    } catch (error) {
      if (!run.signal.aborted) {
        // Every call the model asked for needs a result, or the next request is refused (J21).
        this.answerOpenCalls(FAILED);
        this.failRunningRows(() => "This step failed.");
        this.add({ kind: "problem", id: this.id(), text: problemOf(error) });
      }
    } finally {
      if (this.run === run) {
        this.run = null;
        this.update({ working: false });
      }
    }
  }

  confirm(cardId: number) {
    if (this.waiting?.cardId === cardId) this.waiting.decide("confirmed");
  }

  cancel(cardId: number) {
    if (this.waiting?.cardId === cardId) this.waiting.decide("cancelled");
  }

  /**
   * Ends the question being worked out. A change already confirmed stays made, nothing else
   * runs, and a reply on its way is dropped (J3). Every call the model asked for gets a result,
   * so the conversation can go on.
   */
  stop() {
    if (!this.run) return;
    this.run.abort();
    this.run = null;
    const waiting = this.waiting;
    if (waiting) {
      this.answerCall(waiting.callId, DECLINED);
      waiting.decide("stopped");
    }
    const changing = this.changing;
    this.changing = null;
    if (changing) this.answerCall(changing.callId, STOPPED_MAYBE_MADE);
    this.answerOpenCalls(STOPPED);
    this.failRunningRows((rowId) => (rowId === changing?.rowId ? CHANGE_STOPPED : STOPPED_ROW));
    this.update({ working: false });
  }

  /** Marks every row still running, and every card still waiting, as ended. */
  private failRunningRows(messageFor: (rowId: number) => string) {
    this.update({
      items: this.state.items.map((item) => {
        if (item.kind === "card" && item.status === "waiting") return { ...item, status: "cancelled" };
        if (item.kind === "tool" && item.status === "running")
          return { ...item, status: "failed", message: messageFor(item.id) };
        return item;
      }),
    });
  }

  /** New conversation: stops any question and clears everything (J4). */
  clear() {
    this.stop();
    this.messages = [];
    this.update({ items: [] });
  }

  private async steps(signal: AbortSignal) {
    for (let step = 0; ; step += 1) {
      const message = await this.chat(signal);
      this.messages.push(message);
      const calls = message.tool_calls ?? [];
      if (calls.length === 0) {
        this.add({ kind: "answer", id: this.id(), text: message.content ?? "" });
        return;
      }
      if (step >= MOST_STEPS) {
        this.answerOpenCalls(STOPPED);
        this.add({ kind: "answer", id: this.id(), text: TOO_MANY_STEPS });
        return;
      }
      for (const call of calls) await this.runCall(call, signal);
    }
  }

  private async chat(signal: AbortSignal): Promise<ModelMessage> {
    const { message } = await api<{ message: ModelMessage }>("/copilot/chat", {
      method: "POST",
      body: { messages: this.messages },
      signal,
    });
    stopIfAborted(signal);
    return message;
  }

  private async runCall(toolCall: ToolCall, signal: AbortSignal) {
    let call: Call;
    try {
      call = checkCall(toolCall.function.name, toolCall.function.arguments);
    } catch (error) {
      // A call that doesn't fit the list runs nothing, and the model is told why (J23).
      this.answerCall(toolCall.id, JSON.stringify({ error: failureOf(error) }));
      return;
    }
    if (call.tool.change) await this.change(call, toolCall.id, signal);
    else await this.tool(call, toolCall.id, signal, () => runRead(call, signal));
  }

  private async change(call: Call, callId: string, signal: AbortSignal) {
    let card: Card;
    try {
      card = await cardFor(call, signal);
    } catch (error) {
      stopIfAborted(signal);
      if (!(error instanceof Refusal || error instanceof ApiError)) throw error;
      const failure = failureOf(error);
      this.add({ kind: "tool", id: this.id(), words: failedWords(call), status: "failed", message: failure });
      this.answerCall(callId, JSON.stringify({ error: failure }));
      return;
    }
    stopIfAborted(signal);
    const decision = await this.decide(card, callId);
    stopIfAborted(signal);
    if (decision === "cancelled") {
      this.answerCall(callId, DECLINED);
      return;
    }
    await this.tool(call, callId, signal, async (rowId) => {
      const changing = { rowId, callId };
      this.changing = changing;
      try {
        const result = await runChange(call, signal);
        this.afterChange();
        return result;
      } catch (error) {
        // Stopped on its way, the change may still have been made, so the screen reads what's there (J12).
        if (signal.aborted) this.afterChange();
        throw error;
      } finally {
        // Stop has already let go of it, and a later run may hold its own.
        if (this.changing === changing) this.changing = null;
      }
    });
  }

  /** Shows the card and waits for Confirm or Cancel (J10, J11). */
  private decide(card: Card, callId: string): Promise<Decision> {
    const cardId = this.id();
    this.add({ kind: "card", id: cardId, status: "waiting", ...card });
    return new Promise((resolve) => {
      this.waiting = {
        cardId,
        callId,
        decide: (decision) => {
          this.waiting = null;
          this.setItem(cardId, { status: decision === "confirmed" ? "confirmed" : "cancelled" });
          resolve(decision);
        },
      };
    });
  }

  /** Runs a tool with its row in the conversation, and sends the model its result or the backend's message. */
  private async tool(
    call: Call,
    callId: string,
    signal: AbortSignal,
    work: (rowId: number) => Promise<{ reply: unknown; words: string }>,
  ) {
    const rowId = this.id();
    this.add({ kind: "tool", id: rowId, words: runningWords(call), status: "running" });
    try {
      const { reply, words } = await work(rowId);
      stopIfAborted(signal);
      this.setItem(rowId, { words, status: "done" });
      this.answerCall(callId, JSON.stringify(reply));
    } catch (error) {
      stopIfAborted(signal);
      if (!(error instanceof ApiError)) throw error;
      const failure = failureOf(error);
      this.setItem(rowId, { words: failedWords(call), status: "failed", message: failure });
      this.answerCall(callId, JSON.stringify({ error: failure }));
    }
  }

  private answerCall(callId: string, content: string) {
    this.messages.push({ role: "tool", tool_call_id: callId, content });
  }

  /** Gives every call of the model's last message that has no result yet this one. */
  private answerOpenCalls(content: string) {
    const last = this.messages.findLastIndex((message) => message.role === "assistant");
    const asked = this.messages[last];
    if (!asked || asked.role !== "assistant" || !asked.tool_calls) return;
    const answered = new Set(
      this.messages.slice(last).flatMap((message) => (message.role === "tool" ? [message.tool_call_id] : [])),
    );
    for (const call of asked.tool_calls) if (!answered.has(call.id)) this.answerCall(call.id, content);
  }

  private id() {
    return this.nextId++;
  }

  private add(item: Item) {
    this.update({ items: [...this.state.items, item] });
  }

  private setItem(id: number, changes: Partial<Item>) {
    this.update({
      items: this.state.items.map((item) => (item.id === id ? ({ ...item, ...changes } as Item) : item)),
    });
  }

  private update(changes: Partial<State>) {
    this.state = { ...this.state, ...changes };
    this.listeners.forEach((listener) => listener());
  }
}

function stopIfAborted(signal: AbortSignal) {
  if (signal.aborted) throw new Stopped();
}

/** What the panel says when it gets no answer (J19, J20, J21). The backend's words come as the error's message. */
function problemOf(error: unknown) {
  if (error instanceof ApiError) return error.kind === "connection" ? CONNECTION_MESSAGE : error.message;
  return NO_ANSWER;
}

export function useConversation(conversation: Conversation): State {
  return useSyncExternalStore(conversation.subscribe, conversation.snapshot);
}
