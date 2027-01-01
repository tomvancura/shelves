// Keeps a row on this device while it is read, and then its review until the row is saved, so that closing the app doesn't lose them.
// There is one of each for each person who signs in here. The photo is stored once, and the rest again after every step.
import { PREVIEW } from "./api.ts";
import type { Sent } from "./reading.ts";
import { pack, type Draft, type Kept } from "./review.ts";

const FORMAT = 1; // raise it when an older review could no longer be opened. Those are then left out
const NAME = PREVIEW ? `shelves-review ${location.pathname}` : "shelves-review"; // previews share the live app's storage
interface Pictures { file: ArrayBuffer; type: string; blob: ArrayBuffer }
type Waiting = Omit<Sent, "file" | "blob"> & Pictures; // a row being read
const STORES = ["progress", "pictures", "waiting"];
type Progress = Omit<Kept, "file" | "blob"> & { format: number };

const answer = <T>(r: IDBRequest<T>) => new Promise<T>((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
// Opened for each use, because iPhones drop a connection that is left open in the background.
async function using<T>(work: (db: IDBDatabase) => Promise<T>) {
  const asked = indexedDB.open(NAME, 2);
  asked.onupgradeneeded = () => { for (const s of STORES) if (!asked.result.objectStoreNames.contains(s)) asked.result.createObjectStore(s); };
  const db = await answer(asked);
  try { return await work(db); } finally { db.close(); }
}
const change = (db: IDBDatabase, work: (progress: IDBObjectStore, pictures: IDBObjectStore, waiting: IDBObjectStore) => void) => new Promise<void>((ok, no) => {
  const t = db.transaction(STORES, "readwrite");
  t.oncomplete = () => ok();
  t.onabort = () => no(t.error);
  work(t.objectStore("progress"), t.objectStore("pictures"), t.objectStore("waiting"));
});
const readKept = <T>(db: IDBDatabase, store: string, user: string) => answer<T | undefined>(db.transaction(store).objectStore(store).get(user));

// One at a time, in the order asked. If the device won't store anything, a review lasts only until the app is closed.
let last: Promise<unknown> = Promise.resolve();
function inTurn<T>(work: (db: IDBDatabase) => Promise<T>) {
  const done = last.then(() => using(work)).catch(() => null);
  last = done;
  return done;
}

export function keepReview(user: string, draft: Draft) {
  const { file, blob, ...rest } = pack(draft), progress: Progress = { ...rest, format: FORMAT };
  void inTurn(async db => {
    // Another tab may have put its own review there, so a photo is only trusted if it belongs to the same scan.
    const there = (await readKept<Progress>(db, "progress", user))?.scan === draft.scan;
    const pictures: Pictures | null = there ? null : { file: await file.arrayBuffer(), type: file.type, blob: await blob.arrayBuffer() };
    const read = (await readKept<Waiting>(db, "waiting", user))?.scan === draft.scan; // the row that this review is of
    await change(db, (p, q, w) => { p.put(progress, user); if (pictures) q.put(pictures, user); if (read) w.delete(user); });
  });
}
export const keptReview = (user: string) => inTurn(async (db): Promise<Kept | null> => {
  const progress = await readKept<Progress>(db, "progress", user), pictures = await readKept<Pictures>(db, "pictures", user);
  if (progress?.format !== FORMAT || !pictures) return null;
  const { format: _, ...rest } = progress;
  return { ...rest, file: new Blob([pictures.file], { type: pictures.type }), blob: new Blob([pictures.blob], { type: "image/jpeg" }) };
});
export const forgetReview = (user: string) => void inTurn(db => change(db, (p, q) => { p.delete(user); q.delete(user); }));

export const keepRow = (user: string, { file, blob, ...rest }: Sent) => inTurn(async db => {
  const row: Waiting = { ...rest, file: await file.arrayBuffer(), type: file.type, blob: await blob.arrayBuffer() };
  await change(db, (_, __, w) => { w.put(row, user); });
});
export const keptRow = (user: string) => inTurn(async (db): Promise<Sent | null> => {
  const row = await readKept<Waiting>(db, "waiting", user);
  if (!row) return null;
  const { type, ...rest } = row;
  return { ...rest, file: new Blob([row.file], { type }), blob: new Blob([row.blob], { type: "image/jpeg" }) };
});
export const forgetRow = (user: string) => void inTurn(db => change(db, (_, __, w) => { w.delete(user); }));
