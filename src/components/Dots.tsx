import { useEffect, useLayoutEffect, useRef, useState, type MouseEvent, type PointerEvent } from "react";
import { countBooks, leather, plural, type Row } from "../books.ts";
import { toTop } from "./ui.tsx";

const HOLD = 350; // milliseconds until a press is a long one
const BUZZ = 20; // milliseconds. Much shorter, and some phones don't move at all
const SLID = 8; // pixels a finger can stray before it is choosing

// Felt as the long press takes hold. Android only: Safari has no way to do this while a finger is down.
const buzz = () => { navigator.vibrate?.(BUZZ); };

interface Props { rows: Row[]; cases: number[]; at: number; onPick: (bookcase: number) => void }

/* On a phone, a dot for each bookshelf, with the one in front lit. Held, they open a small picture of every bookshelf: slide to one and let go.
   Tapped, or let go without sliding, the pictures stay to be tapped. */
export function Dots({ rows, cases, at, onPick }: Props) {
  const [open, setOpen] = useState(false), [over, setOver] = useState<number | null>(null); // over: the bookshelf the finger is under
  const box = useRef<HTMLDivElement>(null), press = useRef<{ x: number; timer: number; held: boolean; slid: boolean }>(null), wasHeld = useRef(false);
  const shown = over ?? at;

  const close = () => { setOpen(false); setOver(null); };
  const pick = (c: number) => {
    close();
    if (c === at) return;
    onPick(c);
    toTop();
  };
  // The bookshelf nearest the finger, which can be past either end.
  const under = (x: number) => {
    const off = [...box.current!.querySelectorAll("[data-glance]")].map(el => { const r = el.getBoundingClientRect(); return Math.abs(r.x + r.width / 2 - x); });
    return off.length ? cases[off.indexOf(Math.min(...off))] : at;
  };

  const down = (e: PointerEvent<HTMLElement>) => {
    wasHeld.current = false;
    if (e.button || !e.isPrimary) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const p = { x: e.clientX, held: false, slid: false, timer: setTimeout(() => { p.held = wasHeld.current = true; setOpen(true); buzz(); }, HOLD) as unknown as number };
    press.current = p;
  };
  const move = (e: PointerEvent<HTMLElement>) => {
    const p = press.current;
    if (!p?.held || !e.isPrimary) return;
    if (Math.abs(e.clientX - p.x) >= SLID) p.slid = true;
    if (p.slid) setOver(under(e.clientX));
  };
  const up = (e: PointerEvent<HTMLElement>) => {
    const p = press.current;
    if (!p || !e.isPrimary) return;
    clearTimeout(p.timer);
    press.current = null;
    if (p.held && p.slid) pick(under(e.clientX));
  };
  const cancel = () => {
    clearTimeout(press.current?.timer);
    press.current = null;
    setOver(null);
  };
  useEffect(() => () => clearTimeout(press.current?.timer), []);
  // A long press ends in a click too, which has already been dealt with. A key press has no pointer before it.
  const click = (e: MouseEvent) => {
    if (e.detail && wasHeld.current) return;
    if (open) close(); else setOpen(true);
  };

  useEffect(() => {
    if (!open) return;
    const outside = (e: Event) => { if (!box.current?.contains(e.target as Node)) close(); };
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") close(); };
    addEventListener("pointerdown", outside, true);
    addEventListener("focusin", outside);
    addEventListener("keydown", key);
    return () => { removeEventListener("pointerdown", outside, true); removeEventListener("focusin", outside); removeEventListener("keydown", key); };
  }, [open]);

  return (
    // Clear of an iPhone's home bar, along with the part below the dots that can be pressed.
    <div ref={box} className="pointer-events-none sticky bottom-[max(20px,calc(env(safe-area-inset-bottom,0px)+14px))] z-4 mx-auto -mt-4 flex w-fit select-none [-webkit-touch-callout:none]" onContextMenu={e => e.preventDefault()}>
      {/* The part that can be pressed is larger than what is drawn. */}
      <button type="button" aria-label={`Bookshelf ${at}. Choose another`} aria-expanded={open}
        onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={cancel} onClick={click}
        className={`${open ? "dots-held" : ""} pointer-events-auto relative flex touch-none gap-2 rounded-full border border-[#b98f3d] bg-[#24150ae6] px-3 py-2 after:absolute after:-inset-x-3 after:-inset-y-2.5`}>
        {cases.map(c => <span key={c} className={`size-2 rounded-full transition-colors ${c === shown ? "bg-gold" : "bg-[#f6ecd955]"}`} />)}
      </button>
      {open && <Glances rows={rows} cases={cases} shown={shown} onPick={pick} />}
    </div>
  );
}

/* Every bookshelf at a glance, above the dots. They share the width of the screen, however many there are. */
function Glances({ rows, cases, shown, onPick }: { rows: Row[]; cases: number[]; shown: number; onPick: (bookcase: number) => void }) {
  const most = Math.max(1, ...rows.map(r => r.books.length)), list = useRef<HTMLDivElement>(null);
  const books = countBooks(rows.filter(r => r.bookcase === shown));
  // On a phone held sideways, or in a short library, there may be little room above.
  useLayoutEffect(() => { list.current!.scrollIntoView({ block: "nearest", inline: "nearest" }); }, []);
  return (
    <div ref={list} className="pointer-events-auto absolute bottom-full left-1/2 mb-3.5 w-max max-w-[calc(100vw-24px)] -translate-x-1/2">
      <div role="group" aria-label="Bookshelves" className="glances rounded-[8px] border border-[#b98f3d] bg-[#24150af5] p-2.5 shadow-[0_8px_24px_#000a]">
        <p className="mb-2 text-center font-serif text-[15px]/[1.2] whitespace-nowrap text-[#ecd08c]">Bookshelf {shown}<span className="ml-2 font-sans text-sm text-ivory opacity-75">{plural(books, "book")}</span></p>
        <div className={`flex justify-center ${cases.length > 8 ? "gap-1" : "gap-2"}`}>
          {cases.map(c => (
            <button key={c} type="button" data-glance={c} aria-label={`Bookshelf ${c}`} aria-current={c === shown} onClick={() => onPick(c)}
              className="w-[62px] flex-[0_1_62px] text-center text-[13px]/[1] font-semibold text-ivory opacity-65 transition-[opacity,transform] aria-[current=true]:-translate-y-1 aria-[current=true]:text-gold aria-[current=true]:opacity-100">
              <span className="flex h-[72px] flex-col gap-[3px] rounded-[2px] bg-oak p-[3px] in-aria-[current=true]:outline-2 in-aria-[current=true]:outline-gold">
                {rows.filter(r => r.bookcase === c).map(r => (
                  <span key={r.id} className="flex min-h-0 flex-1 items-end bg-deep pt-[2px]">
                    <span className="h-full" style={{ width: `${r.books.length / most * 100}%`, background: spines(r) }} />
                  </span>
                ))}
              </span>
              <span className="mt-1.5 block overflow-hidden">{c}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

// A row's books as stripes, in the colours they are drawn in.
const spines = ({ books }: Row) => books.length ? `linear-gradient(90deg, ${books.map((b, i) => `${leather(b)} ${i / books.length * 100}% ${(i + 1) / books.length * 100}%`).join(", ")})` : undefined;
