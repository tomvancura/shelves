// Has a row read. The reading goes on by itself once the photo has arrived, so the app can be closed meanwhile and ask again later.
import type { Looked } from "./lookup.ts";
import type { Backend, Reading, Spot } from "./types.ts";

// A row being read, as it is kept on this device until its books are there.
export interface Sent {
  scan: string;
  spot: Spot;
  library?: string; // the shared library it goes into, if it isn't the user's own
  seen: { version?: string }; // the row it replaces, as it was when it was scanned
  frame: { x: number; y: number; w: number; h: number }; // its place in the photo, in pixels
  width: number; // the size of the picture that is sent
  height: number;
  blob: Blob; // that picture
  file: Blob; // the whole photo
}

// What the person sees of the app. A phone stops the app while it is out of sight, and its requests may never finish.
export interface Screen {
  shown(): Promise<unknown>; // once it is in sight, at once if it is
  left(): Promise<unknown>; // once it has been out of sight and come back
}
export const screen: Screen = {
  shown: () => until(() => document.visibilityState === "visible"),
  left: () => until(() => document.visibilityState === "hidden").then(() => screen.shown()),
};
const until = (test: () => boolean) => new Promise<void>(done => {
  const look = () => {
    if (!test()) return;
    document.removeEventListener("visibilitychange", look);
    done();
  };
  document.addEventListener("visibilitychange", look);
  look();
});

interface Options {
  again?: boolean; // the app was closed while this row was being read
  stop: AbortSignal; // nothing more is asked after this
  onStarted: () => void; // it goes on by itself from here
  onOffline: (offline: boolean) => void;
  pause?: (ms: number) => Promise<unknown>;
  view?: Screen;
}
const wait = (ms: number) => new Promise(done => setTimeout(done, ms));
const SENDS = 4;

export async function readRow({ scan, blob, width, height }: Pick<Sent, "scan" | "blob" | "width" | "height">, api: Pick<Backend, "startRow" | "rowState">, { again = false, stop, onStarted, onOffline, pause = wait, view = screen }: Options): Promise<{ books: Reading[]; looks?: (Looked | null)[] }> {
  let sent = again, sends = 0;
  for (;;) {
    await view.shown(); // an answer that is fetched counts as seen, and then no notification is sent
    stop.throwIfAborted();
    if (sent) {
      const now = await Promise.race([api.rowState(scan), pause(10_000).then(() => null)]).catch(() => null);
      stop.throwIfAborted();
      if (!now) {
        onOffline(true);
        await pause(2000);
        continue;
      }
      onOffline(false);
      if (now.state === "done") return { books: now.books, looks: now.looks ?? undefined };
      if (now.state === "failed") throw new Error(now.error);
      if (now.state === "reading") {
        onStarted();
        await pause(1500);
        continue;
      }
    }
    // The photo never arrived. Sending it twice is harmless, as it is read only once.
    if (++sends > SENDS) throw new Error("the photo couldn’t be sent");
    sent = true;
    const back = view.left().then(() => pause(3000));
    const books = await Promise.race([api.startRow(scan, blob, width, height), back]).catch(e => {
      if (e.told) throw e; // the server's own answer
      return pause(1000);
    });
    stop.throwIfAborted();
    if (Array.isArray(books)) return { books };
  }
}
