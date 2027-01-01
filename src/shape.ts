// The outline of a book in its row's photo. Most are upright boxes; one that leans has four corners of its own.
import type { Direction, Place } from "./types.ts";

type Point = [x: number, y: number];
const points = (c: number[]): Point[] => [0, 2, 4, 6].map(i => [c[i], c[i + 1]]);
const minus = ([a, b]: Point, [c, d]: Point): Point => [a - c, b - d];
const plus = ([a, b]: Point, [c, d]: Point): Point => [a + c, b + d];
const cross = ([a, b]: Point, [c, d]: Point) => a * d - b * c;

// The corners of a book, clockwise from its top left. Older books have no height, and fill the photo's.
export const outline = ({ x0, x1, y0 = 0, y1 = 1, corners }: Partial<Place>) => points(corners ?? [x0!, y0, x1!, y0, x1!, y1, x0!, y1]);
export const bounds = (corners: number[]) => {
  const p = points(corners), xs = p.map(([x]) => x), ys = p.map(([, y]) => y);
  return { x0: Math.min(...xs), y0: Math.min(...ys), x1: Math.max(...xs), y1: Math.max(...ys) };
};

// Checks the four corners the scan reported for a leaning book, and puts them in order. Its top is where upright lettering would have its top,
// so "dir" means the same as for a book that stands straight. Angles only mean something with the photo's true proportions: "ar" is its width over its height.
export function tidyCorners(corners: number[], dir: Direction, ar: number): number[] | undefined {
  if (corners.length !== 8 || !corners.every(Number.isFinite)) return;
  const p = points(corners.map(v => Math.min(1, Math.max(0, v)))), cx = p.reduce((s, [x]) => s + x, 0) / 4, cy = p.reduce((s, [, y]) => s + y, 0) / 4;
  const angle = ([x, y]: Point) => Math.atan2(y - cy, (x - cx) * ar);
  p.sort((a, b) => angle(a) - angle(b)); // clockwise, as y runs down
  // Every corner has to turn the same way, or it isn't the shape of a book.
  if (p.some((a, i) => cross(minus(p[(i + 1) % 4], a), minus(p[(i + 2) % 4], p[(i + 1) % 4])) <= 1e-6)) return;
  const from = (s: number) => [...p.slice(s), ...p.slice(0, s)];
  const across = (q: Point[]): Point => { const [x, y] = plus(minus(q[1], q[0]), minus(q[2], q[3])); return [x * ar, y]; };
  const turned = [0, 1, 2, 3].map(from);
  // Lettering that runs along a spine shows which edges are the long ones, however far the book leans.
  const standing = (dir === "down" || dir === "up")
    ? turned.filter(q => Math.hypot(...across(q)) <= Math.hypot(...across([q[1], q[2], q[3], q[0]]))) : [];
  const best = standing.length
    ? standing.sort((a, b) => a[0][1] + a[1][1] - b[0][1] - b[1][1])[0]
    : turned.sort((a, b) => Math.abs(Math.atan2(...across(a).toReversed() as Point)) - Math.abs(Math.atan2(...across(b).toReversed() as Point)))[0];
  return best.flat().map(v => +v.toFixed(4));
}

// The rectangle round a book, straightened: its middle, its size along its own edges, and how far it leans clockwise, in radians.
// "width" and "height" are the photo's, in any unit.
export interface Rectangle { cx: number; cy: number; w: number; h: number; lean: number }
export function rectangle(b: Partial<Place>, width: number, height: number): Rectangle {
  const p = outline(b).map(([x, y]): Point => [x * width, y * height]);
  if (!b.corners) return { cx: (p[0][0] + p[1][0]) / 2, cy: (p[0][1] + p[3][1]) / 2, w: p[1][0] - p[0][0], h: p[3][1] - p[0][1], lean: 0 };
  const across = plus(minus(p[1], p[0]), minus(p[2], p[3])), down = plus(minus(p[3], p[0]), minus(p[2], p[1]));
  const lean = Math.hypot(...down) >= Math.hypot(...across) ? Math.atan2(-down[0], down[1]) : Math.atan2(across[1], across[0]); // the longer edges tell it best
  const cos = Math.cos(lean), sin = Math.sin(lean);
  const us = p.map(([x, y]) => x * cos + y * sin), vs = p.map(([x, y]) => y * cos - x * sin);
  const [l, r, t, u] = [Math.min(...us), Math.max(...us), Math.min(...vs), Math.max(...vs)], mu = (l + r) / 2, mv = (t + u) / 2;
  return { cx: mu * cos - mv * sin, cy: mu * sin + mv * cos, w: r - l, h: u - t, lean };
}
// One part of a leaning book, given as shares of its rectangle, back in shares of the photo.
export function part({ cx, cy, w, h, lean }: Rectangle, [u0, v0, u1, v1]: number[], width: number, height: number): Place {
  const cos = Math.cos(lean), sin = Math.sin(lean);
  const corners = [[u0, v0], [u1, v0], [u1, v1], [u0, v1]].flatMap(([u, v]) => {
    const x = (u - .5) * w, y = (v - .5) * h;
    return [(cx + x * cos - y * sin) / width, (cy + x * sin + y * cos) / height];
  });
  return { ...bounds(corners), corners };
}

// The whole of a rectangle drawn by hand, as a book's place. Corners that stick out of the photo are brought back to its edge.
export function placeOf(r: Rectangle, width: number, height: number): Place {
  const { corners } = part(r, [0, 0, 1, 1], width, height), inside = corners!.map(v => +Math.min(1, Math.max(0, v)).toFixed(4));
  return r.lean ? { ...bounds(inside), corners: inside } : bounds(inside);
}

/* Drawing a rectangle on a photo that is "width" wide and 1 high */
const LEAST = .03; // the smallest it can be made
const within = (low: number, v: number, high: number) => Math.max(low, Math.min(high, v));
export const moveTo = (r: Rectangle, x: number, y: number, width: number): Rectangle => ({ ...r, cx: within(0, x, width), cy: within(0, y, 1) });
// Its top left corner, or its bottom right.
export function cornerOf({ cx, cy, w, h, lean }: Rectangle, end: boolean): Point {
  const cos = Math.cos(lean), sin = Math.sin(lean), x = end ? w / 2 : -w / 2, y = end ? h / 2 : -h / 2;
  return [cx + x * cos - y * sin, cy + x * sin + y * cos];
}
// Drags one of those corners somewhere else. The other one stays where it is, and so does the lean.
export function dragCorner(r: Rectangle, end: boolean, x: number, y: number, width: number): Rectangle {
  const from = cornerOf(r, !end), [dx, dy] = minus([within(0, x, width), within(0, y, 1)], from), cos = Math.cos(r.lean), sin = Math.sin(r.lean), way = end ? 1 : -1;
  const w = Math.max(LEAST, way * (dx * cos + dy * sin)), h = Math.max(LEAST, way * (dy * cos - dx * sin)), sized = { ...r, w, h };
  const [ox, oy] = minus(from, cornerOf(sized, !end));
  return { ...sized, cx: r.cx + ox, cy: r.cy + oy };
}

// How far a point is from the middle of a book: 0 there, 1 at its edge, and nothing outside it.
function reach(b: Partial<Place>, at: Point) {
  const p = outline(b), d = p.map((a, i) => { const e = minus(p[(i + 1) % 4], a); return cross(e, minus(at, a)) / Math.hypot(...e); });
  return d.some(v => v < 0) ? undefined : Math.max(Math.abs(d[0] - d[2]) / (d[0] + d[2]), Math.abs(d[1] - d[3]) / (d[1] + d[3]));
}
// The book tapped in a photo. Where outlines overlap, it is the one whose middle is nearest for its size.
export function bookAt(books: Partial<Place>[], x: number, y: number): number {
  let best = -1, least = Infinity;
  books.forEach((b, i) => {
    const r = b.x1! > b.x0! ? reach(b, [x, y]) : undefined;
    if (r !== undefined && r < least) { best = i; least = r; }
  });
  return best;
}
