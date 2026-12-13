import { MessageSquareText } from "lucide-react";
import type { Ref } from "react";

type Props = { ref: Ref<HTMLButtonElement>; open: boolean; onToggle: () => void };

/** The top bar's button, which opens the panel and closes it again, pressed while it's open (J1). */
export function CopilotButton({ ref, open, onToggle }: Props) {
  return (
    <button
      ref={ref}
      type="button"
      aria-label="Copilot"
      aria-pressed={open}
      onClick={onToggle}
      className={`inline-flex size-9 flex-none items-center justify-center rounded-control text-ink ${
        open ? "bg-sea-green text-midnight" : "bg-page"
      }`}
    >
      <MessageSquareText size={18} strokeWidth={1.75} aria-hidden="true" />
    </button>
  );
}
