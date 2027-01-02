// With a mouse, the book pointed at in a bookshelf is lit, and a label with its details follows the pointer.
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type MouseEvent, type PointerEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { byline } from "../authors.ts";
import { listed, nameOf, type Row } from "../books.ts";
import { labelAt, openedAt } from "../label.ts";
import { bookUnder } from "./Outline.tsx";
import { Cover, OutNote, UnclearMark } from "./ui.tsx";

export interface Pointed { row: string; index: number }

/* Holds the rows of books, each in an element with its id as data-row, and each book in a button with its place in the row as data-book.
   "card" is the opened book, where it goes over the photo: it takes the place of the label, and nothing else is pointed at until it is closed.
   "quiet": a book is open beside the bookshelf, so others light up without a label. */
export function Pointing({ rows, card, quiet, children }: { rows: Row[]; card?: ReactNode; quiet?: boolean; children: (pointed: Pointed | null) => ReactNode }) {
  const [pointed, setPointed] = useState<Pointed | null>(null), box = useRef<HTMLDivElement>(null), label = useRef<HTMLDivElement>(null), mouse = useRef<{ x: number; y: number } | null>(null), held = !!card;
  const [host, setHost] = useState<Element | null>(null); // known once this is on the page, which is before a book can be shown over it
  useLayoutEffect(() => setHost(box.current!.closest("dialog") ?? document.body), []);
  const row = rows.find(r => r.id === pointed?.row), book = pointed && row?.books[pointed.index];
  const place = useCallback(() => {
    const el = label.current;
    if (!el) return;
    let at = mouse.current;
    if (!at) { // opened without a pointer: beside the middle of the book
      const r = box.current!.querySelector("[data-book][aria-expanded=true]")?.getBoundingClientRect();
      at = r ? { x: r.x + r.width / 2, y: r.y + r.height / 2 } : { x: 0, y: 0 };
    }
    const { x, y } = (held ? openedAt : labelAt)(at, { w: el.offsetWidth, h: el.offsetHeight }, { w: innerWidth, h: innerHeight });
    el.style.transform = `translate(${x}px, ${y}px)`;
  }, [held]);
  useLayoutEffect(place);
  // The card grows when its book is edited, and the window can change too.
  useEffect(() => {
    if (!held || !host) return;
    const observer = new ResizeObserver(place);
    observer.observe(label.current!);
    addEventListener("resize", place);
    return () => { observer.disconnect(); removeEventListener("resize", place); };
  }, [held, host, place]);
  // What moves under a still mouse is no longer what it points at.
  useEffect(() => {
    if (!pointed) return;
    const end = () => setPointed(null);
    addEventListener("scroll", end, { capture: true, passive: true });
    return () => removeEventListener("scroll", end, true);
  }, [pointed]);

  const look = (e: PointerEvent<HTMLElement>) => {
    if (held) return;
    const button = e.pointerType === "mouse" && !e.buttons ? (e.target as Element).closest<HTMLElement>("[data-book]") : null;
    const id = button?.closest<HTMLElement>("[data-row]")?.dataset.row, at = rows.find(r => r.id === id);
    if (!button || !at) { setPointed(null); return; }
    const index = bookUnder(button, e, at.books, Number(button.dataset.book));
    mouse.current = { x: e.clientX, y: e.clientY };
    place();
    if (pointed?.row !== at.id || pointed.index !== index) setPointed({ row: at.id, index });
  };
  // Where a book is opened from. A key press has no place.
  const press = (e: MouseEvent<HTMLElement>) => {
    if (!(e.target as Element).closest("[data-book]")) return;
    mouse.current = e.detail ? { x: e.clientX, y: e.clientY } : null;
    setPointed(null);
  };
  return (
    <div ref={box} onPointerMove={look} onPointerDown={look} onPointerLeave={() => setPointed(null)} onClickCapture={card === undefined ? undefined : press}>
      {children(book && !held ? pointed : null)}
      {host && card && createPortal(
        <div ref={label} className="fixed top-0 left-0 z-10 max-h-[calc(100dvh-16px)] w-[360px] max-w-[calc(100vw-16px)] overflow-y-auto rounded-[5px] border border-line border-t-3 border-t-gold bg-paper p-3 shadow-[0_6px_20px_#0008]">{card}</div>,
        host)}
      {/* Outside the page's own layout, so nothing there can cut it off, but inside an open dialog, which covers all else. A screen reader has all of it from the book itself. */}
      {host && !held && !quiet && row && book && createPortal(
        <div ref={label} aria-hidden="true" className="pointer-events-none fixed top-0 left-0 z-10 flex w-max max-w-[340px] items-start gap-3 rounded-[5px] border border-line border-t-3 border-t-gold bg-paper p-3 text-sm/[1.35] text-mute shadow-[0_6px_20px_#0008]">
          <Cover of={book} className="h-[78px] w-[52px] flex-none" />
          <div>
            <p className="font-serif text-base/[1.2] font-bold text-balance text-ink">{nameOf(book)}</p>
            <p className="mt-1">{listed(byline(book) || "Unknown author", book.year)}</p>
            {book.category && <p>{book.category}</p>}
            <p>Row {row.shelf}, book {pointed!.index + 1} from the left</p>
            <OutNote of={book} className="mt-1" />
            {book.unclear && <UnclearMark className="mt-1.5 block" />}
          </div>
        </div>, host)}
    </div>
  );
}
