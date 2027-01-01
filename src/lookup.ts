// Finds books in Open Library (openlibrary.org), straight from the phone, or in the find-books function while the app is closed. It needs no key.
// Books are searched ten at a time, then those not found five at a time, with looser searches.
// Google Books is asked, through the find-books function, only about books that Open Library doesn't seem to have.
import { authorsOf, joinAuthors } from "./authors.ts";

const API = "https://openlibrary.org/search.json";
const FIELDS = "key,title,subtitle,author_name,first_publish_year,cover_i,edition_count";
const GAP = 1100; // Open Library asks for no more than one request a second

export interface Query { title: string; author: string }
// Where a book was found: a record in Open Library, which may have a cover, or a volume in Google Books.
export interface Source { ol?: string; cover?: number | null; gb?: string; gcover?: boolean }
export interface Match extends Source { title: string; author: string; year: number | null; byAuthor: boolean }
// "partial" means that the catalogue didn't answer, or not every search, so it may have other books than these.
export interface Result { match: Match | null; options: Match[]; more?: boolean; partial?: boolean }
export interface Failed { failed: true; more?: boolean }
// The parts of an Open Library record that are used here.
export interface Doc {
  key: string; title: string; subtitle?: string; author_name?: string[];
  first_publish_year?: number; cover_i?: number; edition_count?: number;
  editions?: { docs?: { title?: string; subtitle?: string; cover_i?: number }[] }; // the ones that fit the search, if asked for
}

// A book as the find-books function returns it.
export interface Volume { id: string; title: string; subtitle: string; authors: string[]; date: string; cover: boolean }

export const coverUrl = ({ cover, gb, gcover }: Source) => cover ? `https://covers.openlibrary.org/b/id/${cover}-M.jpg`
  : gb && gcover ? `https://books.google.com/books/content?id=${encodeURIComponent(gb)}&printsec=frontcover&img=1&zoom=1&source=gbs_api` : undefined;
export const googleUrl = (id: string) => `https://books.google.com/books?id=${encodeURIComponent(id)}`;
export const sourceId = (s?: Source | null) => s?.ol ?? s?.gb;
export const recordUrl = (key: string) => `https://openlibrary.org${key}`;

// Both catalogues hold some text with HTML codes left in it, such as "Homer&nbsp;", and some were coded more than once: "Tips &amp;amp; Tricks".
const CODES = new Map(Object.entries({ amp: "&", quot: '"', apos: "'", lt: "<", gt: ">", nbsp: " ", ndash: "–", mdash: "—", hellip: "…", lsquo: "‘", rsquo: "’", ldquo: "“", rdquo: "”", laquo: "«", raquo: "»", szlig: "ß", oslash: "ø", Oslash: "Ø", aelig: "æ", AElig: "Æ", oelig: "œ", OElig: "Œ" }));
const ACCENTS = new Map(Object.entries({ grave: "\u0300", acute: "\u0301", circ: "\u0302", tilde: "\u0303", uml: "\u0308", ring: "\u030a", caron: "\u030c", cedil: "\u0327" }));
function decode(code: string, name: string) {
  if (name[0] === "#") {
    const n = /^#x/i.test(name) ? parseInt(name.slice(2), 16) : Number(name.slice(1));
    return n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : code;
  }
  const accent = ACCENTS.get(name.slice(1)); // "eacute" is an e with an acute accent
  return CODES.get(name) ?? (accent ? (name[0] + accent).normalize("NFC") : code);
}
export function readable(text: string) {
  let before;
  do { before = text; text = text.replace(/&(#\d+|#x[\da-f]+|[a-z]+);/gi, decode); } while (text !== before);
  return text.replace(/\s+/g, " ").trim();
}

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
// How closely two titles are spelled, from 0 to 1. Two letters that changed places count as one mistake.
function likeness(a: string, b: string) {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i), above = row;
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) {
      next[j] = Math.min(next[j - 1] + 1, row[j] + 1, row[j - 1] + (a[i - 1] !== b[j - 1] ? 1 : 0));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) next[j] = Math.min(next[j], above[j - 2] + 1);
    }
    [above, row] = [row, next];
  }
  return 1 - row[b.length] / Math.max(a.length, b.length, 1);
}

// Volumes are numbered in many ways, so "Vol. II" and "Book Two" both become "volume 2".
const NUMBERS = ["i one", "ii two", "iii three", "iv four", "v five", "vi six", "vii seven", "viii eight", "ix nine", "x ten"].map(s => s.split(" "));
const VOLUME = new RegExp(`\\b(?:vol|volume|book|part) (\\d{1,3}|${NUMBERS.flat().join("|")})\\b`, "g");
const numbered = (s: string) => plain(s).replace(VOLUME, (_, n) => `volume ${NUMBERS.findIndex(names => names.includes(n)) + 1 || Number(n)}`);
const volume = (s: string) => (/\bvolume (\d{1,3})\b/.exec(numbered(s)) ?? / (\d{1,3})$/.exec(numbered(s)))?.[1];
// The words that tell one title from another. Years are compared apart from these.
const SMALL = new Set("a an the of and in on for to with by from at de la le el der die das und et y en".split(" "));
function telling(s: string) {
  const all = numbered(s).split(" ").filter(w => w && !years(s).includes(w)), big = all.filter(w => !SMALL.has(w));
  return [...new Set(big.length ? big : all)];
}
const alike = (a: string, b: string) => a === b || (Math.min(a.length, b.length) > 4 && likeness(a, b) >= .75);
// Whether two titles are the same but for a misread letter or two, or a space ("Postmodern" and "Post-Modern").
function near(a: string, b: string) {
  const x = telling(a), y = telling(b), joined = (s: string) => bare(s).replaceAll(" ", "");
  return years(a) === years(b) && volume(a) === volume(b) && (likeness(joined(a), joined(b)) >= .9
    || (x.length === y.length && x.every(w => y.some(v => alike(w, v))) && y.every(w => x.some(v => alike(w, v)))));
}
// Books about a book, which often carry its title and even its author.
const ABOUT = /\b(summary (and analysis )?of|(study|reading|readers|teachers) guide|readers companion|sparknotes|cliffs ?notes|instaread|bookrags|unofficial)\b/;

interface Fit { same: boolean; whole: boolean; close: number; byAuthor: boolean; other: boolean }
// How well a record fits what was read, or null if it is another book.
// "whole" is the same title, give or take a misread letter, and "other" is a book by someone else.
function fit(book: Query, title: string, subtitle: string | undefined, authors: string[], year: number | null): Fit | null {
  const want = book.title, full = [title, subtitle].filter(Boolean).join(" "), names = surnames(book.author);
  const byAuthor = isBy(names, authors);
  const other = names.length > 0 && !byAuthor && authors.some(a => plain(a));
  if (ABOUT.test(plain([full, ...authors].join(" "))) && !ABOUT.test(plain(want))) return null;
  const span = years(want), its = years(full), number = volume(want), another = volume(full);
  if ((span && its && its !== span) || (number && another && another !== number)) return null;
  const same = [title, full].some(t => bare(t) === bare(want)), whole = same || near(want, title) || near(want, full);

  const w = telling(want);
  const [close, all, inside, several] = [title, full].map((t): [number, boolean, boolean, boolean] => {
    const r = telling(t), hits = w.filter(x => r.some(y => alike(x, y))).length;
    return [2 * hits / (w.length + r.length), hits === w.length, hits > 1 && hits >= r.length, hits > 1]; // inside: a series name was read too
  }).reduce((a, b) => [Math.max(a[0], b[0]), a[1] || b[1], a[2] || b[2], a[3] || b[3]]);
  const result = { same, whole, close: whole ? Math.max(close, .9) : close, byAuthor, other };

  // Without the years that were read, it may be another volume. Its own year has to allow for them.
  if (span && !its) {
    const end = Number(span.slice(-4)), alone = close === 1;
    return year && year >= end - 1 && alone && (byAuthor || (!other && w.length > 1 && year <= end + 5)) ? result : null;
  }
  if (whole) return result;
  if (byAuthor) return (all && (span || w.length > 1 || bare(full).startsWith(bare(want) + " "))) || inside || (several && close >= .6) ? result : null;
  // Someone else's book needs more of the title, unless no author was read. An editor or a publisher may have been read as the author.
  return (other ? (all || inside) && (span || (all && w.length > 2)) : (all && w.length > 1) || inside || (several && close >= .7)) ? result : null;
}
// Whether a saved book is the one that a catalogue gave for a barcode: surely, perhaps, or not. Its title may be shorter or longer than the edition's.
export function agreement(book: Source & { title: string; author?: string; year?: number }, match: Match): "same" | "maybe" | null {
  if ((book.ol && book.ol === match.ol) || (book.gb && book.gb === match.gb)) return "same";
  const saved = { title: book.title, author: book.author ?? "" };
  if (!bare(saved.title) || !bare(match.title)) return null;
  const fits = [fit(saved, match.title, undefined, authorsOf(match), match.year), fit(match, saved.title, undefined, authorsOf(saved), book.year ?? null)].filter(f => f !== null);
  if (fits.some(f => f.same && f.byAuthor)) return "same";
  return fits.some(f => !f.other) ? "maybe" : null;
}
// Leaves only the books with the title that was read, by its author, if there are any.
function narrow<T extends Fit>(book: Query, found: T[]) {
  const best = found.filter(o => o.whole && !o.other);
  return best.some(o => o.byAuthor || !surname(book.author)) ? best : found;
}

// Sorts results for one book. "match" is set only when the whole title, with any years in it,
// and the author's surname agree, and no comparable record gives the same book another year.
// Anything else is at most a suggestion.
export function judge(book: Query, docs: Doc[]): Result {
  const wantYears = years(book.title), seen = new Set<string>();
  const all: (Match & Fit & { sure: boolean; score: number; editions: number })[] = [];
  if (!bare(book.title)) return { match: null, options: [] };
  for (const d of docs) {
    const fits = fit(book, d.title, d.subtitle, d.author_name || [], d.first_publish_year || null);
    if (!fits) continue;
    const { same, close, byAuthor } = fits, y = years([d.title, d.subtitle].join(" "));
    all.push({
      ...fits, sure: same && byAuthor,
      score: (same ? 2 : close) + (byAuthor ? 1 : 0) + (wantYears ? (y ? 1 : -.3) : 0) + (d.cover_i ? .1 : 0) + Math.min(d.edition_count || 0, 50) / 100,
      editions: d.edition_count || 1,
      title: d.title, author: joinAuthors(d.author_name || []),
      year: d.first_publish_year || null, cover: d.cover_i || null, ol: d.key,
    });
  }
  const found = narrow(book, all);
  found.sort((a, b) => b.score - a.score);
  const options = found.filter(o => { const k = [plain(o.title), words(o.author).sort().join(" "), o.year].join("|"); return !seen.has(k) && !!seen.add(k); });
  const [best, ...rivals] = options.filter(o => o.sure);
  const clear = best && rivals.every(o => o.year === best.year || o.editions * 5 <= best.editions);
  return { match: clear ? best : null, options: options.slice(0, 3) };
}

// Google's results for one book. Its rules say they stay in its order and apart from Open Library's, so this only leaves out other books.
// "match" follows the same rule as for Open Library, but looks at the subtitle too. The subtitle is shown where the title alone isn't what was read, since it often holds a volume's years.
export function fromGoogle(book: Query, volumes: Volume[]): Result {
  const seen = new Map<string, Match>(), sure = new Set<Match>();
  const found = volumes.flatMap(v => {
    const year = Number(/^\d{4}/.exec(v.date)?.[0]) || null, fits = v.id ? fit(book, v.title, v.subtitle, v.authors, year) : null;
    return fits ? [{ ...v, ...fits, year }] : [];
  });
  for (const { id, title, subtitle, authors, year, cover, byAuthor, same } of narrow(book, found)) {
    const full = [title, subtitle].filter(Boolean).join(": "), author = joinAuthors(authors);
    const key = [plain(full), plain(author), year].join("|");
    let twin = seen.get(key); // Google often has a book twice, once without its cover
    if (!twin) seen.set(key, twin = { title: bare(title) === bare(book.title) ? title : full, author, year, gb: id, gcover: cover, byAuthor });
    else if (cover && !twin.gcover) Object.assign(twin, { gb: id, gcover: true });
    if (same && byAuthor && years(full) === years(book.title) && volume(full) === volume(book.title)) sure.add(twin);
  }
  const options = [...seen.values()].slice(0, 3), [best, ...rivals] = sure;
  return { match: best && options.includes(best) && rivals.every(o => o.year === best.year) ? best : null, options };
}

/* Asking Open Library. Searches start one at a time, but don't wait for each other's answers, which take a second or more. */
let turn: Promise<unknown> = Promise.resolve(), last = 0;
function ask(q: string, limit: number, fields = FIELDS, wanted = () => true): Promise<Doc[]> {
  const start = turn.then(async () => {
    await new Promise(done => setTimeout(done, Math.max(0, last + GAP - Date.now())));
    if (!wanted()) throw new Error("No longer wanted");
    last = Date.now();
  });
  turn = start.catch(() => {});
  return start.then(async () => {
    const res = await fetch(`${API}?${new URLSearchParams({ q, fields, limit: String(limit) })}`, { signal: AbortSignal.timeout(20000) });
    if (!res.ok) throw new Error("Open Library " + res.status);
    const docs: Doc[] = (await res.json()).docs || [];
    return docs.map(d => ({ ...d, title: readable(d.title || ""), subtitle: readable(d.subtitle || ""), author_name: d.author_name?.map(readable) }));
  });
}
const quoted = (s: string) => `"${String(s).replace(/["\\]/g, " ").trim()}"`;
const anyOf = (names: string[]) => names.length > 1 ? `(${names.map(quoted).join(" OR ")})` : quoted(names[0]);
// Looser searches for a book that the exact one didn't find: every word anywhere in the record, then any word of the title by the same author.
const anywhere = (b: Query) => [...words(b.title), surname(b.author)].filter(Boolean).map(quoted).join(" AND ");
const sameAuthor = (b: Query) => surname(b.author) && `author:${anyOf(surnames(b.author))} AND title:(${words(b.title).map(quoted).join(" OR ")})`;
// Everything by that author, for a title so short that misread letters may leave no word to search for. A longer one has others.
const shortTitle = (b: Query) => surname(b.author) && telling(b.title).length <= 2 && `author:${anyOf(surnames(b.author))}`;
const exact = (b: Query) => { const a = surnames(b.author); return `title:${quoted(b.title)}${a.length ? ` AND author:${anyOf(a)}` : ""}`; };

// Whether Open Library's suggestions already hold the book, so that Google has little to add: the title agrees, with any years in it,
// and so does the author if one was read. Google allows 1,000 searches a day for everyone together.
export function covered(book: Query, options: Match[]) {
  const span = years(book.title);
  const name = (s: string) => words(s).filter(w => !span.includes(w)).join(" ");
  return options.some(o => span ? years(o.title) === span && overlap(name(o.title), name(book.title)) >= .5
    : near(o.title, book.title) && (o.byAuthor || !surname(book.author)));
}

export type Search = (q: string) => Promise<Volume[]>; // in Google Books
const PATIENCE = 6000;
const answers = new Map<string, Promise<Volume[] | undefined>>(); // so the same book is searched for once, until the page reloads
async function askGoogle(search: Search, book: Query): Promise<Result> {
  const q = `${plain(book.title)} ${surname(book.author)}`.trim();
  if (!answers.has(q)) answers.set(q, search(q).catch(() => { answers.delete(q); return undefined; }));
  let timer;
  const late = new Promise<undefined>(give => { timer = setTimeout(give, PATIENCE, undefined); });
  const found = await Promise.race([answers.get(q)!, late]);
  clearTimeout(timer);
  if (!found) return { match: null, options: [], partial: true };
  return fromGoogle(book, found.map(v => ({ ...v, title: readable(v.title), subtitle: readable(v.subtitle), authors: v.authors.map(readable) })));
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
  const pools = new Map<T, Doc[]>(books.map(b => [b, []])); // the books still being looked for, and all that was found for each
  const finish = (b: T, r: Result | Failed) => { pools.delete(b); tell(b, r); };
  // Several books share each search. Those it finds are given at once, and the rest stay for the next, looser one.
  const together = async (query: (b: T) => string | false, size: number) => {
    const left = [...pools.keys()].filter(query);
    const groups = Array.from({ length: Math.ceil(left.length / size) }, (_, i) => left.slice(i * size, (i + 1) * size));
    await Promise.all(groups.map(async group => {
      const docs = await ask(group.map(b => `(${query(b)})`).join(" OR "), 100, FIELDS, wanted).catch(() => null);
      if (!wanted()) return;
      for (const b of group) {
        const pool = pools.get(b)!;
        if (docs) pool.push(...docs);
        const r = judge(b, pool);
        if (!docs) finish(b, r.options.length ? { ...r, partial: true } : { failed: true });
        else if (r.match || covered(b, r.options)) finish(b, r);
      }
    }));
  };
  await together(exact, 10);
  await together(b => plain(b.title) && anywhere(b), 5);
  await together(b => plain(b.title) && sameAuthor(b), 5);
  const give = (which: (r: Result) => boolean) => {
    if (wanted()) for (const [b, pool] of pools) { const r = judge(b, pool); if (which(r)) finish(b, r); }
  };
  give(r => r.options.length > 0);
  await together(b => plain(b.title) && shortTitle(b), 1);
  give(() => true);
}

// Looks all the books up and gives the answers together, in the same order. There is none for a book that couldn't be
// looked up, or not in time. For use while nobody is watching, by the find-books function.
export interface Looked { result: Result; google?: Result }
// Open Library drops a request now and then, so books that got no answer are tried a second time.
export async function lookUpAll(books: Query[], search: Search, within: number, again = true): Promise<(Looked | null)[]> {
  const list = books.map(b => ({ ...b })), until = Date.now() + within;
  const found = new Map<Query, Looked>(), waits: Promise<void>[] = [], arrived = new Map<Query, () => void>();
  const all = lookUp(list, {
    done: (b, r) => {
      if ("match" in r && !r.partial) found.set(b, { result: r });
      if (r.more) waits.push(new Promise(ok => arrived.set(b, ok)));
    },
    more: (b, google) => {
      const f = found.get(b);
      if (f) f.google = google;
      arrived.get(b)!();
    },
  }, () => Date.now() < until, search).then(() => Promise.all(waits));
  let timer;
  await Promise.race([all, new Promise(ok => { timer = setTimeout(ok, within); })]);
  clearTimeout(timer);
  const looks = list.map(b => { const f = found.get(b); return f && (!f.result.more || f.google) ? f : null; });
  const missed = books.filter((_, i) => !looks[i]), left = until - Date.now();
  if (!again || !missed.length || left < GAP) return looks;
  const second = await lookUpAll(missed, search, left, false);
  return looks.map(l => l ?? second.shift()!);
}

/* Looking a book up by its ISBN, from the barcode on its back cover or typed by hand */
// The ISBN in a barcode, or nothing if it is on something else. 979-0 is for sheet music.
export function isbnIn(code: string) {
  if (!/^97(8|9(?!0))\d{10}$/.test(code)) return null;
  const sum = [...code].reduce((n, d, i) => n + Number(d) * (i % 2 ? 3 : 1), 0);
  return sum % 10 ? null : code;
}
// The same for a number typed by hand. Books from before 2007 have a shorter one, of nine digits and a check digit that can be X for ten.
export function typedIsbn(text: string) {
  const code = text.replace(/[\s-]/g, "").toUpperCase();
  if (!/^\d{9}[\dX]$/.test(code)) return isbnIn(code);
  if ([...code].reduce((n, d, i) => n + (d === "X" ? 10 : Number(d)) * (10 - i), 0) % 11) return null;
  const start = "978" + code.slice(0, 9);
  return [..."0123456789"].map(d => isbnIn(start + d)).find(isbn => isbn) ?? null;
}
const EDITION = `${FIELDS},editions,editions.title,editions.subtitle,editions.cover_i`;
// The book with this ISBN, or null if neither catalogue has it. Fails if it wasn't found and one of them couldn't be asked.
// The title and cover are those of the edition in hand, as a translation has another title than the original.
export async function byIsbn(isbn: string, search: Search): Promise<Match | null> {
  let failed: unknown;
  try {
    const [d] = await ask(`isbn:${isbn}`, 1, EDITION), edition = d?.editions?.docs?.[0];
    const title = readable(edition?.title || "") || d?.title;
    if (title) return { title, author: joinAuthors(d.author_name || []), year: d.first_publish_year || null, cover: edition?.cover_i || d.cover_i || null, ol: d.key, byAuthor: true };
  } catch (e) { failed = e; }
  try {
    const v = (await search(`isbn:${isbn}`)).find(v => v.id && v.title);
    if (v) return { title: readable(v.title), author: joinAuthors(v.authors.map(readable)), year: Number(/^\d{4}/.exec(v.date)?.[0]) || null, gb: v.id, gcover: v.cover, byAuthor: true };
  } catch (e) { failed ??= e; }
  if (failed) throw failed;
  return null;
}
