import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { api, PREVIEW } from "../api.ts";
import { asked, norm, reason, roomKeys, rowId, rowsIn, type Row } from "../books.ts";
import { lookUp } from "../lookup.ts";
import { lookFinished, lookStarted, newId, toLookUp, toSave, type Draft } from "../review.ts";
import type { Shelf, Shelves, User } from "../types.ts";
import { Crop, type Photo } from "./Crop.tsx";
import { Home, type HomeState } from "./Home.tsx";
import { Library, type LibraryState } from "./Library.tsx";
import { Done, Review } from "./Review.tsx";
import { Button, goLook, Panel } from "./ui.tsx";

interface GateProps { title: string; text: string; button?: string; act?: () => void }
type Session = { at: "opening" } | { at: "gate"; gate: GateProps } | { at: "open"; user: User };

const reload = () => location.reload();
const leave = async () => { await api.signOut(); reload(); };

/* Sign-in, then the library */
async function enter(say: (text: string) => void): Promise<{ gate: GateProps } | { user: User; shelves: Shelves }> {
  if (!api.configured) return { gate: { title: "Almost ready", text: "Add your Supabase address and publishable key to src/config.ts." } };
  const failed = new URLSearchParams(location.search).has("error_description");
  try {
    const user = await api.currentUser();
    if (!user) {
      return { gate: {
        title: "Find any book you own",
        text: failed ? "Sign-in didn’t finish. Try again." : "Sign in to open your library.",
        button: "Sign in with Google",
        act: () => { api.signIn().catch(e => say(`Couldn’t start sign-in (${reason(e)}).`)); },
      } };
    }
    if (!await api.isApproved()) {
      return { gate: { title: "Not on the list yet", text: `${user.email} hasn’t been approved. Ask the owner to add it, or use another account.`, button: "Use another account", act: leave } };
    }
    return { user, shelves: await api.loadShelves() };
  } catch {
    return { gate: { title: "Couldn’t open your library", text: "Check your connection and try again.", button: "Try again", act: reload } };
  }
}

export function App() {
  const [message, say] = useState("Opening your library…"), [session, setSession] = useState<Session>({ at: "opening" });
  const [shelves, setShelves] = useState<Shelves>({});
  // Where the person is. A scan covers the library or home screen, which is still there when the scan ends.
  const [home, setHome] = useState<HomeState>({ mode: "libraries", text: "", by: "title" });
  const [library, setLibrary] = useState<LibraryState | null>(null), [photos, setPhotos] = useState(false);
  const [photo, setPhoto] = useState<Photo | null>(null), [draft, setDraft] = useState<Draft | null>(null), [saving, setSaving] = useState(false);
  const [start, setStart] = useState({ room: "", bookcase: "" });

  const begun = useRef(false);
  useEffect(() => {
    if (begun.current) return;
    begun.current = true;
    if (PREVIEW) document.title = "Shelves preview";
    enter(say).then(r => {
      if ("gate" in r) setSession({ at: "gate", gate: r.gate });
      else { setShelves(r.shelves); setSession({ at: "open", user: r.user }); }
      say("");
    });
  }, []);

  const step = useCallback((next: (d: Draft) => Draft) => setDraft(d => d && next(d)), []);
  useLookup(draft, step);

  const screen = session.at !== "open" ? session.at : photo ? "crop" : draft ? draft.done ? "done" : "review" : library ? "library" : "home";
  useLayoutEffect(() => { scrollTo(0, 0); }, [screen]);

  const pickPhoto = async (file: File) => {
    let image: ImageBitmap;
    try { image = await createImageBitmap(file); } catch { say("Couldn’t open that photo. Try another."); return; }
    if (library) setStart({ room: rowsIn(shelves, library.room)[0].room, bookcase: String(library.bookcase) });
    else if (!start.room) setStart({ room: Object.values(shelves)[0]?.room || "Living room", bookcase: "1" });
    if (photo) URL.revokeObjectURL(photo.url);
    setPhoto({ id: newId(), url: URL.createObjectURL(file), image });
    say("");
  };
  const endScan = () => {
    if (photo) URL.revokeObjectURL(photo.url);
    setPhoto(null);
  };
  const discard = () => { endScan(); setDraft(null); say(""); };

  const saveShelf = async (id: string, shelf: Shelf) => {
    await api.saveShelf(id, shelf);
    setShelves(all => ({ ...all, [id]: shelf }));
  };
  const saveDraft = async (d: Draft) => {
    const id = rowId(d.spot), old = shelves[id]?.photo;
    let stored = "", note = "";
    setSaving(true);
    say("Saving…");
    try { stored = await api.savePhoto(d.blob); } catch { note = " The photo couldn’t be stored."; }
    try {
      await saveShelf(id, { ...d.spot, photo: stored || old || "", books: toSave(d) });
      if (old && stored) api.removePhoto(old).catch(() => {});
      setDraft(null);
      setLibrary({ room: norm(d.spot.room), bookcase: d.spot.bookcase, pick: null });
      say(`Row ${d.spot.shelf} saved.${note}`);
    } catch (e) {
      say(`Couldn’t save (${reason(e)}). Try again.`);
    }
    setSaving(false);
  };
  const removeRow = async (row: Row) => {
    try {
      await api.removeShelf(row.id);
      if (row.photo) api.removePhoto(row.photo).catch(() => {});
      const { [row.id]: _, ...rest } = shelves;
      setShelves(rest);
      setLibrary(at => at && roomKeys(rest).includes(at.room) ? { ...at, pick: null } : null);
      say(`Row ${row.shelf} removed.`);
    } catch (e) {
      say(`Couldn’t remove the row (${reason(e)}). Try again.`);
    }
  };

  let body: ReactNode = null;
  if (session.at === "gate") body = <Gate {...session.gate} />;
  else if (session.at === "open") {
    if (photo) body = <Crop key={photo.id} photo={photo} shelves={shelves} start={start} onStart={setStart} onRead={d => { endScan(); setDraft(d); }} onCancel={discard} say={say} />;
    else if (draft?.done) body = <Done draft={draft} saving={saving} onChange={step} onSave={() => saveDraft(draft)} />;
    else if (draft) body = <Review draft={draft} onChange={step} say={say} />;
    else if (library) {
      body = (
        <Library shelves={shelves} state={library} photos={photos} onState={setLibrary} onPhotos={setPhotos} say={say}
          onHome={() => { say(""); setLibrary(null); }} onSave={saveShelf} onRemove={removeRow} />
      );
    } else {
      body = (
        <Home shelves={shelves} state={home} onState={setHome}
          onOpen={room => setLibrary({ room, bookcase: rowsIn(shelves, room)[0].bookcase, pick: null })}
          onPick={({ row, index }) => setLibrary({ room: norm(row.room), bookcase: row.bookcase, pick: { row: row.id, index } })} />
      );
    }
  }
  const checking = !photo && draft;
  return (
    <>
      <header className="beam band pb-3">
        <div className="mx-auto flex max-w-[1000px] flex-wrap items-center justify-between gap-x-6 gap-y-3.5">
          <h1 className={`${checking ? "text-lg" : "text-[28px]"} text-[#ecd08c] [text-shadow:0_1px_1px_#0008]`}>{checking ? `${checking.spot.room}, row ${checking.spot.shelf}` : "Shelves"}</h1>
          {checking ? <Discard key={checking.id} onDiscard={discard} /> : session.at === "open" && (
            <label className={`${goLook} cursor-pointer outline-offset-2 focus-within:outline-3 focus-within:outline-gold`}>
              Photograph a row
              <input type="file" accept="image/*" className="absolute size-px opacity-0"
                onChange={e => { const file = e.target.files?.[0]; e.target.value = ""; if (file) pickPhoto(file); }} />
            </label>
          )}
        </div>
      </header>
      {PREVIEW && <p className="band bg-gold py-2 text-center font-semibold text-sepia">Preview with sample books. Photos aren’t really read, and nothing here touches your library.</p>}
      <main className={`band ${checking ? "pt-3.5 pb-28" : "pt-5 pb-14"}`}>
        <div className="mx-auto max-w-[1000px]">
          <p role="status" className="mb-4 border-l-4 border-gold bg-paper px-3.5 py-2.5 empty:hidden">{message}</p>
          {body}
          {session.at === "open" && !checking && (
            <footer className="mt-9 text-sm/[1.5] text-mute">
              Signed in as {session.user.email}
              <Button look="link" className="ml-2 text-sm/[1.2]! text-ink" onClick={leave}>Sign out</Button>
            </footer>
          )}
        </div>
      </main>
    </>
  );
}

// Asks for a second tap within four seconds, since a scan can't be brought back.
function Discard({ onDiscard }: { onDiscard: () => void }) {
  const [sure, setSure] = useState(false);
  useEffect(() => {
    if (!sure) return;
    const timer = setTimeout(() => setSure(false), 4000);
    return () => clearTimeout(timer);
  }, [sure]);
  return <button type="button" className="min-h-11 font-semibold text-ivory" onClick={() => sure ? onDiscard() : setSure(true)}>{sure ? "Tap again to discard" : "Discard scan"}</button>;
}

const Gate = ({ title, text, button, act }: GateProps) => (
  <section className="text-center">
    <Panel><h2>{title}</h2><p>{text}</p>{button && <Button look="go" className="mt-4" onClick={act}>{button}</Button>}</Panel>
  </section>
);

// Looks books up in Open Library while they are being checked: new ones, and those whose title or author changed.
function useLookup(draft: Draft | null, step: (next: (d: Draft) => Draft) => void) {
  const scan = useRef<number>(null), sent = useRef(new Set<string>());
  useEffect(() => {
    scan.current = draft?.id ?? null;
    if (!draft) return;
    const { id } = draft, tag = (b: { id: number; title: string; author: string }) => `${b.id} ${asked(b)}`;
    const due = toLookUp(draft).filter(b => !sent.current.has(tag(b))).map(({ id, title, author }) => ({ id, title, author }));
    if (!due.length) return;
    for (const q of due) sent.current.add(tag(q));
    const update = (next: (d: Draft) => Draft) => step(d => d.id === id ? next(d) : d);
    update(d => lookStarted(d, due));
    void lookUp(due, (q, r) => { sent.current.delete(tag(q)); update(d => lookFinished(d, q, r)); }, () => scan.current === id);
  }, [draft, step]);
}
