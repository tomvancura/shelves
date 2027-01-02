import { useEffect, useLayoutEffect, useRef, useSyncExternalStore, type CSSProperties, type MouseEvent, type PointerEvent, type ReactNode } from "react";
import type { Row } from "../books.ts";
import { Dots } from "./Dots.tsx";

// Whether the window has room for bookshelves side by side. Otherwise one is in front, as on a phone.
const broad = matchMedia("(min-width: 1000px) and (min-height: 501px)");
const watch = (changed: () => void) => { broad.addEventListener("change", changed); return () => broad.removeEventListener("change", changed); };
export const useWide = () => useSyncExternalStore(watch, () => broad.matches);

const MARGIN = 40, GAP = 24; // at the ends of the row of bookshelves, and between them, where there is room
interface Props {
  rows: Row[];
  cases: number[];
  at: number; // the bookshelf in front, or the last one chosen
  jump?: number; // changes each time a bookshelf is asked for, from the dots or by its address. It is then lit until the strip is moved by hand
  photos: boolean;
  onMove: (bookcase: number) => void; // moved by hand, to this one
  onJump: (bookcase: number) => void;
  children: (bookcase: number) => ReactNode;
}

/* A library's bookshelves in a row, wider than the page. The looks are under .strip in style.css. */
export function Strip({ rows, cases, at, jump, photos, onMove, onJump, children }: Props) {
  const wide = useWide(), strip = useRef<HTMLDivElement>(null), byHand = useRef(false), all = cases.join();
  const stands = () => [...strip.current!.querySelectorAll<HTMLElement>(".stand")];
  const centre = (el: HTMLElement) => el.offsetLeft + el.offsetWidth / 2 - strip.current!.clientWidth / 2;

  // Where the strip stands until it is moved: all of it in the middle if it fits, or else from its left end. A later bookshelf is centred.
  const settle = (smooth: boolean) => {
    const el = strip.current!, items = stands(), i = cases.indexOf(at), first = items[0], last = items.at(-1)!;
    const start = first.offsetLeft, length = last.offsetLeft + last.offsetWidth - start, spare = el.clientWidth - length;
    const left = !wide || jump || i > 0 ? centre(items[i]) : start - Math.max(MARGIN, spare / 2);
    byHand.current = false;
    el.scrollTo({ left, behavior: smooth && !matchMedia("(prefers-reduced-motion: reduce)").matches ? "smooth" : "instant" });
  };
  const latest = useRef(settle);
  latest.current = settle;
  useLayoutEffect(() => { latest.current(false); }, [wide, photos, all]);
  const jumped = useRef(jump);
  useLayoutEffect(() => {
    if (jump && jump !== jumped.current) latest.current(true);
    jumped.current = jump;
  }, [jump]);
  useEffect(() => {
    let width = strip.current!.clientWidth;
    const observer = new ResizeObserver(() => {
      if (!strip.current || strip.current.clientWidth === width) return; // it has just gone, or only its height changed
      width = strip.current!.clientWidth;
      latest.current(false);
    });
    observer.observe(strip.current!);
    return () => observer.disconnect();
  }, []);

  const scrolled = () => {
    if (!byHand.current) return;
    const el = strip.current!, off = stands().map(s => Math.abs(centre(s) - el.scrollLeft)), next = cases[off.indexOf(Math.min(...off))];
    if (next !== at || jump) onMove(next);
  };
  // Swiped from far down a tall bookshelf to a short one, its last row is brought back into view.
  useEffect(() => {
    if (wide || !byHand.current) return;
    const bottom = stands()[cases.indexOf(at)].getBoundingClientRect().bottom, up = { top: bottom - innerHeight + 106, behavior: "smooth" } as const;
    if (bottom < innerHeight / 2) { document.querySelector("main")?.scrollBy(up); scrollBy(up); }
  }, [at]);

  // Dragging with a mouse. A row with more books than fit moves first, then the bookshelves.
  const drag = useRef<{ x: number; row: Element | null; moved: boolean }>(null), dragged = useRef(false);
  const press = (e: PointerEvent<HTMLElement>) => {
    const on = e.target as Element;
    dragged.current = false;
    drag.current = wide && e.pointerType === "mouse" && !e.button && !on.closest(".clear") ? { x: e.clientX, row: on.closest(".recess"), moved: false } : null;
  };
  const pull = (e: PointerEvent<HTMLElement>) => {
    const d = drag.current;
    if (!d) return;
    if (!(e.buttons & 1)) { drag.current = null; return; }
    if (!d.moved && Math.abs(e.clientX - d.x) < 6) return; // still a click
    if (!d.moved) {
      d.moved = dragged.current = byHand.current = true;
      e.currentTarget.setPointerCapture(e.pointerId);
    }
    let left = d.x - e.clientX;
    d.x = e.clientX;
    if (d.row) { const from = d.row.scrollLeft; d.row.scrollLeft += left; left -= d.row.scrollLeft - from; }
    e.currentTarget.scrollLeft += left;
  };
  const clicked = (e: MouseEvent<HTMLElement>) => {
    const stand = (e.target as Element).closest<HTMLElement>(".stand"), c = Number(stand?.dataset.case);
    if (!dragged.current && (wide || !stand || c === at)) return;
    e.stopPropagation(); // not meant for the book under it
    e.preventDefault();
    if (!dragged.current) onJump(c); // a neighbour, tapped to bring it to the front
    dragged.current = false;
  };
  const hand = () => { byHand.current = true; };
  const share = `clamp(460px, (100cqw - ${2 * MARGIN + (cases.length - 1) * GAP}px) / ${cases.length}, 640px)`;
  return (
    <>
      <div ref={strip} className={`strip ${wide ? "wide" : ""}`} style={{ "--gap": `${wide ? GAP : 8}px`, "--stand": wide ? share : photos ? "min(82cqw, 640px)" : "82cqw" } as CSSProperties}
        onScroll={scrolled} onWheel={hand} onTouchStart={hand} onKeyDown={hand}
        onPointerDown={press} onPointerMove={pull} onPointerUp={() => { drag.current = null; }} onPointerCancel={() => { drag.current = null; }} onClickCapture={clicked}>
        {cases.map((c, i) => (
          <div key={c} data-case={c} className={`stand ${c === at && (!wide || jump) ? "lit" : ""}`}>
            {children(c)}
            {/* On the edge of a neighbour that shows: its number, and that there is more that way. */}
            {!wide && Math.abs(i - cases.indexOf(at)) === 1 && <span aria-hidden="true" className={`beside ${i < cases.indexOf(at) ? "right-0" : "left-0"}`}>{i < cases.indexOf(at) ? `‹${c}` : `${c}›`}</span>}
          </div>
        ))}
      </div>
      {!wide && <Dots rows={rows} cases={cases} at={at} onPick={onJump} />}
    </>
  );
}
