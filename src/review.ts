// The steps of checking a scan. Each takes the draft and returns the next one, so they can be tested without a screen.
import { asked, clean, hasPlace, type Read } from "./books.ts";
import { part, placeOf, rectangle, type Rectangle } from "./shape.ts";
import type { Failed, Looked, Match, Result } from "./lookup.ts";
import type { Book, Direction, Place, Reading, Spot } from "./types.ts";

// What the catalogues said about the title and author asked about. If those were changed by hand since, it is only a list to choose from.
export interface Look extends Partial<Omit<Result, "more">> {
  asked: string; // empty if what was typed has never been searched for
  more?: string; // what Google Books is still being asked about
  google?: Match[];
  wait?: boolean;
  failed?: boolean;
  kept?: boolean; // "None of these" was chosen, or something else was typed
  isbn?: boolean; // found by the barcode on its back cover
  was?: { title: string; author: string }; // as read or typed, before a suggestion was chosen
}
export interface DraftBook extends Read {
  id: number;
  ok?: boolean;
  auto?: boolean; // accepted without being asked, because a catalogue agreed
  later?: boolean; // skipped, to come back to before the scan ends
  look?: Look;
}
// Where a book stands in the check. One marked unclear is also "ok", as nothing more is asked about it in this scan.
export type Standing = "accepted" | "unclear" | "later" | "open";
export const standing = (b: DraftBook): Standing => b.unclear ? "unclear" : b.ok ? "accepted" : b.later ? "later" : "open";
export interface Text { title: string; author: string; category: string }
export interface Draft {
  id: number; // new each time it is opened
  scan: string; // the same for as long as it lasts
  spot: Spot;
  library?: string; // the shared library it goes into, if it isn't the user's own
  blob: Blob; // the framed row, as sent and stored
  row: HTMLCanvasElement; // the same, for the strip at the top
  photo: ImageBitmap; // the whole photo, for close-ups
  file: Blob; // the same, as it was taken
  frame: { x: number; y: number; w: number; h: number }; // the row's place in it, in pixels
  books: DraftBook[];
  n: number; // the book being checked
  trail: number[]; // the books shown before it, for going back
  all: boolean; // go through every book, not only those still to be accepted
  done: boolean;
  seen?: { version?: string }; // the row it replaces, as it was when it was scanned. Nothing once the person knows that it has changed
  typing?: Text & { id: number }; // what is being typed for one book, until the next step
  begun?: boolean; // past the summary that comes before the first book
}

let ids = 0;
export const newId = () => ++ids;
export const withIds = (books: Read[]): DraftBook[] => books.map(b => ({ ...b, id: newId() }));

// A review as it is kept while it isn't open: without its pictures, which are made again from the photo.
export type Kept = Omit<Draft, "row" | "photo">;
export const pack = ({ row: _, photo: __, ...kept }: Draft): Kept => kept;
// Everything gets a new number, so that nothing is mixed up with books numbered since, or with answers to searches from before.
// Books that were still being looked up then are looked up again.
export function revive(d: Draft): Draft {
  const now = new Map(d.books.map(b => [b.id, newId()]));
  return {
    ...d, id: newId(), trail: d.trail.flatMap(id => now.get(id) ?? []), typing: d.typing && { ...d.typing, id: now.get(d.typing.id) ?? 0 },
    books: d.books.map(b => {
      const { look } = b, lost = look?.wait || (look?.more && !look.match && !b.ok);
      return { ...b, id: now.get(b.id)!, look: look && !lost ? { ...look, more: undefined } : undefined };
    }),
  };
}

const change = (d: Draft, id: number, to: (b: DraftBook) => DraftBook): Draft => ({ ...d, books: d.books.map(b => b.id === id ? to(b) : b) });
const current = (d: Draft, to: (b: DraftBook) => DraftBook) => change(d, d.books[d.n].id, to);
const isOpen = (b: DraftBook) => standing(b) === "open";
function show(d: Draft, n: number): Draft {
  if (n < d.books.length) return { ...d, n, done: false };
  const left = d.books.findIndex(isOpen);
  return left >= 0 ? { ...d, n: left } : { ...d, n: d.books.length, done: true, all: false };
}
// Goes to the next open book, or simply the next one after "Review again". Those for later wait for the list at the end.
function next(d: Draft): Draft {
  const i = d.all ? d.n + 1 : d.books.findIndex((b, j) => j > d.n && isOpen(b));
  return show(d, i < 0 ? d.books.length : i);
}
const leave = (d: Draft): Draft => d.done ? d : { ...d, trail: [...d.trail, d.books[d.n].id] };

// Puts in what was typed. Another title or author is another book, which is only searched for if the person asks.
export const keep = (d: Draft, text: Text): Draft => current(d, b => {
  const c = { ...b, title: text.title.trim(), author: text.author.trim(), category: text.category };
  if (asked(c) === asked(b)) return c;
  const look: Look = b.look && !b.look.wait ? { ...b.look, match: null, kept: true, more: undefined } : { asked: "" };
  return { ...c, look, ok: false, auto: false, unclear: false };
});
export const accept = (d: Draft): Draft => next(leave(current(d, b => b.ok && !b.unclear ? b : { ...b, unsure: false, auto: false, ok: true, unclear: false, later: false })));
const unclear = (b: DraftBook): DraftBook => ({ ...b, auto: false, ok: true, unclear: true, later: false });
// Keeps a book that can't be made out, with whatever title it has, and moves on. Nothing more is asked about it in this scan.
export const markUnclear = (d: Draft): Draft => next(leave(current(d, unclear)));
export const markReadable = (d: Draft): Draft => current(d, b => ({ ...b, ok: false, unclear: false }));
// Sets the book aside and moves on.
export const postpone = (d: Draft): Draft => next(leave(current(d, b => ({ ...b, ok: false, auto: false, unclear: false, later: true }))));
export const forLater = (d: Draft) => d.books.filter(b => standing(b) === "later");
// Marks those for later as unclear, or only the ones given. They stay where they are in the row.
export const giveUp = (d: Draft, books = forLater(d)): Draft => books.reduce((e, { id }) => change(e, id, unclear), d);
export const drop = (d: Draft): Draft => next({ ...d, books: d.books.filter((_, i) => i !== d.n), n: d.n - 1 });
export const goTo = (d: Draft, n: number): Draft => show(leave(d), n);
// Goes back to the book shown before, passing over any that were dropped or split since.
export function back(d: Draft): Draft {
  const trail = d.trail.filter(id => d.books.some(b => b.id === id)), id = trail.pop();
  return id === undefined ? { ...d, trail } : { ...show(d, d.books.findIndex(b => b.id === id)), trail };
}
// Leaves the summary for the first book still to be accepted, or for one that was tapped.
export const begin = (d: Draft, n?: number): Draft => n === undefined ? next({ ...d, begun: true, n: -1 }) : show({ ...d, begun: true }, n);
export const again = (d: Draft): Draft => show({ ...d, all: true, done: false }, 0);
export const addMissed = (d: Draft): Draft => ({
  ...d, books: d.books.toSpliced(d.n, 0, { id: newId(), title: "", author: "", category: "", unsure: false, dir: "across" }),
});


/* Outlining a book that was missed */
const middle = (values: number[]) => values.toSorted((a, b) => a - b)[values.length >> 1];
// Where the outline starts: in the gap between books that is nearest to the one being checked, as that is probably the missed one.
// The photo is "ar" wide and 1 high.
export function startOutline(d: Draft, ar: number): Rectangle {
  const placed = d.books.filter(hasPlace) as (DraftBook & Required<Place>)[], upright = placed.filter(b => (b.x1 - b.x0) * ar < b.y1 - b.y0), like = upright.length ? upright : placed;
  if (!like.length) return { cx: ar / 2, cy: .5, w: Math.min(ar, .15), h: .8, lean: 0 };
  const thick = middle(like.map(b => b.x1 - b.x0)), y0 = middle(like.map(b => b.y0)), y1 = middle(like.map(b => b.y1));
  const current = d.begun && !d.done ? d.books[d.n] : undefined, near = current && hasPlace(current) ? (current.x0! + current.x1!) / 2 : .5;
  const gaps: [from: number, to: number][] = [];
  let end = 0;
  for (const { x0, x1 } of [...placed].sort((a, b) => a.x0 - b.x0)) {
    if (x0 - end > thick * .4) gaps.push([end, x0]);
    end = Math.max(end, x1);
  }
  if (1 - end > thick * .4) gaps.push([end, 1]);
  const off = ([from, to]: [number, number]) => Math.max(from - near, near - to, 0);
  // With no gap it starts over the edge of the book being checked. A gap with room for several starts at its nearer end.
  let [from, to] = gaps.sort((a, b) => off(a) - off(b))[0] ?? (c => [c - thick / 2, c + thick / 2])(current && hasPlace(current) ? current.x1! : near);
  if (to - from > thick * 1.6) [from, to] = near > to ? [to - thick, to] : [from, from + thick];
  return { cx: (from + to) / 2 * ar, cy: (y0 + y1) / 2, w: (to - from) * ar, h: y1 - y0, lean: 0 };
}
export const outlinedBook = (r: Rectangle, ar: number): Read => ({ title: "", author: "", category: "", unsure: true, dir: "down", ar, ...placeOf(r, ar, 1) });

// Whether a book comes before another in the row: from left to right, and from top to bottom in a pile.
function before(a: Place, b: Place) {
  const shared = (a0: number, a1: number, b0: number, b1: number) => (Math.min(a1, b1) - Math.max(a0, b0)) / Math.min(a1 - a0, b1 - b0);
  const piled = shared(a.x0, a.x1, b.x0, b.x1) > .5 && shared(a.y0, a.y1, b.y0, b.y1) < .5;
  return piled ? a.y0 + a.y1 < b.y0 + b.y1 : a.x0 + a.x1 < b.x0 + b.x1;
}
// Puts in a book that the scan missed, at its place in the row, and shows it. Any screen of the check can do this.
export function addOutlined(d: Draft, book: Read): Draft {
  const i = d.books.findIndex(b => hasPlace(b) && before(book as Place, b as Place)), n = i < 0 ? d.books.length : i;
  return { ...d.begun ? leave(d) : d, begun: true, done: false, n, books: d.books.toSpliced(n, 0, ...withIds([book])) };
}

/* Turning and splitting */
export const TURNS: Record<Direction, number> = { across: 0, up: 1, over: 2, down: 3 }; // quarter turns until the lettering is level
export const turn = (d: Draft): Draft => current(d, b => ({ ...b, dir: (["across", "up", "over", "down"] as const)[(TURNS[b.dir] + 1) % 4] }));
// Cuts are level lines across the turned picture, from 0 at the top to 1. The parts come back in shelf order.
export function parts(b: DraftBook, cuts: number[]): Read[] {
  const edges = [0, ...cuts.toSorted((x, y) => x - y), 1], t = TURNS[b.dir];
  const { x0, x1, y0, y1 } = b as Required<Book>, ar = b.ar || 1, lean = b.corners && rectangle(b, ar, 1);
  return edges.slice(1).map((edge, i) => {
    const [p, q] = t > 1 ? [1 - edge, 1 - edges[i]] : [edges[i], edge];
    const place: Place = lean ? part(lean, t % 2 ? [p, 0, q, 1] : [0, p, 1, q], ar, 1) : t % 2
      ? { x0: x0 + (x1 - x0) * p, x1: x0 + (x1 - x0) * q, y0, y1 }
      : { x0, x1, y0: y0 + (y1 - y0) * p, y1: y0 + (y1 - y0) * q };
    return { title: "", author: "", category: "", unsure: true, dir: b.dir, ar: b.ar, ...place };
  }).sort((a, c) => t % 2 ? a.x0 - c.x0 : a.y0 - c.y0);
}
export const label = (pieces: Read[], readings: Reading[]) => pieces.map((p, i) => {
  const { title, author, category, unsure, dir } = clean(readings[i], p.ar);
  return { ...p, title, author, category, unsure, dir };
});
export function split(d: Draft, id: number, pieces: Read[]): Draft {
  const i = d.books.findIndex(b => b.id === id);
  return i < 0 ? d : { ...d, books: d.books.toSpliced(i, 1, ...withIds(pieces)) };
}

/* Looking books up */
// With no author on the spine, nothing can confirm a title. The book is taken all the same if it is the only one that the catalogues suggest together.
// Not if one of them couldn't be asked, as it may know of another.
function only(b: DraftBook, { options = [], google = [], failed, partial }: Look) {
  const all = [...options, ...google];
  return !b.author && !failed && !partial && all.length === 1 ? all[0] : null;
}
// Accepts a book without asking. One found by its title alone gets its author from the catalogue too.
const settle = (b: DraftBook, look: Look, match: Match): DraftBook => ({
  ...b, look: { ...look, match, failed: undefined }, ok: true, auto: true, later: false,
  ...(!b.author && { title: match.title, author: match.author, look: { ...look, match, was: { title: b.title, author: b.author } } }),
});
export const toLookUp = (d: Draft) => d.books.filter(b => b.title && !b.look);
export const lookStarted = (d: Draft, queries: { id: number; title: string; author: string }[]) => queries.reduce(
  (e, q) => change(e, q.id, b => asked(b) === asked(q) ? { ...b, look: { asked: asked(q), wait: true } } : b), d);
export const lookFinished = (d: Draft, q: { id: number; title: string; author: string }, r: Result | Failed): Draft => change(d, q.id, b => {
  if (asked(b) !== asked(q) || b.look?.asked !== asked(q) || !b.look.wait) return b;
  const look: Look = { asked: asked(q), ...r, more: r.more ? asked(q) : undefined }, match = look.match || (look.more ? null : only(b, look));
  return match && !b.unsure && !b.ok ? settle(b, look, match) : { ...b, look };
});
// Adds what Google found, which comes later. It counts even if one of Open Library's suggestions was chosen meanwhile.
// A sure match is accepted like Open Library's, unless the person has already been asked to choose.
export const googleFinished = (d: Draft, q: { id: number; title: string; author: string }, { match: sure, options: google, partial }: Result): Draft => change(d, q.id, b => {
  if (b.look?.more !== asked(q)) return b;
  const look: Look = { ...b.look, more: undefined, google, partial: b.look.partial || partial }, shown = d.begun && !d.done && d.books[d.n]?.id === b.id;
  const match = sure || only(b, look);
  const choosing = !!look.options?.length && (shown || d.trail.includes(b.id));
  if (!match || look.match || choosing || b.unsure || b.ok) return { ...b, look };
  return settle(b, look, match);
});
// Puts in what was looked up while the app was closed, for books that are still as they were read. The app looks up the rest.
export const lookedUp = (d: Draft, looks: (Looked | null)[] = []): Draft => d.books.reduce((e, b, i) => {
  const l = looks[i];
  if (!l || !b.title) return e;
  const done = lookFinished(lookStarted(e, [b]), b, { ...l.result, more: !!l.google });
  return l.google ? googleFinished(done, b, l.google) : done;
}, d);
// Searches for the book as it is now. That opens it again, as there may be something to choose.
export const lookAgain = (d: Draft): Draft => current(d, b => ({ ...b, look: undefined, ok: false, auto: false }));
// Takes one of the suggestions, or with null goes back to what was there before.
export const choose = (d: Draft, match: Match | null): Draft => current(d, b => {
  const look = b.look!, was = match && !(look.match && look.was) ? { title: b.title, author: b.author } : look.was;
  const c = { ...b, ...(match ? { title: match.title, author: match.author } : was), ok: false, auto: false, unclear: false };
  return { ...c, look: { ...look, was, match, kept: !match, ...(!match && { more: undefined }) } }; // nothing may move while they type
});
// Takes the book that the barcode on its back cover stands for, whatever was read from the spine, and moves on.
// An answer to an earlier search no longer counts.
export function identify(d: Draft, id: number, match: Match): Draft {
  const next = change(d, id, b => ({
    ...b, title: match.title, author: match.author || b.author, unsure: false, ok: true, auto: false, unclear: false, later: false,
    look: { asked: "", isbn: true, match, options: match.ol ? [match] : [], google: match.gb ? [match] : [], was: { title: b.title, author: b.author } },
  }));
  return next.books[next.n]?.id === id ? accept(next) : next;
}
export function progress(d: Draft) {
  const count = (test: (b: DraftBook) => unknown) => d.books.filter(test).length;
  return {
    left: count(isOpen),
    later: forLater(d).length,
    auto: count(b => b.ok && b.auto),
    unclear: count(b => b.unclear),
    waiting: count(b => b.look?.wait && !b.unclear),
    open: count(({ look: l, unclear }) => !unclear && l && !l.match && !l.kept && (l.options?.length || l.google?.length)),
  };
}

// Whether any book was accepted by its title alone, as the only suggestion.
export const alone = (books: DraftBook[]) => books.some(b => b.ok && b.auto && b.look?.match && !b.look.match.byAuthor);

// The catalogues that the books accepted by themselves agree with.
export function agreed(books: DraftBook[]) {
  const matches = books.flatMap(b => b.ok && b.auto && b.look?.match || []);
  return [matches.some(m => m.ol) && "Open Library", matches.some(m => m.gb) && "Google Books"].filter(Boolean).join(" or ") || "a book catalogue";
}

// What the summary says before the first book. A book that is still being looked up may yet be identified.
// One whose spine was hard to read is always asked about, so it needn't wait to be counted.
export function summary(d: Draft) {
  let identified = 0, looking = 0, check = 0;
  for (const b of d.books) {
    const at = standing(b);
    if (at === "accepted") identified++;
    else if (at === "open" && b.title && !b.unsure && (!b.look || b.look.wait || b.look.more)) looking++;
    else if (at !== "unclear") check++;
  }
  return { found: d.books.length, identified, looking, check };
}

// The books as they are stored. What a catalogue says about an unclear one is left out, as it may be another book.
export const toSave = (d: Draft): Book[] => d.books.filter(b => b.title || b.unclear).map(({ id: _, unsure, ok, auto, later, unclear, look, ar, ...b }) => {
  const m = unclear ? null : look?.match;
  return {
    ...b,
    ...(ar && { ar: +ar.toFixed(2) }),
    ...(unclear && { unclear }),
    ...(m && { ...(m.ol && { ol: m.ol }), ...(m.gb && { gb: m.gb }), ...(m.year && { year: m.year }), ...(m.cover && { cover: m.cover }), ...(m.gcover && { gcover: true }) }),
  };
});
