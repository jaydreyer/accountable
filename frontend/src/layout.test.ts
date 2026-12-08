import { readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

import { MODE_KEY } from "./lib/mode";

const SOURCE = path.dirname(fileURLToPath(import.meta.url));

function filesIn(folder: string): string[] {
  return readdirSync(folder).flatMap((name) => {
    const file = path.join(folder, name);
    return statSync(file).isDirectory() ? filesIn(file) : [file];
  });
}

function code(folder: string) {
  return filesIn(path.join(SOURCE, folder)).filter((file) => /\.tsx?$/.test(file) && !/\.test\.tsx?$/.test(file));
}

describe("the plan's layout rules", () => {
  it.each(["components", "lib"])("%s holds only what any area could use", (folder) => {
    for (const file of code(folder)) {
      expect(readFileSync(file, "utf8"), file).not.toMatch(/from "[^"]*\/crm\//);
    }
  });
});

describe("talking to the backend", () => {
  it("only happens in the fetch client, so every reply gets the same error handling", () => {
    const callers = filesIn(SOURCE)
      .filter((file) => /\.tsx?$/.test(file) && !/\.test\.tsx?$/.test(file) && !file.endsWith("test-utils.tsx"))
      .filter((file) => /\bfetch\(/.test(readFileSync(file, "utf8")))
      .map((file) => path.relative(SOURCE, file));
    expect(callers).toEqual(["lib/api.ts"]);
  });
});

describe("files that read data", () => {
  it("never pass a plain date to new Date, which reads it as UTC", () => {
    const allowed = /new Date\((\)|shown\))/; // shown comes from a date and time box, which has no zone either way.
    for (const file of code(".")) {
      for (const line of readFileSync(file, "utf8").split("\n")) {
        if (line.includes("new Date(")) expect(line, file).toMatch(allowed);
      }
    }
  });
});

describe("colors", () => {
  // styles.css holds every color, with a light and a dark value, so nothing else may name one.
  const COLOR =
    /#[0-9a-fA-F]{3,8}\b|\brgba?\(|\bhsla?\(|\b(?:text|bg|fill|stroke|border|ring|outline|decoration|shadow)-(?:white|black)\b/;

  it("are only named in styles.css", () => {
    for (const file of code(".")) {
      expect(readFileSync(file, "utf8"), file).not.toMatch(COLOR);
    }
  });

  // Text in charts sets its color through style, so a fill attribute is always a shape.
  it("never use ink as a fill, because ink turns pale in dark mode", () => {
    for (const file of code(".")) {
      expect(readFileSync(file, "utf8"), file).not.toMatch(/\bbg-ink\b|fill="var\(--color-ink\)"/);
    }
  });
});

describe("the remembered mode", () => {
  it("is read by index.html under the same key the app saves it under", () => {
    const page = readFileSync(path.join(SOURCE, "..", "index.html"), "utf8");
    const keys = [...page.matchAll(/localStorage\.getItem\("([^"]+)"\)/g)].map(([, key]) => key);
    expect(keys).toEqual([MODE_KEY]);
  });
});
