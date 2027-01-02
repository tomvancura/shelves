import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import { createPortal } from "react-dom";
import { asked, countBooks, editBook, hasHeight, hasPlace, hash, isFlat, leather, listed, nameOf, plural, rowsIn, size as sizeOf, spoken, type Row } from "../books.ts";
import { toggled } from "../checkout.ts";
import { sharedRows } from "../export.ts";
import { canEdit, status } from "../sharing.ts";
import type { Book, SharedLibrary, Sharing, Shelf, Shelves } from "../types.ts";
import { cardAt } from "../label.ts";
import { Authors } from "./Authors.tsx";
import { Download } from "./Download.tsx";
import { Locator } from "./Locator.tsx";
import { Edges, lamplit, outlined, tapped } from "./Outline.tsx";
import { Pointing, type Pointed } from "./Pointing.tsx";
import { Strip, useWide } from "./Strip.tsx";
import { usePhoto } from "./usePhoto.ts";
import { Bar, Button, Buttons, CategorySelect, Cover, Field, Input, OutNote, Panel, RecordLink, UnclearMark } from "./ui.tsx";

export interface Pick { row: string; index: number }
export interface LibraryState { room: string; bookcase: number; pick: Pick | null; from?: string; jump?: number } // from: the id of a library someone shared. jump: see Strip.tsx

interface Props {
  shelves: Shelves; // the user's own rows, or those of the shared library
  name: string;
  shared?: SharedLibrary; // set when it is someone else's
  keep?: ReactNode; // for a visitor with a public link: what they can do with the library
  sharing?: Sharing;
  state: LibraryState;
  onState: (state: LibraryState) => void;
  scan?: ReactNode; // checks a book out or in by its barcode
  onHome?: () => void; // a visitor has nowhere to go back to
  me: string; // who a book is checked out by
  onSave: (id: string, shelf: Shelf) => Promise<boolean>; // false if it couldn't, having said why
  onRemove: (row: Row) => void;
  onShare: () => void;
  onLeave: () => void;
  onEnd: () => void;
  say: (text: string) => void;
}

const TOUCHES = ["pointerdown", "touchstart", "wheel", "keydown"];

// Whether there are photos to show: some rows have none, and an owner can keep them to themselves.
export const hasPhotos = (rows: Row[], shared?: SharedLibrary) => (!shared || shared.photos) && rows.some(r => r.photo);

// The bookshelves of the open library, and the one being shown.
function open({ room, bookcase }: LibraryState, shelves: Shelves) {
  const rows = rowsIn(shelves, room), cases = [...new Set(rows.map(s => s.bookcase))];
  return { rows, cases, bookcase: cases.includes(bookcase) ? bookcase : cases[0] };
}

/* The way back, and what to do with the library */
export function LibraryBar({ name, shared, scan, back = "Libraries", onHome }: { name: string; shared?: SharedLibrary; scan?: ReactNode; back?: string; onHome?: () => void }) {
  return (
    <Bar className="flex items-center gap-x-4 pb-3">
      {/* The whole of this corner leads back, not only its small lettering. */}
      <div className="relative flex-1">
        {onHome
          ? <button type="button" onClick={onHome} className="block max-w-full truncate text-sm/[18px] font-semibold text-mute after:absolute after:inset-0">‹ {back}{shared && ` · ${shared.owner}`}</button>
          : <p className="truncate text-[13px]/[17px] font-semibold text-mute">A library shared by {shared?.owner}</p>}
        <h2 className="truncate text-[22px]/[30px] sm:text-[24px]/[30px]">{name}</h2>
      </div>
      {scan}
    </Bar>
  );
}

/* Library > bookshelf > row */
export function Library({ shelves, shared, sharing, keep, state, me, onState, onSave, onRemove, onShare, onLeave, onEnd, say }: Omit<Props, "name" | "scan" | "onHome">) {
  const { pick } = state, { rows, cases, bookcase } = open(state, shelves), pictured = hasPhotos(rows, shared);
  const list = useRef<HTMLDivElement>(null), sheet = useRef<HTMLDivElement>(null), clicked = useRef<number | null>(null), editing = useRef(false), calm = useRef(true);
  // The chosen book is brought to where its card doesn't cover it, or its row to the middle of what the card leaves free.
  const bring = useCallback((middle: boolean) => {
    const book = list.current?.querySelector("[data-book][aria-expanded=true]"), recess = book?.closest(".recess"), main = document.querySelector("main"), card = sheet.current;
    if (!book || !recess || !main) return;
    const own = book.getBoundingClientRect(), edge = recess.getBoundingClientRect(), r = recess.parentElement!.getBoundingClientRect(), m = main.getBoundingClientRect();
    if (middle || own.left < edge.left || own.right > edge.right) recess.scrollLeft += own.left + own.width / 2 - edge.left - edge.width / 2;
    const top = Math.max(0, m.top) + 10 + (list.current!.querySelector<HTMLElement>(".crown.name")?.offsetHeight ?? 0), across = !!card && card.offsetWidth > innerWidth * .9;
    const bottom = (across ? innerHeight - card.offsetHeight : Math.min(innerHeight, m.bottom)) - 6; // by its height, since it is still sliding in
    const by = r.height > bottom - top ? r.top - top : middle ? (r.top + r.bottom - top - bottom) / 2 : r.top < top ? r.top - top : Math.max(0, r.bottom - bottom);
    if (Math.abs(by) < 1) return;
    for (const el of [main, document.scrollingElement!]) el.scrollTo({ top: el.scrollTop + by, behavior: middle ? "instant" : "smooth" }); // a place and not a distance, which an iPhone can count from where the last screen was
  }, []);
  // One opened from elsewhere, such as the catalogue, is in the middle at once. It stays there while photos load around it, until something is touched.
  // At first also when the page is moved by itself: on an iPhone the last screen can still be gliding, or its keyboard closing.
  useEffect(() => {
    if (!pick) { calm.current = false; return; }
    const first = calm.current, el = list.current, again = () => bring(true), sizes = new ResizeObserver(again);
    const main = document.querySelector("main"), still = () => { main?.removeEventListener("scroll", again); removeEventListener("scroll", again); };
    const stop = () => { still(); clearTimeout(settled); sizes.disconnect(); el?.removeEventListener("load", again, true); removeEventListener("resize", again); for (const e of TOUCHES) removeEventListener(e, stop, true); };
    const frame = requestAnimationFrame(() => { bring(first); calm.current = false; });
    const settled = setTimeout(still, 1500);
    if (first && el) {
      sizes.observe(el);
      main?.addEventListener("scroll", again);
      addEventListener("scroll", again);
      addEventListener("resize", again);
      el.addEventListener("load", again, true);
      for (const e of TOUCHES) addEventListener(e, stop, true);
    }
    return () => { cancelAnimationFrame(frame); stop(); };
  }, [pick?.row, pick?.index, bring]);
  const fixed = !!shared && !canEdit(shared), [downloading, setDownloading] = useState(false);

  const choose = (row: Row, index: number) => onState({ ...state, bookcase: row.bookcase, pick: pick?.row === row.id && pick.index === index ? null : { row: row.id, index } });
  const put = async (row: Row, books: Book[], after = pick) => {
    const { id, ...shelf } = row;
    const saved = await onSave(id, { ...shelf, books });
    if (saved) onState({ ...state, bookcase: row.bookcase, pick: after });
    return saved;
  };
  const closeCard = () => onState({ ...state, pick: null });
  const several = cases.length > 1; // they then stand in a strip
  const [large, setLarge] = useState<string | null>(null), enlarged = pictured && rows.find(r => r.id === large && r.photo); // the row whose photo fills the screen
  const picked = enlarged && pick?.row === enlarged.id ? pick.index : -1;
  const card = (row: Row, index: number, over = false) => row.books[index] && (
    <Card key={`${row.id} ${index}`} over={over} rows={rows} onEditing={on => { editing.current = on; }} fixed={fixed} row={row} index={index} onClose={() => choose(row, index)}
      onCheck={() => put(row, row.books.with(index, toggled(row.books[index], me)))}
      onEdit={book => put(row, row.books.with(index, book))}
      onRemove={() => put(row, row.books.toSpliced(index, 1), null)} />
  );
  const shelf = (shown: number, pointed: Pointed | null) => (
    <Bookcase className={pictured && !several ? "roomy:mx-auto roomy:max-w-[640px]" : ""} rows={rows.filter(s => s.bookcase === shown)} bookcase={shown} stays={!several} pictured={pictured} shared={!!shared}
      pick={pick} pointed={pointed} onChoose={choose} onEnlarge={row => setLarge(row.id)} onRemove={fixed ? undefined : onRemove} say={say} />
  );
  const chosen = pick && !enlarged ? rows.find(r => r.id === pick.row) : undefined;
  return (
    // A tap beside the books puts the light back on.
    <section className={chosen ? "max-[799px]:pb-[56dvh] min-[800px]:pb-[30dvh]" : ""} onClick={e => { if (pick && !enlarged && !editing.current && !(e.target as Element).closest("button, a, label, input, select, dialog")) closeCard(); }}>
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
        <div ref={list} onClickCapture={e => { clicked.current = e.detail ? e.clientY : null; }} className={`mt-3.5 ${chosen?.books[pick!.index] ? "lamplight" : ""}`}>
          <Pointing rows={rows} quiet={!!chosen}>{pointed => several
            ? <Strip rows={rows} cases={cases} at={bookcase} jump={state.jump} photos={pictured} onMove={c => onState({ ...state, bookcase: c, pick: editing.current ? pick : null, jump: undefined })} onJump={c => onState({ ...state, bookcase: c, pick: editing.current ? pick : null, jump: Date.now() })}>{c => shelf(c, pointed)}</Strip>
            : shelf(bookcase, pointed)}</Pointing>
        </div>
      )}
      {chosen && card(chosen, pick!.index) && <Sheet ref={sheet} list={list} of={`${pick!.row} ${pick!.index}`} clicked={clicked} onClose={closeCard}>{card(chosen, pick!.index)}</Sheet>}
      {enlarged && (
        <Enlarged row={enlarged} card={card(enlarged, picked, true) || null} onBack={() => choose(enlarged, picked)} onClose={() => setLarge(null)}>{pointed =>
          <PhotoRow large shared={!!shared} row={enlarged} chosen={picked} lit={pointed?.index ?? -1} onChoose={i => choose(enlarged, i)} say={say} />
        }</Enlarged>
      )}
    </section>
  );
}

interface BookcaseProps {
  rows: Row[]; // those of this bookshelf
  bookcase: number;
  stays: boolean; // its number stays in view while its rows scroll. Not in a strip, which scrolls by itself
  pictured: boolean;
  shared: boolean;
  pick: Pick | null;
  pointed: Pointed | null;
  onChoose: (row: Row, index: number) => void;
  onEnlarge?: (row: Row) => void;
  onRemove?: (row: Row) => void;
  say: (text: string) => void;
  className?: string;
}
/* One bookshelf, with its number at the top. Also on the floor plan. */
export function Bookcase({ rows, bookcase, stays, pictured, shared, pick, pointed, onChoose, onEnlarge, onRemove, say, className = "" }: BookcaseProps) {
  return (
    <div className={`case rounded-[3px] px-[11px] sm:px-3.5 ${className}`}>
      <div className={`crown ${stays ? "name" : ""} -mx-[11px] grid h-[42px] place-items-center rounded-t-[3px] font-serif text-[16px] font-bold text-[#f0dcae] sm:-mx-3.5`}>Bookshelf {bookcase}</div>
      {rows.map((row, i) => {
        const chosen = pick?.row === row.id ? pick.index : -1, lit = pointed?.row === row.id ? pointed.index : -1, photo = pictured && row.photo;
        return (
          <div key={row.id} data-row={row.id}>
            <div className={`recess overflow-x-auto ${photo ? "" : "px-3 pt-3"}`}>
              {photo
                ? <PhotoRow shared={shared} row={row} chosen={chosen} lit={lit} onChoose={i => onChoose(row, i)} onEnlarge={onEnlarge && (() => onEnlarge(row))} say={say} />
                : <DrawnRow row={row} chosen={chosen} lit={lit} delay={i * 120} onChoose={i => onChoose(row, i)} />}
            </div>
            <div className="lip" />
            <div className="caption flex h-[38px] items-center gap-2 px-1 text-sm text-[#f3e6cd]">
              <span className="mr-auto font-semibold">Row {row.shelf}</span>
              <span className="flex-none">{plural(row.books.length, "book")}</span>
              {onRemove && <RemoveRow onRemove={() => onRemove(row)} />}
            </div>
          </div>
        );
      })}
    </div>
  );
}

/* The chosen book's card: along the bottom of a phone, or else beside the book, where it was clicked. The bookshelf behind it can still be used.
   "of" changes with the book, and "clicked" is how far down the window that was, or null if it was opened in another way. */
function Sheet({ ref, list, of, clicked, onClose, children }: { ref: RefObject<HTMLDivElement | null>; list: { current: HTMLElement | null }; of: string; clicked: { current: number | null }; onClose: () => void; children: ReactNode }) {
  const close = useRef(onClose);
  close.current = onClose;
  useLayoutEffect(() => {
    let beside: { left: number; right: number; y: number } | null = null;
    const find = () => {
      const r = list.current?.querySelector("[data-book][aria-expanded=true]")?.getBoundingClientRect();
      if (r) beside = { left: r.left, right: r.right, y: clicked.current ?? r.y + r.height / 2 };
      place();
    };
    const place = () => {
      const el = ref.current;
      if (!el) return;
      if (!broad.matches || !beside) { el.style.left = el.style.top = ""; return; }
      const { x, y } = cardAt(beside, beside.y, { w: el.offsetWidth, h: el.offsetHeight }, { w: document.documentElement.clientWidth, h: innerHeight });
      el.style.left = `${x}px`;
      el.style.top = `${y}px`;
    };
    const again = () => { clicked.current = null; find(); };
    find();
    // A book that wasn't clicked may first be scrolled to.
    const timer = clicked.current === null ? setTimeout(find, 60) : 0;
    const loaded = () => { if (clicked.current === null) requestAnimationFrame(find); }, el = list.current; // a photo, which can move the book
    el?.addEventListener("load", loaded, true);
    const observer = new ResizeObserver(place); // it grows when its book is edited
    observer.observe(ref.current!);
    addEventListener("resize", again);
    return () => { clearTimeout(timer); observer.disconnect(); el?.removeEventListener("load", loaded, true); removeEventListener("resize", again); };
  }, [ref, list, of, clicked]);
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (e.key === "Escape" && !document.querySelector("dialog[open]")) close.current(); };
    addEventListener("keydown", key);
    return () => removeEventListener("keydown", key);
  }, []);
  return createPortal(<div ref={ref} className="sheet">{children}</div>, document.body);
}
const broad = matchMedia("(min-width: 800px)"); // as .sheet in style.css

/* One row's photo over the whole window, with its books to point at as on the bookshelf. "card" is the opened book, which lies over the photo, and "onBack" closes only that. */
function Enlarged({ row, card, onBack, onClose, children }: { row: Row; card: ReactNode; onBack: () => void; onClose: () => void; children: (pointed: Pointed | null) => ReactNode }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => { if (!dialog.current!.open) dialog.current!.showModal(); }, []);
  return (
    <dialog ref={dialog} aria-labelledby="enlarged" onClose={onClose} onCancel={e => { if (card) { e.preventDefault(); onBack(); } }} onClick={e => { if (e.target === e.currentTarget) e.currentTarget.close(); }}
      className="case m-auto max-h-[96dvh] w-fit max-w-[96vw] overflow-y-auto rounded-[4px] text-ink backdrop:bg-[#120a05d9]">
      <div className="p-3.5 pt-0">
        <div className="flex h-[52px] items-center justify-between gap-6 text-[#f3e6cd]">
          <h2 id="enlarged" className="text-[19px]/[1.2] text-[#ecd08c]">Bookshelf {row.bookcase}, row {row.shelf}<span className="ml-3 font-sans text-[15px] font-normal text-[#f3e6cd] opacity-75">{plural(row.books.length, "book")}</span></h2>
          <button type="button" aria-label="Close" onClick={() => dialog.current!.close()} className="-mr-2 grid size-11 place-items-center text-3xl/none">×</button>
        </div>
        <Pointing rows={[row]} card={card}>{pointed => <div data-row={row.id}>{children(pointed)}</div>}</Pointing>
      </div>
    </dialog>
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
      className={`-my-2 min-h-11 flex-none ${step === "closed" ? "-mr-2.5 w-9 text-xl/none opacity-80" : "px-1 text-sm font-semibold underline"}`}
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

interface RowProps { row: Row; chosen: number; lit: number; onChoose: (index: number) => void } // lit: the book the mouse is on
const between = (low: number, v: number, high: number) => Math.min(high, Math.max(low, v));

// A title too long for one line is set on two, broken at the space nearest its middle.
function lettering(title: string) {
  if (title.length < 16 || !title.includes(" ")) return [title];
  const gaps = [...title.matchAll(/ /g)].map(m => m.index), mid = title.length / 2;
  const at = gaps.reduce((a, b) => Math.abs(b - mid) < Math.abs(a - mid) ? b : a);
  return [title.slice(0, at), title.slice(at + 1)];
}

/* The row as leather spines, with books that lie flat in stacks */
export function DrawnRow({ row, chosen, lit, delay, onChoose }: RowProps & { delay: number }) {
  const groups: { flat: boolean; items: [Book, number][] }[] = [];
  row.books.forEach((b, i) => {
    const last = groups.at(-1), below = last?.flat && last.items.at(-1)![0];
    if (isFlat(b) && below && b.x0! <= below.x1! && b.x1! >= below.x0!) last.items.push([b, i]);
    else groups.push({ flat: isFlat(b), items: [[b, i]] });
  });
  const spine = ([b, i]: [Book, number], flat: boolean) => {
    const h = hash(b.title), name = nameOf(b), lines = flat ? [name] : lettering(name), long = Math.max(...lines.map(l => l.length)) > 15;
    const size = flat ? { height: 22 + h % 8 } : {
      width: Math.max(lines.length > 1 ? 38 : 0, Math.round(hasPlace(b) ? between(30, sizeOf(b).w * 1200, 70) : 40 + h % 13)),
      height: Math.round(hasHeight(b) ? between(124, sizeOf(b).h * 165, 156) : 134 + h % 23) + (long ? 8 : 0),
    };
    return (
      <button key={i} type="button" data-book={i} aria-label={spoken(b)} aria-expanded={i === chosen} onClick={() => onChoose(i)}
        className={`spine flex-none text-[#f3dfae] ${i === lit ? "pointed" : ""} ${flat ? "flat w-full" : ""}`}
        style={{ ...size, backgroundColor: leather(b), animationDelay: `${Math.min(1400, delay + i * 35)}ms` }}>
        {b.out && <span className="absolute inset-0 bg-(--color-out)" />}
        <span className={`absolute flex items-center font-serif font-bold ${flat || lines.length < 2 ? name.length > 12 && !flat ? "text-[12px]/[1.25]" : "text-[13.5px]/[1.25]" : long ? "text-[11px]/[1.25]" : "text-[12.5px]/[1.2]"} ${flat ? "inset-x-3.5 inset-y-0" : "inset-x-0 inset-y-[15px] flex-col justify-center [writing-mode:vertical-rl]"}`}>
          {lines.map((l, k) => <span key={k} className={`truncate ${flat ? "max-w-full" : "shrink-0"}`} style={flat ? undefined : { maxHeight: size.height - 28 }}>{l}</span>)}
        </span>
      </button>
    );
  };
  return (
    <div className="flex h-[166px] min-w-min items-end gap-px">
      {groups.map(g => g.flat
        ? <div key={g.items[0][1]} className="flex w-[150px] flex-none flex-col justify-end gap-px">{g.items.map(b => spine(b, true))}</div>
        : spine(g.items[0], false))}
    </div>
  );
}

/* The photo of a row that has one, with a frame to tap around each book. "large" is for one that has the window to itself. */
export function PhotoRow({ row, shared, large, chosen, lit, onChoose, onEnlarge, say }: RowProps & { shared: boolean; large?: boolean; onEnlarge?: () => void; say: (text: string) => void }) {
  const { photo } = row, ar = row.books.find(b => b.ar)?.ar, box = useRef<HTMLDivElement>(null), wide = useWide();
  const snug = ar && ar < 1.9 ? "max-sm:w-full max-sm:h-auto" : ""; // on a phone, one that nearly fits is made to, so that a swipe on it moves the bookshelf
  const url = usePhoto(photo, shared, !!large, box, say);
  // As wide as the window allows, unless the photo would then be too tall for it.
  const fill = { width: `min(96vw - 30px, (96dvh - 70px) * ${ar ?? 2})` };
  const unplaced = row.books.some(b => !hasPlace(b));
  return <>
    <div ref={box} data-photo style={large ? fill : undefined} className={large ? "relative mx-auto max-w-full" : `group relative inline-block h-[178px] align-bottom roomy:block roomy:h-auto ${snug}`}>
      {/* Its shape is known before it loads, so that nothing moves when it does. */}
      <img src={url} alt={`Photo of row ${row.shelf}`} style={{ aspectRatio: ar && `auto ${ar}` }} draggable={false} className={large ? "block w-full" : `h-[178px] max-w-none roomy:h-auto roomy:w-full ${snug}`} />
      {chosen >= 0 && hasPlace(row.books[chosen]) && <svg viewBox="0 0 1 1" preserveAspectRatio="none" aria-hidden="true" className="dusk pointer-events-none absolute inset-0 size-full"><path fillRule="evenodd" d={lamplit(row.books[chosen])} /></svg>}
      {row.books.map((b, i) => hasPlace(b) && (
        <button key={i} type="button" data-book={i} aria-label={spoken(b)} aria-expanded={i === chosen} onClick={e => onChoose(tapped(e, row.books, i))}
          className={`absolute rounded-[3px] border ${i === lit ? "border-glow bg-[#ffd45e3d] shadow-[0_0_0_1px_#ffd45e]" : `border-[#f2d79566] ${b.out ? "bg-(--color-out)" : ""}`} aria-expanded:z-1 aria-expanded:border-2 aria-expanded:border-glow aria-expanded:shadow-[0_0_20px_3px_#ffd45eb0]`}
          style={outlined(b)}>
          <Edges of={b} chosen={i === chosen} lit={i === lit} line={i === chosen ? "stroke-glow" : i === lit ? "stroke-glow" : "stroke-[#f2d79566]"} />
        </button>
      ))}
      {/* Shown while the mouse is on the photo, and always where there is no mouse, as on a large tablet. */}
      {wide && onEnlarge && (
        <button type="button" aria-label={`Show row ${row.shelf} full screen`} title="Full screen" onClick={onEnlarge}
          className="plate absolute top-2 right-2 z-2 grid size-10 place-items-center rounded-[4px] text-sepia opacity-0 transition-opacity group-hover:opacity-100 focus-visible:opacity-100 [@media(hover:none)]:opacity-100">
          <svg viewBox="0 0 24 24" aria-hidden="true" className="size-[21px] fill-none stroke-current stroke-[2.2] [stroke-linecap:round] [stroke-linejoin:round]"><path d="M14 4h6v6M20 4l-7 7M10 20H4v-6M4 20l7-7" /></svg>
        </button>
      )}
    </div>
    {unplaced && (
      <div className={`flex flex-wrap items-center gap-2 py-2.5 text-sm text-[#f3e6cd] ${large ? "" : "sticky left-0 px-3"}`}>
        Not in the photo:
        {row.books.map((b, i) => !hasPlace(b) && (
          <button key={i} type="button" data-book={i} aria-label={spoken(b)} aria-expanded={i === chosen} onClick={() => onChoose(i)}
            className={`max-w-full truncate rounded-[3px] border px-2.5 py-1.5 font-serif font-bold ${i === lit ? "border-glow" : "border-[#f2d79566]"} ${b.out ? "bg-(--color-out)" : ""} aria-expanded:border-gold aria-expanded:shadow-[0_0_0_2px_#d3ad5a]`}>{nameOf(b)}</button>
        ))}
      </div>
    )}
  </>;
}

/* The chosen book, in its sheet, on the floor plan or, with "over", over the row's photo */
interface CardProps { over: boolean; rows: Row[]; onEditing: (on: boolean) => void; fixed: boolean; row: Row; index: number; onClose: () => void; onCheck: () => Promise<boolean>; onEdit: (book: Book) => Promise<boolean>; onRemove: () => void }
export function Card({ over, rows, onEditing, fixed, row, index, onClose, onCheck, onEdit, onRemove }: CardProps) {
  const book = row.books[index], [editing, setEditing] = useState(false), [busy, setBusy] = useState(false), box = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    // It comes after all the books, so the keyboard is taken to it, and back to its book afterwards.
    const own = (box.current?.closest("dialog") ?? document).querySelector<HTMLElement>(`[data-row="${CSS.escape(row.id)}"] [data-book="${index}"]`);
    box.current?.focus({ preventScroll: true });
    return () => own?.focus({ preventScroll: true });
  }, [over, row.id, index]);
  useEffect(() => { onEditing(editing); return () => onEditing(false); });
  return (
    <div ref={box} role="group" tabIndex={-1} aria-label={nameOf(book)} className="relative text-[15px]/[1.45] text-mute outline-none">
      {editing
        ? <EditBook book={book} onRemove={onRemove} onSave={async b => { if (await onEdit(b)) setEditing(false); }} />
        : <>
          <div className="flex items-start gap-4">
            <Cover of={book} className={`h-auto flex-none ${over ? "w-[84px]" : "w-[78px]"}`} />
            <div className="flex-1 pr-8">
              <h3 className="mb-1 text-[20px]/[1.2] text-ink">{nameOf(book)}</h3>
              <p>{listed(book.author || "Unknown author", book.year, book.category)}</p>
              {book.unclear && <UnclearMark className="my-1.5 block" />}
              <OutNote of={book} className="mt-1" />
              <RecordLink of={book} className="underline underline-offset-3" />
            </div>
          </div>
          <div className="mt-3.5 flex items-center justify-between gap-4 border-t border-line pt-3.5">
            <p>Bookshelf {row.bookcase}, row {row.shelf}<br /><b className="font-semibold text-ink">Book {index + 1} from the left</b></p>
            <Locator rows={rows} row={row} index={index} className="max-h-[104px] w-[86px]" />
          </div>
          {!fixed && (
            <Buttons className="mt-3.5">
              <Button className="text-ink" onClick={() => setEditing(true)}>Edit details</Button>
              <Button look="go" disabled={busy} onClick={async () => { setBusy(true); await onCheck(); setBusy(false); }}>{book.out ? "Return" : "Borrow"}</Button>
            </Buttons>
          )}
        </>}
      <button type="button" aria-label="Close" onClick={onClose} className={`absolute -top-3 -right-3 size-11 place-items-center text-[26px]/none text-mute ${editing ? "hidden" : "grid"}`}>×</button>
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
