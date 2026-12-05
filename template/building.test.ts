import assert from "node:assert/strict";
import { run } from "./app.ts";
import input from "./fixture.json" with { type: "json" };
const rows = run(input as Parameters<typeof run>[0]);
assert.equal(
  rows.find((r) => r.room === "寝室" && r.rule === "天井高さ")?.status,
  "fail",
);
assert.equal(
  rows.find((r) => r.room === "居間" && r.rule === "有効採光")?.status,
  "pass",
);
assert.equal(
  rows.find((r) => r.room === "書斎" && r.rule === "有効採光")?.status,
  "review",
);
