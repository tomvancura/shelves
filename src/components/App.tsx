import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { api, PREVIEW } from "../api.ts";
import { asked, idFor, isStale, norm, reason, rowsIn, type Row } from "../books.ts";
import { canEdit, sharingOf } from "../sharing.ts";
import { rowOf } from "../changes.ts";
import { lookUp } from "../lookup.ts";
import { lookFinished, lookStarted, newId, toLookUp, toSave, type Draft } from "../review.ts";
import { setDark, useDark } from "../theme.ts";
import type { Access, Change, People as PeopleLists, RowRef, SharedLibrary, Sharing, Shelf, Shelves, User } from "../types.ts";
import { Changes } from "./Changes.tsx";
import { Crop, type Photo } from "./Crop.tsx";
import { Home, HomeBar, type HomeState } from "./Home.tsx";
import { Library, LibraryBar, type LibraryState } from "./Library.tsx";
import { People } from "./People.tsx";
import { Done, Review } from "./Review.tsx";
import { Share } from "./Share.tsx";
import { BackBar, Button, goLook, Panel, toTop } from "./ui.tsx";

interface GateProps { title: string; text: string; button?: string; act?: () => void }
type Session = { at: "opening" } | { at: "gate"; gate: GateProps } | { at: "open"; user: User; manages: boolean };

const reload = () => location.reload();
const leave = async () => { await api.signOut(); reload(); };

// Everything about other people. It can change while the app is open.
interface Others { shared: SharedLibrary[]; sharing: Sharing[]; people: PeopleLists | null }
async function loadOthers({ manages }: Pick<Access, "manages">): Promise<Others> {
  const [shared, sharing, people] = await Promise.all([api.loadShared(), api.loadSharing(), manages ? api.loadPeople() : null]);
  return { shared, sharing, people };
}
// Whether the catalogue starts with everyone's libraries. Remembered on this device only.
const ALL = "shelves-all";
const wantsAll = () => { try { return localStorage.getItem(ALL) === "yes"; } catch { return false; } };
const keepAll = (all: boolean) => { try { localStorage.setItem(ALL, all ? "yes" : "no"); } catch { /* it lasts until the page reloads */ } };

/* Sign-in, then the library */
async function enter(say: (text: string) => void): Promise<{ gate: GateProps } | { user: User; manages: boolean; shelves: Shelves; others: Others }> {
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
    const { access, manages } = await api.access();
    if (access === "waiting") {
      return { gate: { title: "Waiting for approval", text: `${user.email} has been invited to a library. The person who runs Shelves approves everyone who joins. Once that’s done, open Shelves again: the library will be there, and you can start your own.`, button: "Use another account", act: leave } };
    }
    if (access !== "approved") {
      return { gate: { title: "Not on the list yet", text: `${user.email} hasn’t been approved. Ask the owner to add it, or use another account.`, button: "Use another account", act: leave } };
    }
    const [shelves, others] = await Promise.all([api.loadShelves(), loadOthers({ manages })]);
    return { user, manages, shelves, others };
  } catch {
    return { gate: { title: "Couldn’t open your library", text: "Check your connection and try again.", button: "Try again", act: reload } };
  }
}

export function App() {
  const [message, say] = useState("Opening your library…"), [session, setSession] = useState<Session>({ at: "opening" });
  const [shelves, setShelves] = useState<Shelves>({}), [{ shared, sharing, people }, setOthers] = useState<Others>({ shared: [], sharing: [], people: null });
  // Where the person is. A scan covers the library or home screen, which is still there when the scan ends.
  const [home, setHome] = useState<HomeState>({ mode: "libraries", text: "", by: "title", all: wantsAll() });
  const [library, setLibrary] = useState<LibraryState | null>(null), [photos, setPhotos] = useState(false);
  const [page, setPage] = useState<"changes" | "people" | "share" | null>(null); // a page open over the library or home screen
  const [photo, setPhoto] = useState<Photo | null>(null), [draft, setDraft] = useState<Draft | null>(null), [saving, setSaving] = useState(false);
  const [start, setStart] = useState<{ room: string; bookcase: string; library?: string }>({ room: "", bookcase: "" });
  const [leaving, setLeaving] = useState<"back" | "home" | null>(null); // a scan about to be discarded, for four seconds
  useEffect(() => {
    if (!leaving) return;
    const timer = setTimeout(() => setLeaving(null), 4000);
    return () => clearTimeout(timer);
  }, [leaving]);

  const begun = useRef(false);
  useEffect(() => {
    if (begun.current) return;
    begun.current = true;
    if (PREVIEW) document.title = "Shelves preview";
    enter(say).then(r => {
      if ("gate" in r) setSession({ at: "gate", gate: r.gate });
      else {
        setShelves(r.shelves);
        setOthers(r.others);
        setSession({ at: "open", user: r.user, manages: r.manages });
        api.tidyPhotos().catch(() => {}); // it can wait for another day
      }
      say("");
    });
  }, []);

  const manages = session.at === "open" && session.manages, open = session.at === "open";
  // Loads everything again, as others can change it. If a row is saved meanwhile, what was loaded may be older and is left out.
  const edits = useRef(0);
  const refresh = useCallback(async () => {
    const before = edits.current, [own, others] = await Promise.all([api.loadShelves(), loadOthers({ manages })]);
    if (edits.current !== before) return;
    setShelves(own);
    setOthers(others);
  }, [manages]);
  // Coming back to the app shows what others have changed, shared or stopped since. If that fails, what was there stays.
  useEffect(() => {
    if (!open) return;
    const back = () => { if (document.visibilityState === "visible") refresh().catch(() => {}); };
    document.addEventListener("visibilitychange", back);
    return () => document.removeEventListener("visibilitychange", back);
  }, [open, refresh]);
  // The open library, if it is someone else's. When it is no longer shared, the main screen says so.
  const from = shared.find(l => l.id === library?.from), lost = open && !!library?.from && !from;
  const fixed = !!from && !canEdit(from), rows = from?.shelves ?? shelves; // fixed: only to look at
  const name = library ? from?.room ?? rowsIn(shelves, library.room)[0]?.room ?? sharingOf(sharing, library.room)?.room ?? "" : "";
  useEffect(() => {
    if (!lost) return;
    setLibrary(null);
    say("That library is no longer shared with you.");
  }, [lost]);

  const step = useCallback((next: (d: Draft) => Draft) => setDraft(d => d && next(d)), []);
  useLookup(draft, step);

  const screen = session.at !== "open" ? session.at : photo ? "crop" : draft ? draft.done ? "done" : "review" : page ?? (library ? "library" : "home");
  // Each screen starts at the top, and takes the focus so that the arrow and page keys scroll it.
  const pane = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    toTop();
    if (document.activeElement === document.body) pane.current?.focus({ preventScroll: true });
  }, [screen]);

  const pickPhoto = async (file: File) => {
    let image: ImageBitmap;
    try { image = await createImageBitmap(file); } catch { say("Couldn’t open that photo. Try another."); return; }
    if (library && !fixed) setStart({ room: name, bookcase: String(library.bookcase), library: library.from });
    else if (!start.room || (start.library && !shared.some(l => l.id === start.library && canEdit(l)))) setStart({ room: Object.values(shelves)[0]?.room || "Living room", bookcase: "1" });
    if (photo) URL.revokeObjectURL(photo.url);
    setPhoto({ id: newId(), url: URL.createObjectURL(file), image });
    say("");
  };
  const endScan = () => {
    if (photo) URL.revokeObjectURL(photo.url);
    setPhoto(null);
  };
  const discard = () => { endScan(); setDraft(null); say(""); };

  // Changes one library's rows on screen, the user's own unless a shared one is named.
  const setRows = (library: string | undefined, change: (rows: Shelves) => Shelves) => library
    ? setOthers(all => ({ ...all, shared: all.shared.map(l => l.id === library ? { ...l, shelves: change(l.shelves) } : l) }))
    : setShelves(change);
  // Runs one change to a row. If someone else changed it first, or the user may no longer change it, what is there now is shown.
  const edit = async <T,>(change: () => Promise<T>) => {
    edits.current++;
    try { return await change(); } catch (e) {
      await refresh().catch(() => {});
      throw e;
    } finally { edits.current++; }
  };
  const failed = (what: string, e: unknown, stale: string) => say(isStale(e) ? stale : `${what} (${reason(e)}). Try again.`);
  const saveShelf = async (at: RowRef, shelf: Shelf) => {
    const { id, version } = await edit(() => api.saveShelf(at, shelf));
    setRows(at.library, all => ({ ...all, [id]: { ...shelf, version } }));
    if (!at.library && !sharingOf(sharing, norm(shelf.room))) await refresh().catch(() => {}); // a new library has a record of its own
  };
  const editRow = async (id: string, shelf: Shelf) => {
    try {
      await saveShelf({ library: from?.id, id, version: shelf.version }, shelf);
      return true;
    } catch (e) {
      failed("Couldn’t save", e, "Someone changed this row while you had it open. Here it is now. Make your change again if it’s still needed.");
      toTop(); // the message is there
      return false;
    }
  };
  const saveDraft = async (d: Draft) => {
    const l = shared.find(x => x.id === d.library), there = l?.shelves ?? shelves, id = idFor(there, d.spot), old = there[id];
    if (d.library && !(l && canEdit(l))) { say("You can no longer change that library, so this row can’t be saved there."); return; }
    let stored = "", note = "";
    setSaving(true);
    say("Saving…");
    try { stored = await api.savePhoto(d.blob, l?.folder); } catch { note = " The photo couldn’t be stored."; }
    try {
      await saveShelf({ library: d.library, id, version: old?.version }, { ...d.spot, photo: stored || old?.photo || "", books: toSave(d) });
      setDraft(null);
      setPage(null);
      setLibrary({ room: norm(d.spot.room), bookcase: d.spot.bookcase, pick: null, from: d.library });
      say(`Row ${d.spot.shelf} saved.${note}`);
    } catch (e) {
      failed("Couldn’t save", e, `Someone has saved bookshelf ${d.spot.bookcase}, row ${d.spot.shelf} since you started. Save again to replace their version with yours.`);
    }
    setSaving(false);
  };
  const removeRow = async (row: Row) => {
    const ends = !from && rowsIn(shelves, norm(row.room)).length === 1, unshared = ends && !!sharingOf(sharing, norm(row.room))?.people.length;
    try {
      await edit(() => api.removeShelf({ library: from?.id, id: row.id, version: row.version }));
      setRows(from?.id, ({ [row.id]: _, ...rest }) => rest);
      setLibrary(at => at && !ends ? { ...at, pick: null } : null);
      if (ends) await refresh().catch(() => {}); // the library went with it, and so did its sharing
      say(`Row ${row.shelf} removed${unshared ? ", and its library is no longer shared" : ""}. ${from ? `${from.owner} can bring it back.` : "To bring it back, open Recent changes at the bottom of the page."}`);
    } catch (e) {
      failed("Couldn’t remove the row", e, "Someone changed this row while you had it open, so it wasn’t removed. Here it is now.");
    }
    toTop();
  };
  const undo = async (change: Change) => {
    await edit(() => api.restoreShelf(idFor(shelves, rowOf(change)), change.before));
    await refresh();
    setLibrary(at => at && { ...at, pick: null });
  };
  const endLibrary = async () => {
    const s = library && sharingOf(sharing, library.room);
    if (!s) return;
    try {
      await api.endLibrary(s.id);
      setLibrary(null);
      say(`${s.room} is removed.`);
    } catch (e) { say(`Couldn’t remove it (${reason(e)}).`); }
    await refresh().catch(() => {});
  };
  // An own library that has gone, because its last row was removed on another device or by an undo.
  const gone = open && !!library && !library.from && !name;
  useEffect(() => { if (gone) setLibrary(null); }, [gone]);

  const openPage = (to: typeof page) => { say(""); setPage(to); refresh().catch(() => {}); };
  const closePage = () => { say(""); setPage(null); };
  const openLibrary = (at: LibraryState, l?: SharedLibrary) => {
    say("");
    setLibrary({ ...at, from: l?.id });
    if (l?.fresh) api.openedLibrary(l.id).then(refresh).catch(() => {});
  };
  const leaveLibrary = async (l: SharedLibrary) => {
    try {
      await api.leaveLibrary(l.id);
      setLibrary(null);
      setOthers(all => ({ ...all, shared: all.shared.filter(x => x.id !== l.id) }));
      say(`${l.owner}’s library is off your list. They can add you again.`);
    } catch (e) {
      say(`Couldn’t remove it (${reason(e)}). Try again.`);
    }
  };

  let body: ReactNode = null, bar: ReactNode = null;
  if (session.at === "gate") body = <Gate {...session.gate} />;
  else if (session.at === "open") {
    if (photo) body = <Crop key={photo.id} photo={photo} shelves={shelves} shared={shared} start={start} onStart={setStart} onRead={d => { endScan(); setDraft(d); }} onCancel={discard} say={say} />;
    else if (draft?.done) body = <Done draft={draft} saving={saving} onChange={step} viewers={draft.library ? 0 : sharingOf(sharing, norm(draft.spot.room))?.people.length ?? 0} owner={shared.find(l => l.id === draft.library)?.owner} onSave={() => saveDraft(draft)} />;
    else if (draft) body = <Review draft={draft} onChange={step} say={say} />;
    else if (page === "changes") {
      bar = <BackBar to="Back" title="Recent changes" onBack={closePage} />;
      body = <Changes onUndo={undo} say={say} />;
    } else if (page === "people" && people) {
      bar = <BackBar to="Back" title="People" onBack={closePage} />;
      body = <People people={people} onChanged={refresh} />;
    } else if (page === "share" && library && sharingOf(sharing, library.room)) {
      const s = sharingOf(sharing, library.room)!;
      bar = <BackBar to={s.room} title="Sharing" onBack={closePage} />;
      body = <Share key={s.id} sharing={s} mine={session.user.email} onChanged={refresh} />;
    } else if (library && !lost && !gone) {
      bar = <LibraryBar shelves={rows} name={name} shared={from} state={library} photos={photos} onState={setLibrary} onPhotos={setPhotos} onHome={() => { say(""); setLibrary(null); }} />;
      body = (
        <Library shelves={rows} shared={from} sharing={from ? undefined : sharingOf(sharing, library.room)} state={library} photos={photos} onState={setLibrary} say={say}
          onSave={editRow} onRemove={removeRow} onShare={() => openPage("share")} onLeave={() => from && leaveLibrary(from)} onEnd={endLibrary} />
      );
    } else {
      bar = <HomeBar shared={shared} state={home} onState={h => { if (h.all !== home.all) keepAll(h.all); setHome(h); }} />;
      body = (
        <Home shelves={shelves} shared={shared} sharing={sharing} state={home}
          onOpen={(room, l) => openLibrary({ room, bookcase: rowsIn(l?.shelves ?? shelves, room)[0]?.bookcase ?? 1, pick: null }, l)}
          onPick={({ row, index, library: l }) => openLibrary({ room: norm(row.room), bookcase: row.bookcase, pick: { row: row.id, index } }, l)} />
      );
    }
  }
  const checking = !photo && draft, scanning = photo || draft;
  const goHome = () => {
    say("");
    setPage(null);
    setLibrary(null);
    setHome(h => ({ ...h, mode: "libraries", text: "" }));
    toTop();
  };
  // Leaving a scan loses it, so that takes a second tap.
  const leaveScan = (to: "back" | "home") => {
    if (saving) return;
    if (!leaving) { setLeaving(to); return; }
    setLeaving(null);
    discard();
    if (leaving === "home") goHome();
  };
  return (
    <div className="shell">
      <header className="beam steady band pb-[7px]">
        <div className="mx-auto flex max-w-[1000px] flex-wrap items-center justify-between gap-x-3 gap-y-2">
          <div className="flex items-center gap-1.5">
            <h1 className="text-[27px] text-[#ecd08c] max-[359px]:text-[21px] [text-shadow:0_1px_1px_#0008]">
              {session.at === "open"
                ? <button type="button" title="Main screen" className="min-h-11" onClick={() => scanning ? leaveScan("home") : goHome()}>Shelves</button>
                : "Shelves"}
            </h1>
            <ThemeSwitch />
          </div>
          {checking || (photo && leaving)
            ? <button type="button" disabled={saving} className="min-h-11 font-semibold text-ivory disabled:opacity-45" onClick={() => leaveScan("back")}>{leaving ? "Tap again to discard" : "Discard scan"}</button>
            : session.at === "open" && (
              <label className={`${goLook} cursor-pointer outline-offset-2 focus-within:outline-3 focus-within:outline-gold min-h-[42px]! py-2! max-sm:px-3.5 max-[359px]:px-2.5 max-[359px]:text-sm`}>
                Photograph a row
                <input type="file" accept="image/*" className="absolute size-px opacity-0"
                  onChange={e => { const file = e.target.files?.[0]; e.target.value = ""; if (file) pickPhoto(file); }} />
              </label>
            )}
        </div>
      </header>
      {bar}
      {/* While a scan is checked, this ends above the buttons fixed to the bottom of the screen. */}
      <main ref={pane} tabIndex={-1} className={`pane ${checking ? "mb-[calc(67px+env(safe-area-inset-bottom,0px))]" : ""}`}>
        <div className={`band ${checking ? "pt-3.5 pb-6" : bar ? "pt-3.5 pb-14" : "pt-5 pb-14"}`}>
          <div className="mx-auto max-w-[1000px]">
            {PREVIEW && <p className="mb-3.5 rounded-[5px] bg-gold px-3.5 py-2 text-center text-[15px]/[1.35] font-semibold text-balance text-sepia">Preview with sample books. Photos aren’t really read, and nothing here touches your library.</p>}
            <p role="status" className="mb-4 border-l-4 border-gold bg-paper px-3.5 py-2.5 empty:hidden">{message}</p>
            {body}
            {session.at === "open" && !checking && (
              <footer className="mt-9 text-sm/[1.5] text-mute">
                {!photo && !page && (
                  <p className="flex gap-5">
                    <Button look="link" className="text-sm/[1.2]! text-ink" onClick={() => openPage("changes")}>Recent changes</Button>
                    {manages && <Button look="link" className="text-sm/[1.2]! text-ink" onClick={() => openPage("people")}>People</Button>}
                  </p>
                )}
                Signed in as {session.user.email}
                <Button look="link" className="ml-2 text-sm/[1.2]! text-ink" onClick={leave}>Sign out</Button>
              </footer>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}

// Shows what a tap changes to: the sun in the dark, the moon in the light.
function ThemeSwitch() {
  const dark = useDark(), name = `Switch to ${dark ? "light" : "dark"}`;
  return (
    <button type="button" aria-label={name} title={name} onClick={() => setDark(!dark)} className="grid size-11 place-items-center text-[#ecd08c]">
      <svg viewBox="0 0 24 24" aria-hidden="true" className="size-[21px] fill-none stroke-current stroke-2 [stroke-linecap:round] [stroke-linejoin:round]">
        {dark
          ? <><circle cx="12" cy="12" r="4.2" /><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4" /></>
          : <path d="M20.5 14.2A8.6 8.6 0 0 1 9.8 3.5a8.6 8.6 0 1 0 10.7 10.7Z" />}
      </svg>
    </button>
  );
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
