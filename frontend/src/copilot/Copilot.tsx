import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";

import { api } from "../lib/api";
import { Conversation, useConversation } from "./conversation";
import { CopilotButton } from "./CopilotButton";
import { CopilotPanel } from "./CopilotPanel";

type Status = { ready: boolean; model: string };

/**
 * The top bar's Copilot button and its panel (J1). It lives in the shell, which stays put
 * as the person moves between pages, so the conversation does too. Signing out drops the
 * whole session, this with it, and a reply still on its way is dropped (J4, U5).
 */
export function Copilot() {
  const client = useQueryClient();
  const [conversation] = useState(() => new Conversation(() => void client.invalidateQueries()));
  const state = useConversation(conversation);
  const status = useQuery({ queryKey: ["copilot"], queryFn: () => api<Status>("/copilot") });
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);

  useEffect(() => () => conversation.stop(), [conversation]);

  function close() {
    setOpen(false);
    button.current?.focus();
  }

  return (
    <>
      <CopilotButton ref={button} open={open} onToggle={() => setOpen((was) => !was)} />
      {open && <CopilotPanel state={state} ready={status.data?.ready} conversation={conversation} onClose={close} />}
    </>
  );
}
