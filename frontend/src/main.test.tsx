import { act, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";

vi.mock("./App", () => ({ App: () => <p>The whole app</p> }));

it("draws the app into the page's root element", async () => {
  document.body.innerHTML = '<div id="root"></div>';

  await act(async () => {
    await import("./main");
  });

  const root = document.getElementById("root")!;
  expect(root.contains(screen.getByText("The whole app"))).toBe(true);
});
