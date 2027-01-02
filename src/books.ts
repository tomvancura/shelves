// Naming, sorting and colouring books and rows.
import deburr from "lodash/deburr.js"; // only this function, not all of lodash
import { authorsOf, filedName } from "./authors.ts";
import { plain } from "./lookup.ts";
import { bounds, rectangle, tidyCorners } from "./shape.ts";
import type { Book, Direction, Reading, SharedLibrary, Shelf, Shelves, Spot } from "./types.ts";

// The same list is in supabase/functions/read-spines/index.ts. Older books keep any other category they have.
export const CATEGORIES = [
  "Architecture", "Art", "Biography & memoir", "Business", "Children’s", "Comics", "Cooking", "Crime & mystery",
  "Design", "Essays", "Fantasy", "Fiction", "Film & music", "Gardening & nature", "Health", "History",
  "Language & reference", "Magazine", "Philosophy", "Photography", "Poetry & drama", "Politics & society",
  "Psychology", "Religion", "Science", "Science fiction", "Technology", "Travel", "Urban planning", "Other",
];

export const norm = (s: unknown) => String(s || "").trim().toLowerCase();
export const plural = (n: number, one: string, many = one + "s") => `${n} ${n === 1 ? one : many}`;
export const listed = (...parts: (string | number | boolean | null | undefined)[]) => parts.filter(Boolean).join(", ");
export const isStale = (e: unknown) => (e as { code?: string } | null)?.code === "SH409"; // someone changed the row first
export const reason = (e: unknown) => { const { message, code } = (e ?? {}) as { message?: string; code?: string }; return message || code; };

// What to call a book. One that couldn't be made out may have no title.
export const nameOf = (b: Book) => b.title || "Unclear book";
export const spoken = (b: Book) => listed(nameOf(b), b.author, b.title && b.unclear && "unclear", b.out && "checked out");

/* Each book's colour and size come from its title, so it always looks the same */
export const LEATHERS = ["#5b1a20", "#1e4334", "#1f2f4c", "#7b4a22", "#3b2417", "#4a4a2a", "#6d2f1a", "#2f3f45"];
export function hash(s: string) {
  let h = 7;
  for (const c of s || "") h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return h;
}
const PLAIN = "#5a5248"; // for a book without a title
export const leather = (b: Book) => !b.title ? PLAIN : LEATHERS[hash((b.title || "") + (b.author || "")) % LEATHERS.length];

/* Places */
export const hasPlace = <T extends Partial<{ x0: number; x1: number }>>(b: T) => b.x1! > b.x0!;
export const hasHeight = (b: Book) => b.y1! > b.y0!;
export const where = (s: Spot) => `${s.room}, bookshelf ${s.bookcase}, row ${s.shelf}`;
export const rowId = (s: Spot) => `${encodeURIComponent(s.room.toLowerCase()).replace(/[^a-z0-9]/g, "_")}-${s.bookcase}-${s.shelf}`;
// The id for a row at this place: its own if it is there, and never one that another row has, since accented names can share one.
export function idFor(shelves: Shelves, s: Spot) {
  const row = rowsIn(shelves, norm(s.room)).find(r => r.bookcase === s.bookcase && r.shelf === s.shelf), id = rowId(s);
  return row?.id ?? (id in shelves ? crypto.randomUUID() : id);
}
// A book's own width and height, as shares of the photo's. For one that leans they are measured along its edges.
export function size(b: Book) {
  if (!b.corners) return { w: b.x1! - b.x0!, h: b.y1! - b.y0! };
  const { w, h } = rectangle(b, b.ar || 6, 1);
  return { w: w / (b.ar || 6), h };
}
// Whether a book lies flat on the shelf: its lettering runs across, and it is wider than it is tall.
export const isFlat = (b: Book) => b.dir === "across" && hasPlace(b) && hasHeight(b)
  && size(b).w * (b.ar || 6) > size(b).h * 1.3;

export type Row = Shelf & { id: string };
export const roomKeys = (shelves: Shelves) => [...new Set(Object.values(shelves).map(s => norm(s.room)))].sort();
export const rowsIn = (shelves: Shelves, room: string): Row[] => Object.entries(shelves)
  .filter(([, s]) => norm(s.room) === room)
  .map(([id, s]) => ({ ...s, id }))
  .sort((a, b) => a.bookcase - b.bookcase || a.shelf - b.shelf);
export const countBooks = (rows: Shelf[]) => rows.reduce((sum, s) => sum + s.books.length, 0);
export function nextFreeRow(shelves: Shelves, room: string, bookcase: number) {
  const rows = rowsIn(shelves, norm(room)).filter(s => s.bookcase === bookcase);
  return rows.length ? Math.max(...rows.map(s => s.shelf)) + 1 : 1;
}

// What a new library is called until it is given a name. Never one that is there already, as its rows would be replaced.
export function newRoom(rooms: string[]) {
  const taken = new Set(rooms.map(norm));
  for (let n = 1; ; n++) {
    const name = n === 1 ? "Home" : `Home ${n}`;
    if (!taken.has(norm(name))) return name;
  }
}

/* Catalogue */
export type Arrangement = "title" | "author" | "category" | "year" | "room" | "owner";
export interface Entry { book: Book; row: Row; index: number; library?: SharedLibrary; under?: string } // with a library if it is someone else's, and under one author of several
// Names one book in the catalogue. The title is part of it, so that a change to the row can't put another book in its place.
export const entryKey = ({ book, row, index, library, under }: Entry) => JSON.stringify([library?.id, row.id, index, book.title, under]);
// Accents don't matter in a search: "capek" finds Čapek, and "čapek" finds Capek. Most letters come apart into a plain one and
// its accent. deburr knows those that don't, such as ł, ø and ß, but on its own it misses many that do, such as ễ and ș.
const unaccented = (s: string) => deburr(s.toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "").normalize("NFC")).toLowerCase();
export function search(shelves: Shelves, text: string, library?: SharedLibrary): Entry[] {
  const q = unaccented(text).trim();
  return Object.entries(shelves)
    .flatMap(([id, s]) => s.books.map((book, index) => ({ book, row: { ...s, id }, index, library })))
    .filter(({ book: b }) => unaccented(`${nameOf(b)} ${b.author ?? ""} ${b.category ?? ""} ${b.unclear ? "unclear" : ""}`).includes(q));
}
// One entry for each author, so that opening a book in one place doesn't open it in the others.
const underEach = (e: Entry): Entry[] => {
  const names = authorsOf(e.book);
  return names.length > 1 ? names.map(under => ({ ...e, under })) : [{ ...e, under: undefined }];
};
// Where an open book is after it was edited: under the same author, or the first if that one is gone.
export function movedTo(e: Entry, book: Book): Entry {
  const places = underEach({ ...e, book });
  return e.under ? places.find(p => p.under === e.under) ?? places[0] : { ...e, book };
}
// A title as it is filed: "Hobbit, The".
export const filedTitle = (b: Book) => nameOf(b).replace(/^(the|an?)\s+(\S.*)$/i, "$2, $1");
export const writer = ({ book, under }: Entry) => under ?? authorsOf(book)[0] ?? "";
// The letter something is filed under, without its accent. Whatever starts with a number or a sign is together.
const letter = (s: string) => /\p{L}/u.exec(unaccented(s.replace(/^[^\p{L}\p{N}]+/u, ""))[0] ?? "")?.[0].toUpperCase() ?? "#";
function heading(e: Entry, by: Arrangement) {
  const { book: b, row, library } = e;
  switch (by) {
    case "title": return b.title ? letter(filedTitle(b)) : "Title unknown";
    case "author": return writer(e) ? letter(filedName(writer(e))) : "Unknown author";
    case "category": return b.category || "Uncategorized";
    case "year": return String(b.year || "Year unknown");
    case "room": return library ? `${row.room}, ${library.owner}` : row.room;
    case "owner": return library ? library.owner : YOURS;
  }
}
const UNKNOWN = ["Title unknown", "Unknown author", "Uncategorized", "Year unknown"];
export const YOURS = "Yours"; // comes before the other owners
export function arrange(entries: Entry[], by: Arrangement): [string, Entry[]][] {
  const groups = new Map<string, Entry[]>();
  for (const e of by === "author" ? entries.flatMap(underEach) : entries) {
    const h = heading(e, by);
    if (groups.has(h)) groups.get(h)!.push(e); else groups.set(h, [e]);
  }
  const name = (e: Entry) => by === "author" ? filedName(writer(e)) : "";
  for (const g of groups.values()) g.sort((a, b) => name(a).localeCompare(name(b)) || filedTitle(a.book).localeCompare(filedTitle(b.book)));
  const first = (h: string) => by === "owner" && h === YOURS ? 0 : UNKNOWN.includes(h) ? 2 : 1; // what isn’t known comes last
  return [...groups].sort(([a], [b]) => first(a) - first(b) || a.localeCompare(b, undefined, { numeric: true }));
}

// Short names for libraries, as they stand before a book's number in the catalogue: "Living room" is LR, "Study" is ST.
export function shortNames(rooms: string[]): Map<string, string> {
  const names = new Map<string, string>(), taken = new Set<string>();
  for (const room of rooms) {
    if (names.has(norm(room))) continue;
    const words = (room.match(/[\p{L}\p{N}]+/gu) ?? ["?"]).map(w => w.toUpperCase()), last = [...words.at(-1)!];
    const start = words.length > 1 ? words.slice(0, 2).map(w => [...w][0]).join("") : last.slice(0, 2).join("");
    let code = start;
    for (const c of last.slice(words.length > 1 ? 1 : 2)) { if (!taken.has(code)) break; code = start + c; }
    for (let n = 2; taken.has(code); n++) code = start + n;
    taken.add(code);
    names.set(norm(room), code);
  }
  return names;
}

/* Changing a saved book */
export const asked = (b: { title: string; author?: string }) => `${plain(b.title)}|${plain(b.author)}`;
// Another title or author is another book, so what the catalogues said no longer applies. Adding or removing one of several authors keeps it.
const sameBook = (a: Book, b: Book) => {
  const names = authorsOf(a).map(plain);
  return plain(a.title) === plain(b.title) && (plain(a.author) === plain(b.author) || authorsOf(b).some(n => names.includes(plain(n))));
};
export function editBook(book: Book, text: Required<Pick<Book, "title" | "author" | "category">> & Pick<Book, "unclear">): Book {
  const next = { ...book, ...text };
  if (!sameBook(next, book)) { delete next.year; delete next.cover; delete next.ol; delete next.gb; delete next.gcover; }
  if (!next.unclear) delete next.unclear;
  return next;
}

/* What the scan function returned, checked and measured as shares of the photo */
const DIRECTIONS: readonly string[] = ["down", "up", "across", "over"] satisfies Direction[];
const text = (v: unknown) => typeof v === "string" ? v.trim() : "";
export type Read = Required<Pick<Book, "title" | "author" | "category" | "dir">> & Book & { unsure: boolean };
export function clean(o: Reading, ar: number | undefined, width = 1, height = 1): Read {
  const b: Read = {
    title: text(o.title), author: text(o.author), category: text(o.category), unsure: !!o.unsure,
    dir: DIRECTIONS.includes(o.dir!) ? o.dir as Direction : "down", ar,
  };
  const [x0, y0, x1, y1] = [o.x0! / width, o.y0! / height, o.x1! / width, o.y1! / height].map(v => Math.min(1, Math.max(0, v)));
  if (![x0, y0, x1, y1].every(Number.isFinite) || x1 <= x0 || y1 <= y0) return b;
  const c = o.corners, corners = c && ar ? tidyCorners([c.tlx! / width, c.tly! / height, c.trx! / width, c.try! / height, c.brx! / width, c.bry! / height, c.blx! / width, c.bly! / height], b.dir, ar) : undefined;
  if (!corners) return { ...b, x0, y0, x1, y1 };
  // Corners that are somewhere else than the box belong to another book, so the box is trusted.
  const around = bounds(corners), cx = (around.x0 + around.x1) / 2, cy = (around.y0 + around.y1) / 2;
  return cx > x0 && cx < x1 && cy > y0 && cy < y1 ? { ...b, ...around, corners } : { ...b, x0, y0, x1, y1 };
}
