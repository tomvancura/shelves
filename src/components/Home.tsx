import { useId, type ReactNode } from "react";
import { arrange, countBooks, hash, leather, listed, plural, roomKeys, rowsIn, search, where, type Arrangement, type Entry, type Row } from "../books.ts";
import type { Shelves } from "../types.ts";
import { Field, Input, Segments, Select, TopRow } from "./ui.tsx";

export interface HomeState { mode: "libraries" | "catalogue"; text: string; by: Arrangement }

interface Props {
  shelves: Shelves;
  state: HomeState;
  onState: (state: HomeState) => void;
  onOpen: (room: string) => void;
  onPick: (entry: Entry) => void;
}

export function Home({ shelves, state, onState, onOpen, onPick }: Props) {
  const { mode, text, by } = state, rooms = roomKeys(shelves), searching = !!text.trim();
  const catalogue = mode === "catalogue" || searching, found = search(shelves, text);
  return (
    <section>
      <Input type="search" placeholder="Search every library" aria-label="Search every library" value={text}
        onChange={e => onState({ ...state, text: e.target.value })} />
      <TopRow className="mt-3.5 mb-[18px]">
        <h2>{searching ? `${plural(found.length, "book")} found` : `${plural(found.length, "book")} in ${plural(rooms.length, "library", "libraries")}`}</h2>
        <Segments value={catalogue ? "catalogue" : "libraries"} options={{ libraries: "Libraries", catalogue: "Catalogue" }}
          onPick={mode => onState({ ...state, mode, text: mode === "libraries" ? "" : text })} />
      </TopRow>
      {catalogue
        ? <Catalogue found={found} any={Object.values(shelves).some(s => s.books.length)} by={by} onBy={by => onState({ ...state, by })} onPick={onPick} />
        : (
          <div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,290px),1fr))] gap-[26px]">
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
  <span className="plate relative -mt-5 inline-block max-w-[92%] rounded-xs px-[18px] py-[7px] text-sepia">
    <b className="block font-serif text-[19px]/[1.15] text-balance">{name}</b>
    <span className="text-sm/[inherit]">{children}</span>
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
        <linearGradient id={id + "s"} x2="1" y2="1"><stop stopColor="#efece4" /><stop offset="1" stopColor="#9c9588" /></linearGradient>
      </defs>
      <path d="M2 340V146C2 78 74 44 170 8C266 44 338 78 338 146V340Z" fill={`url(#${id}s)`} stroke="#6f685c" />
      <path d="M12 336V148C12 85 78 53 170 19C262 53 328 85 328 148V336" fill="none" stroke="#7d7568" strokeWidth="3" />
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
      <rect y="330" width="340" height="16" fill="#bdb6a8" stroke="#6f685c" />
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

function Catalogue({ found, any, by, onBy, onPick }: { found: Entry[]; any: boolean; by: Arrangement; onBy: (by: Arrangement) => void; onPick: (entry: Entry) => void }) {
  return (
    <div>
      <Field label="Arrange by">
        <Select value={by} className="mt-0!" onChange={e => onBy(e.target.value as Arrangement)}>
          <option value="title">Title</option>
          <option value="author">Author</option>
          <option value="category">Category</option>
          <option value="year">Year first published</option>
          <option value="room">Library</option>
        </Select>
      </Field>
      {arrange(found, by).map(([heading, entries]) => (
        <div key={heading} className="mt-5">
          <h3 className="border-b-2 border-ink pb-1.5">{heading}</h3>
          {entries.map(e => (
            <button key={`${e.row.id} ${e.index}`} type="button" onClick={() => onPick(e)}
              className="grid w-full grid-cols-[10px_1fr] gap-3 border-b border-line bg-paper px-3 py-2.5 text-left">
              <span className="rounded-[1px]" style={{ background: leather(e.book) }} />
              <span className="text-[15px]/[1.2] text-mute *:block">
                <b className="font-serif text-[17px]/[1.15] text-balance text-ink">{e.book.title}</b>
                <span>{listed(e.book.author || "Unknown author", e.book.year)}</span>
                <span>{where(e.row)}, book {e.index + 1}</span>
              </span>
            </button>
          ))}
        </div>
      ))}
      {!found.length && <p>{any ? "No book matches that search. Try part of the title or the author’s surname." : "The catalogue fills up as you save rows."}</p>}
    </div>
  );
}
