// Which way the lettering on a spine runs in the photo.
export type Direction = "down" | "up" | "across" | "over";

// Where a book is in its row's photo, as shares of the photo's width and height.
export interface Place { x0: number; y0: number; x1: number; y1: number }

// A saved book. Rows are stored as JSON, and older ones lack the later fields.
export interface Book extends Partial<Place> {
  title: string;
  author?: string;
  category?: string;
  dir?: Direction;
  ar?: number; // the photo's width divided by its height
  year?: number; // these three come from Open Library
  cover?: number;
  ol?: string;
}

export interface Spot { room: string; bookcase: number; shelf: number }
export interface Shelf extends Spot { photo: string; books: Book[]; version?: string } // version: when the server last saved it
export type Shelves = Record<string, Shelf>;

// One change to a row. A new row has nothing before it, and a removed one has nothing after it.
export interface Change { id: number; at: string; before: Shelf | null; after: Shelf | null; by?: string | null } // by: who made it, if not the owner

// A book as the scan function reports it. Corners are in pixels of the photo that was sent.
export interface Reading extends Partial<Place> {
  title?: string;
  author?: string;
  category?: string;
  unsure?: boolean;
  dir?: string;
}

export interface User { id: string; email?: string }

// Whether someone may use the app: approved, invited to a library but not approved yet, or neither. "manages" may add and remove approved people.
export interface Access { access: "approved" | "waiting" | "no"; manages: boolean }
// One of the user's own libraries, and who else may look at it.
export type Role = "viewer" | "editor";
export interface Person { email: string; role: Role; opened: boolean; approved: boolean }
export interface Sharing { id: string; room: string; photos: boolean; people: Person[] }
// Someone else's library that the user may look at, or change as an editor. "fresh" until they first open it.
// "folder" is where its photos are stored.
export interface SharedLibrary { id: string; room: string; role: Role; folder: string; owner: string; email: string; photos: boolean; fresh: boolean; shelves: Shelves }
export interface People {
  waiting: { email: string; by: string; yours: boolean }[];
  approved: { email: string; manages: boolean }[];
}

// Which row to change: in the user's own libraries unless one is named, and only if it is still at the version they saw.
export interface RowRef { library?: string; id?: string; version?: string }

// What the app needs from a server. backend.ts is the real one and sample.ts stands in for it in previews.
export interface Backend {
  configured: boolean;
  currentUser(): Promise<User | null>;
  signIn(): Promise<unknown>;
  signOut(): Promise<unknown>;
  access(): Promise<Access>;
  loadShelves(): Promise<Shelves>;
  saveShelf(at: RowRef, shelf: Shelf): Promise<{ id: string; version: string }>; // fails if someone changed the row since: see isStale
  removeShelf(at: RowRef): Promise<unknown>;
  restoreShelf(id: string, shelf: Shelf | null): Promise<unknown>; // undoes, whatever has happened to the row since
  loadChanges(count: number, olderThan?: number): Promise<Change[]>; // newest first
  savePhoto(photo: Blob, folder?: string): Promise<string>; // the user's own folder unless one is named
  tidyPhotos(): Promise<unknown>; // deletes the photos that nothing has needed for 30 days
  photoUrl(path: string): Promise<string>;
  sharedPhotoUrl(path: string): Promise<string>; // a copy in memory, to be let go with URL.revokeObjectURL

  loadSharing(): Promise<Sharing[]>;
  loadShared(): Promise<SharedLibrary[]>;
  share(library: string, emails: string[], role: Role): Promise<unknown>;
  setRole(library: string, email: string, role: Role): Promise<unknown>;
  endLibrary(library: string): Promise<unknown>; // one that an editor left empty
  stopSharing(library: string, email?: string): Promise<unknown>; // with everyone, unless one is named
  showPhotos(library: string, shown: boolean): Promise<unknown>;
  openedLibrary(library: string): Promise<unknown>;
  leaveLibrary(library: string): Promise<unknown>;
  loadPeople(): Promise<People>;
  approve(email: string, approved: boolean): Promise<unknown>;

  readRow(photo: Blob, width: number, height: number): Promise<Reading[]>;
  readSpines(photos: Blob[]): Promise<Reading[]>;
}
