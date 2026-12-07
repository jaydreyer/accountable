import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { buildIfNeeded, needsBuild } from "./build.mjs";

function project() {
  const root = mkdtempSync(path.join(os.tmpdir(), "acc-build-"));
  const frontendDir = path.join(root, "frontend");
  mkdirSync(path.join(frontendDir, "src", "pages"), { recursive: true });
  writeFileSync(path.join(frontendDir, "index.html"), "<div id=root></div>");
  writeFileSync(path.join(frontendDir, "vite.config.ts"), "export default {}");
  writeFileSync(path.join(frontendDir, "src", "main.tsx"), "console.log(1)");
  writeFileSync(path.join(frontendDir, "src", "pages", "Home.tsx"), "export {}");
  const distDir = path.join(frontendDir, "dist");
  const options = { frontendDir, distDir, stampFile: path.join(root, ".build-stamp"), log: () => {} };
  let builds = 0;
  const build = () =>
    buildIfNeeded({
      ...options,
      run: () => {
        builds += 1;
        mkdirSync(distDir, { recursive: true });
        writeFileSync(path.join(distDir, "index.html"), "built");
      },
    });
  return { frontendDir, options, build, builds: () => builds };
}

test("[X1] builds the first time", () => {
  const p = project();
  assert.equal(p.build(), true);
  assert.equal(p.builds(), 1);
});

test("[X1] skips the build when nothing changed", () => {
  const p = project();
  p.build();
  assert.equal(needsBuild(p.options), false);
  assert.equal(p.build(), false);
  assert.equal(p.builds(), 1);
});

test("[X1] rebuilds when a source file changes", () => {
  const p = project();
  p.build();
  writeFileSync(path.join(p.frontendDir, "src", "pages", "Home.tsx"), "export const x = 1");
  assert.equal(p.build(), true);
  assert.equal(p.builds(), 2);
});

test("[X1] rebuilds when index.html or the config changes, or a file is added", () => {
  const p = project();
  p.build();
  writeFileSync(path.join(p.frontendDir, "index.html"), "<div id=app></div>");
  assert.equal(p.build(), true);
  writeFileSync(path.join(p.frontendDir, "vite.config.ts"), "export default { base: '/' }");
  assert.equal(p.build(), true);
  writeFileSync(path.join(p.frontendDir, "src", "new.ts"), "");
  assert.equal(p.build(), true);
  assert.equal(p.builds(), 4);
});

test("[X1] a failed build leaves no stamp, so the next run tries again", () => {
  const p = project();
  assert.throws(() =>
    buildIfNeeded({
      ...p.options,
      run: () => {
        throw new Error("vite failed");
      },
    }),
  );
  assert.equal(needsBuild(p.options), true);
});
