import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { api, PREVIEW } from "../api.ts";
import { asked, idFor, isStale, norm, plural, reason, roomKeys, rowsIn, search, type Entry, type Row } from "../books.ts";
import { canEdit, isShared, keepLater, linkTo, sharingOf, toKeep } from "../sharing.ts";
import { keepOut, nameFor, toggled } from "../checkout.ts";
import { rowOf } from "../changes.ts";
import { sharedRows } from "../export.ts";
import { forgetReview, forgetRow, keepReview, keepRow, keptReview, keptRow } from "../kept.ts";
import { lookUp } from "../lookup.ts";
import { clearNotices } from "../notices.ts";
import { reopen } from "../photo.ts";
import type { Sent } from "../reading.ts";
import type { Plan } from "../plan.ts";
import { addressOf, keepPlace, placeIn, takePlace, usePlace, type Page } from "../place.ts";
import { isNew, tourSeen } from "../tour.ts";
import { googleFinished, lookFinished, lookStarted, newId, forLater, pack, toLookUp, toSave, type Draft, type Kept } from "../review.ts";
import type { Access, Change, People as PeopleLists, RowRef, SharedLibrary, Sharing, Shelf, Shelves, User } from "../types.ts";
import { Changelog } from "./Changelog.tsx";
import { Changes } from "./Changes.tsx";
import { ScanBook } from "./Checkout.tsx";
import { Costs } from "./Costs.tsx";
import { Crop, type Photo } from "./Crop.tsx";
import { Download } from "./Download.tsx";
import { Floor } from "./Floor.tsx";
import { besideHome, Home, HomeBar, isCatalogue, type HomeState } from "./Home.tsx";
import { Library, LibraryBar, type LibraryState } from "./Library.tsx";
import { Loans } from "./Loans.tsx";
import { People } from "./People.tsx";
import { Done, Later, PicturesBar, Review, Summary } from "./Review.tsx";
import { Share } from "./Share.tsx";
import { Camera, Gate, Shell, type GateProps, type Tab } from "./Shell.tsx";
import { SignIn } from "./SignIn.tsx";
import { Tour } from "./Tour.tsx";
import { Replace, Unfinished } from "./Unfinished.tsx";
import { useSwipe } from "./useSwipe.ts";
import { You, type Choice } from "./You.tsx";
import { BackBar, Button, PhotoButton, toTop } from "./ui.tsx";

type Session = { at: "opening" } | { at: "signin"; text: string; email?: string } | { at: "gate"; gate: GateProps } | { at: "open"; user: User; manages: boolean };

const reload = () => location.reload();
const afresh = () => location.assign(location.pathname);
const leave = async () => { await api.signOut(); afresh(); };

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

// Keeps the library of the public link that the user signed in from, if there is one. Gives its id, or what went wrong.
async function keep(): Promise<{ kept?: string; note?: string }> {
  const link = toKeep();
  if (!link) return {};
  try {
    const kept = await api.keepLibrary(link);
    keepLater(null);
    return { kept };
  } catch (e) {
    keepLater(null);
    return { note: `Couldn’t keep that library (${reason(e)}). To try again, open its link.` };
  }
}

/* Sign-in, then the library */
type Entered = { user: User; manages: boolean; shelves: Shelves; others: Others; kept?: string; note?: string };
async function enter(): Promise<{ gate: GateProps } | { signin: string; email?: string } | Entered> {
  if (!api.configured) return { gate: { title: "Almost ready", text: "Add your Supabase address and publishable key to src/config.ts." } };
  const failed = new URLSearchParams(location.search).has("error_description");
  try {
    const user = await api.currentUser();
    if (!user) return { signin: failed ? "Sign-in didn’t finish. Try again." : toKeep() ? "Sign in to keep that library." : "Sign in to open your library." };
    const { access, manages, under } = await api.access(), link = toKeep();
    if (link && access !== "approved") {
      keepLater(null);
      return { gate: { title: "You can look, but not keep it", text: `Only people approved for Shelves can keep a library, and ${user.email} isn’t yet. The link still works for looking.`, button: "Back to the library", act: () => { location.href = linkTo(link); } } };
    }
    if (access === "waiting") {
      return { gate: { title: "Waiting for approval", text: `${user.email} has been invited to a library. The person who runs Shelves approves everyone who joins. Once that’s done, open Shelves again: the library will be there, and you can start your own.`, button: "Use another account", act: leave } };
    }
    if (access !== "approved") {
      return { gate: { title: "Not on the list yet", text: `${user.email} hasn’t been approved. Ask the owner to add it, or use another account.`, button: "Use another account", act: leave } };
    }
    if (under) {
      await api.signOut();
      return { signin: `Your libraries are under ${under}. It’s the same Gmail address, but Shelves needs it written that way. Get a code for it to open them.`, email: under };
    }
    const kept = await keep(), [shelves, others] = await Promise.all([api.loadShelves(), loadOthers({ manages })]);
    return { user, manages, shelves, others, ...kept };
  } catch {
    return { gate: { title: "Couldn’t open your library", text: "Check your connection and try again.", button: "Try again", act: reload } };
  }
}

export function App() {
  const [message, say] = useState("Opening your library…"), [session, setSession] = useState<Session>({ at: "opening" });
  const [shelves, setShelves] = useState<Shelves>({}), [{ shared, sharing, people }, setOthers] = useState<Others>({ shared: [], sharing: [], people: null });
  // Where the person is. A scan covers the library or home screen, which is still there when the scan ends.
  const [home, setHome] = useState<HomeState>({ mode: "libraries", text: "", by: "title", all: wantsAll(), only: null, book: null });
  const [library, setLibrary] = useState<LibraryState | null>(null);
  const [wanted, setPage] = useState<Page | null>(null); // a page open over the library or home screen
  const [photo, setPhoto] = useState<Photo | null>(null), [draft, setDraft] = useState<Draft | null>(null), [saving, setSaving] = useState(false);
  const [start, setStart] = useState<{ room: string; bookcase: string; library?: string }>({ room: "", bookcase: "1" });
  const [touring, setTouring] = useState(false);
  // A review that was left before its row was saved. There is only ever one: reading another row replaces it.
  const [pending, setPending] = useState<Kept | null>(null), [replacing, setReplacing] = useState(false), [resuming, setResuming] = useState(false);
  const [plan, setPlan] = useState<Plan | null>(null); // the floor plan
  const [leaving, setLeaving] = useState<"back" | "home" | null>(null); // a scan about to be discarded, for four seconds
  useEffect(() => {
    if (!leaving) return;
    const timer = setTimeout(() => setLeaving(null), 4000);
    return () => clearTimeout(timer);
  }, [leaving]);

  // Shows the screen that an address is for. Gives what to say if it isn't there.
  const show = (address: string, own: Shelves, { shared, sharing }: Omit<Others, "people">) => {
    const to = placeIn(address), at = to.library, theirs = shared.find(l => l.id === at?.from), room = norm(theirs?.room ?? at?.room);
    const rows = rowsIn(theirs?.shelves ?? own, room), first = rows[0]?.bookcase ?? 1, missing = !!at && !(at.from ? theirs : rows.length || sharingOf(sharing, room));
    setPage(missing ? null : to.page ?? null);
    if (at && !missing) {
      const bookcase = rows.some(r => r.bookcase === at.bookcase) ? at.bookcase! : first;
      setLibrary(l => l && l.from === at.from && l.room === room && (!at.bookcase || l.bookcase === bookcase) ? l
        : { room, bookcase, pick: null, from: at.from, jump: bookcase === first ? undefined : Date.now() });
    } else if (!to.page) {
      setLibrary(null);
      setHome(h => addressOf({ home: h }) === addressOf(to) ? h : { ...h, ...to.home, book: null });
    }
    return missing ? "That library isn’t here. It may have been removed, or is no longer shared with you." : "";
  };

  // The row that is being read. If the app is closed meanwhile, it opens on that row again.
  const reading = useRef<Sent>(null);
  const readOn = async (user: string) => {
    void clearNotices();
    const row = await keptRow(user);
    if (!row) return;
    try {
      const image = await createImageBitmap(row.file);
      reading.current = row;
      setStart({ room: row.spot.room, bookcase: String(row.spot.bookcase), library: row.library });
      setPhoto(p => p ?? { id: newId(), url: URL.createObjectURL(row.file), image, file: row.file, row });
    } catch {
      forgetRow(user);
      say("Couldn’t open the photo that was being read. Photograph the row again.");
    }
  };
  const begun = useRef(false);
  useEffect(() => {
    if (begun.current) return;
    begun.current = true;
    enter().then(r => {
      let note = "";
      if ("gate" in r) setSession({ at: "gate", gate: r.gate });
      else if ("signin" in r) {
        keepPlace(location.hash);
        setSession({ at: "signin", text: r.signin, email: r.email });
      }
      else {
        const l = r.others.shared.find(x => x.id === r.kept), later = takePlace(), missing = show(location.hash || later, r.shelves, r.others);
        if (l) setLibrary({ room: norm(l.room), bookcase: rowsIn(l.shelves, norm(l.room))[0]?.bookcase ?? 1, pick: null, from: l.id });
        note = r.note ?? (l ? `${l.owner}’s library is now in your Shelves${canEdit(l) ? "" : ", under Shared with you"}.` : missing);
        setShelves(r.shelves);
        setOthers(r.others);
        setSession({ at: "open", user: r.user, manages: r.manages });
        if (isNew(r.user.id, r.shelves)) setTouring(true);
        keptReview(r.user.id).then(setPending); // the library needn't wait for it
        void readOn(r.user.id);
        api.loadPlan().then(setPlan, () => {}); // without it the rooms are in their first places, and can't be arranged
        api.tidyPhotos().catch(() => {}); // it can wait for another day
      }
      say(note);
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
    const back = () => { if (document.visibilityState === "visible") { refresh().catch(() => {}); void clearNotices(); } };
    document.addEventListener("visibilitychange", back);
    return () => document.removeEventListener("visibilitychange", back);
  }, [open, refresh]);
  // The open library, if it is someone else's. When it is no longer shared, the main screen says so.
  const from = shared.find(l => l.id === library?.from), lost = open && !!library?.from && !from;
  const fixed = !!from && !canEdit(from), rows = from?.shelves ?? shelves; // fixed: only to look at
  const page = (wanted === "people" && !people) || (wanted === "costs" && !manages) || (wanted === "share" && !(library && !from && sharingOf(sharing, library.room))) ? null : wanted;
  const name = library ? from?.room ?? rowsIn(shelves, library.room)[0]?.room ?? sharingOf(sharing, library.room)?.room ?? "" : "";
  useEffect(() => {
    if (!lost) return;
    setLibrary(null);
    say("That library is no longer shared with you.");
  }, [lost]);

  const step = useCallback((next: (d: Draft) => Draft) => setDraft(d => d && next(d)), []);
  useLookup(draft, step);
  // Every step is kept, as the app can be closed at any moment.
  const me = session.at === "open" ? session.user.id : "";
  useEffect(() => { if (draft && me) keepReview(me, draft); }, [draft, me]);

  const screen = session.at !== "open" ? session.at : photo ? "crop" : draft ? draft.done ? "done" : draft.begun ? "review" : "summary" : page ?? (library ? "library" : "home");
  // Each screen starts at the top, and takes the focus so that the arrow and page keys scroll it.
  const pane = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    toTop();
    if (document.activeElement === document.body) pane.current?.focus({ preventScroll: true });
  }, [screen, screen === "library" && (library?.from ?? library?.room)]);

  useSwipe(pane, screen === "home" ? besideHome({ shared, state: home, onState: setHome }) : null);

  const stopReading = (cancel = true) => {
    if (!reading.current) return;
    if (cancel) api.cancelRow(reading.current.scan).catch(() => {});
    forgetRow(me);
    reading.current = null;
  };
  const pickPhoto = async (file: File) => {
    let image: ImageBitmap, copy: Blob;
    try {
      copy = new Blob([await file.arrayBuffer()], { type: file.type }); // a phone may delete the file it gave
      image = await createImageBitmap(copy);
    } catch { say("Couldn’t open that photo. Try another."); return; }
    // The row goes into the open library, or else into a new one. Another photo for the same scan keeps what was filled in.
    stopReading();
    if (photo) URL.revokeObjectURL(photo.url);
    else setStart(library && !fixed ? { room: name, bookcase: String(library.bookcase), library: library.from } : { room: "", bookcase: "1" });
    setPhoto({ id: newId(), url: URL.createObjectURL(file), image, file: copy });
    say("");
  };
  const endScan = () => {
    if (photo) URL.revokeObjectURL(photo.url);
    setPhoto(null);
  };
  const discard = () => {
    stopReading();
    endScan();
    if (draft) forgetReview(me);
    setDraft(null);
    say("");
  };
  const resume = async () => {
    setReplacing(false);
    setResuming(true);
    say("");
    try {
      setDraft(await reopen(pending!));
      setPending(null);
    } catch { say("Couldn’t open the photo for that review. Try again, or photograph the row again."); }
    setResuming(false);
  };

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
  const editRow = async (id: string, shelf: Shelf, library?: string) => {
    try {
      await saveShelf({ library, id, version: shelf.version }, shelf);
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
    const scanned = toSave(d), books = keepOut(old?.books ?? [], scanned), away = books.length - scanned.length;
    let stored = "", note = away ? ` ${plural(away, "checked-out book")} kept in it.` : "";
    setSaving(true);
    say("Saving…");
    try { stored = await api.savePhoto(d.blob, l?.folder); } catch { note += " The photo couldn’t be stored."; }
    try {
      await saveShelf({ library: d.library, id, version: d.seen ? d.seen.version : old?.version }, { ...d.spot, photo: stored || old?.photo || "", books });
      forgetReview(me);
      setDraft(null);
      setPage(null);
      setLibrary({ room: norm(d.spot.room), bookcase: d.spot.bookcase, pick: null, from: d.library });
      say(`Row ${d.spot.shelf} saved.${note}`);
    } catch (e) {
      if (isStale(e)) step(d => ({ ...d, seen: undefined }));
      failed("Couldn’t save", e, `Bookshelf ${d.spot.bookcase}, row ${d.spot.shelf} has changed since you photographed it. Save again to replace what is there now with this scan.`);
    }
    setSaving(false);
  };
  const removeRow = async (row: Row) => {
    const ends = !from && rowsIn(shelves, norm(row.room)).length === 1, unshared = ends && isShared(sharingOf(sharing, norm(row.room)));
    try {
      await edit(() => api.removeShelf({ library: from?.id, id: row.id, version: row.version }));
      setRows(from?.id, ({ [row.id]: _, ...rest }) => rest);
      setLibrary(at => at && !ends ? { ...at, pick: null } : null);
      if (ends) await refresh().catch(() => {}); // the library went with it, and so did its sharing
      say(`Row ${row.shelf} removed${unshared ? ", and its library is no longer shared" : ""}. ${from ? `${from.owner} can bring it back.` : "To bring it back, open Recent changes under You."}`);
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
  const closePage = () => { say(""); setPage(page === "share" ? null : "you"); }; // the others are opened from there
  const openLibrary = (at: LibraryState, l?: SharedLibrary) => {
    say("");
    setPage(null);
    setLibrary({ ...at, from: l?.id });
    if (l?.fresh) api.openedLibrary(l.id).then(refresh).catch(() => {});
  };
  const savePlan = async (next: Plan) => {
    const before = plan;
    setPlan(next);
    say("");
    try { await api.savePlan(next); } catch (e) {
      setPlan(before);
      say(`Couldn’t save the floor plan (${reason(e)}). Try again.`);
    }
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
  else if (session.at === "signin") body = <SignIn text={session.text} address={session.email} onDone={afresh} />;
  else if (session.at === "open") {
    const me = nameFor(session.user), books = [...search(shelves, ""), ...shared.flatMap(l => search(l.shelves, "", l))];
    const onShelf = ({ row, index, library: l }: Entry) => openLibrary({ room: norm(row.room), bookcase: row.bookcase, pick: { row: row.id, index }, jump: Date.now() }, l);
    if (photo) body = <Crop key={photo.id} photo={photo} shelves={shelves} shared={shared} sharing={sharing} start={start} onStart={setStart} onSend={row => { reading.current = row; return keepRow(me, row); }} onFailed={() => stopReading(false)}
      onRead={d => { reading.current = null; endScan(); setPending(null); setDraft(d); }} onCancel={discard} say={say} />;
    else if (draft?.done && forLater(draft).length) body = <Later draft={draft} onChange={step} />;
    else if (draft?.done) body = <Done draft={draft} saving={saving} say={say} onChange={step} sharing={draft.library ? undefined : sharingOf(sharing, norm(draft.spot.room))} owner={shared.find(l => l.id === draft.library)?.owner} onSave={() => saveDraft(draft)} />;
    else if (draft && !draft.begun) body = <Summary draft={draft} onChange={step} say={say} />;
    else if (draft) body = <Review draft={draft} onChange={step} say={say} />;
    else if (page === "loans") body = (
      <Loans out={books.filter(e => e.book.out)} me={me} onShelf={onShelf}
        onReturn={({ row: { id, ...shelf }, index, library: l }) => editRow(id, { ...shelf, books: shelf.books.with(index, toggled(shelf.books[index], me)) }, l?.id)} />
    );
    else if (page === "you") {
      const to = (page: Page, name: string, text: string): Choice => ({ name, text, onPick: () => openPage(page) });
      body = <You user={session.user} onLeave={leave} choices={[
        to("changes", "Recent changes", "See what changed in the last 30 days, and undo it"),
        ...(books.length ? [to("download", "Download all books", "A list of your books, with the photos of their rows")] : []),
        to("changelog", "What’s new", "What each version of Shelves brought"),
        ...(manages ? [to("people", "People", "Who can use Shelves"), to("costs", "Costs", "What reading photos has cost")] : []),
      ]} />;
    } else if (page === "changes") {
      bar = <BackBar to="You" title="Recent changes" onBack={closePage} />;
      body = <Changes onUndo={undo} say={say} />;
    } else if (page === "changelog") {
      bar = <BackBar to="You" title="What’s new" onBack={closePage} />;
      body = <Changelog />;
    } else if (page === "people" && people) {
      bar = <BackBar to="You" title="People" onBack={closePage} />;
      body = <People people={people} onChanged={refresh} />;
    } else if (page === "costs" && manages) {
      bar = <BackBar to="You" title="Costs" onBack={closePage} />;
      body = <Costs say={say} />;
    } else if (page === "share" && library && sharingOf(sharing, library.room)) {
      const s = sharingOf(sharing, library.room)!;
      bar = <BackBar to={s.room} title="Sharing" onBack={closePage} />;
      body = <Share key={s.id} sharing={s} mine={session.user.email} onChanged={refresh} />;
    } else if (page === "download") {
      bar = <BackBar to="You" title="Download all books" onBack={closePage} />;
      body = <Download rows={[...roomKeys(shelves).flatMap(r => rowsIn(shelves, r)), ...shared.flatMap(sharedRows)]} name="Shelves" />;
    } else if (library && !lost && !gone) {
      const scan = !fixed && (
        <ScanBook key={library.from ?? library.room} rows={rowsIn(rows, library.room)} shared={from} me={me} say={say}
          onSave={({ id, ...shelf }, books) => editRow(id, { ...shelf, books }, from?.id)}
          onShow={({ row, index }) => setLibrary(at => at && { ...at, bookcase: row.bookcase, pick: { row: row.id, index }, jump: Date.now() })} />
      );
      bar = <LibraryBar name={name} shared={from} scan={scan} back={home.mode === "plan" ? "Floor plan" : isCatalogue(home) ? "Catalogue" : "Libraries"} onHome={() => { say(""); setLibrary(null); }} />;
      body = (
        <Library key={library.from ?? library.room} shelves={rows} shared={from} sharing={from ? undefined : sharingOf(sharing, library.room)} state={library} me={me} onState={setLibrary} say={say}
          onSave={(id, shelf) => editRow(id, shelf, from?.id)} onRemove={removeRow} onShare={() => openPage("share")} onLeave={() => from && leaveLibrary(from)} onEnd={endLibrary} />
      );
    } else {
      bar = <HomeBar shared={shared} state={home} onState={h => { if (h.all !== home.all) keepAll(h.all); setHome(h); }} />;
      if (home.mode === "plan") body = (
        <Floor shelves={shelves} shared={shared} sharing={sharing} text={home.text} plan={plan} me={me} onText={text => setHome(h => ({ ...h, text }))} onPlan={savePlan} onShelf={onShelf} onSave={editRow} say={say}
          onCatalogue={() => setHome(h => ({ ...h, mode: "catalogue" }))} onOpen={(room, bookcase, l) => openLibrary({ room, bookcase, pick: null, jump: Date.now() }, l)} />
      );
      else body = <>
        {pending && <Unfinished review={pending} busy={resuming} onResume={resume} />}
        <Home me={me} shelves={shelves} shared={shared} sharing={sharing} state={home} onSave={editRow} onPhoto={pickPhoto} onReplace={pending ? () => setReplacing(true) : undefined} busy={resuming}
          onOnly={only => setHome(h => ({ ...h, only, book: null }))}
          onBook={next => setHome(h => ({ ...h, book: next(h.book) }))}
          onOpen={(room, l) => openLibrary({ room, bookcase: rowsIn(l?.shelves ?? shelves, room)[0]?.bookcase ?? 1, pick: null }, l)}
          onShelf={onShelf} />
      </>;
    }
  }
  const checking = !photo && draft, scanning = photo || draft;
  if (checking) bar = <PicturesBar />;
  const goHome = () => {
    say("");
    setPage(null);
    setLibrary(null);
    setHome(h => ({ ...h, mode: "libraries", text: "", only: null, book: null }));
    toTop();
  };
  // The way to the main screen leaves a review for another time.
  const setAside = () => {
    if (saving) return;
    setLeaving(null);
    setPending(pack(draft!));
    setDraft(null);
    goHome();
  };
  // Discarding a scan takes a second tap, and so does leaving a photo that hasn't been read.
  const leaveScan = (to: "back" | "home") => {
    if (saving) return;
    if (!leaving) { setLeaving(to); return; }
    setLeaving(null);
    discard();
    if (leaving === "home") goHome();
  };
  // The browser's Back does the same: a review waits, and a photo that hasn't been read takes a second go.
  usePlace(open ? addressOf({ scan: !!scanning, page, library, home }) : null, address => {
    if (saving) return false;
    if (photo && !leaving) { setLeaving("back"); return false; }
    if (photo) discard();
    else if (draft) {
      setPending(pack(draft));
      setDraft(null);
    }
    setLeaving(null);
    setReplacing(false);
    say(show(address, shelves, { shared, sharing }));
    return true;
  });
  const titles: Record<Page, string> = { changes: "Recent changes", changelog: "What’s new", loans: "On loan", you: "You", people: "People", costs: "Costs", download: "Download all books", share: `Sharing ${name}` };
  const title = !open ? "" : scanning ? "New row" : page ? titles[page] : library ? name : home.mode === "plan" ? "Floor plan" : addressOf({ home }) ? "Catalogue" : "";
  useEffect(() => { document.title = [title, PREVIEW ? "Shelves preview" : "Shelves"].filter(Boolean).join(" · "); }, [title]);
  const action = checking || (photo && leaving)
    ? <button type="button" disabled={saving} className="min-h-11 font-semibold underline underline-offset-3 disabled:opacity-45" onClick={() => leaveScan("back")}>{leaving ? "Tap again to discard" : "Discard scan"}</button>
    : photo && <PhotoButton look="plain" className="flex items-center" onPhoto={pickPhoto}>Another photo</PhotoButton>;
  const go = (to: Tab) => {
    if (to === "libraries") { goHome(); return; }
    setLibrary(null);
    if (to !== "catalogue") { openPage(to); toTop(); return; }
    say("");
    setPage(null);
    // From elsewhere the catalogue is as it was left. Tapped again, it starts afresh.
    setHome(h => ({ ...h, mode: "catalogue", ...(screen === "home" && isCatalogue(h) && { text: "", only: null, book: null }) }));
    toTop();
  };
  const tab: Tab = page === "loans" ? "loans" : page ? page === "share" ? "libraries" : "you" : !library && isCatalogue(home) ? "catalogue" : "libraries";
  const add = <><Camera /><span>Photograph a row</span></>;
  const nav = open && !scanning ? { at: tab, onGo: go, add: pending
    ? <Button look="bare" className="add leather" disabled={resuming} onClick={() => setReplacing(true)}>{add}</Button>
    : <PhotoButton look="bare" className="add leather" onPhoto={pickPhoto}>{add}</PhotoButton> } : undefined;
  return (
    <Shell pane={pane} bar={bar} action={action} nav={nav} onHelp={session.at === "open" ? () => setTouring(true) : undefined} checking={!!checking} message={message} onTitle={session.at === "open" ? () => checking ? setAside() : photo ? leaveScan("home") : goHome() : undefined}>
      {body}
      {touring && session.at === "open" && <Tour onClose={() => { tourSeen(session.user.id); setTouring(false); }} onPhoto={scanning || pending ? undefined : pickPhoto} />}
      {replacing && pending && <Replace review={pending} onClose={() => setReplacing(false)} onResume={resume} onPhoto={pickPhoto} />}
    </Shell>
  );
}

// Looks books up while they are being checked: new ones, and those the person asks to search for again.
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
    void lookUp(due, {
      done: (q, r) => { sent.current.delete(tag(q)); update(d => lookFinished(d, q, r)); },
      more: (q, found) => update(d => googleFinished(d, q, found)),
    }, () => scan.current === id, api.findBooks);
  }, [draft, step]);
}
