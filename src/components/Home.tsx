import { useId, type ReactNode } from "react";
import { arrange, countBooks, hash, leather, listed, plural, roomKeys, rowsIn, search, where, type Arrangement, type Entry, type Row } from "../books.ts";
import type { Shelves } from "../types.ts";
import { Bar, Input, Segments, toTop } from "./ui.tsx";

export interface HomeState { mode: "libraries" | "catalogue"; text: string; by: Arrangement }

interface Props {
  shelves: Shelves;
  state: HomeState;
  onState: (state: HomeState) => void;
  onOpen: (room: string) => void;
  onPick: (entry: Entry) => void;
}

const isCatalogue = ({ mode, text }: HomeState) => mode === "catalogue" || !!text.trim();

/* Search, and what to look through. Two rows on a phone, one where there is room, with the tabs reaching the line below them. */
export function HomeBar({ state, onState }: Pick<Props, "state" | "onState">) {
  const { text, by } = state, catalogue = isCatalogue(state);
  // What a change shows starts at the top, however far down the page it was made.
  const change = (to: Partial<HomeState>) => { onState({ ...state, ...to }); toTop(); };
  return (
    <Bar className="sm:flex sm:gap-7">
      <Input type="search" placeholder="Search every library" aria-label="Search every library" value={text} className="h-[46px] sm:flex-1"
        onChange={e => change({ text: e.target.value })} />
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
          </select>
        )}
      </div>
    </Bar>
  );
}

export function Home({ shelves, state, onOpen, onPick }: Omit<Props, "onState">) {
  const { text, by } = state, rooms = roomKeys(shelves), searching = !!text.trim(), found = search(shelves, text);
  return (
    <section>
      <h2 className="mb-3.5 font-sans text-[15px] font-normal text-mute">{searching ? `${plural(found.length, "book")} found` : `${plural(found.length, "book")} in ${plural(rooms.length, "library", "libraries")}`}</h2>
      {isCatalogue(state)
        ? <Catalogue found={found} any={Object.values(shelves).some(s => s.books.length)} by={by} onPick={onPick} />
        : (
          <div className={`grid gap-x-4 gap-y-7 sm:grid-cols-[repeat(auto-fill,minmax(270px,1fr))] sm:gap-x-9 ${rooms.length > 1 ? "grid-cols-2" : ""}`}>
            {rooms.map(room => {
              const rows = rowsIn(shelves, room);
              return (
                <button key={room} type="button" onClick={() => onOpen(room)} className="block w-full text-center text-base/[1.2]">
                  <Bay rows={rows} />
                  <Plate name={rows[0].room}>
                    {plural(new Set(rows.map(s => s.bookcase)).size, "bookshelf", "bookshelves")}, {plural(countBooks(rows), "book")}
                  </Plate>
                </button>
              );
            })}
            {!rooms.length && <div className="text-center"><Bay rows={[]} /><Plate name="Empty shelves">Photograph a row to fill them</Plate></div>}
          </div>
        )}
    </section>
  );
}

const Plate = ({ name, children }: { name: string; children: ReactNode }) => (
  <span className="plate relative -mt-3 inline-block max-w-full rounded-[3px] px-3.5 py-2 text-sepia">
    <b className="block font-serif text-[17px]/[1.15] sm:text-[19px]/[1.15] text-balance">{name}</b>
    <span className="block text-[13px]/[1.25] text-balance">{children}</span>
  </span>
);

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

function Catalogue({ found, any, by, onPick }: { found: Entry[]; any: boolean; by: Arrangement; onPick: (entry: Entry) => void }) {
  return (
    <div>
      <div className={found.length ? "overflow-clip rounded-[6px] border border-line bg-paper shadow-[0_1px_2px_#0002,0_6px_18px_#0002]" : ""}>
        {arrange(found, by).map(([heading, entries]) => (
          <div key={heading} className="border-b border-line last:border-0">
            <h3 className="name border-b border-line bg-hi px-4 py-1.5 text-[15px] text-mute">{heading}</h3>
            {entries.map(e => (
              <button key={`${e.row.id} ${e.index}`} type="button" onClick={() => onPick(e)}
                className="grid clear w-full grid-cols-[8px_1fr] gap-3.5 border-b border-line px-4 py-3 text-left last:border-0 hover:bg-hi">
                <span className="rounded-[2px] shadow-[inset_0_0_0_1px_#ffffff30]" style={{ background: leather(e.book) }} />
                <span className="text-[15px]/[1.4] text-mute *:block">
                  <b className="mb-0.5 font-serif text-[17px]/[1.2] text-balance text-ink">{e.book.title}</b>
                  <span>{listed(e.book.author || "Unknown author", e.book.year)}</span>
                  <span className="text-sm/[1.4]">{where(e.row)}, book {e.index + 1}</span>
                </span>
              </button>
            ))}
          </div>
        ))}
      </div>
      {!found.length && <p>{any ? "No book matches that search. Try part of the title or the author’s surname." : "The catalogue fills up as you save rows."}</p>}
    </div>
  );
}
