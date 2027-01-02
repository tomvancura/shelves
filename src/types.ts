import type { Looked, Volume } from "./lookup.ts";
import type { Plan } from "./plan.ts";

// Which way the lettering on a spine runs in the photo.
export type Direction = "down" | "up" | "across" | "over";

// Where a book is in its row's photo, as shares of the photo's width and height.
// A book that leans also has its own four corners, as x and y in turn, clockwise from its top left. The rest is then the box round them.
export interface Place { x0: number; y0: number; x1: number; y1: number; corners?: number[] }

// A saved book. Rows are stored as JSON, and older ones lack the later fields.
export interface Book extends Partial<Place> {
  title: string;
  author?: string;
  category?: string;
  dir?: Direction;
  ar?: number; // the photo's width divided by its height
  year?: number; // the rest comes from where the book was found
  cover?: number;
  ol?: string; // in Open Library
  gb?: string; // or in Google Books, and whether it has a cover there
  gcover?: boolean;
  out?: { at: string; by?: string }; // checked out: when, and by whom. Someone with only a public link isn't told who
  unclear?: boolean; // couldn't be made out, so it is to be looked at again. Its title may be empty
}

export interface Spot { room: string; bookcase: number; shelf: number }
export interface Shelf extends Spot { photo: string; books: Book[]; version?: string } // version: when the server last saved it
export type Shelves = Record<string, Shelf>;

// One change to a row. A new row has nothing before it, and a removed one has nothing after it.
export interface Change { id: number; at: string; before: Shelf | null; after: Shelf | null; by?: string | null } // by: who made it, if not the owner

// A book as the scan function reports it. Corners are in pixels of the photo that was sent.
export interface Reading extends Partial<Omit<Place, "corners">> {
  title?: string;
  author?: string;
  category?: string;
  unsure?: boolean;
  dir?: string;
  corners?: Partial<Record<"tlx" | "tly" | "trx" | "try" | "brx" | "bry" | "blx" | "bly", number>> | null; // only for a book that leans
}

export interface User { id: string; email?: string; name?: string }

// Whether someone may use the app: approved, invited to a library but not approved yet, or neither. "manages" may add and remove approved people.
// "under" is set when this account is empty and the user's libraries are in another, for the same Gmail address with other dots. It is that address.
export interface Access { access: "approved" | "waiting" | "no"; manages: boolean; under?: string }
// One of the user's own libraries, and who else may look at it. It is public while it has a link, which shows visitors "name" as its owner.
// "kept": they found it by the link, and lose it when the link ends.
export type Role = "viewer" | "editor";
export interface Person { email: string; role: Role; opened: boolean; approved: boolean; kept: boolean }
export interface Sharing { id: string; room: string; photos: boolean; link: string | null; name: string; people: Person[] }
// Someone else's library that the user may look at, or change as an editor. "fresh" until they first open it.
// "folder" is where its photos are stored.
export interface SharedLibrary { id: string; room: string; role: Role; folder: string; owner: string; email: string; photos: boolean; fresh: boolean; shelves: Shelves }
// The library behind a public link, and whether whoever is signed in already has it in their Shelves.
export interface Visit { room: string; owner: string; mine: boolean; shelves: Shelves }
export interface People {
  waiting: { email: string; by: string; yours: boolean }[];
  approved: { email: string; manages: boolean }[];
}
// What reading photos has cost, in dollars. "month" is the last 30 days. Whoever's account has gone has no name.
export interface Scan { id: number; at: string; by: string | null; kind: "row" | "split"; books: number | null; dollars: number | null } // no books: the answer couldn't be used. No dollars: the price isn't known
export interface Spender { name: string | null; email: string | null; month: number; month_scans: number; total: number; scans: number }
export interface Costs { since: string | null; unpriced: number; people: Spender[]; scans: Scan[] }
// How many searches Shelves has sent to Google Books, by its own count. "month" is the last 30 days and "busiest" the most in one of them.
export interface Searches { since: string | null; today: number; month: number; busiest: number }

// How reading a photo is going, or "unknown" if it never arrived. "looks" is there if the books were looked up while the app was closed.
export type RowState = { state: "unknown" | "reading" } | { state: "done"; books: Reading[]; looks?: (Looked | null)[] | null } | { state: "failed"; error: string };

// Which row to change: in the user's own libraries unless one is named, and only if it is still at the version they saw.
export interface RowRef { library?: string; id?: string; version?: string }

// What the app needs from a server. backend.ts is the real one and sample.ts stands in for it in previews.
export interface Backend {
  configured: boolean;
  currentUser(): Promise<User | null>;
  signIn(): Promise<unknown>; // with Google, which leaves the page
  sendCode(email: string): Promise<unknown>;
  useCode(email: string, code: string): Promise<unknown>; // signs in, or fails if the code is wrong or old
  signOut(): Promise<unknown>;
  access(): Promise<Access>;
  loadShelves(): Promise<Shelves>;
  saveShelf(at: RowRef, shelf: Shelf): Promise<{ id: string; version: string }>; // fails if someone changed the row since: see isStale
  removeShelf(at: RowRef): Promise<unknown>;
  restoreShelf(id: string, shelf: Shelf | null): Promise<unknown>; // undoes, whatever has happened to the row since
  loadChanges(count: number, olderThan?: number): Promise<Change[]>; // newest first
  savePhoto(photo: Blob, folder?: string): Promise<string>; // with a small copy beside it, in the user's own folder unless one is named
  loadPlan(): Promise<Plan>; // the floor plan as this person arranged it, or an empty one
  savePlan(plan: Plan): Promise<unknown>;
  tidyPhotos(): Promise<unknown>; // deletes the photos that nothing has needed for 30 days
  // "small" asks for the photo's small copy, and gives nothing if it has none. Older photos get one when their owner next looks at them.
  photoUrl(path: string, small?: boolean): Promise<string | null>;
  sharedPhotoUrl(path: string, small?: boolean): Promise<string | null>; // a copy in memory, to be let go with URL.revokeObjectURL
  addSmall(path: string, photo: Blob): Promise<unknown>;

  loadSharing(): Promise<Sharing[]>;
  loadShared(): Promise<SharedLibrary[]>;
  share(library: string, emails: string[], role: Role): Promise<unknown>;
  setRole(library: string, email: string, role: Role): Promise<unknown>;
  endLibrary(library: string): Promise<unknown>; // one that an editor left empty
  stopSharing(library: string, email?: string): Promise<unknown>; // with everyone and by link, unless one person is named
  publish(library: string, name: string): Promise<unknown>; // makes a public link, or changes the name it shows
  endLink(library: string, renew: boolean): Promise<unknown>; // with a new one in its place, if asked
  visit(link: string): Promise<Visit | null>; // nothing if the link has ended. Works without signing in
  keepLibrary(link: string): Promise<string>; // gives the library's id
  showPhotos(library: string, shown: boolean): Promise<unknown>;
  openedLibrary(library: string): Promise<unknown>;
  leaveLibrary(library: string): Promise<unknown>;
  loadPeople(): Promise<People>;
  approve(email: string, approved: boolean): Promise<unknown>;
  loadCosts(count: number, olderThan?: number): Promise<Costs>; // the scans come newest first
  loadSearches(): Promise<Searches>;

  findBooks(q: string): Promise<Volume[]>; // in Google Books
  // Sends a photo to be read, under an id of the app's choosing. The same id is read only once. Gives the books only if the server couldn't go on by itself.
  startRow(scan: string, photo: Blob, width: number, height: number): Promise<Reading[] | null>;
  rowState(scan: string): Promise<RowState>;
  cancelRow(scan: string): Promise<unknown>;
  notifyRow(scan: string): Promise<unknown>; // sends this device a notification when it is done, unless the app is open
  readSpines(photos: Blob[]): Promise<Reading[]>;
}
