import test from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { releases, type Entry, type Size } from "../src/changelog.ts";

const folder = new URL("../src/changelog/", import.meta.url);
const files: Record<string, Entry> = Object.fromEntries(readdirSync(folder).map(f => [f, JSON.parse(readFileSync(new URL(f, folder), "utf8"))]));

test("versions are numbered by the size of each change, in the order of their file names", () => {
  const sizes: Size[] = ["big", "new", "small", "small", "big", "new", "small"]; // oldest first
  const made = sizes.map((size, i): [string, Entry] => [`./changelog/2026-01-0${i + 1}-0900-x.json`, { size, title: "", notes: [] }]);
  const list = releases(Object.fromEntries(made.toReversed()));
  assert.deepEqual(list.map(r => r.version), ["2.1.1", "2.1.0", "2.0.0", "1.1.2", "1.1.1", "1.1.0", "1.0.0"]);
  assert.equal(list[0]!.date, "2026-01-07");
});

test("every changelog file has a date and time in its name, a size, a title and notes", () => {
  for (const [name, { size, title, notes, ...rest }] of Object.entries(files)) {
    const [, date, time] = name.match(/^(\d{4}-\d\d-\d\d)-(\d{4})-[a-z0-9-]+\.json$/) ?? assert.fail(`${name} should be named like 2026-12-31-1430-a-few-words.json`);
    const at = `${date}T${time!.slice(0, 2)}:${time!.slice(2)}`;
    assert.ok(!Number.isNaN(Date.parse(`${at}Z`)) && new Date(`${at}Z`).toISOString().startsWith(at), `${name} has no such date or time`);
    assert.ok(["big", "new", "small"].includes(size), `${name} needs a size: big, new or small`);
    assert.ok(typeof title === "string" && title && Array.isArray(notes) && notes.length && notes.every(n => typeof n === "string" && n), `${name} needs a title and notes`);
    assert.deepEqual(rest, {}, `${name} has something the page doesn't show`);
  }
  assert.equal(releases(files).at(-1)?.version, "1.0.0");
});
