// Keeps the review of a scan on this device until its row is saved, so that closing the app doesn't lose it.
// There is one for each person who signs in here. The photo is stored once, and the rest again after every step.
import { PREVIEW } from "./api.ts";
import { pack, type Draft, type Kept } from "./review.ts";

const FORMAT = 1; // raise it when an older review could no longer be opened. Those are then left out
const NAME = PREVIEW ? `shelves-review ${location.pathname}` : "shelves-review"; // previews share the live app's storage
interface Pictures { file: ArrayBuffer; type: string; blob: ArrayBuffer }
type Progress = Omit<Kept, "file" | "blob"> & { format: number };

const answer = <T>(r: IDBRequest<T>) => new Promise<T>((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
// Opened for each use, because iPhones drop a connection that is left open in the background.
async function using<T>(work: (db: IDBDatabase) => Promise<T>) {
  const asked = indexedDB.open(NAME, 1);
  asked.onupgradeneeded = () => { for (const s of ["progress", "pictures"]) asked.result.createObjectStore(s); };
  const db = await answer(asked);
  try { return await work(db); } finally { db.close(); }
}
const change = (db: IDBDatabase, work: (progress: IDBObjectStore, pictures: IDBObjectStore) => void) => new Promise<void>((ok, no) => {
  const t = db.transaction(["progress", "pictures"], "readwrite");
  t.oncomplete = () => ok();
  t.onabort = () => no(t.error);
  work(t.objectStore("progress"), t.objectStore("pictures"));
});
const read = <T>(db: IDBDatabase, store: string, user: string) => answer<T | undefined>(db.transaction(store).objectStore(store).get(user));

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
    const there = (await read<Progress>(db, "progress", user))?.scan === draft.scan;
    const pictures: Pictures | null = there ? null : { file: await file.arrayBuffer(), type: file.type, blob: await blob.arrayBuffer() };
    await change(db, (p, q) => { p.put(progress, user); if (pictures) q.put(pictures, user); });
  });
}
export const keptReview = (user: string) => inTurn(async (db): Promise<Kept | null> => {
  const progress = await read<Progress>(db, "progress", user), pictures = await read<Pictures>(db, "pictures", user);
  if (progress?.format !== FORMAT || !pictures) return null;
  const { format: _, ...rest } = progress;
  return { ...rest, file: new Blob([pictures.file], { type: pictures.type }), blob: new Blob([pictures.blob], { type: "image/jpeg" }) };
});
export const forgetReview = (user: string) => void inTurn(db => change(db, (p, q) => { p.delete(user); q.delete(user); }));
