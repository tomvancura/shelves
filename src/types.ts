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
export interface Shelf extends Spot { photo: string; books: Book[] }
export type Shelves = Record<string, Shelf>;

// One change to a row. A new row has nothing before it, and a removed one has nothing after it.
export interface Change { id: number; at: string; before: Shelf | null; after: Shelf | null }

// A book as the scan function reports it. Corners are in pixels of the photo that was sent.
export interface Reading extends Partial<Place> {
  title?: string;
  author?: string;
  category?: string;
  unsure?: boolean;
  dir?: string;
}

export interface User { id: string; email?: string }

// Whether someone may use the app: approved, invited to a library but not approved yet, or neither. "manages" may approve others.
export interface Access { access: "approved" | "waiting" | "no"; manages: boolean }
// One of the user's own libraries, and who else may look at it.
export interface Person { email: string; opened: boolean; approved: boolean }
export interface Sharing { id: string; room: string; photos: boolean; people: Person[] }
// Someone else's library that the user may look at. "fresh" until they first open it.
export interface SharedLibrary { id: string; owner: string; email: string; photos: boolean; fresh: boolean; shelves: Shelves }
export interface People {
  waiting: { email: string; by: string; yours: boolean }[];
  approved: { email: string; manages: boolean }[];
  declined: string[];
}

// What the app needs from a server. backend.ts is the real one and sample.ts stands in for it in previews.
export interface Backend {
  configured: boolean;
  currentUser(): Promise<User | null>;
  signIn(): Promise<unknown>;
  signOut(): Promise<unknown>;
  access(): Promise<Access>;
  loadShelves(): Promise<Shelves>;
  saveShelf(id: string, shelf: Shelf): Promise<unknown>;
  removeShelf(id: string): Promise<unknown>;
  loadChanges(count: number, olderThan?: number): Promise<Change[]>; // newest first
  savePhoto(photo: Blob): Promise<string>;
  tidyPhotos(): Promise<unknown>; // deletes the photos that nothing has needed for 30 days
  photoUrl(path: string): Promise<string>;
  sharedPhotoUrl(path: string): Promise<string>; // a copy in memory, to be let go with URL.revokeObjectURL

  loadSharing(): Promise<Sharing[]>;
  loadShared(): Promise<SharedLibrary[]>;
  share(library: string, emails: string[]): Promise<unknown>;
  stopSharing(library: string, email?: string): Promise<unknown>; // with everyone, unless one is named
  showPhotos(library: string, shown: boolean): Promise<unknown>;
  openedLibrary(library: string): Promise<unknown>;
  leaveLibrary(library: string): Promise<unknown>;
  loadPeople(): Promise<People>;
  approve(email: string, approved: boolean): Promise<unknown>;

  readRow(photo: Blob, width: number, height: number): Promise<Reading[]>;
  readSpines(photos: Blob[]): Promise<Reading[]>;
}
