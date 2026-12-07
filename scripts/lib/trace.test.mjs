import assert from "node:assert/strict";
import { test } from "node:test";
import { exitCode, formatReport, specIds, testsIn, trace } from "./trace.mjs";

const SPEC = `
# Spec
- **G1** A sidebar.
- **S4** Close dates.
  - **S4** mentioned again in a sub-item
- **X2** Dev mode reloads.
- **P7** Keyboard moves.
Some text that mentions **T1** in passing is not a requirement.
`;

test("[X4] finds every requirement ID in the spec, once each", () => {
  assert.deepEqual(specIds(SPEC), ["G1", "S4", "X2", "P7"]);
});

test("[X4] matches tagged tests in Python, TypeScript and node:test files", () => {
  const py = `
def test_won_sets_today(client):
    """[S4] [P3] moving to Won sets the close date to today"""
    pass

def test_untagged():
    """no tags here"""
`;
  // Built from pieces so this file's own text isn't read as tagged tests.
  const call = (fn, quote, title) => `${fn}(${quote}${title}${quote}, () => {});`;
  const ts = [
    call("test", '"', "[G1] the sidebar shows five sections"),
    call("it", "'", "[S4] [P3] reopen moves the date"),
    call("test.skip", "`", "[P7] keyboard"),
    call("test", '"', "plain name"),
  ].join("\n");
  const tests = [...testsIn("backend/tests/test_deals.py", py), ...testsIn("e2e/start.spec.ts", ts)];
  assert.deepEqual(
    tests.map((t) => [t.name, t.tags]),
    [
      ["test_won_sets_today", ["S4", "P3"]],
      ["the sidebar shows five sections", ["G1"]],
      ["reopen moves the date", ["S4", "P3"]],
      ["keyboard", ["P7"]],
    ],
  );
});

test("[X4] reports by-hand IDs as such and passes --strict when the rest are tested", () => {
  const tests = [
    { file: "a.test.ts", name: "a", tags: ["G1"] },
    { file: "b.spec.ts", name: "b", tags: ["S4", "P7"] },
  ];
  const result = trace(specIds(SPEC), tests, { X2: "edit and watch it reload" });
  assert.deepEqual(result.untested, []);
  const report = formatReport(result);
  assert.match(report, /X2\s+by hand: edit and watch it reload/);
  assert.match(report, /S4\s+1 tests\s+b\.spec\.ts/);
  assert.equal(exitCode(result, true), 0);
});

test("[X4] --strict fails on an untested ID", () => {
  const result = trace(specIds(SPEC), [{ file: "a.test.ts", name: "a", tags: ["G1"] }], { X2: "by hand" });
  assert.deepEqual(result.untested, ["S4", "P7"]);
  assert.match(formatReport(result), /S4\s+NO TEST/);
  assert.equal(exitCode(result, false), 0);
  assert.equal(exitCode(result, true), 1);
});

test("[X4] --strict fails on a tag that matches no requirement", () => {
  const tests = ["G1", "S4", "P7", "Q9"].map((tag) => ({ file: "a.test.ts", name: tag, tags: [tag] }));
  const result = trace(specIds(SPEC), tests, { X2: "by hand" });
  assert.deepEqual(result.unknownTags, ["Q9"]);
  assert.equal(exitCode(result, true), 1);
});
