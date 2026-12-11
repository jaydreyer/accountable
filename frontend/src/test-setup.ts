import { act, cleanup } from "@testing-library/react";
import { afterEach, vi } from "vitest";

import { resetFakeAuth } from "./test-session";

// No test reaches Supabase: every one starts signed in with a stand-in session.
vi.mock("@supabase/supabase-js", async () => (await import("./test-session")).supabaseStub);

afterEach(() => {
  cleanup();
  act(() => resetFakeAuth());
});

// jsdom leaves these out, and Radix and cmdk call them.
class ResizeObserverStub {
  observe() {}
  unobserve() {}
  disconnect() {}
}
globalThis.ResizeObserver ??= ResizeObserverStub as unknown as typeof ResizeObserver;
Element.prototype.scrollIntoView ??= () => undefined;
Element.prototype.hasPointerCapture ??= () => false;
Element.prototype.releasePointerCapture ??= () => undefined;
