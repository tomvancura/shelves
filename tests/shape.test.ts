import test from "node:test";
import assert from "node:assert/strict";
import { clean, isFlat, size } from "../src/books.ts";
import { parts, withIds } from "../src/review.ts";
import { bookAt, cornerOf, dragCorner, placeOf, rectangle } from "../src/shape.ts";
import type { Reading } from "../src/types.ts";

const W = 2000, H = 500, rad = Math.PI / 180;
// A spine "w" thick and "h" tall that leans clockwise by "deg" round its middle, as the scan reports it.
function leaning(cx: number, cy: number, w: number, h: number, deg: number, dir = "down"): Reading {
  const c = Math.cos(deg * rad), s = Math.sin(deg * rad);
  const [tl, tr, br, bl] = [[-w, -h], [w, -h], [w, h], [-w, h]].map(([x, y]) => [cx + (x * c - y * s) / 2, cy + (x * s + y * c) / 2]);
  const xs = [tl, tr, br, bl].map(p => p[0]), ys = [tl, tr, br, bl].map(p => p[1]);
  return { title: "A", dir, x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys),
    corners: { tlx: tl[0], tly: tl[1], trx: tr[0], try: tr[1], brx: br[0], bry: br[1], blx: bl[0], bly: bl[1] } };
}
const read = (o: Reading) => clean(o, W / H, W, H);
const near = (a: number, b: number, by: number, what?: string) => assert.ok(Math.abs(a - b) <= by, `${what ?? ""} ${a} is not ${b}`);

test("a leaning book is measured along its own edges, in the photo's true proportions", () => {
  for (const deg of [-60, -20, 8, 30, 60]) {
    const r = rectangle(read(leaning(1000, 250, 50, 380, deg)), W, H);
    near(r.lean / rad, deg, .2, "lean");
    near(r.w, 50, 1);
    near(r.h, 380, 1);
    near(r.cx, 1000, 1);
    near(r.cy, 250, 1);
  }
});

test("a leaning pile stays a pile, and a leaning upright book with level lettering isn’t one", () => {
  const flat = read(leaning(1000, 250, 380, 50, 10, "across")), upright = read(leaning(1000, 250, 100, 380, 40, "across"));
  near(rectangle(flat, W, H).lean / rad, 10, .2);
  assert.deepEqual([isFlat(flat), isFlat(upright)], [true, false]);
  near(size(upright).w, .05, .001);
});

test("the corners may come in any order", () => {
  const o = leaning(1000, 250, 50, 380, 15), { tlx, tly, trx, try: tr, brx, bry, blx, bly } = o.corners!;
  assert.deepEqual(read({ ...o, corners: { tlx: brx, tly: bry, trx: tlx, try: tly, brx: trx, bry: tr, blx, bly } }).corners, read(o).corners);
});

test("without usable corners a book keeps its box", () => {
  const o = leaning(1000, 250, 50, 380, 15), { corners, ...plain } = o, box = read(plain);
  assert.ok(!("corners" in box));
  for (const bad of [null, {}, { ...corners, tlx: undefined }, { ...corners, brx: corners!.tlx, bry: corners!.tly }, leaning(300, 250, 50, 380, 15).corners]) {
    assert.deepEqual(read({ ...plain, corners: bad }), box);
  }
  assert.deepEqual(read({ ...o, x0: undefined }).x0, undefined);
});

test("a tap finds the leaning book under it, not the box round its neighbour", () => {
  const books = [read(leaning(1000, 250, 50, 400, 30)), read(leaning(1070, 250, 50, 400, 30))];
  const at = (x: number, y: number) => bookAt(books, x / W, y / H);
  const along = (cx: number, by: number) => at(cx - by * Math.sin(30 * rad), 250 + by * Math.cos(30 * rad));
  for (const by of [-150, 0, 150]) assert.deepEqual([along(1000, by), along(1070, by)], [0, 1]);
  assert.equal(at(1000, 80), -1);
});

test("where boxes overlap, the nearer middle wins, and books without a height or place are fine", () => {
  const books = [{ x0: .1, x1: .4, y0: 0, y1: 1 }, { x0: .3, x1: .6 }, {}];
  assert.deepEqual([.2, .33, .37, .5, .9].map(x => bookAt(books, x, .5)), [0, 0, 1, 1, -1]);
});

test("splitting a leaning book gives leaning parts, in shelf order", () => {
  const [b] = withIds([read(leaning(1000, 250, 100, 380, 20))]), pieces = parts(b, [.25]); // "down": the top of the turned picture is the right side
  const [left, right] = pieces.map(p => rectangle(p, W, H));
  near(left.w, 75, 1);
  near(right.w, 25, 1);
  near(left.lean / rad, 20, .3);
  near(right.h, 380, 1);
  assert.ok(left.cx < right.cx && pieces.every(p => p.x0! < p.x1! && p.y0! < p.y1!));
});

test("dragging a corner of an outline keeps the opposite one where it is, also when it leans", () => {
  for (const lean of [0, 20 * rad, -30 * rad]) for (const end of [true, false]) {
    const box = { cx: 2, cy: .5, w: .3, h: .6, lean }, still = cornerOf(box, !end), [x, y] = cornerOf(box, end);
    const next = dragCorner(box, end, x + .02, y - .03, 4), fixed = cornerOf(next, !end), moved = cornerOf(next, end);
    near(fixed[0], still[0], 1e-9); near(fixed[1], still[1], 1e-9);
    near(moved[0], x + .02, 1e-9); near(moved[1], y - .03, 1e-9);
    const over = dragCorner(box, end, still[0], still[1], 4);
    assert.ok(over.w > 0 && over.h > 0, "it can't be turned inside out");
  }
});

test("an outline drawn by hand is stored like one from a scan", () => {
  const r = { cx: 2, cy: .5, w: .2, h: .7, lean: 15 * rad }, back = rectangle(placeOf(r, 4, 1), 4, 1);
  for (const k of ["cx", "cy", "w", "h", "lean"] as const) near(back[k], r[k], .002, k);
  const { x0, y1, corners } = placeOf({ ...r, cx: 0, cy: 1, lean: 0 }, 4, 1);
  assert.deepEqual([x0, y1, corners], [0, 1, undefined], "it stops at the photo's edge");
});
