import test from "node:test";
import assert from "node:assert/strict";
import { CHANGELOG, numbered, type Size } from "../src/changelog.ts";

test("versions are numbered by the size of each change", () => {
  const sizes: Size[] = ["small", "new", "big", "small", "small", "new", "big"]; // newest first
  assert.deepEqual(numbered(sizes.map(size => ({ size, date: "", title: "", notes: [] }))).map(r => r.version),
    ["2.1.1", "2.1.0", "2.0.0", "1.1.2", "1.1.1", "1.1.0", "1.0.0"]);
});

test("the changelog starts at 1.0.0, runs newest first and says something about each version", () => {
  assert.equal(CHANGELOG.at(-1)?.version, "1.0.0");
  const dates = CHANGELOG.map(r => r.date);
  assert.deepEqual(dates, dates.toSorted().reverse());
  for (const r of CHANGELOG) {
    assert.match(r.date, /^\d{4}-\d\d-\d\d$/);
    assert.ok(r.title && r.notes.length && r.notes.every(Boolean), r.version);
  }
});
