import { Check, CircleAlert, LoaderCircle, X } from "lucide-react";
import { useEffect, useRef, useState, type KeyboardEvent, type Ref } from "react";

import { ConfirmCard } from "./ConfirmCard";
import type { Conversation, Item, State } from "./conversation";

export const EXAMPLES = ["Which deals close this month?", "What follow-ups are overdue?", "What do customers owe us?"];
export const NOT_SET_UP = "The Copilot isn't set up. Add an OpenRouter key to turn it on.";
const MAX_QUESTION = 2000;

type Props = {
  state: State;
  /** Whether a key is set. Undefined until the backend says. */
  ready: boolean | undefined;
  conversation: Conversation;
  onClose: () => void;
};

/** The panel beside the page: the conversation, the box, Stop and New conversation (Copilot panel, J1 to J5). */
export function CopilotPanel({ state, ready, conversation, onClose }: Props) {
  const box = useRef<HTMLTextAreaElement>(null);
  const panel = useRef<HTMLElement>(null);

  // The box can't take focus while disabled, so it takes it once the backend says a key is set.
  useEffect(() => {
    if (ready) box.current?.focus();
  }, [ready]);

  // Escape closes the panel while focus is in it, and leaves the page's own Escape alone otherwise.
  useEffect(() => {
    function closeOnEscape(event: globalThis.KeyboardEvent) {
      if (event.key !== "Escape" || !panel.current?.contains(event.target as Node)) return;
      event.stopPropagation();
      onClose();
    }
    document.addEventListener("keydown", closeOnEscape);
    return () => document.removeEventListener("keydown", closeOnEscape);
  }, [onClose]);

  return (
    <section
      ref={panel}
      aria-label="Copilot"
      className="fixed top-[76px] right-5 bottom-4 z-40 flex w-[400px] flex-col rounded-panel bg-raised shadow-(--shadow-popover)"
    >
      <header className="flex flex-none items-center gap-2 px-5 pt-4 pb-3">
        <h2 className="mr-auto text-base leading-6 font-semibold">Copilot</h2>
        <button
          type="button"
          className="link text-[13px] leading-[18px] font-semibold"
          onClick={() => conversation.clear()}
        >
          New conversation
        </button>
        <button type="button" className="icon-btn" aria-label="Close the Copilot" onClick={onClose}>
          <X size={18} aria-hidden="true" />
        </button>
      </header>
      <Messages items={state.items} conversation={conversation} ready={ready} />
      <AskBox ref={box} state={state} ready={ready} conversation={conversation} />
    </section>
  );
}

type MessagesProps = { items: Item[]; conversation: Conversation; ready: boolean | undefined };

function Messages({ items, conversation, ready }: MessagesProps) {
  const end = useRef<HTMLDivElement>(null);

  useEffect(() => {
    end.current?.scrollIntoView?.({ block: "end" });
  }, [items]);

  return (
    <div role="log" aria-label="Conversation" className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-5 py-2">
      {ready === false && <Problem text={NOT_SET_UP} />}
      {ready !== false && items.length === 0 && <Welcome conversation={conversation} />}
      {items.map((item) => (
        <Shown key={item.id} item={item} conversation={conversation} />
      ))}
      <div ref={end} />
    </div>
  );
}

function Welcome({ conversation }: { conversation: Conversation }) {
  return (
    <div className="flex flex-col gap-3">
      <p className="text-muted">
        Ask about your deals, contacts and money, or ask for a change. Changes wait for you to confirm.
      </p>
      <div className="flex flex-col items-start gap-2">
        {EXAMPLES.map((example) => (
          <button
            key={example}
            type="button"
            className="btn btn-secondary"
            onClick={() => void conversation.ask(example)}
          >
            {example}
          </button>
        ))}
      </div>
    </div>
  );
}

/** Everything shows as React text, never as markup, so nothing in an answer can load from anywhere (J5). */
function Shown({ item, conversation }: { item: Item; conversation: Conversation }) {
  switch (item.kind) {
    case "question":
      return (
        <p className="ml-10 self-end rounded-card bg-page px-3 py-2 whitespace-pre-wrap [overflow-wrap:anywhere]">
          {item.text}
        </p>
      );
    case "answer":
      return <p className="mr-6 whitespace-pre-wrap [overflow-wrap:anywhere]">{item.text}</p>;
    case "tool":
      return <ToolRow item={item} />;
    case "card":
      return (
        <ConfirmCard
          card={item}
          onConfirm={() => conversation.confirm(item.id)}
          onCancel={() => conversation.cancel(item.id)}
        />
      );
    case "problem":
      return <Problem text={item.text} />;
  }
}

function ToolRow({ item }: { item: Extract<Item, { kind: "tool" }> }) {
  return (
    <p className="flex items-start gap-1.5 text-[13px] leading-[18px] font-semibold text-muted">
      {item.status === "running" && (
        <LoaderCircle
          size={14}
          aria-hidden="true"
          className="mt-0.5 flex-none animate-spin motion-reduce:animate-none"
        />
      )}
      {item.status === "done" && <Check size={14} aria-hidden="true" className="mt-0.5 flex-none" />}
      {item.status === "failed" && <X size={14} aria-hidden="true" className="mt-0.5 flex-none text-raspberry-text" />}
      <span className="[overflow-wrap:anywhere]">
        {item.words}
        {item.message && <span className="text-raspberry-text">: {item.message}</span>}
      </span>
    </p>
  );
}

function Problem({ text }: { text: string }) {
  return (
    <p role="alert" className="flex items-start gap-2">
      <CircleAlert size={18} aria-hidden="true" className="mt-px flex-none text-raspberry-text" />
      {text}
    </p>
  );
}

type AskBoxProps = {
  ref: Ref<HTMLTextAreaElement>;
  state: State;
  ready: boolean | undefined;
  conversation: Conversation;
};

function AskBox({ ref, state, ready, conversation }: AskBoxProps) {
  const [text, setText] = useState("");
  const waiting = state.items.some((item) => item.kind === "card" && item.status === "waiting");
  // While a card waits, the person may send a new message, which cancels it (J13).
  const busy = state.working && !waiting;
  const off = ready !== true;

  function send() {
    if (busy || off || !text.trim()) return;
    void conversation.ask(text);
    setText("");
  }

  function sendOnEnter(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key !== "Enter" || event.shiftKey || event.nativeEvent.isComposing) return;
    event.preventDefault();
    send();
  }

  return (
    <div className="flex-none px-5 pt-2 pb-4">
      <div className="flex items-end gap-2">
        <textarea
          ref={ref}
          aria-label="Ask the Copilot"
          placeholder="Ask the Copilot"
          rows={1}
          maxLength={MAX_QUESTION}
          disabled={off}
          value={text}
          onChange={(event) => setText(event.target.value)}
          onKeyDown={sendOnEnter}
          className="input max-h-[118px] min-h-[38px] flex-1 resize-none [field-sizing:content]"
        />
        {state.working ? (
          <button type="button" className="btn btn-secondary" onClick={() => conversation.stop()}>
            Stop
          </button>
        ) : (
          <button type="button" className="btn btn-primary" disabled={off} onClick={send}>
            Send
          </button>
        )}
      </div>
      <p className="mt-2 text-[13px] leading-[18px] text-muted">
        Answers come from an OpenRouter model and can be wrong.
      </p>
    </div>
  );
}
