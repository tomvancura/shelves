// Stands in for backend.ts in previews: sample books, kept in memory until the page reloads.
// It never contacts Supabase or Claude, so a preview can't read or change a real library.
import type { Backend, Book, Change, Reading, Shelf, Shelves } from "./types.ts";

const book = (title: string, author: string, category: string): Book => ({ title, author, category, dir: "down" });
const library: Shelves = {
  "study-1-1": { room: "Study", bookcase: 1, shelf: 1, photo: "", books: [
    book("The Hobbit", "J. R. R. Tolkien", "Fantasy"),
    book("Invisible Cities", "Italo Calvino", "Fiction"),
    book("The Name of the Rose", "Umberto Eco", "Crime & mystery"),
    book("Middlemarch", "George Eliot", "Fiction"),
    book("The Periodic Table", "Primo Levi", "Biography & memoir"),
  ] },
  "study-1-2": { room: "Study", bookcase: 1, shelf: 2, photo: "", books: [
    book("The Death and Life of Great American Cities", "Jane Jacobs", "Architecture"),
    book("A Pattern Language", "Christopher Alexander", "Architecture"),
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
    book("The Selfish Gene", "Richard Dawkins", "Science"),
    book("A Brief History of Time", "Stephen Hawking", "Science"),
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
    book("Ariel", "Sylvia Plath", "Poetry & drama"),
    book("Hamlet", "William Shakespeare", "Poetry & drama"),
  ] },
  "living_20room-1-1": { room: "Living room", bookcase: 1, shelf: 1, photo: "", books: [
    book("Jane Eyre", "Charlotte Brontë", "Fiction"),
    book("The Master and Margarita", "Mikhail Bulgakov", "Fiction"),
    book("Orlando", "Virginia Woolf", "Fiction"),
    book("On Food and Cooking", "Harold McGee", "Cooking"),
  ] },
};

// Two changes to look at and undo.
const now = Date.now(), poems = library["study-2-3"];
const changes: Change[] = [
  { id: 2, at: new Date(now - 26 * 36e5).toISOString(), before: { ...poems, books: [...poems.books, book("Paradise Lost", "John Milton", "Poetry & drama")] }, after: poems },
  { id: 1, at: new Date(now - 75 * 36e5).toISOString(), after: null, before: { room: "Hallway", bookcase: 1, shelf: 1, photo: "", books: [
    book("The Old Ways", "Robert Macfarlane", "Travel"),
    book("In Patagonia", "Bruce Chatwin", "Travel"),
    book("The Living Mountain", "Nan Shepherd", "Gardening & nature"),
  ] } },
];
function change(id: string, after: Shelf | null) {
  const before = library[id] ?? null;
  if (after) library[id] = after; else delete library[id];
  if (JSON.stringify(before) !== JSON.stringify(after)) changes.unshift({ id: changes.length + 1, at: new Date().toISOString(), before, after });
}

// What "reading" any photo returns: easy books, then a misspelling, a missing author and a bare name.
const SPINES: Reading[] = [
  book("Dune", "Frank Herbert", "Science fiction"),
  book("Salt", "Mark Kurlansky", "History"),
  book("The Left Hand of Darkness", "Ursula K. Le Guin", "Science fiction"),
  book("Norwegain Wood", "Haruki Murakami", "Fiction"),
  book("The Timeless Way of Building", "", "Architecture"),
  { ...book("Le Corbusier", "", "Architecture"), unsure: true },
];

// Reading is quick here. Add ?wait=25 to the address to wait as long as a real photo takes, in seconds.
const WAIT = (Number(new URLSearchParams(location.search).get("wait")) || .8) * 1000;
const pause = (ms: number) => new Promise(done => setTimeout(done, ms));
const pictures = new Map<string, string>();

export const sample: Backend = {
  configured: true,
  currentUser: async () => ({ id: "sample", email: "a sample reader" }),
  signIn: async () => {},
  signOut: async () => {},
  isApproved: async () => true,

  loadShelves: async () => structuredClone(library),
  saveShelf: async (id, { room, bookcase, shelf, photo, books }) => change(id, { room, bookcase, shelf, photo, books }),
  removeShelf: async id => change(id, null),
  loadChanges: async (count, olderThan = Infinity) => changes.filter(c => c.id < olderThan).slice(0, count),

  async savePhoto(blob) {
    const path = crypto.randomUUID();
    pictures.set(path, URL.createObjectURL(blob));
    return path;
  },
  tidyPhotos: async () => {},
  photoUrl: async path => pictures.get(path) ?? "",

  async readRow(_, width, height) {
    await pause(WAIT);
    const w = width / SPINES.length;
    return SPINES.map((b, i) => ({ unsure: false, ...b, x0: i * w, x1: (i + 1) * w, y0: 0, y1: height }));
  },
  async readSpines(blobs) {
    await pause(800);
    return blobs.map((_, i) => ({ unsure: false, ...SPINES[i % SPINES.length] }));
  },
};
