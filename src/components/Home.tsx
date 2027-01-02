// The main screen, with a stone arch for every library, and the search that it shares with the catalogue.
import { useEffect, useId, useRef } from "react";
import { countBooks, hash, leather, norm, plural, roomKeys, rowsIn, search, type Arrangement, type Entry, type Row } from "../books.ts";
import { canEdit, sharingOf, status } from "../sharing.ts";
import type { SharedLibrary, Sharing, Shelves } from "../types.ts";
import { Catalogue, type Actions } from "./Catalogue.tsx";
import type { Beside } from "./useSwipe.ts";
import { Bar, Button, Input, PhotoButton, Segments, Toggle, toTop } from "./ui.tsx";

export type Only = "unclear";
export interface HomeState { mode: "libraries" | "plan" | "catalogue"; text: string; by: Arrangement; all: boolean; only: Only | null; book: string | null } // all: the catalogue includes libraries shared by others. only: it shows just the books that are marked unclear. book: the open one, by its entryKey

interface Props extends Actions {
  shelves: Shelves;
  shared: SharedLibrary[];
  sharing: Sharing[];
  state: HomeState;
  onState: (state: HomeState) => void;
  onOpen: (room: string, library?: SharedLibrary) => void;
  onOnly: (only: Only | null) => void;
  onPhoto: (file: File) => void; // starts a new library with a photo of a row
  onReplace?: () => void; // asks first, if a review is unfinished
  busy: boolean; // that review is being opened
}

// Typing on the main screen searches the catalogue.
export const isCatalogue = ({ mode, text }: Pick<HomeState, "mode" | "text">) => mode === "catalogue" || (mode === "libraries" && !!text.trim());

// The tabs of each main screen, in order. They are also swiped between.
type Section = Partial<HomeState>;
const sectionsOf = (state: HomeState, shared: SharedLibrary[]): Section[] => isCatalogue(state)
  ? (Object.keys(arrangements(shared)) as Arrangement[]).map(by => ({ by }))
  : [{ mode: "libraries", text: "" }, { mode: "plan", text: "" }];
const arrangements = (shared: SharedLibrary[]) => ({ title: "Title", author: "Author", category: "Category", year: "Year", room: "Library", ...(shared.length > 0 && { owner: "Owner" }) }) as Record<Arrangement, string>;
// What a change shows starts at the top, however far down the page it was made.
const changed = (state: HomeState, to: Section): HomeState => {
  const next = { ...state, ...to, book: null };
  return { ...next, only: isCatalogue(next) ? next.only : null };
};
/* What is on either side of the open tab */
export function besideHome({ shared, state, onState }: Pick<Props, "shared" | "state" | "onState">): Beside {
  const all = sectionsOf(state, shared), at = Math.max(0, all.findIndex(s => isCatalogue(state) ? s.by === state.by : s.mode === state.mode));
  const open = (to?: Section) => to && (() => { onState(changed(state, to)); toTop(); });
  return { before: open(all[at - 1]), after: open(all[at + 1]) };
}

/* Search and, in the catalogue, how it is arranged. Two rows on a phone, one where there is room. */
export function HomeBar({ shared, state, onState }: Pick<Props, "shared" | "state" | "onState">) {
  const { text, by, all } = state, catalogue = isCatalogue(state), scoped = shared.some(l => !canEdit(l)), name = !scoped || all ? "Search every library" : "Search your libraries";
  const change = (to: Section) => { onState(changed(state, to)); toTop(); };
  // Swiped to, a tab may be past the edge of a narrow screen.
  const tabs = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = tabs.current, tab = el?.querySelector("[aria-pressed=true]");
    if (!el || !tab) return;
    const t = tab.getBoundingClientRect(), r = el.getBoundingClientRect();
    el.scrollLeft += Math.min(0, t.left - r.left - 4) + Math.max(0, t.right - r.right + 4);
  }, [by, catalogue]);
  return (
    <Bar className="min-[800px]:flex min-[800px]:items-center min-[800px]:gap-8 min-[800px]:pb-3">
      <div className="flex items-center gap-2.5 min-[800px]:flex-1">
        <label className="relative flex-1">
          <svg viewBox="0 0 24 24" aria-hidden="true" className="pointer-events-none absolute top-1/2 left-3.5 size-[22px] -translate-y-1/2 fill-none stroke-mute stroke-[1.8] [stroke-linecap:round]"><path d="M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM16 16l5 5" /></svg>
          <Input type="search" placeholder="Find a book" aria-label={name} autoComplete="off" value={text} className="h-[50px] pl-[46px]!" onChange={e => change({ text: e.target.value })} />
        </label>
        {catalogue && scoped && <Toggle value={all ? "all" : "yours"} options={{ yours: "Yours", all: "All" }} onPick={v => change({ all: v === "all" })} />}
      </div>
      {!catalogue && <Segments value={state.mode as "libraries" | "plan"} options={{ libraries: "Libraries", plan: "Floor plan" }} onPick={mode => change({ mode, text: "" })} />}
      {catalogue && (
        <div ref={tabs} role="group" aria-label="Arrange by" className="-mx-1 overflow-x-auto px-1 [scrollbar-width:none]">
          <Segments value={by} options={arrangements(shared)} onPick={by => change({ by })} />
        </div>
      )}
    </Bar>
  );
}

export function Home({ shelves, shared, sharing, state, onOnly, onOpen, onPhoto, onReplace, busy, ...actions }: Omit<Props, "onState">) {
  const { text, by, all } = state, rooms = [...new Set([...roomKeys(shelves), ...sharing.map(s => norm(s.room))])].sort(), searching = !!text.trim(), catalogue = isCatalogue(state);
  const mine = shared.filter(canEdit), others = shared.filter(l => !canEdit(l)), inThem = (list: SharedLibrary[]) => list.flatMap(l => search(l.shelves, text, l));
  // What the user can edit counts as theirs. The switch adds what they can only look at.
  const own = [...search(shelves, text), ...inThem(mine)], theirs = inThem(others);
  const inView = all && catalogue ? [...own, ...theirs] : own, only = catalogue ? state.only : null, just = (list: Entry[], on: unknown) => on ? list.filter(e => e.book.unclear) : list;
  const found = just(inView, only), more = !all && searching ? just(theirs, only).length : 0, unclear = just(inView, true).length;
  const total = `${only ? plural(found.length, "unclear book") : plural(found.length, "book")}${searching ? " found" : ""}${more > 0 ? `. ${more} more shared with you` : ""}`;
  if (catalogue) {
    const any = [shelves, ...(all ? shared : mine).map(l => l.shelves)].some(x => Object.values(x).some(s => s.books.length));
    return (
      <section>
        <div className="mb-1 flex flex-wrap items-center justify-between gap-x-4 max-[799px]:mr-5 min-[800px]:mr-8">
          <h2 className="font-sans text-[15px] font-normal text-mute">{total}</h2>
          {(only || unclear > 0) && <Button look="link" className="min-h-10! py-1! text-[15px]!" onClick={() => onOnly(only ? null : "unclear")}>{only ? "Show every book" : `Show ${unclear} unclear`}</Button>}
        </div>
        <Catalogue found={found} shelves={shelves} searching={searching} by={by === "owner" && !shared.length ? "title" : by} open={state.book} {...actions}
          nothing={only ? "No unclear books here." : any ? "No book matches that search. Try part of the title or the author’s surname." : "The catalogue fills up as you save rows."} />
      </section>
    );
  }
  const theirBay = (l: SharedLibrary) => {
    const rows = rowsIn(l.shelves, norm(l.room));
    return <Bay key={l.id} rows={rows} name={l.room} onClick={() => onOpen(norm(l.room), l)} lines={[`${l.owner}’s${canEdit(l) ? ", you can edit" : ""}`, `${rows.length ? plural(countBooks(rows), "book") : "Empty"}${l.fresh ? ", new" : ""}`]} />;
  };
  const columns = "grid grid-cols-2 items-start gap-x-4 gap-y-7 min-[700px]:grid-cols-3 min-[700px]:gap-x-8 min-[1000px]:grid-cols-5 min-[1000px]:gap-y-9";
  return (
    <section>
      <div className="mb-3.5 flex items-baseline justify-between gap-4">
        <h2 className="text-[20px]">Your libraries</h2>
        <p className="text-[15px] text-mute">{total}</p>
      </div>
      <div className={columns}>
        {rooms.map(room => {
          const rows = rowsIn(shelves, room), s = sharingOf(sharing, room);
          return <Bay key={room} rows={rows} name={rows[0]?.room ?? s!.room} onClick={() => onOpen(room)} lines={[rows.length ? plural(countBooks(rows), "book") : "Empty", status(s)]} />;
        })}
        {mine.map(theirBay)}
        {onReplace
          ? <button type="button" disabled={busy} onClick={onReplace} className={`${newBay} disabled:opacity-45`}><NewBay /></button>
          : <PhotoButton look="bare" className={newBay} onPhoto={onPhoto}><NewBay /></PhotoButton>}
      </div>
      {others.length > 0 && <>
        <h2 className="mt-10 mb-3.5 text-[20px]">Shared with you</h2>
        <div className={columns}>{others.map(theirBay)}</div>
      </>}
    </section>
  );
}

const Sign = ({ name, lines }: { name: string; lines: string[] }) => (
  <span className="mt-2.5 block text-sm/[1.4] text-mute">
    <b className="mb-0.5 block font-serif text-[18px]/[1.2] text-balance text-ink">{name}</b>
    {lines.map(l => <span key={l} className="block wrap-anywhere">{l}</span>)}
  </span>
);

/* The place for a library that isn't there yet: the outline of an arch, which takes the photo of its first row */
const newBay = "relative block w-full rounded-[3px] text-left text-mute hover:text-ink";
const OUTER = "M6 346V166A164 158 0 0 1 334 166V346Z", INNER = "M24 346V168A146 140 0 0 1 316 168V346Z";
const NewBay = () => <>
  <svg viewBox="0 0 340 364" aria-hidden="true" className="h-auto w-full" fill="none" stroke="currentColor">
    <path d={OUTER} strokeWidth="3" strokeDasharray="11 9" opacity=".7" />
    <path d="M170 156V226M135 191H205" strokeWidth="6" strokeLinecap="round" />
  </svg>
  <Sign name="New library" lines={["Photograph a bookshelf"]} />
</>;

/* A library, as a stone arch holding its real books */
function Bay({ rows, name, lines, onClick }: { rows: Row[]; name: string; lines: string[]; onClick: () => void }) {
  const id = useId(), shown = rows.slice(0, 4), empty = 4 - shown.length; // the lowest boards fill first
  return (
    <button type="button" onClick={onClick} className="group block w-full text-left">
      <svg viewBox="0 0 340 364" aria-hidden="true" className="h-auto w-full transition-transform duration-200 group-hover:-translate-y-1">
        <defs>
          <clipPath id={id}><path d={INNER} /></clipPath>
          <linearGradient id={id + "s"} x2="1" y2=".4"><stop stopColor="light-dark(#faf8f3,#6b6458)" /><stop offset="1" stopColor="light-dark(#cdc6b8,#433d35)" /></linearGradient>
          <linearGradient id={id + "b"}><stop stopColor="#000" stopOpacity=".4" /><stop offset=".2" stopColor="#fff" stopOpacity=".18" /><stop offset=".6" stopColor="#fff" stopOpacity="0" /><stop offset="1" stopColor="#000" stopOpacity=".45" /></linearGradient>
          <linearGradient id={id + "d"} x2="0" y2="1"><stop stopColor="#000" stopOpacity=".7" /><stop offset="1" stopColor="#000" stopOpacity="0" /></linearGradient>
        </defs>
        <path d={OUTER} fill={`url(#${id}s)`} stroke="light-dark(#b9b1a1,#2b2722)" />
        <g clipPath={`url(#${id})`}>
          <rect width="340" height="364" fill="#21130a" />
          {[130, 202, 274, 346].map((y, r) => (
            <g key={y}>
              <rect x="20" y={y - 64} width="300" height="26" fill={`url(#${id}d)`} />
              {/* the arch narrows the top row */}
              {fit(shown[r - empty]?.books ?? [], r ? 32 : 62, r ? 308 : 278).map(({ book, x, w }, i) => {
                const h = 42 + hash(book.title) % 14;
                return (
                  <g key={i}>
                    <rect x={x} y={y - h} width={w} height={h} rx="1" fill={leather(book)} />
                    <path d={`M${x} ${y - h + 6}h${w}M${x} ${y - 7}h${w}`} stroke="#d3ad5a" opacity=".8" />
                    <rect x={x} y={y - h} width={w} height={h} rx="1" fill={`url(#${id}b)`} />
                  </g>
                );
              })}
              <rect x="20" y={y} width="300" height="8" fill="#7d502d" />
              <rect x="20" y={y} width="300" height="1.5" fill="#a87649" />
            </g>
          ))}
          <path d={INNER} fill="none" stroke="#000" strokeOpacity=".45" strokeWidth="12" />
        </g>
        <rect x="0" y="346" width="340" height="12" rx="1" fill="light-dark(#efebe2,#6b6458)" stroke="light-dark(#b9b1a1,#2b2722)" />
      </svg>
      <Sign name={name} lines={lines} />
    </button>
  );
}
// As many books as there is room for, from left to right.
function fit(books: Row["books"], x: number, end: number) {
  const placed = [];
  for (const book of books) {
    const w = 11 + hash(book.title) % 10;
    if (x + w > end) break;
    placed.push({ book, x, w });
    x += w + 1;
  }
  return placed;
}
