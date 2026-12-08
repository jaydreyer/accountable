import { act, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { MODE_KEY, readMode, saveMode, useMode } from "./mode";

afterEach(() => {
  localStorage.clear();
  delete document.documentElement.dataset.theme;
});

function refuseStorage(method: "getItem" | "setItem") {
  vi.spyOn(Storage.prototype, method).mockImplementation(() => {
    throw new DOMException("The storage is blocked", "SecurityError");
  });
}

describe("reading the remembered mode", () => {
  it("is light when nothing is stored", () => {
    expect(readMode()).toBe("light");
  });

  it("is dark when dark is stored", () => {
    localStorage.setItem(MODE_KEY, "dark");
    expect(readMode()).toBe("dark");
  });

  it.each(["light", "Dark", "night", ""])("is light when %j is stored", (value) => {
    localStorage.setItem(MODE_KEY, value);
    expect(readMode()).toBe("light");
  });

  it("is light, with nothing logged, when the storage can't be read", () => {
    const logged = vi.spyOn(console, "error");
    refuseStorage("getItem");
    expect(readMode()).toBe("light");
    expect(logged).not.toHaveBeenCalled();
  });
});

describe("saving the mode", () => {
  it("remembers dark mode and shows it", () => {
    saveMode("dark");
    expect(localStorage.getItem(MODE_KEY)).toBe("dark");
    expect(document.documentElement.dataset.theme).toBe("dark");
  });

  it("puts light mode back", () => {
    saveMode("dark");
    saveMode("light");
    expect(localStorage.getItem(MODE_KEY)).toBe("light");
    expect(document.documentElement.dataset.theme).toBe("light");
  });

  it("still shows the mode, with nothing logged, when the storage refuses it", () => {
    const logged = vi.spyOn(console, "error");
    refuseStorage("setItem");
    saveMode("dark");
    expect(document.documentElement.dataset.theme).toBe("dark");
    expect(logged).not.toHaveBeenCalled();
  });
});

describe("useMode", () => {
  it("starts from the remembered mode and shows it", () => {
    localStorage.setItem(MODE_KEY, "dark");
    const { result } = renderHook(() => useMode());
    expect(result.current[0]).toBe("dark");
    expect(document.documentElement.dataset.theme).toBe("dark");
  });

  it("changes, shows and remembers the mode", () => {
    const { result } = renderHook(() => useMode());
    expect(result.current[0]).toBe("light");
    act(() => result.current[1]("dark"));
    expect(result.current[0]).toBe("dark");
    expect(document.documentElement.dataset.theme).toBe("dark");
    expect(localStorage.getItem(MODE_KEY)).toBe("dark");
  });
});
