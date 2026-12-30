import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { api } from "../api.ts";
import { asked, countBooks, editBook, hasHeight, hasPlace, hash, isFlat, leather, listed, nameOf, plural, rowsIn, size as sizeOf, spoken, type Row } from "../books.ts";
import { sharedRows } from "../export.ts";
import { canEdit, status } from "../sharing.ts";
import type { Book, SharedLibrary, Sharing, Shelf, Shelves } from "../types.ts";
import { Authors } from "./Authors.tsx";
import { Download } from "./Download.tsx";
import { Edges, outlined, tapped } from "./Outline.tsx";
import { Bar, Button, Buttons, CategorySelect, Cover, Field, Input, Panel, RecordLink, Toggle, toTop, UnclearMark } from "./ui.tsx";

export interface Pick { row: string; index: number }
export interface LibraryState { room: string; bookcase: number; pick: Pick | null; from?: string } // from: the id of a library someone shared

interface Props {
  shelves: Shelves; // the user's own rows, or those of the shared library
  name: string;
  shared?: SharedLibrary; // set when it is someone else's
  keep?: ReactNode; // for a visitor with a public link: what they can do with the library
  sharing?: Sharing;
  state: LibraryState;
  photos: boolean;
  onState: (state: LibraryState) => void;
  onPhotos: (photos: boolean) => void;
  onHome?: () => void; // a visitor has nowhere to go back to
  onSave: (id: string, shelf: Shelf) => Promise<boolean>; // false if it couldn't, having said why
  onRemove: (row: Row) => void;
  onShare: () => void;
  onLeave: () => void;
  onEnd: () => void;
  say: (text: string) => void;
}

// The bookshelves of the open library, and the one being shown.
function open({ room, bookcase }: LibraryState, shelves: Shelves) {
  const rows = rowsIn(shelves, room), cases = [...new Set(rows.map(s => s.bookcase))];
  return { rows, cases, bookcase: cases.includes(bookcase) ? bookcase : cases[0] };
}

// Where there is room, the bookshelves stand side by side when they show photos. Two are seen at once, and more are scrolled to.
const broad = matchMedia("(min-width: 1000px) and (min-height: 501px)");
const watchBroad = (changed: () => void) => { broad.addEventListener("change", changed); return () => broad.removeEventListener("change", changed); };
function useBeside(photos: boolean, cases: number[]) {
  const room = useSyncExternalStore(watchBroad, () => broad.matches), beside = room && photos && cases.length > 1;
  return { beside, choice: cases.length > (beside ? 2 : 1) }; // choice: some are out of sight, so there are buttons to choose one
}

/* The way back, and what to show. The bookshelves have a row of their own on a phone, and sit beside the name where there is room. */
export function LibraryBar({ shelves, name, shared, state, photos, onState, onPhotos, onHome }: Omit<Props, "sharing" | "keep" | "onSave" | "onRemove" | "onShare" | "onLeave" | "onEnd" | "say">) {
  const { rows, cases, bookcase } = open(state, shelves), { choice } = useBeside(photos && (!shared || shared.photos), cases);
  return (
    <Bar className="flex flex-wrap items-center gap-x-4 gap-y-2.5 pb-2.5 sm:flex-nowrap sm:gap-x-7">
      {/* The whole of this corner leads back, not only its small lettering. */}
      <div className="relative max-sm:flex-1 sm:max-w-1/3 sm:flex-none">
        {onHome
          ? <button type="button" onClick={onHome} className="block max-w-full truncate text-[13px]/[17px] font-semibold text-mute after:absolute after:inset-0">‹ All libraries{shared && ` · ${shared.owner}`}</button>
          : <p className="truncate text-[13px]/[17px] font-semibold text-mute">A library shared by {shared?.owner}</p>}
        <h2 className="truncate text-[20px]/[25px]">{name}</h2>
      </div>
      {choice && (
        <div className="-m-1 flex gap-2 overflow-x-auto p-1 max-sm:order-1 max-sm:basis-[calc(100%+8px)]">
          {cases.map(c => (
            <Button key={c} aria-pressed={c === bookcase} onClick={() => { onState({ ...state, bookcase: c, pick: null }); toTop(); }}
              className="h-[38px] min-h-0! flex-none py-0! aria-pressed:border-deep aria-pressed:bg-oak aria-pressed:text-ivory">Bookshelf {c}</Button>
          ))}
        </div>
      )}
      {rows.length > 0 && (!shared || shared.photos) && <Toggle value={photos ? "photos" : "drawn"} options={{ drawn: "Drawn", photos: "Photos" }} onPick={v => onPhotos(v === "photos")} />}
    </Bar>
  );
}

/* Library > bookshelf > row */
export function Library({ shelves, shared, sharing, keep, state, photos, onState, onSave, onRemove, onShare, onLeave, onEnd, say }: Omit<Props, "name" | "onPhotos" | "onHome">) {
  const { pick } = state, { rows, cases, bookcase } = open(state, shelves), pictured = photos && (!shared || shared.photos);
  const { beside, choice } = useBeside(pictured, cases);
  const list = useRef<HTMLDivElement>(null), arrived = useRef(pick);
  // The chosen bookshelf is brought into sight. Scrolled out of it, the nearest one in sight is chosen instead.
  const inSight = (el: Element) => { const s = list.current!.getBoundingClientRect(), c = el.getBoundingClientRect(); return c.left > s.left - 1 && c.right < s.right + 1; };
  useLayoutEffect(() => {
    const el = list.current, chosen = el?.querySelector<HTMLElement>(`[data-case="${bookcase}"]`);
    if (el && chosen && beside && !inSight(chosen)) el.scrollLeft += chosen.getBoundingClientRect().left - el.getBoundingClientRect().left - 8;
  }, [bookcase, beside]);
  const scrolled = () => {
    if (!beside || !choice) return;
    const seen = [...list.current!.querySelectorAll<HTMLElement>("[data-case]")].filter(inSight).map(el => +el.dataset.case!);
    if (seen.length && !seen.includes(bookcase)) onState({ ...state, bookcase: seen[0] > bookcase ? seen[0] : seen.at(-1)! });
  };
  // A book opened from the catalogue is brought into the middle of the screen.
  useEffect(() => {
    if (!arrived.current) return;
    const frame = requestAnimationFrame(() => list.current?.querySelector("[data-book][aria-expanded=true]")?.scrollIntoView({ block: "center", inline: "center" }));
    return () => cancelAnimationFrame(frame);
  }, []);
  const fixed = !!shared && !canEdit(shared), [downloading, setDownloading] = useState(false);

  const choose = (row: Row, index: number) => onState({ ...state, bookcase: row.bookcase, pick: pick?.row === row.id && pick.index === index ? null : { row: row.id, index } });
  const put = async (row: Row, books: Book[], after = pick) => {
    const { id, ...shelf } = row;
    const saved = await onSave(id, { ...shelf, books });
    if (saved) onState({ ...state, bookcase: row.bookcase, pick: after });
    return saved;
  };
  return (
    <section>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[15px]/[1.4] text-mute">
        <p className="mr-auto">{plural(countBooks(rows), "book")}. {shared ? fixed ? "You can look, not change." : "You can edit." : `${status(sharing)}.`}</p>
        {!shared && sharing && <Button className="h-[38px] min-h-0! flex-none py-0! text-ink" onClick={onShare}>Share</Button>}
        {countBooks(rows) > 0 && <Button aria-expanded={downloading} className="h-[38px] min-h-0! flex-none py-0! text-ink aria-expanded:border-deep aria-expanded:bg-oak aria-expanded:text-ivory" onClick={() => setDownloading(!downloading)}>Download</Button>}
        {shared && <div className="max-sm:basis-full">{keep ?? <Leave onLeave={onLeave} />}</div>}
      </div>
      {downloading && <Download className="mt-3" rows={shared ? sharedRows(shared) : rows} name={rows[0]?.room ?? ""} />}
      {!rows.length ? (
        <Panel className="mt-3.5 text-center">
          <h3>Nothing on these shelves</h3>
          <p className="mt-1 text-mute">{fixed ? "Its owner hasn’t put any books here yet." : shared ? "Photograph a row to fill them." : "Someone who can edit this library removed its last row. Photograph a row to fill it, or bring one back under Recent changes."}</p>
          {!shared && <Button className="mt-4" onClick={onEnd}>Remove this library</Button>}
        </Panel>
      ) : (
        // More than two scroll sideways, with the edge of the next one showing. Then their boards can't stay in view, and the pressed button names the bookshelf.
        <div ref={list} onScroll={scrolled}
          className={`mt-3.5 ${beside ? "flex items-start gap-6" : ""} ${beside && choice ? "-mx-2 snap-x scroll-px-2 overflow-x-auto overscroll-x-contain px-2 pb-6" : ""}`}>
          {(beside ? cases : [bookcase]).map(shown => (
            <div key={beside ? shown : 0} data-case={shown} className={`case rounded-b-[3px] px-2.5 pb-2.5 sm:px-3.5 ${!beside ? pictured ? "roomy:mx-auto roomy:max-w-[640px]" : "" : choice ? "w-[calc(50%-32px)] flex-none snap-start" : "flex-1"}`}>
              <div className={`cornice ${choice ? "name-sideways" : "name"} -mx-[16px] grid h-[38px] place-items-center rounded-t-[3px] font-serif text-[15px] tracking-wide text-[#ecd08c] [text-shadow:0_-1px_#0009] sm:-mx-[22px]`}>Bookshelf {shown}</div>
              {rows.filter(s => s.bookcase === shown).map((row, i) => {
                const chosen = pick?.row === row.id ? pick.index : -1;
                return (
                  <div key={row.id}>
                    <div className="recess overflow-x-auto overscroll-x-contain px-2.5 pt-4">
                      {pictured
                        ? <PhotoRow shared={!!shared} row={row} chosen={chosen} onChoose={i => choose(row, i)} say={say} />
                        : <DrawnRow row={row} chosen={chosen} delay={i * 120} onChoose={i => choose(row, i)} />}
                    </div>
                    <div className="board relative -mx-1 flex h-[34px] items-center justify-between px-2.5 text-[#f3e6cd]">
                      <span className="text-sm font-semibold">Row {row.shelf}<span className="ml-2 font-normal opacity-75">{plural(row.books.length, "book")}</span></span>
                      {!fixed && <RemoveRow onRemove={() => onRemove(row)} />}
                    </div>
                    {row.books[chosen] && (
                      <Card key={chosen} fixed={fixed} row={row} index={chosen} onClose={() => choose(row, chosen)}
                        onEdit={book => put(row, row.books.with(chosen, book))}
                        onRemove={() => put(row, row.books.toSpliced(chosen, 1), null)} />
                    )}
                  </div>
                );
              })}
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

// Opens from the dots, then asks for a second tap. It closes again after four seconds.
function RemoveRow({ onRemove }: { onRemove: () => void }) {
  const [step, setStep] = useState<"closed" | "open" | "sure">("closed");
  useEffect(() => {
    if (step === "closed") return;
    const timer = setTimeout(() => setStep("closed"), 4000);
    return () => clearTimeout(timer);
  }, [step]);
  return (
    <button type="button" aria-label={step === "closed" ? "Row options" : undefined}
      className={`-my-2 min-h-11 min-w-11 ${step === "closed" ? "text-xl/none tracking-widest opacity-80" : "px-1 text-sm font-semibold underline"}`}
      onClick={() => step === "sure" ? onRemove() : setStep(step === "open" ? "sure" : "open")}>
      {{ closed: "⋯", open: "Remove row", sure: "Tap again to remove" }[step]}
    </button>
  );
}

// Taking a shared library off the list asks for a second tap too.
function Leave({ onLeave }: { onLeave: () => void }) {
  const [sure, setSure] = useState(false);
  useEffect(() => {
    if (!sure) return;
    const timer = setTimeout(() => setSure(false), 4000);
    return () => clearTimeout(timer);
  }, [sure]);
  return <button type="button" className="min-h-11 flex-none font-semibold text-ink underline underline-offset-3" onClick={() => sure ? onLeave() : setSure(true)}>{sure ? "Tap again to remove" : "Remove from my list"}</button>;
}

interface RowProps { row: Row; chosen: number; onChoose: (index: number) => void }
const between = (low: number, v: number, high: number) => Math.min(high, Math.max(low, v));

// A title too long for one line is set on two, broken at the space nearest its middle.
function lettering(title: string) {
  if (title.length < 16 || !title.includes(" ")) return [title];
  const gaps = [...title.matchAll(/ /g)].map(m => m.index), mid = title.length / 2;
  const at = gaps.reduce((a, b) => Math.abs(b - mid) < Math.abs(a - mid) ? b : a);
  return [title.slice(0, at), title.slice(at + 1)];
}

/* The row as leather spines, with books that lie flat in stacks */
function DrawnRow({ row, chosen, delay, onChoose }: RowProps & { delay: number }) {
  const groups: { flat: boolean; items: [Book, number][] }[] = [];
  row.books.forEach((b, i) => {
    const last = groups.at(-1), below = last?.flat && last.items.at(-1)![0];
    if (isFlat(b) && below && b.x0! <= below.x1! && b.x1! >= below.x0!) last.items.push([b, i]);
    else groups.push({ flat: isFlat(b), items: [[b, i]] });
  });
  const spine = ([b, i]: [Book, number], flat: boolean) => {
    const h = hash(b.title), name = nameOf(b), lines = flat ? [name] : lettering(name), long = Math.max(...lines.map(l => l.length)) > 18;
    const size = flat ? { height: 22 + h % 8 } : {
      width: Math.max(lines.length > 1 ? 34 : 0, Math.round(hasPlace(b) ? between(25, sizeOf(b).w * 1000, 62) : 27 + h % 18)),
      height: Math.round(hasHeight(b) ? between(126, sizeOf(b).h * 172, 168) : 132 + h % 34) + (long ? 14 : 0),
    };
    return (
      <button key={i} type="button" data-book aria-label={spoken(b)} aria-expanded={i === chosen} onClick={() => onChoose(i)}
        className={`spine flex-none text-[#f3dfae] ${flat ? "flat w-full" : ""}`}
        style={{ ...size, backgroundColor: leather(b), animationDelay: `${Math.min(1400, delay + i * 35)}ms` }}>
        <span className={`absolute flex items-center font-serif font-bold ${flat || lines.length < 2 ? "text-[13px]/[1.25]" : long ? "text-[10.5px]/[1.25]" : "text-[11.5px]/[1.2]"} ${flat ? "inset-x-3.5 inset-y-0" : "inset-x-0 inset-y-[15px] flex-col justify-center [writing-mode:vertical-rl]"}`}>
          {lines.map((l, k) => <span key={k} className={`truncate ${flat ? "max-w-full" : "shrink-0"}`} style={flat ? undefined : { maxHeight: size.height - 28 }}>{l}</span>)}
        </span>
      </button>
    );
  };
  return (
    <div className="flex h-[186px] min-w-min items-end gap-px">
      {groups.map(g => g.flat
        ? <div key={g.items[0][1]} className="flex w-[150px] flex-none flex-col justify-end gap-px">{g.items.map(b => spine(b, true))}</div>
        : spine(g.items[0], false))}
    </div>
  );
}

/* The row's photo, with a frame to tap around each book */
function PhotoRow({ row, shared, chosen, onChoose, say }: RowProps & { shared: boolean; say: (text: string) => void }) {
  const [url, setUrl] = useState<string>();
  const { photo } = row, ar = row.books.find(b => b.ar)?.ar;
  useEffect(() => {
    if (!photo) return;
    let gone = false, copy = "";
    (shared ? api.sharedPhotoUrl(photo).then(u => copy = u) : api.photoUrl(photo)).then(u => {
      if (gone) URL.revokeObjectURL(copy); else setUrl(u);
    }, () => { if (!gone) say("Couldn’t load the photo. Check your connection."); });
    return () => { gone = true; URL.revokeObjectURL(copy); };
  }, [photo, shared, say]);
  if (!photo) return <p className="h-[178px] pt-[70px] text-[#e9d9b8]">No photo was stored for this row.</p>;
  return (
    <div className="relative inline-block h-[178px] align-bottom roomy:block roomy:h-auto">
      {/* Its shape is known before it loads, so that nothing moves when it does. */}
      <img src={url} alt={`Photo of row ${row.shelf}`} style={{ aspectRatio: ar && `auto ${ar}` }} className="h-[178px] max-w-none roomy:h-auto roomy:w-full" />
      {row.books.map((b, i) => hasPlace(b) && (
        <button key={i} type="button" data-book aria-label={spoken(b)} aria-expanded={i === chosen} onClick={e => onChoose(tapped(e, row.books, i))}
          className="absolute rounded-[3px] border border-[#f2d79566] aria-expanded:border-3 aria-expanded:border-gold aria-expanded:shadow-[0_0_0_2px_#000a]"
          style={outlined(b)}>
          <Edges of={b} chosen={i === chosen} line={i === chosen ? "stroke-gold" : "stroke-[#f2d79566]"} />
        </button>
      ))}
    </div>
  );
}

/* The chosen book */
interface CardProps { fixed: boolean; row: Row; index: number; onClose: () => void; onEdit: (book: Book) => Promise<boolean>; onRemove: () => void }
function Card({ fixed, row, index, onClose, onEdit, onRemove }: CardProps) {
  const book = row.books[index], [editing, setEditing] = useState(false), box = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => { box.current?.scrollIntoView({ block: "nearest" }); }, []);
  return (
    <div ref={box} className="relative clear my-2 rounded-[4px] border-t-3 border-gold bg-paper p-4 shadow-[0_2px_8px_#0006]">
      {editing
        ? <EditBook book={book} onRemove={onRemove} onSave={async b => { if (await onEdit(b)) setEditing(false); }} />
        : (
          <div className="text-mute">
            <Cover of={book} className="float-right mb-2.5 ml-3.5 h-auto w-[84px]" />
            <button type="button" aria-label="Close" onClick={onClose} className="absolute top-1 right-1 grid size-11 place-items-center text-2xl/none text-mute">×</button>
            <h3 className="mb-1 pr-10 text-ink">{nameOf(book)}</h3>
            <p>{listed(book.author || "Unknown author", book.year, book.category)}</p>
            {book.unclear && <UnclearMark className="my-1.5 block" />}
            <p>Bookshelf {row.bookcase}, row {row.shelf}, book {index + 1} from the left</p>
            <RecordLink of={book} className="underline" />
            {!fixed && <button type="button" className="-mb-2 block min-h-11 font-semibold text-ink underline underline-offset-3" onClick={() => setEditing(true)}>Edit details</button>}
          </div>
        )}
    </div>
  );
}

export function EditBook({ book, onSave, onRemove }: { book: Book; onSave: (book: Book) => void; onRemove: () => void }) {
  const [text, setText] = useState({ title: book.title, author: book.author ?? "", category: book.category ?? "" }), [ticked, setTicked] = useState<boolean>();
  const field = useRef<HTMLInputElement>(null);
  // Typing another title or author suggests that it could be read. The box says so, and can be ticked again.
  const unclear = !!book.unclear && (ticked ?? (!text.title.trim() || asked(text) === asked(book)));
  const save = () => {
    const title = text.title.trim(), author = text.author.trim();
    if (title || unclear) onSave(editBook(book, { ...text, unclear, title, author }));
    else field.current?.focus();
  };
  return (
    <div className="grid gap-3">
      <Field label="Title"><Input autoCapitalize="words" ref={field} value={text.title} onChange={e => setText({ ...text, title: e.target.value })} /></Field>
      <Authors value={text.author} onChange={author => setText({ ...text, author })} />
      <Field label="Category"><CategorySelect value={text.category} onChange={e => setText({ ...text, category: e.target.value })} /></Field>
      {book.unclear && (
        <label className="flex min-h-11 items-center gap-3 text-ink">
          <input type="checkbox" checked={unclear} onChange={e => setTicked(e.target.checked)} className="size-5 flex-none accent-(--color-green)" />
          Keep it marked as unclear
        </label>
      )}
      <Buttons><Button onClick={onRemove}>Remove book</Button><Button look="go" onClick={save}>Save changes</Button></Buttons>
    </div>
  );
}
