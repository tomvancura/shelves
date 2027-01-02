import test from "node:test";
import assert from "node:assert/strict";
import { align, complete, DEEP, LONG, nameAt, resize, settle, type Plan, type Place } from "../src/plan.ts";

const place = (id: string, n: number, away = false): Place => ({ id, away, cases: Array.from({ length: n }, (_, i) => i + 1) });
const apart = (plan: Plan) => {
  const rooms = Object.values(plan);
  rooms.forEach((a, i) => rooms.slice(i + 1).forEach(b => assert.ok(a.x + a.w <= b.x + .01 || b.x + b.w <= a.x + .01 || a.y + a.h <= b.y + .01 || b.y + b.h <= a.y + .01, "rooms overlap")));
  for (const r of rooms) {
    const boxes = Object.values(r.cases).map(s => { const [w, h] = s.up ? [DEEP, LONG] : [LONG, DEEP]; return { l: s.x - w / 2, t: s.y - h / 2, r: s.x + w / 2, b: s.y + h / 2 }; });
    boxes.forEach((a, i) => {
      assert.ok(a.l >= 0 && a.t >= 0 && a.r <= r.w && a.b <= r.h, "a bookshelf is in a wall");
      boxes.slice(i + 1).forEach(b => assert.ok(a.r <= b.l || b.r <= a.l || a.b <= b.t || b.b <= a.t, "bookshelves overlap"));
    });
  }
};

test("every library gets a room, and every bookshelf a place in it, without anyone arranging them", () => {
  for (const sizes of [[1], [0, 1, 2], [1, 3, 2, 1], [9, 4, 1, 1, 2, 12, 5]]) {
    const places = [...sizes.map((n, i) => place(`l${i}`, n)), place("anna", 2, true), place("ben", 1, true)], plan = complete(places, {});
    apart(plan);
    apart(complete(places, {}, true));
    sizes.forEach((n, i) => assert.equal(Object.keys(plan[`l${i}`].cases).length, n));
  }
});

test("what was placed by hand stays, and new rooms and bookshelves find space", () => {
  const first = complete([place("a", 2), place("b", 1)], {}), moved: Plan = { ...first, a: { ...first.a, x: 2000, y: 700, cases: { ...first.a.cases, 2: { x: 100, y: 200, up: false } } } };
  const next = complete([place("a", 3), place("b", 1), place("c", 1), place("anna", 1, true)], moved);
  assert.deepEqual([next.a.x, next.a.cases[2], next.b], [2000, { x: 100, y: 200, up: false }, first.b]);
  apart(next);
  assert.deepEqual(Object.keys(complete([place("b", 1)], moved)), ["b"], "a library that is gone has no room");
});

test("bookshelves go against a wall they are near, and stay in the room when it shrinks", () => {
  assert.deepEqual(settle({ x: 150, y: 40, up: false }, { w: 400, h: 300 }), { x: 150, y: DEEP / 2 + 9, up: false });
  const small = resize({ x: 0, y: 0, w: 400, h: 300, cases: { 1: { x: 320, y: 270, up: false } } }, 50, 220);
  assert.deepEqual([small.w, small.h], [180, 220]);
  apart({ small });
});

test("a room moved next to another shares its wall", () => {
  const room = { x: 411, y: 13, w: 200, h: 200, cases: {} };
  assert.deepEqual(align(room, [{ x: 0, y: 0, w: 400, h: 300, cases: {} }]), { ...room, x: 400, y: 0 });
});

test("a room's name keeps clear of its bookshelves", () => {
  const room = { x: 0, y: 0, w: 400, h: 300 };
  assert.equal(nameAt({ ...room, cases: { 1: { x: 90, y: 26, up: false } } }), 150);
  assert.equal(nameAt({ ...room, cases: { 1: { x: 200, y: 150, up: false } } }), 222);
});
