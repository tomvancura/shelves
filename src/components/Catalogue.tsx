// Every book as one dense list, like a telephone directory: what it is called, who wrote it, and its number on the shelves.
import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type PointerEvent } from "react";
import { byline, familyName, filedName } from "../authors.ts";
import { arrange, entryKey, filedTitle, listed, movedTo, nameOf, norm, rowsIn, shortNames, writer, type Arrangement, type Entry } from "../books.ts";
import { toggled } from "../checkout.ts";
import { canEdit } from "../sharing.ts";
import type { Book, Shelf, Shelves } from "../types.ts";
import { EditBook } from "./Library.tsx";
import { Locator } from "./Locator.tsx";
import { Button, Cover, OutNote, RecordLink, UnclearMark } from "./ui.tsx";

export interface Actions {
  me: string; // who a book is checked out by
  onBook: (next: (book: string | null) => string | null) => void; // opens a book in the list, or closes it
  onShelf: (entry: Entry) => void; // shows it in its bookshelf
  onSave: (id: string, shelf: Shelf, library?: string) => Promise<boolean>; // false if it couldn't, having said why
}
interface Props extends Actions {
  found: Entry[];
  shelves: Shelves; // the user's own
  searching: boolean;
  nothing: string; // what to say when the list is empty
  by: Arrangement;
  open: string | null; // the open book, by its entryKey. Empty once the only one found has been closed by hand
}

const CLOSED = "";
// How many columns there is room for.
const two = matchMedia("(min-width: 800px)"), three = matchMedia("(min-width: 1100px)");
const watch = (changed: () => void) => { for (const m of [two, three]) m.addEventListener("change", changed); return () => { for (const m of [two, three]) m.removeEventListener("change", changed); }; };
const useColumns = () => useSyncExternalStore(watch, () => three.matches ? 3 : two.matches ? 2 : 1);
// Down the first column, then the next. Opening a book then only moves what is below it.
const split = <T,>(list: T[], n: number) => { const each = Math.ceil(list.length / n); return Array.from({ length: n }, (_, i) => list.slice(i * each, (i + 1) * each)); };

export function Catalogue({ found, shelves, searching, nothing, by, open, onBook, ...actions }: Props) {
  const list = useRef<HTMLDivElement>(null), columns = useColumns(), groups = arrange(found, by);
  const rooms = [...new Map(found.map(e => [norm(e.row.room), e.row.room])).values()].sort((a, b) => a.localeCompare(b)), codes = shortNames(rooms);
  const only = searching && found.length === 1 && open === null ? entryKey(found[0]) : null, shown = open ?? only;
  const lettered = by === "title" || by === "author", letters = groups.map(([h]) => h).filter(h => [...h].length === 1);
  // Coming back from the bookshelf, the book that was open is still open, and in the middle of the screen.
  useEffect(() => {
    const frame = requestAnimationFrame(() => list.current?.querySelector("[aria-expanded=true]")?.scrollIntoView({ block: "center" }));
    return () => cancelAnimationFrame(frame);
  }, []);
  if (!found.length) return <p className="py-4 text-mute">{nothing}</p>;
  const rail = lettered && !searching && letters.length > 5 && found.length > 30;
  return (
    <div ref={list} className={rail ? "max-[799px]:mr-5 min-[800px]:mr-8" : ""}>
      {rooms.length > 1 && <p className="mb-1 text-sm/[1.5] text-mute">{rooms.map((r, i) => <span key={r}>{i > 0 && ", "}<b className="font-semibold text-ink">{codes.get(norm(r))}</b> {r}</span>)}</p>}
      {groups.map(([heading, entries]) => {
        const big = [...heading].length === 1;
        return (
          <section key={heading} data-heading={heading} className={`border-b border-line pb-2.5 last:border-0 ${big ? "min-[800px]:flex" : ""}`}>
            <h3 className={`text-brass-ink max-[799px]:sticky max-[799px]:top-0 max-[799px]:z-3 max-[799px]:bg-stone ${big ? "pt-2 text-[32px]/[40px] min-[800px]:w-[72px] min-[800px]:flex-none min-[800px]:pt-3.5 min-[800px]:text-[40px]/[1]" : "pt-4 pb-1.5 text-[20px]/[1.2]"}`}>{heading}</h3>
            <div className="grid flex-1 items-start gap-x-10 min-[800px]:pt-2" style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}>
              {split(entries, columns).map((part, i) => part.length > 0 && (
                <div key={i}>
                  {part.map(e => {
                    const key = entryKey(e), at = key === shown;
                    return (
                      <div key={key} className="clear">
                        <Line entry={e} by={by} code={rooms.length > 1 ? codes.get(norm(e.row.room)) : undefined} me={actions.me} open={at} onClick={() => onBook(() => at ? CLOSED : key)} />
                        {at && <Details entry={e} shelves={shelves} onBook={onBook} {...actions} />}
                      </div>
                    );
                  })}
                </div>
              ))}
            </div>
          </section>
        );
      })}
      {rail && <Letters all={letters} list={list} />}
    </div>
  );
}

/* One book: its name and writer, dots, and its number: bookshelf, row, place in the row */
function Line({ entry, by, code, me, open, onClick }: { entry: Entry; by: Arrangement; code?: string; me: string; open: boolean; onClick: () => void }) {
  const { book, row, index, library } = entry, name = writer(entry), author = by === "author" && name, out = book.out;
  return (
    <button type="button" aria-expanded={open} onClick={onClick} className="group flex min-h-[38px] w-full items-baseline py-[7px] text-left text-base/[1.3] hover:text-brass-ink min-[800px]:min-h-0 min-[800px]:py-[5px]">
      <span className="max-w-[78%] wrap-anywhere">
        <b className={`font-semibold ${out ? "line-through decoration-1" : ""}`}>{author ? filedName(name) : filedTitle(book)}</b>
        <span className="text-mute">{author ? ` ${nameOf(book)}` : name && ` ${familyName(name)}`}{library && by !== "owner" && `, ${library.owner}’s`}{book.unclear && book.title && ", unclear"}</span>
        {out && <span className="text-warn">{out.by ? `, with ${out.by === me ? "you" : out.by}` : ", on loan"}</span>}
      </span>
      <span aria-hidden="true" className="mx-1.5 min-w-4 flex-1 -translate-y-[3px] border-b-2 border-dotted border-line" />
      <span className={`flex-none font-semibold tabular-nums ${out ? "text-mute" : ""}`} aria-label={`${row.room}, bookshelf ${row.bookcase}, row ${row.shelf}, book ${index + 1}`}>{code && <span className="mr-1.5 text-sm text-mute">{code}</span>}{row.bookcase}.{row.shelf}.{index + 1}</span>
    </button>
  );
}

/* What unfolds under a book: where it is, and what can be done with it */
function Details({ entry, shelves, me, onBook, onShelf, onSave }: Actions & { entry: Entry; shelves: Shelves }) {
  const { book, row, index, library } = entry, [editing, setEditing] = useState(false), [busy, setBusy] = useState(false), box = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => { box.current?.scrollIntoView({ block: "nearest" }); }, [editing]);
  const edit = !library || canEdit(library), rows = rowsIn(library?.shelves ?? shelves, norm(row.room));
  const put = async (books: Book[], after: string | null) => {
    const { id, ...shelf } = row;
    setBusy(true);
    const saved = await onSave(id, { ...shelf, books }, library?.id);
    setBusy(false);
    if (!saved) return;
    setEditing(false);
    onBook(now => now === null || now === entryKey(entry) ? after : now); // another may have been opened meanwhile
  };
  const number = (name: string, n: number) => <div><dt className="text-[13px]/[1.2] text-mute">{name}</dt><dd className="mt-1 font-serif text-[44px]/[1] font-bold">{n}</dd></div>;
  return (
    <div ref={box} className="clear my-1.5 scroll-mb-3 rounded-[10px] border border-line border-t-3 border-t-brass bg-paper p-4 text-[15px]/[1.45] text-mute shadow-[0_4px_14px_#0000001f]">
      {editing
        ? <EditBook book={book} onRemove={() => put(row.books.toSpliced(index, 1), null)} onSave={b => put(row.books.with(index, b), entryKey(movedTo(entry, b)))} />
        : <>
          <div className="flex gap-4">
            <div className="flex-1">
              <h4 className="font-serif text-[19px]/[1.25] font-bold text-balance text-ink">{nameOf(book)}</h4>
              <p className="mt-1">{listed(byline(book) || "Unknown author", book.year, book.category)}</p>
              {book.unclear && <UnclearMark className="my-1.5 block" />}
              <OutNote of={book} />
              <RecordLink of={book} className="underline underline-offset-3" />
            </div>
            <Cover of={book} className="h-auto w-[72px] flex-none self-start" />
          </div>
          <p className="mt-3.5 font-semibold text-ink">{row.room}{library && `, ${library.owner}’s`}</p>
          <div className="mt-1.5 flex items-end justify-between gap-4">
            <dl className="flex gap-5 text-ink">{number("Bookshelf", row.bookcase)}{number("Row", row.shelf)}{number("Book", index + 1)}</dl>
            <Locator rows={rows} row={row} index={index} className="w-[92px]" />
          </div>
          <div className="mt-4 flex flex-wrap gap-2.5 *:flex-[1_1_120px]">
            <Button className="text-ink" onClick={() => onShelf(entry)}>Show on shelf</Button>
            {edit && <Button look="go" disabled={busy} onClick={() => put(row.books.with(index, toggled(book, me)), entryKey(entry))}>{book.out ? "Return" : "Borrow"}</Button>}
          </div>
          {edit && <Button look="link" className="-mb-2 text-[15px]! text-ink" onClick={() => setEditing(true)}>Edit details</Button>}
        </>}
    </div>
  );
}

/* The letters along the right edge. Slid along, the list follows, and the letter shows large in the middle of the screen. */
function Letters({ all, list }: { all: string[]; list: { current: HTMLElement | null } }) {
  const [place, setPlace] = useState<{ top: number; bottom: number; right: number } | null>(null), [at, setAt] = useState<string | null>(null), timer = useRef(0), held = useRef(false);
  useEffect(() => {
    const main = list.current!.closest("main")!;
    const measure = () => {
      const r = main.getBoundingClientRect(), fits = r.top >= 0 && r.bottom <= innerHeight + 1 && r.height > 260; // not where the whole page scrolls
      setPlace(fits ? { top: r.top + 8, bottom: innerHeight - r.bottom + 8, right: innerWidth - r.left - main.clientWidth } : null);
    };
    const observer = new ResizeObserver(measure);
    observer.observe(main);
    return () => { observer.disconnect(); clearTimeout(timer.current); };
  }, [list]);
  const slide = (e: PointerEvent<HTMLElement>) => {
    const r = e.currentTarget.getBoundingClientRect(), to = all[Math.max(0, Math.min(all.length - 1, Math.floor((e.clientY - r.top) / r.height * all.length)))];
    const main = list.current!.closest("main")!, section = list.current!.querySelector(`[data-heading="${CSS.escape(to)}"]`);
    if (section) main.scrollTop += section.getBoundingClientRect().top - main.getBoundingClientRect().top;
    setAt(to);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setAt(null), 500) as unknown as number;
  };
  if (!place) return null;
  return <>
    {/* A screen reader has the headings instead. */}
    <div aria-hidden="true" style={place} className="letters fixed z-4 flex w-8 cursor-ns-resize touch-none flex-col select-none min-[800px]:w-11"
      onPointerDown={e => { held.current = true; e.currentTarget.setPointerCapture(e.pointerId); slide(e); }} onPointerMove={e => { if (held.current) slide(e); }}
      onPointerUp={() => { held.current = false; }} onPointerCancel={() => { held.current = false; }}>
      {all.map(l => <span key={l} className={`grid flex-1 place-items-center text-[13px]/[1] font-semibold ${l === at ? "text-ink" : "text-brass-ink"}`}>{l}</span>)}
    </div>
    {/* A new element for each letter. Given another letter, Safari leaves parts of the last one around it. */}
    {at && <div key={at} aria-hidden="true" className="pointer-events-none fixed top-1/2 left-1/2 z-4 grid size-[150px] -translate-1/2 place-items-center overflow-hidden rounded-[16px] bg-green font-serif text-[96px]/[1.4] font-bold text-cream will-change-transform">{at}</div>}
  </>;
}
