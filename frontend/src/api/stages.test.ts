import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, test } from "vitest";
import { STAGES } from "../test/fixtures";
import { STAGE_COLORS, stageColor, stageInfo } from "./stages";

describe("stages", () => {
  test("[S1] every stage from /stages has a color", () => {
    for (const stage of STAGES) {
      expect(STAGE_COLORS[stage.id], stage.id).toBeDefined();
      expect(stageColor(stage.id).fill).toMatch(/^#/);
    }
  });

  test("[S1] open and closed stages, labels and default probabilities come from the API", () => {
    const info = stageInfo(STAGES);
    expect(info.openIds).toEqual(["new", "qualified", "proposal", "negotiation"]);
    expect(info.closedIds).toEqual(["won", "lost"]);
    expect(info.label("negotiation")).toBe("Negotiation");
    expect(info.defaultProbability("proposal")).toBe(50);
  });

  test("[S1] the frontend has no stage list of its own", () => {
    const src = path.resolve(__dirname, "..");
    const files: string[] = [];
    const walk = (dir: string) => {
      for (const name of readdirSync(dir)) {
        const full = path.join(dir, name);
        if (statSync(full).isDirectory()) walk(full);
        else if (/\.(ts|tsx)$/.test(name) && !/\.test\.tsx?$/.test(name) && !full.includes(`${path.sep}test${path.sep}`)) files.push(full);
      }
    };
    walk(src);
    const offenders = files.filter((file) => {
      const text = readFileSync(file, "utf8");
      // A list naming several stage IDs in a row, e.g. ["new", "qualified", ...].
      return /["']new["']\s*,\s*["']qualified["']/.test(text) || /["']Qualified["']\s*,\s*["']Proposal["']/.test(text);
    });
    // The types file names the IDs as a type, not a list the UI iterates.
    expect(offenders.map((f) => path.relative(src, f)).filter((f) => f !== path.join("api", "types.ts"))).toEqual([]);
  });
});
