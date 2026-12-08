import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it } from "vitest";

import type { Mode } from "../lib/mode";
import { ModeButton } from "./ModeButton";

function Switch({ start = "light" }: { start?: Mode }) {
  const [mode, setMode] = useState<Mode>(start);
  return (
    <>
      <ModeButton mode={mode} onChange={setMode} />
      <output>{mode}</output>
    </>
  );
}

const button = () => screen.getByRole("button", { name: "Dark mode" });

describe("the mode button", () => {
  it("in light mode is a Dark mode switch that's off, showing the moon", () => {
    render(<Switch />);
    expect(button().getAttribute("aria-pressed")).toBe("false");
    expect(button().getAttribute("title")).toBe("Dark mode");
    expect(button().querySelector(".lucide-moon")).not.toBeNull();
  });

  it("turns dark mode on and off when clicked", async () => {
    render(<Switch />);
    await userEvent.click(button());
    expect(button().getAttribute("aria-pressed")).toBe("true");
    expect(button().querySelector(".lucide-sun")).not.toBeNull();
    expect(screen.getByRole("status").textContent).toBe("dark");

    await userEvent.click(button());
    expect(button().getAttribute("aria-pressed")).toBe("false");
    expect(screen.getByRole("status").textContent).toBe("light");
  });

  it.each(["{Enter}", " "])("works from the keyboard with %j", async (key) => {
    render(<Switch />);
    await userEvent.tab();
    expect(document.activeElement).toBe(button());
    await userEvent.keyboard(key);
    expect(screen.getByRole("status").textContent).toBe("dark");
  });
});
