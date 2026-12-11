import { useEffect, useState, useSyncExternalStore } from "react";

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

/** Remembers the theme, and says whether the browser stored it. */
export function saveTheme(theme: Theme): boolean {
  try {
    localStorage.setItem(MODE_KEY, theme);
    return true;
  } catch {
    // Storage is blocked or full. The spec asks for no error: next time simply opens in light mode.
    return false;
  }
}

// The theme chosen on this visit that the browser wouldn't store, so it still holds
// until the page is closed, signing out and in again included (N8). It lives outside
// any component, because signing out removes every screen that shows the menu.
let unsaved: Theme | null = null;
const themeListeners = new Set<() => void>();

function currentTheme(): Theme {
  return unsaved ?? readTheme();
}

/** Chooses a theme for this browser, and shows it on every screen that follows it. */
export function chooseTheme(next: Theme) {
  unsaved = saveTheme(next) ? null : next;
  themeListeners.forEach((listener) => listener());
}

/** Forgets a theme the browser wouldn't store, as a fresh page would. For the tests. */
export function forgetUnsavedTheme() {
  unsaved = null;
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

/**
 * The chosen theme, what shows, and a way to choose another, which is shown and
 * remembered. The app uses it above the sign-in screen too, so System follows the
 * device whether or not anyone is signed in (N7, N8).
 */
export function useTheme() {
  const theme = useSyncExternalStore((listener) => {
    themeListeners.add(listener);
    return () => themeListeners.delete(listener);
  }, currentTheme);
  const mode = modeFor(theme, useDeviceDark());

  useEffect(() => showMode(mode), [mode]);

  return { theme, mode, changeTheme: chooseTheme };
}
