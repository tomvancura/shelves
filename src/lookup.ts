// Finds books in Open Library (openlibrary.org), straight from the phone. It needs no key.
// Books are searched ten at a time, then one by one with looser searches for those not found.
const API = "https://openlibrary.org/search.json";
const FIELDS = "key,title,subtitle,author_name,first_publish_year,cover_i,edition_count";
const GAP = 1100; // Open Library asks for no more than one request a second

export interface Query { title: string; author: string }
export interface Match { title: string; author: string; year: number | null; cover: number | null; ol: string; byAuthor: boolean }
export interface Result { match: Match | null; options: Match[] }
// The parts of an Open Library record that are used here.
export interface Doc {
  key: string; title: string; subtitle?: string; author_name?: string[];
  first_publish_year?: number; cover_i?: number; edition_count?: number;
}

export const coverUrl = (id: number, size = "M") => `https://covers.openlibrary.org/b/id/${id}-${size}.jpg`;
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

// Sorts results for one book. "match" is set only when the whole title, with any years in it,
// and the author's surname agree, and no comparable record gives the same book another year.
// Anything else is at most a suggestion.
export function judge(book: Query, docs: Doc[]): Result {
  const name = surname(book.author), want = bare(book.title), wantYears = years(book.title), seen = new Set<string>();
  const found: (Match & { sure: boolean; score: number; editions: number })[] = [];
  if (!want) return { match: null, options: [] };
  for (const d of docs) {
    const full = [d.title, d.subtitle].filter(Boolean).join(" ");
    const same = [d.title, full].some(t => bare(t) === want);
    const byAuthor = !!name && (d.author_name || []).some(a => words(a).includes(name));
    const close = Math.max(overlap(book.title, d.title), overlap(book.title, full), likeness(want, bare(d.title)) > .8 ? .9 : 0);
    const y = years(full);
    if (!same && (close < .5 || (y && wantYears && y !== wantYears))) continue;
    found.push({
      sure: same && byAuthor,
      score: (same ? 2 : close) + (byAuthor ? 1 : 0) + (wantYears ? (y ? 1 : -.3) : 0) + (d.cover_i ? .1 : 0) + Math.min(d.edition_count || 0, 50) / 100,
      byAuthor, editions: d.edition_count || 1,
      title: d.title, author: (d.author_name || []).slice(0, 2).join(", "),
      year: d.first_publish_year || null, cover: d.cover_i || null, ol: d.key,
    });
  }
  found.sort((a, b) => b.score - a.score);
  const options = found.filter(o => { const k = [plain(o.title), plain(o.author), o.year].join("|"); return !seen.has(k) && !!seen.add(k); });
  const [best, ...rivals] = options.filter(o => o.sure);
  const clear = best && rivals.every(o => o.year === best.year || o.editions * 5 <= best.editions);
  return { match: clear ? best : null, options: options.slice(0, 3) };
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
const exact = (b: Query) => { const a = surname(b.author); return `(title:${quoted(b.title)}${a ? ` AND author:${quoted(a)}` : ""})`; };

// Calls tell(book, result) once for each book. A result is { match, options } or { failed: true }.
// wanted() is checked before every request, so a discarded scan stops asking.
export async function lookUp<T extends Query>(books: T[], tell: (book: T, result: Result | { failed: true }) => void, wanted = () => true) {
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
    const name = surname(b.author), pool = [...docs], tries: [string, number][] = [[`${plain(b.title)} ${name}`.trim(), 10]];
    if (name) tries.push([`author:${quoted(name)} AND title:(${words(b.title).join(" OR ")})`, 20], [`author:${quoted(name)}`, 100]);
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
