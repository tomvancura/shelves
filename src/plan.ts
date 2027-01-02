// The floor plan: every library is a room, with its bookshelves along the walls. Sizes are in centimetres, more or less.
// Nobody has to draw anything. What hasn't been placed by hand gets a place here.

export interface Stand { x: number; y: number; up: boolean } // the middle of a bookshelf, from the room's top left corner. up: it runs up and down
export interface Room { x: number; y: number; w: number; h: number; cases: Record<string, Stand> }
export type Plan = Record<string, Room>; // by library id
export interface Place { id: string; cases: number[]; away: boolean } // away: someone else's, which the user can only look at, so in another house

export const LONG = 130, DEEP = 34; // a bookshelf seen from above
const WALL = DEEP / 2 + 9, GAP = 22, LEAST = 180, APART = 90; // from a wall to a bookshelf's middle, between two, the smallest room, between houses
const between = (low: number, v: number, high: number) => Math.min(Math.max(low, high), Math.max(low, v));
const round = (v: number) => Math.round(v / 5) * 5;
const half = (s: Stand) => s.up ? [DEEP / 2, LONG / 2] : [LONG / 2, DEEP / 2];
const meets = (a: Stand, b: Stand) => { const [aw, ah] = half(a), [bw, bh] = half(b); return Math.abs(a.x - b.x) < aw + bw && Math.abs(a.y - b.y) < ah + bh; };

// A room that fits this many bookshelves: some along the top, one at the right, and the rest along the bottom.
function roomFor(n: number): { w: number; h: number; stands: Stand[] } {
  const top = n < 2 ? n : Math.ceil((n - 1) / 2), side = n < 2 ? 0 : 1, w = Math.max(330, top * (LONG + GAP) + 2 * GAP + (side ? 50 : 0)), h = 300;
  const along = (i: number, y: number): Stand => ({ x: GAP + LONG / 2 + i * (LONG + GAP), y, up: false });
  return { w, h, stands: [
    ...Array.from({ length: top }, (_, i) => along(i, WALL)),
    ...(side ? [{ x: w - WALL, y: h / 2, up: true }] : []),
    ...Array.from({ length: n - top - side }, (_, i) => along(i, h - WALL)),
  ] };
}

// Keeps a bookshelf inside its room, and puts one that is near a wall against it.
export function settle(s: Stand, { w, h }: Pick<Room, "w" | "h">): Stand {
  const [a, b] = half(s), near = (v: number, size: number, own: number) => {
    const low = own + 9, high = size - own - 9;
    return v < low + 20 ? low : v > high - 20 ? Math.max(low, high) : between(low, round(v), high);
  };
  return { ...s, x: near(s.x, w, a), y: near(s.y, h, b) };
}
// Joins a room that was moved near others to their walls, each way by itself.
export function align(room: Room, others: Room[]): Room {
  const join = (at: number, size: number, lines: number[]) => {
    const offs = lines.flatMap(l => [l - at, l - at - size]), best = offs.reduce((a, b) => Math.abs(b) < Math.abs(a) ? b : a, Infinity);
    return Math.abs(best) < 24 ? at + best : round(at);
  };
  return { ...room, x: join(room.x, room.w, others.flatMap(o => [o.x, o.x + o.w])), y: join(room.y, room.h, others.flatMap(o => [o.y, o.y + o.h])) };
}
export function resize(room: Room, w: number, h: number): Room {
  const size = { w: Math.max(LEAST, round(w)), h: Math.max(LEAST, round(h)) };
  return { ...room, ...size, cases: Object.fromEntries(Object.entries(room.cases).map(([n, s]) => [n, settle(s, size)])) };
}

// Every room with every one of its bookshelves: where they were put, or else where there is space. tall: for a screen that is taller than it is wide.
export function complete(places: Place[], saved: Plan, tall = false): Plan {
  const plan: Plan = {};
  for (const { id, cases } of places) {
    const old = saved[id];
    if (!old) continue;
    const room: Room = { ...old, cases: {} };
    for (const c of cases) if (old.cases[c]) room.cases[c] = old.cases[c];
    for (const c of cases) room.cases[c] ??= (() => {
      const taken = Object.values(room.cases), spots = [...roomFor(cases.length).stands, ...roomFor(cases.length + 4).stands].map(s => settle(s, room));
      return spots.find(s => !taken.some(t => meets(s, t))) ?? { x: room.w / 2, y: room.h / 2, up: false };
    })();
    plan[id] = room;
  }
  // The rest stand in rows, like a house, below what has been placed. Other people's are in a house of their own beside it, or below it on a tall screen.
  for (const away of [false, true]) {
    const fresh = places.filter(p => p.away === away && !plan[p.id]), there = Object.values(plan);
    if (!fresh.length) continue;
    const own = places.filter(p => !p.away && plan[p.id]).map(p => plan[p.id]), edge = (list: Room[], of: (r: Room) => number, start: number) => list.reduce((m, r) => Math.max(m, of(r)), start);
    const left = away && !tall && there.length ? edge(there, r => r.x + r.w, -Infinity) + APART : there.length ? Math.min(...there.map(r => r.x)) : 0;
    let y = away && tall && there.length ? edge(there, r => r.y + r.h, -Infinity) + APART : !away && own.length ? edge(own, r => r.y + r.h, -Infinity) : there.length ? Math.min(...there.map(r => r.y)) : 0;
    const across = Math.ceil(Math.sqrt(fresh.length));
    const rows = Array.from({ length: Math.ceil(fresh.length / across) }, (_, i) => fresh.slice(i * across, (i + 1) * across).map(p => ({ p, ...roomFor(p.cases.length) })));
    const wide = Math.max(...rows.map(r => r.reduce((sum, x) => sum + x.w, 0)));
    for (const row of rows) {
      const spare = (wide - row.reduce((sum, r) => sum + r.w, 0)) / row.length; // so that the walls at the right line up
      let x = left;
      for (const { p, w, h, stands } of row) {
        const size = { w: w + spare, h };
        plan[p.id] = { x, y, ...size, cases: Object.fromEntries(p.cases.map((c, i) => [c, settle(stands[i].up ? { ...stands[i], x: size.w } : stands[i], size)])) };
        x += size.w;
      }
      y += row[0].h;
    }
  }
  return plan;
}

// How far down a room its name goes: in the middle, or as near to it as leaves every bookshelf uncovered.
export function nameAt({ w, h, cases }: Room) {
  const free = (y: number) => !Object.values(cases).some(s => { const [a, b] = half(s); return Math.abs(s.x - w / 2) < a + 85 && s.y + b > y - 24 && s.y - b < y + 30; });
  return [.5, .62, .38, .74, .28, .86].map(v => v * h).find(free) ?? h / 2;
}

// The box round some rooms.
export function around(rooms: Room[]) {
  const x = Math.min(...rooms.map(r => r.x)), y = Math.min(...rooms.map(r => r.y));
  return { x, y, w: Math.max(...rooms.map(r => r.x + r.w)) - x, h: Math.max(...rooms.map(r => r.y + r.h)) - y };
}
