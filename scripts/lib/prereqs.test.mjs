import assert from "node:assert/strict";
import { test } from "node:test";
import { checkPrereqs, NODE_LINK, nodeMajor, UV_LINK } from "./prereqs.mjs";

test("[X1] Node below 24 gives its install link", () => {
  const problems = checkPrereqs({ nodeVersion: "22.11.0", uvInstalled: true });
  assert.equal(problems.length, 1);
  assert.match(problems[0], /Node\.js 24/);
  assert.ok(problems[0].includes(NODE_LINK));
});

test("[X1] missing uv gives its install link", () => {
  const problems = checkPrereqs({ nodeVersion: "24.1.0", uvInstalled: false });
  assert.equal(problems.length, 1);
  assert.match(problems[0], /uv/);
  assert.ok(problems[0].includes(UV_LINK));
});

test("[X1] both missing reports both", () => {
  assert.equal(checkPrereqs({ nodeVersion: "v20.0.0", uvInstalled: false }).length, 2);
});

test("[X1] Node 24 or later with uv passes", () => {
  assert.deepEqual(checkPrereqs({ nodeVersion: "24.0.0", uvInstalled: true }), []);
  assert.deepEqual(checkPrereqs({ nodeVersion: "26.14.0", uvInstalled: true }), []);
  assert.equal(nodeMajor("v24.3.1"), 24);
});
