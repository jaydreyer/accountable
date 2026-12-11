import { act, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { MODE_KEY, forgetUnsavedTheme, modeFor, readTheme, saveTheme, useTheme } from "./mode";

afterEach(() => {
  forgetUnsavedTheme();
  localStorage.clear();
  delete document.documentElement.dataset.theme;
  vi.unstubAllGlobals();
});

function refuseStorage(method: "getItem" | "setItem") {
  vi.spyOn(Storage.prototype, method).mockImplementation(() => {
    throw new DOMException("The storage is blocked", "SecurityError");
  });
}

/** A device whose light or dark setting the test can change. */
function device(dark: boolean) {
  const listeners = new Set<(event: MediaQueryListEvent) => void>();
  const query = {
    matches: dark,
    addEventListener: (_: string, listener: (event: MediaQueryListEvent) => void) => listeners.add(listener),
    removeEventListener: (_: string, listener: (event: MediaQueryListEvent) => void) => listeners.delete(listener),
  };
  vi.stubGlobal("matchMedia", (text: string) => {
    expect(text).toBe("(prefers-color-scheme: dark)");
    return query;
  });
  return {
    listeners,
    turn(next: boolean) {
      query.matches = next;
      for (const listener of listeners) listener({ matches: next } as MediaQueryListEvent);
    },
  };
}

describe("reading the remembered theme", () => {
  it("is light when nothing is stored", () => {
    expect(readTheme()).toBe("light");
  });

  it.each(["dark", "system", "light"] as const)("is %s when %s is stored", (theme) => {
    localStorage.setItem(MODE_KEY, theme);
    expect(readTheme()).toBe(theme);
  });

  it.each(["Dark", "night", ""])("is light when %j is stored", (value) => {
    localStorage.setItem(MODE_KEY, value);
    expect(readTheme()).toBe("light");
  });

  it("is light, with nothing logged, when the storage can't be read", () => {
    const logged = vi.spyOn(console, "error");
    refuseStorage("getItem");
    expect(readTheme()).toBe("light");
    expect(logged).not.toHaveBeenCalled();
  });
});

describe("what shows", () => {
  it("is the theme itself for Light and Dark, whatever the device", () => {
    expect(modeFor("light", true)).toBe("light");
    expect(modeFor("dark", false)).toBe("dark");
  });

  it("follows the device for System", () => {
    expect(modeFor("system", true)).toBe("dark");
    expect(modeFor("system", false)).toBe("light");
  });
});

describe("saving the theme", () => {
  it("remembers it", () => {
    saveTheme("system");
    expect(localStorage.getItem(MODE_KEY)).toBe("system");
  });

  it("logs nothing when the storage refuses it", () => {
    const logged = vi.spyOn(console, "error");
    refuseStorage("setItem");
    saveTheme("dark");
    expect(logged).not.toHaveBeenCalled();
  });
});

describe("useTheme", () => {
  it("starts from the remembered theme and shows it", () => {
    localStorage.setItem(MODE_KEY, "dark");
    const { result } = renderHook(() => useTheme());
    expect(result.current.theme).toBe("dark");
    expect(document.documentElement.dataset.theme).toBe("dark");
  });

  it("changes, shows and remembers the theme", () => {
    const { result } = renderHook(() => useTheme());
    expect(result.current.mode).toBe("light");
    act(() => result.current.changeTheme("dark"));
    expect(result.current.mode).toBe("dark");
    expect(document.documentElement.dataset.theme).toBe("dark");
    expect(localStorage.getItem(MODE_KEY)).toBe("dark");
  });

  it("still changes for the visit when the storage refuses it", () => {
    refuseStorage("setItem");
    const { result } = renderHook(() => useTheme());
    act(() => result.current.changeTheme("dark"));
    expect(document.documentElement.dataset.theme).toBe("dark");
  });

  it("keeps a theme the storage refused when every screen using it goes, as signing out does", () => {
    refuseStorage("setItem");
    const first = renderHook(() => useTheme());
    act(() => first.result.current.changeTheme("dark"));
    first.unmount();

    const again = renderHook(() => useTheme());
    expect(again.result.current.theme).toBe("dark");
    expect(document.documentElement.dataset.theme).toBe("dark");
  });

  it("keeps every screen that uses it on the same theme", () => {
    const one = renderHook(() => useTheme());
    const other = renderHook(() => useTheme());
    act(() => one.result.current.changeTheme("dark"));
    expect(other.result.current.theme).toBe("dark");
  });

  it("on System, follows the device the moment its setting changes", () => {
    const phone = device(false);
    localStorage.setItem(MODE_KEY, "system");
    const { result, unmount } = renderHook(() => useTheme());
    expect(result.current.mode).toBe("light");

    act(() => phone.turn(true));
    expect(result.current.mode).toBe("dark");
    expect(document.documentElement.dataset.theme).toBe("dark");

    act(() => phone.turn(false));
    expect(document.documentElement.dataset.theme).toBe("light");

    unmount();
    expect(phone.listeners.size).toBe(0);
  });

  it("on Light or Dark, ignores the device", () => {
    const phone = device(true);
    const { result } = renderHook(() => useTheme());
    expect(result.current.mode).toBe("light");
    act(() => phone.turn(false));
    act(() => result.current.changeTheme("dark"));
    act(() => phone.turn(true));
    expect(result.current.mode).toBe("dark");
  });

  it("shows light where the browser can't tell the device's setting", () => {
    vi.stubGlobal("matchMedia", undefined);
    localStorage.setItem(MODE_KEY, "system");
    const { result } = renderHook(() => useTheme());
    expect(result.current.mode).toBe("light");
  });
});
