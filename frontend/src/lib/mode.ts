import { useEffect, useState } from "react";

/** Also read by the script in index.html, which sets dark mode before the page first paints. */
export const MODE_KEY = "accountable-mode";

export type Mode = "light" | "dark";

/** The mode remembered in this browser. Anything but "dark", or storage that can't be read, means light. */
export function readMode(): Mode {
  try {
    return localStorage.getItem(MODE_KEY) === "dark" ? "dark" : "light";
  } catch {
    return "light";
  }
}

export function showMode(mode: Mode) {
  document.documentElement.dataset.theme = mode;
}

/** Shows the mode and remembers it. If the browser won't store it, it still holds for this visit. */
export function saveMode(mode: Mode) {
  showMode(mode);
  try {
    localStorage.setItem(MODE_KEY, mode);
  } catch {
    // Storage is blocked or full. The spec asks for no error: next time simply opens in light mode.
  }
}

export function useMode() {
  const [mode, setMode] = useState(readMode);

  useEffect(() => showMode(mode), [mode]);

  function changeMode(next: Mode) {
    saveMode(next);
    setMode(next);
  }

  return [mode, changeMode] as const;
}
