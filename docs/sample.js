// Stands in for backend.js in previews: sample books, kept in memory until the page reloads.
// It never contacts Supabase or Claude, so a preview can't read or change a real library.
export const configured = true;

const book = (title, author, category) => ({ title, author, category, dir: "down" });
const library = {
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
};

// What "reading" any photo returns: easy books, then a misspelling, a missing author and a bare name.
const SPINES = [
  book("Dune", "Frank Herbert", "Science fiction"),
  book("Salt", "Mark Kurlansky", "History"),
  book("The Left Hand of Darkness", "Ursula K. Le Guin", "Science fiction"),
  book("Norwegain Wood", "Haruki Murakami", "Fiction"),
  book("The Timeless Way of Building", "", "Architecture"),
  { ...book("Le Corbusier", "", "Architecture"), unsure: true },
];

const pause = ms => new Promise(done => setTimeout(done, ms));
const pictures = new Map();

export const currentUser = async () => ({ id: "sample", email: "a sample reader" });
export const signIn = async () => {};
export const signOut = async () => {};
export const isApproved = async () => true;

export const loadShelves = async () => structuredClone(library);
export const saveShelf = async () => {};
export const removeShelf = async () => {};

export async function savePhoto(blob) {
  const path = crypto.randomUUID();
  pictures.set(path, URL.createObjectURL(blob));
  return path;
}
export const removePhoto = async path => { URL.revokeObjectURL(pictures.get(path)); pictures.delete(path); };
export const photoUrl = async path => pictures.get(path);

export async function readRow(blob, width, height) {
  await pause(800);
  const w = width / SPINES.length;
  return SPINES.map((b, i) => ({ unsure: false, ...b, x0: i * w, x1: (i + 1) * w, y0: 0, y1: height }));
}
export async function readSpines(blobs) {
  await pause(800);
  return blobs.map((_, i) => ({ unsure: false, ...SPINES[i % SPINES.length] }));
}
