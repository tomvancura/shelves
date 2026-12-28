import test from "node:test";
import assert from "node:assert/strict";
import { isNew, tourSeen } from "../src/tour.ts";

test("the tour opens by itself only for someone without books, until they close it", () => {
  const kept = new Map<string, string>();
  Object.defineProperty(globalThis, "localStorage", { configurable: true, value: { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => kept.set(k, v) } });
  const row = { "study-1-1": { room: "Study", bookcase: 1, shelf: 1, photo: "", books: [] } };
  assert.equal(isNew("ann", row), false);
  assert.equal(isNew("ann", {}), true);
  tourSeen("ann");
  assert.equal(isNew("ann", {}), false);
  assert.equal(isNew("bob", {}), true); // someone else on the same device
});
