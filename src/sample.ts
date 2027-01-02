// Stands in for backend.ts in previews: sample books, kept in memory until the page reloads.
// It never contacts Supabase or Claude, so a preview can't read or change a real library.
import { norm } from "./books.ts";
import tourShelf from "./tour/shelf.jpg";
import { seenKey } from "./tour.ts";
import type { Volume } from "./lookup.ts";
import { shrink } from "./photo.ts";
import type { Plan } from "./plan.ts";
import type { Backend, Book, Change, People, Reading, RowState, Scan, SharedLibrary, Sharing, Shelf, Shelves } from "./types.ts";

const ME = "reader@example.com", NAME = "Sam Reader";
// A few have what a catalogue adds.
const book = (title: string, author: string, category: string, found?: Pick<Book, "year" | "cover" | "ol">): Book => ({ title, author, category, dir: "down", ...found });
const library: Shelves = {
  "study-1-1": { room: "Study", bookcase: 1, shelf: 1, photo: "", books: [
    book("The Hobbit", "J. R. R. Tolkien", "Fantasy", { year: 1937, cover: 14627509, ol: "/works/OL27482W" }),
    book("Invisible Cities", "Italo Calvino", "Fiction"),
    book("The Name of the Rose", "Umberto Eco", "Crime & mystery"),
    book("Middlemarch", "George Eliot", "Fiction"),
    book("The Periodic Table", "Primo Levi", "Biography & memoir"),
  ] },
  "study-1-2": { room: "Study", bookcase: 1, shelf: 2, photo: "", books: [
    book("The Death and Life of Great American Cities", "Jane Jacobs", "Architecture"),
    book("A Pattern Language", "Christopher Alexander, Sara Ishikawa, Murray Silverstein, Max Jacobson, Ingrid Fiksdahl-King, Shlomo Angel", "Architecture"),
    book("Ways of Seeing", "John Berger", "Art"),
  ] },
  "study-1-3": { room: "Study", bookcase: 1, shelf: 3, photo: "", books: [
    book("Mrs Dalloway", "Virginia Woolf", "Fiction"),
    book("The Remains of the Day", "Kazuo Ishiguro", "Fiction"),
    book("Beloved", "Toni Morrison", "Fiction"),
    book("Things Fall Apart", "Chinua Achebe", "Fiction"),
    book("Frankenstein", "Mary Shelley", "Fiction"),
    book("Kindred", "Octavia E. Butler", "Science fiction"),
    book("Rebecca", "Daphne du Maurier", "Fiction"),
  ] },
  "study-1-4": { room: "Study", bookcase: 1, shelf: 4, photo: "", books: [
    book("The Origin of Species", "Charles Darwin", "Science"),
    book("Silent Spring", "Rachel Carson", "Science"),
    book("Cosmos", "Carl Sagan", "Science"),
    { ...book("", "", ""), unclear: true }, // two that couldn't be made out
    book("The Selfish Gene", "Richard Dawkins", "Science"),
    book("A Brief History of Time", "Stephen Hawking", "Science"),
    { ...book("Principles of", "", "Science"), unclear: true },
    book("Gödel, Escher, Bach", "Douglas Hofstadter", "Science"),
  ] },
  "study-1-5": { room: "Study", bookcase: 1, shelf: 5, photo: "", books: [
    book("The Histories", "Herodotus", "History"),
    book("SPQR", "Mary Beard", "History"),
    book("The Guns of August", "Barbara W. Tuchman", "History"),
    book("Meditations", "Marcus Aurelius", "Philosophy"),
    book("The Republic", "Plato", "Philosophy"),
    book("The Second Sex", "Simone de Beauvoir", "Philosophy"),
  ] },
  "study-2-1": { room: "Study", bookcase: 2, shelf: 1, photo: "", books: [
    book("The Image of the City", "Kevin Lynch", "Urban planning"),
    book("Towards a New Architecture", "Le Corbusier", "Architecture"),
    book("Experiencing Architecture", "Steen Eiler Rasmussen", "Architecture"),
    book("The Poetics of Space", "Gaston Bachelard", "Philosophy"),
    book("Delirious New York", "Rem Koolhaas", "Architecture"),
  ] },
  "study-2-2": { room: "Study", bookcase: 2, shelf: 2, photo: "", books: [
    book("The Story of Art", "E. H. Gombrich", "Art"),
    book("On Photography", "Susan Sontag", "Photography"),
    book("Camera Lucida", "Roland Barthes", "Photography"),
    book("The Design of Everyday Things", "Don Norman", "Design"),
    book("The Elements of Typographic Style", "Robert Bringhurst", "Design"),
  ] },
  "study-2-3": { room: "Study", bookcase: 2, shelf: 3, photo: "", books: [
    book("Leaves of Grass", "Walt Whitman", "Poetry & drama"),
    book("The Waste Land", "T. S. Eliot", "Poetry & drama"),
    book("Ariel", "Sylvia Plath", "Poetry & drama", { year: 1965, cover: 33279, ol: "/works/OL1865549W" }),
    book("Hamlet", "William Shakespeare", "Poetry & drama"),
  ] },
  "living_20room-1-1": { room: "Living room", bookcase: 1, shelf: 1, photo: "", books: [
    book("Jane Eyre", "Charlotte Brontë", "Fiction"),
    book("The Master and Margarita", "Mikhail Bulgakov", "Fiction"),
    book("Orlando", "Virginia Woolf", "Fiction"),
    book("On Food and Cooking", "Harold McGee", "Cooking"),
  ] },
};

// Three bookshelves with photos, cut from the tour's picture: where each row is in it, then each book's left edge and top.
const CUTS: [name: string, top: number, bottom: number, foot: number, end: number, books: [number, number, string, string][]][] = [
  ["1", 0, 372, 335, 905, [[145, 0, "Decameron", "Giovanni Boccaccio"], [212, 0, "Anna Karenina", "Leo Tolstoy"], [280, 0, "Nostromo", "Joseph Conrad"], [338, 0, "Kidnapped", "Robert Louis Stevenson"], [403, 0, "Dead Souls", "Nikolai Gogol"], [471, 0, "Great Expectations", "Charles Dickens"], [540, 0, "Tess", "Thomas Hardy"], [619, 0, "Lord Jim", "Joseph Conrad"], [692, 0, "The Histories", "Herodotus"], [763, 0, "Black Beauty", "Anna Sewell"], [828, 0, "The Moonstone", "Wilkie Collins"]]],
  ["2", 420, 915, 877, 956, [[122, 469, "The Odyssey", "Homer"], [186, 473, "Dracula", "Bram Stoker"], [250, 473, "Middlemarch", "George Eliot"], [308, 505, "Candide", "Voltaire"], [382, 450, "Persuasion", "Jane Austen"], [435, 437, "Moby-Dick", "Herman Melville"], [488, 450, "Walden", "Henry David Thoreau"], [565, 472, "Jane Eyre", "Charlotte Brontë"], [616, 494, "Kim", "Rudyard Kipling"], [673, 479, "Frankenstein", "Mary Shelley"], [738, 463, "Hard Times", "Charles Dickens"], [805, 477, "Germinal", "Émile Zola"], [876, 436, "The Iliad", "Homer"]]],
  ["3", 930, 1350, 1348, 927, [[152, 967, "War and Peace", "Leo Tolstoy"], [212, 1010, "Metamorphoses", "Ovid"], [274, 970, "Confessions", "Jean-Jacques Rousseau"], [333, 1013, "Bleak House", "Charles Dickens"], [396, 1029, "Sonnets", "William Shakespeare"], [467, 1043, "The Prince", "Niccolò Machiavelli"], [540, 1026, "Essays", "Michel de Montaigne"], [592, 990, "Aeneid", "Virgil"], [653, 1033, "Little Women", "Louisa May Alcott"], [729, 1026, "Treasure Island", "Robert Louis Stevenson"], [794, 995, "Meditations", "Marcus Aurelius"], [850, 998, "Ivanhoe", "Walter Scott"]]],
];
const LEFT = 90, WIDTH = 900;
for (const [n, top, bottom, foot, end, books] of CUTS) library[`reading_20room-${n}-1`] = {
  room: "Reading room", bookcase: +n, shelf: 1, photo: `cut-${n}`, books: books.map(([x, y, title, author], i) => ({
    ...book(title, author, "Fiction"), ar: WIDTH / (bottom - top),
    x0: (x - LEFT) / WIDTH, x1: ((books[i + 1]?.[0] ?? end) - LEFT) / WIDTH, y0: (y - top) / (bottom - top), y1: (foot - top) / (bottom - top),
  })),
};
// A row without a photo, with a second copy of Walden.
library["reading_20room-3-2"] = { room: "Reading room", bookcase: 3, shelf: 2, photo: "", books: [
  book("Leaves of Grass", "Walt Whitman", "Poetry & drama"),
  book("Walden", "Henry David Thoreau", "Fiction"),
  book("The Scarlet Letter", "Nathaniel Hawthorne", "Fiction"),
] };
// Two books that are checked out.
const lend = (row: string, title: string, by: string, days: number) => { library[row].books.find(b => b.title === title)!.out = { by, at: new Date(Date.now() - days * 864e5).toISOString() }; };
lend("reading_20room-1-1", "Dead Souls", "Anna Novak", 9);
lend("study-1-4", "Cosmos", NAME, 2);
async function cut(path: string) {
  const [, top, bottom] = CUTS.find(c => `cut-${c[0]}` === path)!, image = new Image(), canvas = document.createElement("canvas");
  image.src = tourShelf;
  await image.decode();
  canvas.width = WIDTH;
  canvas.height = bottom - top;
  canvas.getContext("2d")!.drawImage(image, LEFT, top, WIDTH, bottom - top, 0, 0, WIDTH, bottom - top);
  return canvas.toDataURL("image/jpeg", .9);
}

// Two changes to look at and undo.
const now = Date.now(), poems = library["study-2-3"];
const changes: Change[] = [
  { id: 2, at: new Date(now - 26 * 36e5).toISOString(), by: "Anna Novak", before: { ...poems, books: [...poems.books, book("Paradise Lost", "John Milton", "Poetry & drama")] }, after: poems },
  { id: 1, at: new Date(now - 75 * 36e5).toISOString(), after: null, before: { room: "Hallway", bookcase: 1, shelf: 1, photo: "", books: [
    book("The Old Ways", "Robert Macfarlane", "Travel"),
    book("In Patagonia", "Bruce Chatwin", "Travel"),
    book("The Living Mountain", "Nan Shepherd", "Gardening & nature"),
  ] } },
];
function change(id: string, after: Shelf | null, at?: string) {
  if (at) { // someone else's library, so the history is theirs
    const { shelves } = shared.find(l => l.id === at)!;
    if (after) shelves[id] = after; else delete shelves[id];
    return;
  }
  const before = library[id] ?? null;
  if (after) library[id] = after; else delete library[id];
  if (JSON.stringify(before) !== JSON.stringify(after)) changes.unshift({ id: changes.length + 1, at: new Date().toISOString(), before, after });
}

// Made-up people. Anna and Ben share a library each, and Ben has invited someone who isn't approved yet.
const people: People = {
  waiting: [{ email: "carol@example.com", by: "Ben Carter", yours: false }],
  approved: [{ email: ME, manages: true }, { email: "anna.novak@example.com", manages: false }, { email: "ben.carter@example.com", manages: false }, { email: "dana@example.com", manages: false }],
};
const viewers: Record<string, Sharing> = { study: { id: "study", room: "Study", photos: false, link: null, name: NAME, people: [
  { email: "anna.novak@example.com", role: "editor", opened: true, approved: true, kept: false },
  { email: "ben.carter@example.com", role: "viewer", opened: true, approved: true, kept: false },
] } };
let shared: SharedLibrary[] = [
  { id: "anna-1", owner: "Anna Novak", email: "anna.novak@example.com", photos: true, fresh: true, room: "Living room", role: "editor", folder: "", shelves: {
    "living_20room-1-1": { room: "Living room", bookcase: 1, shelf: 1, photo: "", books: [
      book("Austerlitz", "W. G. Sebald", "Fiction", { year: 2001, cover: 227868, ol: "/works/OL46615W" }),
      book("The Unbearable Lightness of Being", "Milan Kundera", "Fiction"),
      book("Invisible Cities", "Italo Calvino", "Fiction"),
      book("The Trial", "Franz Kafka", "Fiction"),
      book("Solaris", "Stanisław Lem", "Science fiction"),
    ] },
    "living_20room-1-2": { room: "Living room", bookcase: 1, shelf: 2, photo: "", books: [
      book("Thinking Architecture", "Peter Zumthor", "Architecture"),
      book("In Praise of Shadows", "Jun’ichirō Tanizaki", "Essays"),
      book("Cities for People", "Jan Gehl", "Urban planning"),
    ] },
  } },
  { id: "ben-1", owner: "Ben Carter", email: "ben.carter@example.com", photos: true, fresh: false, room: "Kitchen", role: "viewer", folder: "", shelves: {
    "kitchen-1-1": { room: "Kitchen", bookcase: 1, shelf: 1, photo: "", books: [
      book("Salt, Fat, Acid, Heat", "Samin Nosrat", "Cooking"),
      book("An Everlasting Meal", "Tamar Adler", "Cooking", { year: 2011, cover: 7132381, ol: "/works/OL16299816W" }),
      book("The Art of Fermentation", "Sandor Ellix Katz", "Cooking"),
    ] },
  } },
];
// A public library: open the preview with #s/dana at the end of its address to visit it.
const DANA: { link: string; library: SharedLibrary } = { link: "dana", library: {
  id: "dana-1", owner: "Dana", email: "dana@example.com", photos: false, fresh: false, room: "Garden room", role: "viewer", folder: "", shelves: {
    "garden_20room-1-1": { room: "Garden room", bookcase: 1, shelf: 1, photo: "", books: [
      book("The Well-Tempered Garden", "Christopher Lloyd", "Gardening & nature"),
      book("Braiding Sweetgrass", "Robin Wall Kimmerer", "Gardening & nature"),
      book("The Secret Garden", "Frances Hodgson Burnett", "Children’s"),
    ] },
    "garden_20room-1-2": { room: "Garden room", bookcase: 1, shelf: 2, photo: "", books: [
      book("Entangled Life", "Merlin Sheldrake", "Science"),
      book("The Overstory", "Richard Powers", "Fiction"),
    ] },
    "garden_20room-2-1": { room: "Garden room", bookcase: 2, shelf: 1, photo: "", books: [
      book("Second Nature", "Michael Pollan", "Gardening & nature"),
      book("The Orchid Thief", "Susan Orlean", "Biography & memoir"),
    ] },
  },
} };
// Made-up scans, one of them unusable, to fill the Costs page.
const scans: Scan[] = Array.from({ length: 42 }, (_, i) => {
  const split = i % 7 === 3, books = i === 5 ? null : split ? 2 + i % 3 : 12 + (i * 11) % 27;
  return { id: 42 - i, at: new Date(now - (2 + i * 19) * 36e5).toISOString(), by: i % 5 === 2 ? "Anna Novak" : i % 9 === 4 ? "Ben Carter" : NAME, kind: split ? "split" : "row", books, dollars: split ? .004 + books! * .0011 : .011 + (books ?? 20) * .0013 };
});
const spenders = [[NAME, ME], ["Anna Novak", "anna.novak@example.com"], ["Ben Carter", "ben.carter@example.com"]];
const isApproved = (email: string) => people.approved.some(p => p.email === email);
// Every library has a record, which goes with its last row.
function sharing(): Sharing[] {
  const rooms = new Map(Object.values(library).map(s => [norm(s.room), s.room]));
  for (const key of Object.keys(viewers)) if (!rooms.has(key)) delete viewers[key];
  for (const [key, room] of rooms) viewers[key] ??= { id: key, room, photos: false, link: null, name: NAME, people: [] };
  return structuredClone(Object.values(viewers)).map(s => ({ ...s, people: s.people.map(p => ({ ...p, approved: isApproved(p.email) })) }));
}

// What "reading" any photo returns: easy books, then a misspelling, a missing author, one that Open Library lacks and one that leans.
const SPINES: Omit<Reading, "corners">[] = [
  book("Dune", "Frank Herbert", "Science fiction"),
  book("Salt", "Mark Kurlansky", "History"),
  book("The Left Hand of Darkness", "Ursula K. Le Guin", "Science fiction"),
  book("Norwegain Wood", "Haruki Murakami", "Fiction"),
  book("The Timeless Way of Building", "", "Architecture"),
  { ...book("Herzog & de Meuron 2005–2010", "", "Architecture"), unsure: true },
  book("The Old Man and the Sea", "Ernest Hemingway", "Fiction"),
];
// Leans the last book onto the one before it, so that their boxes overlap.
function leaning(x: number, w: number, h: number): Reading {
  const lean = Math.atan2(w * .6, h * .9), cos = Math.cos(lean), sin = Math.sin(lean), thick = w * .55, tall = Math.hypot(w * .6, h * .9) - thick * sin;
  const [tlx, tly] = [x + w * .35, h - tall * cos - thick * sin];
  const [trx, tr, blx, bly] = [tlx + thick * cos, tly + thick * sin, tlx - tall * sin, tly + tall * cos];
  const [brx, bry] = [blx + thick * cos, bly + thick * sin];
  return { x0: blx, y0: tly, x1: trx, y1: bry, corners: { tlx, tly, trx, try: tr, brx, bry, blx, bly } };
}

// Some of what Google Books says about the last of them. The real one needs a key.
const volume = (id: string, title: string, author: string, date: string, cover = false): Volume => ({ id, title, subtitle: "", authors: author ? [author] : [], date, cover });
const GOOGLE: Record<string, Volume[]> = {
  "herzog and de meuron 2005 2010": [
    volume("9IlUtAEACAAJ", "Herzog & de Meuron 2005-2010", "", "2010"),
    volume("UnwAjwEACAAJ", "Herzog & de Meuron : programa, monumento, paisaje (2005-2010)", "Jean-François Chevrier", "2004"),
    volume("L3LRzQEACAAJ", "Herzog & de Meuron", "Jacques Herzog", "2018", true),
  ],
};

// Reading is quick here. Add ?wait=25 to the address to wait as long as a real photo takes, in seconds.
const WAIT = (Number(new URLSearchParams(location.search).get("wait")) || .8) * 1000;
// Add ?missed for a scan that leaves out the third book, to outline it by hand.
const MISSED = new URLSearchParams(location.search).has("missed");
// Add ?slow for full photos that take 3 seconds to arrive, with their small copies first.
const SLOW = new URLSearchParams(location.search).has("slow");
const pause = (ms: number) => new Promise(done => setTimeout(done, ms));
// Add ?new to see Shelves as someone who has just joined: no books yet, and the tour opens by itself.
const NEW = new URLSearchParams(location.search).has("new");
if (NEW) {
  for (const id of Object.keys(library)) delete library[id];
  changes.length = shared.length = 0;
  delete viewers.study;
  try { localStorage.removeItem(seenKey("sample")); } catch { /* it opens anyway */ }
}
// Add ?signin to the address to see the sign-in screen. Nothing is emailed: any code works, except all zeros.
const SIGNED_OUT = new URLSearchParams(location.search).has("signin");
// Add ?dots to see what someone sees whose libraries are under their Gmail address written with other dots.
const DOTS = new URLSearchParams(location.search).has("dots");
const pictures = new Map<string, string>();
// Photos being "read", forgotten when the page closes. A preview then starts again, as the real app does if a photo never arrived.
// A notification comes only if the page is still open behind something else.
const readings = new Map<string, RowState>(), notify = new Set<string>();

let floor: Plan = {};
export const sample: Backend = {
  configured: true,
  currentUser: async () => SIGNED_OUT ? null : { id: "sample", email: ME, name: NAME },
  signIn: async () => { throw new Error("a preview can’t reach Google"); },
  sendCode: () => pause(600),
  async useCode(_, code) {
    await pause(600);
    if (/^0+$/.test(code)) throw Object.assign(new Error("wrong code"), { code: "otp_expired" });
  },
  signOut: async () => {},
  access: async () => ({ access: "approved", manages: true, under: DOTS ? "jane.doe@gmail.com" : undefined }),

  loadShelves: async () => structuredClone(library),
  async saveShelf({ library: at, id = crypto.randomUUID() }, { room, bookcase, shelf, photo, books }) {
    change(id, { room, bookcase, shelf, photo, books }, at);
    return { id, version: "1" };
  },
  removeShelf: async ({ library: at, id }) => change(id!, null, at),
  restoreShelf: async (id, shelf) => change(id, shelf),
  loadChanges: async (count, olderThan = Infinity) => changes.filter(c => c.id < olderThan).slice(0, count),

  loadPlan: async () => structuredClone(floor),
  savePlan: async plan => { floor = plan; },

  async savePhoto(blob) {
    const path = crypto.randomUUID();
    pictures.set(path, URL.createObjectURL(blob));
    return path;
  },
  tidyPhotos: async () => {},
  async photoUrl(path, small) {
    const full = path.startsWith("cut-") ? await cut(path) : pictures.get(path) ?? "";
    if (small && full) return URL.createObjectURL(await shrink(await (await fetch(full)).blob()));
    if (SLOW) await pause(3000);
    return full;
  },
  async sharedPhotoUrl(path, small) {
    const url = await sample.photoUrl(path, small);
    return url ? URL.createObjectURL(await (await fetch(url)).blob()) : "";
  },
  addSmall: async () => {}, // small copies are made when they are asked for

  loadSharing: async () => sharing(),
  loadShared: async () => structuredClone(shared.filter(l => isApproved(l.email))),
  async share(id, emails, role) {
    const { people: list } = viewers[id];
    for (const email of emails) {
      if (list.some(p => p.email === email)) continue;
      list.push({ email, role, opened: false, approved: false, kept: false });
      if (!isApproved(email) && !people.waiting.some(p => p.email === email)) people.waiting.push({ email, by: "", yours: true });
    }
  },
  setRole: async (id, email, role) => { for (const p of viewers[id].people) if (p.email === email) Object.assign(p, { role, kept: false }); },
  endLibrary: async id => { delete viewers[id]; },
  async stopSharing(id, email) {
    const s = viewers[id];
    s.people = email ? s.people.filter(p => p.email !== email) : [];
    if (!email) Object.assign(s, { photos: false, link: null });
    people.waiting = people.waiting.filter(p => !p.yours || Object.values(viewers).some(v => v.people.some(q => q.email === p.email)));
  },
  publish: async (id, name) => { viewers[id].link ??= `sample-${id.replaceAll(" ", "_")}-1`; viewers[id].name = name.trim() || NAME; },
  async endLink(id, renew) {
    const s = viewers[id];
    s.link = renew ? s.link!.replace(/\d+$/, n => String(+n + 1)) : null;
    s.people = s.people.filter(p => !p.kept);
  },
  // Opening a link starts the page afresh, so the user's own one shows the library as it was at the start.
  async visit(link) {
    if (link === DANA.link) return { ...structuredClone(DANA.library), mine: false };
    const room = /^sample-(.+)-\d+$/.exec(link)?.[1].replaceAll("_", " "), rows = Object.entries(library).filter(([, s]) => norm(s.room) === room);
    return rows.length ? { room: rows[0][1].room, owner: NAME, mine: true, shelves: structuredClone(Object.fromEntries(rows)) } : null;
  },
  async keepLibrary() {
    if (!shared.includes(DANA.library)) shared.push(DANA.library);
    return DANA.library.id;
  },
  showPhotos: async (id, shown) => { viewers[id].photos = shown; },
  openedLibrary: async id => { shared = shared.map(l => l.id === id ? { ...l, fresh: false } : l); },
  leaveLibrary: async id => { shared = shared.filter(l => l.id !== id); },
  loadPeople: async () => structuredClone(people),
  async approve(email, approved) {
    people.waiting = people.waiting.filter(p => p.email !== email);
    people.approved = people.approved.filter(p => p.email !== email);
    if (approved) people.approved.push({ email, manages: false });
    else if (Object.values(viewers).some(v => v.people.some(p => p.email === email))) people.waiting.push({ email, by: "", yours: true });
  },
  loadCosts: async (count, olderThan = Infinity) => ({
    since: scans.at(-1)!.at, unpriced: 0, scans: scans.filter(s => s.id < olderThan).slice(0, count),
    people: spenders.map(([name, email]) => {
      const own = scans.filter(s => s.by === name), recent = own.filter(s => Date.parse(s.at) > now - 30 * 864e5), sum = (list: Scan[]) => list.reduce((n, s) => n + s.dollars!, 0);
      return { name, email, month: sum(recent), month_scans: recent.length, total: sum(own), scans: own.length };
    }),
  }),
  loadSearches: async () => ({ since: new Date(now - 45 * 864e5).toISOString().slice(0, 10), today: 26, month: 412, busiest: 87 }),

  async findBooks(q) {
    await pause(500);
    return GOOGLE[q] ?? [];
  },
  async startRow(scan, _, width, height) {
    await pause(Math.min(WAIT / 2, 1500));
    if (readings.has(scan)) return null;
    readings.set(scan, { state: "reading" });
    const w = width / SPINES.length, last = SPINES.length - 1;
    const books = SPINES.map((b, i) => ({ unsure: false, ...b, ...(i < last ? { x0: i * w, x1: (i + 1) * w, y0: 0, y1: height } : leaning(i * w, w, height)) })).filter((_, i) => !MISSED || i !== 2);
    setTimeout(() => {
      if (!readings.has(scan)) return;
      readings.set(scan, { state: "done", books });
      if (notify.has(scan) && document.visibilityState === "hidden") void navigator.serviceWorker?.getRegistration().then(r => r?.showNotification("Your books are ready to check", { body: `${books.length} books found in your photo.`, icon: "icon-192.png" }));
    }, WAIT);
    return null;
  },
  rowState: async scan => readings.get(scan) ?? { state: "unknown" },
  cancelRow: async scan => { readings.delete(scan); },
  notifyRow: async scan => { notify.add(scan); },
  async readSpines(blobs) {
    await pause(800);
    return blobs.map((_, i) => ({ unsure: false, ...SPINES[i % SPINES.length] }));
  },
};
