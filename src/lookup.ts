// Finds books in Open Library (openlibrary.org), straight from the phone. It needs no key.
// Books are searched ten at a time, then one by one with looser searches for those not found.
// Google Books is asked, through the find-books function, only about books that Open Library doesn't seem to have.
import { authorsOf, joinAuthors } from "./authors.ts";

const API = "https://openlibrary.org/search.json";
const FIELDS = "key,title,subtitle,author_name,first_publish_year,cover_i,edition_count";
const GAP = 1100; // Open Library asks for no more than one request a second

export interface Query { title: string; author: string }
// Where a book was found: a record in Open Library, which may have a cover, or a volume in Google Books.
export interface Source { ol?: string; cover?: number | null; gb?: string; gcover?: boolean }
export interface Match extends Source { title: string; author: string; year: number | null; byAuthor: boolean }
export interface Result { match: Match | null; options: Match[]; more?: boolean }
export interface Failed { failed: true; more?: boolean }
// The parts of an Open Library record that are used here.
export interface Doc {
  key: string; title: string; subtitle?: string; author_name?: string[];
  first_publish_year?: number; cover_i?: number; edition_count?: number;
}

// A book as the find-books function returns it.
export interface Volume { id: string; title: string; subtitle: string; authors: string[]; date: string; cover: boolean }

export const coverUrl = ({ cover, gb, gcover }: Source) => cover ? `https://covers.openlibrary.org/b/id/${cover}-M.jpg`
  : gb && gcover ? `https://books.google.com/books/content?id=${encodeURIComponent(gb)}&printsec=frontcover&img=1&zoom=1&source=gbs_api` : undefined;
export const googleUrl = (id: string) => `https://books.google.com/books?id=${encodeURIComponent(id)}`;
export const sourceId = (s?: Source | null) => s?.ol ?? s?.gb;
export const recordUrl = (key: string) => `https://openlibrary.org${key}`;

/* Comparing what was read with what was found */
export const plain = (s: unknown) => String(s || "").normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase()
  .replace(/&/g, " and ").replace(/['’]/g, "").replace(/[^\p{L}\p{N}]+/gu, " ").trim();
const words = (s: unknown) => plain(s).split(" ").filter(Boolean);
const bare = (s: unknown) => plain(s).replace(/^(the|an?) (?=.)/, "");
const years = (s: unknown) => (plain(s).match(/\b(1[5-9]|20)\d\d\b/g) || []).join(" ");

// "Peter Arnell, Ted Bickford (eds.)" and "Arnell, P." both give "arnell".
export function surname(author: string) {
  const first = String(author || "").replace(/\(.*?\)/g, " ").split(/[,;&/]|\band\b|\bet al\b/i).find(s => plain(s)) || "";
  return words(first).filter(w => !["ed", "eds", "editor", "editors", "jr", "sr"].includes(w)).pop() || "";
}
// Of every author read. A book counts as theirs when any one of them agrees.
const surnames = (author: string) => [...new Set(authorsOf({ author }).map(surname).filter(Boolean))];
const isBy = (read: string[], authors: string[] = []) => authors.some(a => { const w = words(a); return read.some(n => w.includes(n)); });

// How much two titles share, from 0 to 1.
function overlap(a: string, b: string) {
  const x = new Set(words(a)), y = new Set(words(b));
  return x.size && y.size ? 2 * [...x].filter(w => y.has(w)).length / (x.size + y.size) : 0;
}
// How closely two titles are spelled, from 0 to 1.
function likeness(a: string, b: string) {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) next[j] = Math.min(next[j - 1] + 1, row[j] + 1, row[j - 1] + (a[i - 1] !== b[j - 1] ? 1 : 0));
    row = next;
  }
  return 1 - row[b.length] / Math.max(a.length, b.length, 1);
}

// Volumes are numbered in many ways, so "Vol. II" and "Book Two" both become "volume 2".
const NUMBERS = ["i one", "ii two", "iii three", "iv four", "v five", "vi six", "vii seven", "viii eight", "ix nine", "x ten"].map(s => s.split(" "));
const VOLUME = new RegExp(`\\b(?:vol|volume|book|part) (\\d{1,3}|${NUMBERS.flat().join("|")})\\b`, "g");
const numbered = (s: string) => plain(s).replace(VOLUME, (_, n) => `volume ${NUMBERS.findIndex(names => names.includes(n)) + 1 || Number(n)}`);
const volume = (s: string) => (/\bvolume (\d{1,3})\b/.exec(numbered(s)) ?? / (\d{1,3})$/.exec(numbered(s)))?.[1];

// How well a record's title fits what was read, or null if it is another book.
function fit(want: string, title: string, full: string) {
  const same = [title, full].some(t => bare(t) === bare(want));
  const close = Math.max(overlap(want, title), overlap(want, full), likeness(bare(want), bare(title)) > .8 ? .9 : 0);
  const y = years(full), other = y && years(want) && y !== years(want);
  return same || (close >= .5 && !other) ? { same, close } : null;
}

// Sorts results for one book. "match" is set only when the whole title, with any years in it,
// and the author's surname agree, and no comparable record gives the same book another year.
// Anything else is at most a suggestion.
export function judge(book: Query, docs: Doc[]): Result {
  const names = surnames(book.author), want = bare(book.title), wantYears = years(book.title), seen = new Set<string>();
  const found: (Match & { sure: boolean; score: number; editions: number })[] = [];
  if (!want) return { match: null, options: [] };
  for (const d of docs) {
    const full = [d.title, d.subtitle].filter(Boolean).join(" ");
    const fits = fit(book.title, d.title, full);
    if (!fits) continue;
    const { same, close } = fits;
    const byAuthor = isBy(names, d.author_name);
    const y = years(full);
    found.push({
      sure: same && byAuthor,
      score: (same ? 2 : close) + (byAuthor ? 1 : 0) + (wantYears ? (y ? 1 : -.3) : 0) + (d.cover_i ? .1 : 0) + Math.min(d.edition_count || 0, 50) / 100,
      byAuthor, editions: d.edition_count || 1,
      title: d.title, author: joinAuthors(d.author_name || []),
      year: d.first_publish_year || null, cover: d.cover_i || null, ol: d.key,
    });
  }
  found.sort((a, b) => b.score - a.score);
  const options = found.filter(o => { const k = [plain(o.title), plain(o.author), o.year].join("|"); return !seen.has(k) && !!seen.add(k); });
  const [best, ...rivals] = options.filter(o => o.sure);
  const clear = best && rivals.every(o => o.year === best.year || o.editions * 5 <= best.editions);
  return { match: clear ? best : null, options: options.slice(0, 3) };
}

// Google's results for one book. Its rules say they stay in its order and apart from Open Library's, so this only leaves out other books.
// "match" follows the same rule as for Open Library, but looks at the subtitle too. The subtitle is shown where the title alone isn't what was read, since it often holds a volume's years.
export function fromGoogle(book: Query, volumes: Volume[]): Result {
  const names = surnames(book.author), seen = new Map<string, Match>(), sure = new Set<Match>();
  for (const { id, title, subtitle, authors, date, cover } of volumes) {
    const full = [title, subtitle].filter(Boolean).join(": "), author = joinAuthors(authors), year = Number(/^\d{4}/.exec(date)?.[0]) || null;
    const key = [plain(full), plain(author), year].join("|"), fits = fit(book.title, title, full);
    if (!id || !fits) continue;
    const byAuthor = isBy(names, authors);
    let twin = seen.get(key); // Google often has a book twice, once without its cover
    if (!twin) seen.set(key, twin = { title: bare(title) === bare(book.title) ? title : full, author, year, gb: id, gcover: cover, byAuthor });
    else if (cover && !twin.gcover) Object.assign(twin, { gb: id, gcover: true });
    if (fits.same && byAuthor && years(full) === years(book.title) && volume(full) === volume(book.title)) sure.add(twin);
  }
  const options = [...seen.values()].slice(0, 3), [best, ...rivals] = sure;
  return { match: best && options.includes(best) && rivals.every(o => o.year === best.year) ? best : null, options };
}

/* Asking Open Library, one request at a time */
let turn: Promise<unknown> = Promise.resolve(), last = 0;
function ask(q: string, limit: number): Promise<Doc[]> {
  const run = turn.then(async () => {
    await new Promise(done => setTimeout(done, Math.max(0, last + GAP - Date.now())));
    last = Date.now();
    const res = await fetch(`${API}?${new URLSearchParams({ q, fields: FIELDS, limit: String(limit) })}`, { signal: AbortSignal.timeout(20000) });
    if (!res.ok) throw new Error("Open Library " + res.status);
    return (await res.json()).docs || [];
  });
  turn = run.catch(() => {});
  return run;
}
const quoted = (s: string) => `"${String(s).replace(/["\\]/g, " ").trim()}"`;
const anyOf = (names: string[]) => names.length > 1 ? `(${names.map(quoted).join(" OR ")})` : quoted(names[0]);
const exact = (b: Query) => { const a = surnames(b.author); return `(title:${quoted(b.title)}${a.length ? ` AND author:${anyOf(a)}` : ""})`; };

// Whether Open Library's suggestions already hold the book, so that Google has little to add: the title agrees, with any years in it,
// and so does the author if one was read. Google allows 1,000 searches a day for everyone together.
export function covered(book: Query, options: Match[]) {
  const span = years(book.title);
  const name = (s: string) => words(s).filter(w => !span.includes(w)).join(" ");
  return options.some(o => span ? years(o.title) === span && overlap(name(o.title), name(book.title)) >= .5
    : (bare(o.title) === bare(book.title) || likeness(bare(o.title), bare(book.title)) > .8) && (o.byAuthor || !surname(book.author)));
}

export type Search = (q: string) => Promise<Volume[]>; // in Google Books
const PATIENCE = 6000;
const answers = new Map<string, Promise<Volume[]>>(); // so the same book is searched for once, until the page reloads
async function askGoogle(search: Search, book: Query): Promise<Result> {
  const q = `${plain(book.title)} ${surname(book.author)}`.trim();
  if (!answers.has(q)) answers.set(q, search(q).catch(() => { answers.delete(q); return []; }));
  let timer;
  const late = new Promise<Volume[]>(give => { timer = setTimeout(give, PATIENCE, []); });
  const found = await Promise.race([answers.get(q)!, late]);
  clearTimeout(timer);
  return fromGoogle(book, found);
}

// Calls done(book, result) for each book. A result is { match, options } or { failed: true }. If it says "more", Google is being asked,
// while Open Library goes on with the next book, and more(book, result) follows, with no suggestions if Google fails or is slow.
// wanted() is checked before every request, so a discarded scan stops asking.
interface Tell<T> { done: (book: T, result: Result | Failed) => void; more?: (book: T, google: Result) => void }
export async function lookUp<T extends Query>(books: T[], { done, more }: Tell<T>, wanted = () => true, search?: Search) {
  const tell = (b: T, r: Result | Failed) => {
    const ask = search && more && wanted() && plain(b.title) && !("match" in r && (r.match || covered(b, r.options)));
    done(b, ask ? { ...r, more: true } : r);
    if (ask) void askGoogle(search, b).then(found => more(b, found));
  };
  const later: [T, Doc[]][] = [];
  for (let i = 0; i < books.length; i += 10) {
    if (!wanted()) return;
    const group = books.slice(i, i + 10);
    try {
      const docs = await ask(group.map(exact).join(" OR "), 100);
      for (const b of group) {
        const r = judge(b, docs);
        if (r.match) tell(b, r); else later.push([b, docs]);
      }
    } catch { for (const b of group) tell(b, { failed: true }); }
  }
  for (const [b, docs] of later) {
    const name = surname(b.author), by = name && anyOf(surnames(b.author)), pool = [...docs], tries: [string, number][] = [[`${plain(b.title)} ${name}`.trim(), 10]];
    if (name) tries.push([`author:${by} AND title:(${words(b.title).join(" OR ")})`, 20], [`author:${by}`, 100]);
    let r = judge(b, pool);
    try {
      for (const [q, limit] of tries) {
        if (r.match || r.options.some(o => o.byAuthor)) break;
        if (!wanted()) return;
        pool.push(...await ask(q, limit));
        r = judge(b, pool);
      }
      tell(b, r);
    } catch { tell(b, r.options.length ? r : { failed: true }); }
  }
}
