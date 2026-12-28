import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { api } from "../api.ts";
import { countBooks, editBook, hasHeight, hasPlace, hash, isFlat, leather, listed, plural, reason, rowsIn, type Row } from "../books.ts";
import { recordUrl } from "../lookup.ts";
import type { Book, Shelf, Shelves } from "../types.ts";
import { Button, Buttons, CategorySelect, Cover, Field, Input, Segments, TopRow } from "./ui.tsx";

export interface Pick { row: string; index: number }
export interface LibraryState { room: string; bookcase: number; pick: Pick | null }

interface Props {
  shelves: Shelves;
  state: LibraryState;
  photos: boolean;
  onState: (state: LibraryState) => void;
  onPhotos: (photos: boolean) => void;
  onHome: () => void;
  onSave: (id: string, shelf: Shelf) => Promise<unknown>;
  onRemove: (row: Row) => void;
  say: (text: string) => void;
}

/* Library > bookshelf > row */
export function Library({ shelves, state, photos, onState, onPhotos, onHome, onSave, onRemove, say }: Props) {
  const { room, pick } = state, rows = rowsIn(shelves, room), cases = [...new Set(rows.map(s => s.bookcase))];
  const bookcase = cases.includes(state.bookcase) ? state.bookcase : cases[0];
  const list = useRef<HTMLDivElement>(null), arrived = useRef(pick);
  // A book opened from the catalogue is brought into the middle of the screen.
  useEffect(() => {
    if (!arrived.current) return;
    const frame = requestAnimationFrame(() => list.current?.querySelector("[data-book][aria-expanded=true]")?.scrollIntoView({ block: "center", inline: "center" }));
    return () => cancelAnimationFrame(frame);
  }, []);
  if (!rows.length) return null;

  const choose = (row: string, index: number) => onState({ ...state, bookcase, pick: pick?.row === row && pick.index === index ? null : { row, index } });
  const put = async (row: Row, books: Book[], after = pick) => {
    const { id, ...shelf } = row;
    try {
      await onSave(id, { ...shelf, books });
      onState({ ...state, bookcase, pick: after });
      return true;
    } catch (e) {
      say(`Couldn’t save (${reason(e)}). Try again.`);
      return false;
    }
  };
  return (
    <section>
      <Button look="link" onClick={onHome}>All libraries</Button>
      <TopRow>
        <div><h2>{rows[0].room}</h2><p>{plural(countBooks(rows), "book")}</p></div>
        <Segments value={photos ? "photos" : "drawn"} options={{ drawn: "Drawn", photos: "Photos" }} onPick={v => onPhotos(v === "photos")} />
      </TopRow>
      <div className="flex gap-2 overflow-x-auto p-[3px]">
        {cases.map(c => (
          <Button key={c} aria-pressed={c === bookcase} onClick={() => onState({ ...state, bookcase: c, pick: null })}
            className="flex-none aria-pressed:border-deep aria-pressed:bg-oak aria-pressed:text-ivory">Bookshelf {c}</Button>
        ))}
      </div>
      <div className="case mt-3.5 px-3.5 pb-4">
        <div className="cornice -mx-[22px] h-[30px]" />
        <div ref={list}>
          {rows.filter(s => s.bookcase === bookcase).map((row, i) => {
            const chosen = pick?.row === row.id ? pick.index : -1;
            return (
              <div key={row.id}>
                <div className="recess overflow-x-auto overscroll-x-contain px-3 pt-6">
                  {photos
                    ? <PhotoRow row={row} chosen={chosen} onChoose={i => choose(row.id, i)} say={say} />
                    : <DrawnRow row={row} chosen={chosen} delay={i * 120} onChoose={i => choose(row.id, i)} />}
                </div>
                <div className="board -mx-1 flex items-center justify-between gap-2.5 px-3 py-[5px] text-[#fbf0da]">
                  <span className="font-serif leading-[1.15] text-balance">Row {row.shelf}, {plural(row.books.length, "book")}</span>
                  <RemoveRow onRemove={() => onRemove(row)} />
                </div>
                {row.books[chosen] && (
                  <Card key={chosen} row={row} index={chosen} onClose={() => choose(row.id, chosen)}
                    onEdit={book => put(row, row.books.with(chosen, book))}
                    onRemove={() => put(row, row.books.toSpliced(chosen, 1), null)} />
                )}
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}

// Asks for a second tap within four seconds.
function RemoveRow({ onRemove }: { onRemove: () => void }) {
  const [sure, setSure] = useState(false);
  useEffect(() => {
    if (!sure) return;
    const timer = setTimeout(() => setSure(false), 4000);
    return () => clearTimeout(timer);
  }, [sure]);
  return (
    <button type="button" className="min-h-11 p-1 text-[15px]/[1.2] font-semibold underline" onClick={() => sure ? onRemove() : setSure(true)}>
      {sure ? "Tap again to remove" : "Remove row"}
    </button>
  );
}

interface RowProps { row: Row; chosen: number; onChoose: (index: number) => void }
const spoken = (b: Book) => listed(b.title, b.author);
const between = (low: number, v: number, high: number) => Math.min(high, Math.max(low, v));

/* The row as leather spines, with books that lie flat in stacks */
function DrawnRow({ row, chosen, delay, onChoose }: RowProps & { delay: number }) {
  const groups: { flat: boolean; items: [Book, number][] }[] = [];
  row.books.forEach((b, i) => {
    const last = groups.at(-1), below = last?.flat && last.items.at(-1)![0];
    if (isFlat(b) && below && b.x0! <= below.x1! && b.x1! >= below.x0!) last.items.push([b, i]);
    else groups.push({ flat: isFlat(b), items: [[b, i]] });
  });
  const spine = ([b, i]: [Book, number], flat: boolean) => {
    const h = hash(b.title);
    const size = flat ? { height: 22 + h % 8 } : {
      width: Math.round(hasPlace(b) ? between(25, (b.x1! - b.x0!) * 1000, 62) : 27 + h % 18),
      height: Math.round(hasHeight(b) ? between(108, (b.y1! - b.y0!) * 165, 158) : 118 + h % 38),
    };
    return (
      <button key={i} type="button" data-book aria-label={spoken(b)} aria-expanded={i === chosen} onClick={() => onChoose(i)}
        className={`spine flex-none text-[#f3dfae] ${flat ? "flat w-full" : ""}`}
        style={{ ...size, backgroundColor: leather(b), animationDelay: `${Math.min(1400, delay + i * 35)}ms` }}>
        <span className={`absolute flex items-center font-serif text-[13px]/none font-bold ${flat ? "inset-x-3.5 inset-y-0" : "top-4 right-0 bottom-4 left-0 [writing-mode:vertical-rl]"}`}>
          <span className={`truncate ${flat ? "max-w-full" : "max-h-full"}`}>{b.title}</span>
        </span>
      </button>
    );
  };
  return (
    <div className="flex h-[178px] min-w-min items-end gap-px">
      {groups.map(g => g.flat
        ? <div key={g.items[0][1]} className="flex w-[150px] flex-none flex-col justify-end gap-px">{g.items.map(b => spine(b, true))}</div>
        : spine(g.items[0], false))}
    </div>
  );
}

/* The row's photo, with a frame to tap around each book */
function PhotoRow({ row, chosen, onChoose, say }: RowProps & { say: (text: string) => void }) {
  const [url, setUrl] = useState<string>();
  const { photo } = row;
  useEffect(() => {
    if (!photo) return;
    let gone = false;
    api.photoUrl(photo).then(u => { if (!gone) setUrl(u); }, () => { if (!gone) say("Couldn’t load the photo. Check your connection."); });
    return () => { gone = true; };
  }, [photo, say]);
  if (!photo) return <p className="h-[178px] pt-[70px] text-[#e9d9b8]">No photo was stored for this row.</p>;
  return (
    <div className="relative inline-block h-[178px] align-bottom">
      <img src={url} alt={`Photo of row ${row.shelf}`} className="h-[178px] max-w-none" />
      {row.books.map((b, i) => hasPlace(b) && (
        <button key={i} type="button" data-book aria-label={spoken(b)} aria-expanded={i === chosen} onClick={() => onChoose(i)}
          className="absolute rounded-[3px] border border-[#f2d79566] aria-expanded:border-3 aria-expanded:border-gold aria-expanded:shadow-[0_0_0_2px_#000a]"
          style={{ left: pct(b.x0!), width: pct(b.x1! - b.x0!), ...(hasHeight(b) ? { top: pct(b.y0!), height: pct(b.y1! - b.y0!) } : { top: 0, height: "100%" }) }} />
      ))}
    </div>
  );
}
const pct = (v: number) => `${v * 100}%`;

/* The chosen book */
interface CardProps { row: Row; index: number; onClose: () => void; onEdit: (book: Book) => Promise<boolean>; onRemove: () => void }
function Card({ row, index, onClose, onEdit, onRemove }: CardProps) {
  const book = row.books[index], [editing, setEditing] = useState(false), box = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => { box.current?.scrollIntoView({ block: "nearest" }); }, []);
  return (
    <div ref={box} className="mt-2.5 mb-1.5 bg-paper p-4 shadow-[0_3px_8px_#0007]">
      {editing
        ? <EditBook book={book} onRemove={onRemove} onSave={async b => { if (await onEdit(b)) setEditing(false); }} />
        : (
          <div className="text-mute">
            {book.cover && <Cover key={book.cover} id={book.cover} className="float-right mb-2.5 ml-3.5 h-auto w-[84px]" />}
            <h3 className="text-ink">{book.title}</h3>
            <p>{listed(book.author || "Unknown author", book.year, book.category)}</p>
            <p>Bookshelf {row.bookcase}, row {row.shelf}, book {index + 1} from the left</p>
            {book.ol && <p><a href={recordUrl(book.ol)} target="_blank" rel="noopener" className="underline">Open Library record</a></p>}
            <Buttons className="clear-both mt-3 text-ink"><Button onClick={() => setEditing(true)}>Edit</Button><Button onClick={onClose}>Close</Button></Buttons>
          </div>
        )}
    </div>
  );
}

function EditBook({ book, onSave, onRemove }: { book: Book; onSave: (book: Book) => void; onRemove: () => void }) {
  const [text, setText] = useState({ title: book.title, author: book.author ?? "", category: book.category ?? "" });
  const title = useRef<HTMLInputElement>(null);
  const save = () => {
    if (text.title.trim()) onSave(editBook(book, { ...text, title: text.title.trim(), author: text.author.trim() }));
    else title.current?.focus();
  };
  return (
    <>
      <Field label="Title"><Input ref={title} value={text.title} onChange={e => setText({ ...text, title: e.target.value })} /></Field>
      <Field label="Author"><Input value={text.author} onChange={e => setText({ ...text, author: e.target.value })} /></Field>
      <Field label="Category"><CategorySelect value={text.category} onChange={e => setText({ ...text, category: e.target.value })} /></Field>
      <Buttons><Button onClick={onRemove}>Remove book</Button><Button look="go" onClick={save}>Save changes</Button></Buttons>
    </>
  );
}
