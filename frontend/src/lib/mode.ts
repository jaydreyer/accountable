import { useEffect, useState } from "react";

/** Also read by the script in index.html, which sets dark mode before the page first paints. */
export const MODE_KEY = "accountable-mode";

/** The theme chosen in the user menu. System follows the device's own setting (N7). */
export type Theme = "light" | "dark" | "system";
/** What shows. */
export type Mode = "light" | "dark";

export const THEMES: Theme[] = ["light", "dark", "system"];

const DEVICE_DARK = "(prefers-color-scheme: dark)";

/** The theme remembered in this browser. Anything else, or storage that can't be read, means light. */
export function readTheme(): Theme {
  try {
    const stored = localStorage.getItem(MODE_KEY);
    return stored === "dark" || stored === "system" ? stored : "light";
  } catch {
    return "light";
  }
}

function deviceQuery(): MediaQueryList | null {
  return typeof window.matchMedia === "function" ? window.matchMedia(DEVICE_DARK) : null;
}

export function deviceIsDark(): boolean {
  return deviceQuery()?.matches ?? false;
}

export function modeFor(theme: Theme, deviceDark: boolean): Mode {
  if (theme === "system") return deviceDark ? "dark" : "light";
  return theme;
}

export function showMode(mode: Mode) {
  document.documentElement.dataset.theme = mode;
}

/** Remembers the theme. If the browser won't store it, it still holds for this visit. */
export function saveTheme(theme: Theme) {
  try {
    localStorage.setItem(MODE_KEY, theme);
  } catch {
    // Storage is blocked or full. The spec asks for no error: next time simply opens in light mode.
  }
}

/** Whether the device is set to dark, kept up to date as its setting changes. */
function useDeviceDark() {
  const [dark, setDark] = useState(deviceIsDark);
  useEffect(() => {
    const query = deviceQuery();
    if (!query) return;
    const follow = (event: MediaQueryListEvent) => setDark(event.matches);
    query.addEventListener("change", follow);
    return () => query.removeEventListener("change", follow);
  }, []);
  return dark;
}

/** The chosen theme, what shows, and a way to choose another, which is shown and remembered. */
export function useTheme() {
  const [theme, setTheme] = useState(readTheme);
  const mode = modeFor(theme, useDeviceDark());

  useEffect(() => showMode(mode), [mode]);

  function changeTheme(next: Theme) {
    saveTheme(next);
    setTheme(next);
  }

  return { theme, mode, changeTheme };
}
