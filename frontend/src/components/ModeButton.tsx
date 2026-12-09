import { Moon, Sun } from "lucide-react";

import type { Mode } from "../lib/mode";

type Props = { mode: Mode; onChange: (mode: Mode) => void };

/** Switches between light and dark mode. Screen readers hear it as a "Dark mode" switch, on or off. */
export function ModeButton({ mode, onChange }: Props) {
  const dark = mode === "dark";
  return (
    <button
      type="button"
      aria-label="Dark mode"
      aria-pressed={dark}
      title="Dark mode"
      onClick={() => onChange(dark ? "light" : "dark")}
      className="flex size-9 items-center justify-center rounded-control text-muted hover:bg-hover hover:text-ink"
    >
      {dark ? <Sun size={17} aria-hidden /> : <Moon size={17} aria-hidden />}
    </button>
  );
}
