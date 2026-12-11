import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

const STYLES = readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), "styles.css"), "utf8");

/** The custom properties declared in the first block that starts with `opening`. */
function block(opening: string): Record<string, string> {
  const start = STYLES.indexOf(`${opening} {`);
  expect(start, opening).toBeGreaterThan(-1);
  const end = STYLES.indexOf("\n}", start);
  const values: Record<string, string> = {};
  for (const [, name, value] of STYLES.slice(start, end).matchAll(/^\s*--([\w-]+):\s*([^;]+);/gm)) {
    values[name] = value.trim().toLowerCase();
  }
  return values;
}

const light = block("@theme");
const dark = { ...light, ...block('[data-theme="dark"]') };

// Light mode has to look exactly as it did before dark mode, so these are pinned, with the tokens added since.
const LIGHT = {
  "color-page": "#f0f4f5",
  "color-panel": "#ffffff",
  "color-hover": "#f0f4f5",
  "color-ink": "#073b4c",
  "color-muted": "#4a6b76",
  "color-sea-green": "#06d6a0",
  "color-sea-green-text": "#047a5b",
  "color-marigold": "#ffc145",
  "color-marigold-text": "#866522",
  "color-coral": "#f78c6b",
  "color-cerulean": "#118ab2",
  "color-raspberry": "#ef476f",
  "color-chip-info": "#107fa4",
  "color-chip-alert": "#d23e62",
  "color-late-tint": "#fdecf1",
  "color-won": "#073b4c",
  "color-on-won": "#cdd8db",
  "color-on-bright": "#073b4c",
  "color-on-strong": "#ffffff",
  "color-bar-soft": "#839da5",
  "color-grid": "#e4ecee",
  "color-pill": "#f0f4f5",
  "color-slot": "color-mix(in oklab, #cdd8db 50%, transparent)",
  "color-rule": "#cdd8db",
  "color-backdrop": "color-mix(in oklab, #073b4c 40%, transparent)",
  "color-label-halo": "transparent",
  "color-avatar": "#ffc145",
  "color-float-edge": "transparent",
  "shadow-tooltip": "0 6px 20px rgba(7, 59, 76, 0.18)",
  "shadow-picker": "0 8px 28px rgba(7, 59, 76, 0.2)",
  "shadow-drag": "0 10px 28px rgba(7, 59, 76, 0.22)",
  "shadow-dialog": "0 12px 40px rgba(7, 59, 76, 0.24)",
};

function luminance(hex: string) {
  const channels = [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16) / 255);
  const [r, g, b] = channels.map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(one: string, two: string) {
  const [high, low] = [luminance(one), luminance(two)].sort((a, b) => b - a);
  return (high + 0.05) / (low + 0.05);
}

describe("light mode colors", () => {
  it("are exactly the ones the app had before dark mode", () => {
    expect(Object.fromEntries(Object.entries(light).filter(([name]) => /^(color|shadow)-/.test(name)))).toEqual(LIGHT);
  });

  it.each([
    ["ink", "panel", 4.5],
    ["ink", "page", 4.5],
    ["muted", "panel", 4.5],
    ["muted", "page", 4.5],
    ["muted", "late-tint", 4.5],
    ["sea-green-text", "panel", 4.5],
    ["sea-green-text", "page", 4.5],
    ["marigold-text", "panel", 4.5],
    ["marigold-text", "page", 4.5],
    ["on-won", "won", 4.5],
    ["on-bright", "sea-green", 4.5],
    ["on-bright", "marigold", 4.5],
    ["on-bright", "coral", 4.5],
    ["on-bright", "avatar", 4.5],
    ["on-strong", "chip-info", 4.5],
    ["on-strong", "chip-alert", 4.5],
  ])("%s on %s reaches %s:1", (text, background, ratio) => {
    expect(contrast(light[`color-${text}`], light[`color-${background}`])).toBeGreaterThanOrEqual(ratio);
  });
});

// The dark column of the spec's color tokens.
const DARK = {
  "color-page": "#04232e",
  "color-panel": "#000000",
  "color-hover": "#0b2e3a",
  "color-ink": "#cdd8db",
  "color-muted": "#8aa4ad",
  "color-sea-green-text": "#06d6a0",
  "color-marigold-text": "#ffc145",
  "color-late-tint": "#3a1422",
  "color-won": "#cdd8db",
  "color-on-won": "#073b4c",
  "color-bar-soft": "#5e7a84",
  "color-grid": "#1b3a45",
  "color-pill": "#1b3a45",
  "color-slot": "#1b3a45",
  "color-rule": "#8aa4ad",
  "color-backdrop": "color-mix(in oklab, #000000 60%, transparent)",
  "color-label-halo": "#000000",
  "color-float-edge": "#1b3a45",
  "shadow-tooltip": "0 6px 20px rgba(0, 0, 0, 0.5)",
  "shadow-picker": "0 8px 28px rgba(0, 0, 0, 0.5)",
  "shadow-drag": "0 10px 28px rgba(0, 0, 0, 0.6)",
  "shadow-dialog": "0 12px 40px rgba(0, 0, 0, 0.6)",
};

// These stay the same in both modes, as the spec's token table says.
const SAME_IN_BOTH = [
  "color-sea-green",
  "color-marigold",
  "color-coral",
  "color-cerulean",
  "color-raspberry",
  "color-chip-info",
  "color-chip-alert",
  "color-on-bright",
  "color-on-strong",
  "color-avatar",
];

describe("dark mode colors", () => {
  it("match the dark column of the spec's color tokens", () => {
    expect(block('[data-theme="dark"]')).toEqual({ ...DARK });
  });

  it("change every token except the brand fills and the text on them", () => {
    const unchanged = Object.keys(LIGHT).filter((name) => !(name in DARK));
    expect(unchanged.sort()).toEqual([...SAME_IN_BOTH].sort());
  });

  it("turn the browser's own controls and scrollbars dark too", () => {
    expect(STYLES).toMatch(/\[data-theme="dark"\] \{\s*color-scheme: dark;/);
  });

  it.each([
    ["ink", "panel", 4.5],
    ["ink", "page", 4.5],
    ["ink", "hover", 4.5],
    ["muted", "panel", 4.5],
    ["muted", "page", 4.5],
    ["muted", "hover", 4.5],
    ["muted", "late-tint", 4.5],
    ["ink", "late-tint", 4.5],
    ["ink", "pill", 4.5],
    ["sea-green-text", "panel", 4.5],
    ["sea-green-text", "page", 4.5],
    ["marigold-text", "panel", 4.5],
    ["marigold-text", "page", 4.5],
    ["on-won", "won", 4.5],
    ["on-bright", "sea-green", 4.5],
    ["on-bright", "marigold", 4.5],
    ["on-bright", "coral", 4.5],
    ["on-bright", "won", 4.5],
    ["on-strong", "chip-info", 4.5],
    ["on-strong", "chip-alert", 4.5],
    // A focus ring needs 3:1 against what's around it.
    ["cerulean", "panel", 3],
    ["cerulean", "page", 3],
  ])("%s on %s reaches %s:1", (text, background, ratio) => {
    expect(contrast(dark[`color-${text}`], dark[`color-${background}`])).toBeGreaterThanOrEqual(ratio);
  });

  // Decision 2: these large fills keep the exact brand colors in both modes, below 4.5:1.
  it.each([
    ["on-strong", "cerulean", 3.96],
    ["on-strong", "raspberry", 3.62],
  ])("keep the agreed exception of %s on %s at %s:1", (text, background, ratio) => {
    expect(contrast(dark[`color-${text}`], dark[`color-${background}`])).toBeCloseTo(ratio, 2);
  });
});
