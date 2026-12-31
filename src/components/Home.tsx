import { useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { byline } from "../authors.ts";
import { arrange, countBooks, entryKey, hash, leather, listed, movedTo, nameOf, norm, plural, roomKeys, rowsIn, search, where, type Arrangement, type Entry, type Row } from "../books.ts";
import { canEdit, isShared, sharingOf, status } from "../sharing.ts";
import type { Book, SharedLibrary, Sharing, Shelf, Shelves } from "../types.ts";
import { EditBook } from "./Library.tsx";
import { Bar, Button, Cover, Input, OutNote, PhotoButton, RecordLink, Segments, Toggle, toTop, UnclearMark } from "./ui.tsx";

export type Only = "unclear" | "out";
export interface HomeState { mode: "libraries" | "catalogue"; text: string; by: Arrangement; all: boolean; only: Only | null; book: string | null } // all: the catalogue includes libraries shared by others. only: it shows just the books that are marked unclear, or checked out. book: the open one, by its entryKey

interface Props {
  shelves: Shelves;
  shared: SharedLibrary[];
  sharing: Sharing[];
  state: HomeState;
  onState: (state: HomeState) => void;
  onOpen: (room: string, library?: SharedLibrary) => void;
  onOnly: (only: Only | null) => void;
  onBook: (next: (book: string | null) => string | null) => void; // opens a book in the catalogue, or closes it
  onShelf: (entry: Entry) => void; // shows it in its bookshelf
  onSave: (id: string, shelf: Shelf, library?: string) => Promise<boolean>; // false if it couldn't, having said why
  onPhoto: (file: File) => void; // starts a new library with a photo of a row
  onReplace?: () => void; // asks first, if a review is unfinished
  busy: boolean; // that review is being opened
}

const KINDS: Record<Only, string> = { unclear: "unclear", out: "checked-out" };
const isCatalogue = ({ mode, text }: HomeState) => mode === "catalogue" || !!text.trim();

/* Search, and what to look through. Two rows on a phone, one where there is room, with the tabs reaching the line below them. */
export function HomeBar({ shared, state, onState }: Pick<Props, "shared" | "state" | "onState">) {
  const { text, by, all } = state, catalogue = isCatalogue(state), scoped = shared.some(l => !canEdit(l)), name = !scoped || all ? "Search every library" : "Search your libraries";
  // What a change shows starts at the top, however far down the page it was made.
  const change = (to: Partial<HomeState>) => {
    const next = { ...state, ...to, book: null };
    onState({ ...next, only: isCatalogue(next) ? next.only : null });
    toTop();
  };
  return (
    <Bar className="sm:flex sm:gap-7">
      <div className="flex items-center gap-2.5 sm:flex-1">
        <Input type="search" placeholder={name} aria-label={name} value={text} className="h-[46px] min-w-0 flex-1" onChange={e => change({ text: e.target.value })} />
        {catalogue && scoped && <Toggle value={all ? "all" : "yours"} options={{ yours: "Yours", all: "All" }} onPick={v => change({ all: v === "all" })} />}
      </div>
      <div className="flex h-[45px] items-stretch justify-between gap-4 sm:-mt-2.5 sm:h-[66px] sm:gap-7">
        <Segments value={catalogue ? "catalogue" : "libraries"} options={{ libraries: "Libraries", catalogue: "Catalogue" }}
          onPick={mode => change({ mode, text: mode === "libraries" ? "" : text })} />
        {catalogue && (
          <select aria-label="Arrange by" value={by} onChange={e => change({ by: e.target.value as Arrangement })}
            className="bare truncate pb-[3px] font-semibold text-mute">
            <option value="title">By title</option>
            <option value="author">By author</option>
            <option value="category">By category</option>
            <option value="year">By year</option>
            <option value="room">By library</option>
            {shared.length > 0 && <option value="owner">By owner</option>}
          </select>
        )}
      </div>
    </Bar>
  );
}

export function Home({ shelves, shared, sharing, state, onOnly, onOpen, onPhoto, onReplace, busy, ...actions }: Omit<Props, "onState">) {
  const { text, by, all } = state, rooms = [...new Set([...roomKeys(shelves), ...sharing.map(s => norm(s.room))])].sort(), searching = !!text.trim(), catalogue = isCatalogue(state);
  const mine = shared.filter(canEdit), others = shared.filter(l => !canEdit(l)), inThem = (list: SharedLibrary[]) => list.flatMap(l => search(l.shelves, text, l));
  // What the user can edit counts as theirs. The switch adds what they can only look at.
  const own = [...search(shelves, text), ...inThem(mine)], theirs = inThem(others);
  const inView = all && catalogue ? [...own, ...theirs] : own, only = catalogue ? state.only : null, just = (list: Entry[], kind: Only | null) => kind ? list.filter(e => e.book[kind]) : list;
  const found = just(inView, only), more = !all && searching ? just(theirs, only).length : 0;
  const grid = (n: number) => `grid items-start gap-x-4 gap-y-7 sm:grid-cols-[repeat(auto-fill,minmax(270px,1fr))] sm:gap-x-9 ${n > 1 ? "grid-cols-2" : ""}`;
  // Both groups use the same columns, so that their bays are of one size.
  const columns = grid(Math.max(rooms.length + mine.length + 1, others.length));
  const theirBay = (l: SharedLibrary) => {
    const rows = rowsIn(l.shelves, norm(l.room));
    return (
      <button key={l.id} type="button" onClick={() => onOpen(norm(l.room), l)} className="block w-full text-center text-base/[1.2]">
        <Bay rows={rows} />
        <Plate name={l.room}>
          <b className="block font-semibold wrap-anywhere">{l.owner}</b>{rows.length ? plural(countBooks(rows), "book") : "Empty"}{l.fresh && ", new"}
          {canEdit(l) && <b className="mt-0.5 block font-semibold">You can edit</b>}
        </Plate>
      </button>
    );
  };
  return (
    <section>
      <div className="mb-3.5 flex flex-wrap items-center justify-between gap-x-4">
        <h2 className="font-sans text-[15px] font-normal text-mute">
          {only ? plural(found.length, `${KINDS[only]} book`) : searching ? `${plural(found.length, "book")} found` : `${plural(found.length, "book")} in ${plural(rooms.length + mine.length + (all && catalogue ? others.length : 0), "library", "libraries")}`}
          {more > 0 && `. ${more} more shared with you`}
        </h2>
        {catalogue && (
          <div className="flex flex-wrap gap-x-5">
            {only
              ? <Button look="link" className="text-[15px]! py-1!" onClick={() => onOnly(null)}>Show every book</Button>
              : (["out", "unclear"] as const).map(kind => ({ kind, n: just(inView, kind).length })).filter(({ n }) => n).map(({ kind, n }) => (
                <Button key={kind} look="link" className="text-[15px]! py-1!" onClick={() => onOnly(kind)}>Show {n} {KINDS[kind].replace("-", " ")}</Button>
              ))}
          </div>
        )}
      </div>
      {catalogue
        ? <Catalogue found={found} only={only} any={[shelves, ...(all ? shared : mine).map(l => l.shelves)].some(x => Object.values(x).some(s => s.books.length))} by={by === "owner" && !shared.length ? "title" : by} open={state.book} {...actions} />
        : <>
          {others.length > 0 && <h2 className="mb-3 text-[19px]">Your libraries</h2>}
          <div className={columns}>
            {rooms.map(room => {
              const rows = rowsIn(shelves, room), s = sharingOf(sharing, room);
              return (
                <button key={room} type="button" onClick={() => onOpen(room)} className="block w-full text-center text-base/[1.2]">
                  <Bay rows={rows} />
                  <Plate name={rows[0]?.room ?? s!.room}>
                    {rows.length ? `${plural(new Set(rows.map(s => s.bookcase)).size, "bookshelf", "bookshelves")}, ${plural(countBooks(rows), "book")}` : "Empty"}
                    {isShared(s) && <b className="mt-0.5 block font-semibold">{status(s)}</b>}
                  </Plate>
                </button>
              );
            })}
            {mine.map(theirBay)}
            {onReplace
              ? <button type="button" disabled={busy} onClick={onReplace} className={`${newBay} disabled:opacity-45`}><NewBay /></button>
              : <PhotoButton look="bare" className={newBay} onPhoto={onPhoto}><NewBay /></PhotoButton>}
          </div>
          {others.length > 0 && <>
            <h2 className="mt-9 mb-3 text-[19px]">Shared with you</h2>
            <div className={columns}>
              {others.map(theirBay)}
            </div>
          </>}
        </>}
    </section>
  );
}

const Plate = ({ name, children }: { name: string; children: ReactNode }) => (
  <span className="plate relative -mt-3 inline-block max-w-full rounded-[3px] px-3.5 py-2 text-sepia">
    <b className="block font-serif text-[17px]/[1.15] sm:text-[19px]/[1.15] text-balance">{name}</b>
    <span className="block text-[13px]/[1.25] text-balance">{children}</span>
  </span>
);

/* The place for a library that isn't there yet: the outline of a bay, which takes the photo of its first row */
const newBay = "relative block w-full rounded-[3px] text-center text-base/[1.2] text-mute hover:text-ink";
const NewBay = () => <>
  <svg viewBox="0 0 340 346" aria-hidden="true" className="h-auto w-full" fill="none" stroke="currentColor">
    <path d="M3 343V146C3 78 74 44 170 8C266 44 337 78 337 146V343Z" strokeWidth="3" strokeDasharray="12 9" />
    <path d="M170 150V230M130 190H210" strokeWidth="7" strokeLinecap="round" />
  </svg>
  <span className="relative -mt-3 inline-block max-w-full rounded-[3px] border border-dashed border-current bg-paper px-3.5 py-2">
    <b className="block font-serif text-[17px]/[1.15] sm:text-[19px]/[1.15] text-balance text-ink">New library</b>
    <span className="block text-[13px]/[1.25] text-balance">Photograph a row</span>
  </span>
</>;

/* A library, drawn as a stone bay holding its real books */
const ARCH = "M22 330V150C22 92 82 62 170 30C258 62 318 92 318 150V330Z";
function Bay({ rows }: { rows: Row[] }) {
  const id = useId();
  return (
    <svg viewBox="0 0 340 346" aria-hidden="true" className="h-auto w-full">
      <defs>
        <clipPath id={id}><path d={ARCH} /></clipPath>
        <linearGradient id={id + "s"} x2="1" y2="1"><stop stopColor="light-dark(#f1eee7,#7d766a)" /><stop offset="1" stopColor="light-dark(#a39c8f,#3f3a33)" /></linearGradient>
      </defs>
      <path d="M2 340V146C2 78 74 44 170 8C266 44 338 78 338 146V340Z" fill={`url(#${id}s)`} stroke="light-dark(#8d8577,#2b2722)" />
      <path d="M12 336V148C12 85 78 53 170 19C262 53 328 85 328 148V336" fill="none" stroke="light-dark(#a19a8c,#2f2b25)" strokeWidth="2" />
      <g clipPath={`url(#${id})`}>
        <rect width="340" height="346" fill="#2a190c" />
        {[118, 186, 254, 322].map((y, r) => (
          <g key={y}>
            {/* the arch narrows the top row */}
            {fit(rows[r]?.books ?? [], r ? 36 : 80, r ? 304 : 262).map(({ book, x, w }, i) => {
              const h = 36 + hash(book.title) % 14;
              return (
                <g key={i}>
                  <rect x={x} y={y - h} width={w} height={h} fill={leather(book)} />
                  <rect x={x} y={y - h} width="2" height={h} fill="#fff" opacity=".2" />
                  <path d={`M${x} ${y - h + 6}h${w}M${x} ${y - 7}h${w}`} stroke="#d3ad5a" />
                </g>
              );
            })}
            <rect x="20" y={y} width="300" height="8" fill="#7a4e2c" />
            <rect x="20" y={y + 8} width="300" height="7" fill="#000" opacity=".4" />
          </g>
        ))}
        <path d={ARCH} fill="none" stroke="#000" strokeOpacity=".5" strokeWidth="16" />
      </g>
      <rect y="330" width="340" height="16" fill="light-dark(#cbc5b9,#5b554b)" stroke="light-dark(#8d8577,#2b2722)" />
    </svg>
  );
}
// As many books as there is room for, from left to right.
function fit(books: Row["books"], x: number, end: number) {
  const placed = [];
  for (const book of books) {
    const w = 9 + hash(book.title) % 9;
    if (x + w > end) break;
    placed.push({ book, x, w });
    x += w + 1;
  }
  return placed;
}

type CatalogueProps = Pick<Props, "onBook" | "onShelf" | "onSave"> & { found: Entry[]; only: Only | null; any: boolean; by: Arrangement; open: string | null };
function Catalogue({ found, only, any, by, open, onBook, ...actions }: CatalogueProps) {
  const list = useRef<HTMLDivElement>(null);
  // Coming back from the bookshelf, the book that was open is still open, and in the middle of the screen.
  useEffect(() => {
    const frame = requestAnimationFrame(() => list.current?.querySelector("[aria-expanded=true]")?.scrollIntoView({ block: "center" }));
    return () => cancelAnimationFrame(frame);
  }, []);
  return (
    <div ref={list}>
      <div className={found.length ? "overflow-clip rounded-[6px] border border-line bg-paper shadow-[0_1px_2px_#0002,0_6px_18px_#0002]" : ""}>
        {arrange(found, by).map(([heading, entries]) => (
          <div key={heading} className="border-b border-line last:border-0">
            <h3 className="name border-b border-line bg-hi px-4 py-1.5 text-[15px] text-mute">{heading}</h3>
            {entries.map(e => {
              const key = entryKey(e), shown = key === open;
              return (
                <div key={key} className="relative clear border-b border-line last:border-0">
                  <span className="absolute inset-y-3 left-4 w-2 rounded-[2px] shadow-[inset_0_0_0_1px_#ffffff30]" style={{ background: leather(e.book) }} />
                  <button type="button" aria-expanded={shown} onClick={() => onBook(() => shown ? null : key)}
                    className="flex w-full items-start gap-3 py-3 pr-4 pl-[38px] text-left hover:bg-hi">
                    <span className="min-w-0 flex-1 text-[15px]/[1.4] text-mute *:block">
                      <b className="mb-0.5 font-serif text-[17px]/[1.2] text-balance text-ink">{nameOf(e.book)}</b>
                      <span>{listed((shown ? e.book.author : byline(e.book)) || "Unknown author", e.book.year, shown ? e.book.category : "")}</span>
                      <span className="text-sm/[1.4]">{where(e.row)}, book {e.index + 1}{shown && " from the left"}</span>
                      <OutNote of={e.book} className="text-sm/[1.4]" />
                      {e.book.unclear && (shown || e.book.title) && <UnclearMark className="mt-1.5 mb-0.5" />}
                      {e.library && <span className="plate mt-1.5 mb-0.5 w-fit max-w-full truncate rounded-[3px] px-2 py-0.5 text-[13px]/[1.3] font-semibold text-sepia">{e.library.owner}</span>}
                    </span>
                    <svg viewBox="0 0 16 16" aria-hidden="true" className={`mt-0.5 size-4 flex-none text-mute transition-transform ${shown ? "rotate-180" : ""}`}><path d="M3 6l5 5 5-5" fill="none" stroke="currentColor" strokeWidth="1.8" /></svg>
                  </button>
                  {shown && <Details entry={e} onBook={onBook} {...actions} />}
                </div>
              );
            })}
          </div>
        ))}
      </div>
      {!found.length && <p>{only ? `No ${KINDS[only]} books here.` : any ? "No book matches that search. Try part of the title or the author’s surname." : "The catalogue fills up as you save rows."}</p>}
    </div>
  );
}

/* The rest of what the bookshelf says about a book, under its lines in the catalogue */
function Details({ entry, onBook, onShelf, onSave }: Pick<Props, "onBook" | "onShelf" | "onSave"> & { entry: Entry }) {
  const { book, row, index, library } = entry, [editing, setEditing] = useState(false), box = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => { box.current?.parentElement?.scrollIntoView({ block: "nearest" }); }, [editing]);
  const put = async (books: Book[], after: string | null) => {
    const { id, ...shelf } = row;
    if (!await onSave(id, { ...shelf, books }, library?.id)) return;
    setEditing(false);
    onBook(now => now === entryKey(entry) ? after : now); // another may have been opened meanwhile
  };
  const link = "min-h-11 font-semibold text-ink underline underline-offset-3";
  return (
    <div ref={box} className="pr-4 pb-3 pl-[38px] text-[15px]/[1.4] text-mute">
      {editing
        ? <EditBook book={book} onRemove={() => put(row.books.toSpliced(index, 1), null)} onSave={b => put(row.books.with(index, b), entryKey(movedTo(entry, b)))} />
        : (
          <div className="flex items-start gap-4">
            <div className="-my-1.5 flex min-w-0 flex-1 flex-col items-start">
              <button type="button" className={link} onClick={() => onShelf(entry)}>View in bookshelf</button>
              <RecordLink of={book} className={`${link} content-center`} />
              {(!library || canEdit(library)) && <button type="button" className={link} onClick={() => setEditing(true)}>Edit details</button>}
            </div>
            <Cover of={book} className="mt-1 h-auto w-[84px] flex-none" />
          </div>
        )}
    </div>
  );
}
