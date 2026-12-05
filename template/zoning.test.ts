import assert from "node:assert/strict";
import { run } from "./app.ts";
import input from "./fixture.json" with { type: "json" };
const rows = run(input as Parameters<typeof run>[0]);
assert.equal(rows[0].actual, "60%");
assert.equal(rows[1].actual, "200%");
assert.equal(run({ elements: [], zone: null })[0].status, "review");
assert.equal(
  run({
    elements: [],
    zone: { A29_004: 12, A29_005: "工業専用地域", A29_006: 60, A29_007: 200 },
  })[2].actual,
  "住宅：原則不可",
);
