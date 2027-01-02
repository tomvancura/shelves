// The floor plan: every library as a room seen from above, with its bookshelves where they stand. Searching flies to the one a book is in.
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { byline } from "../authors.ts";
import { countBooks, entryKey, hash, leather, nameOf, norm, plural, rowsIn, search, type Entry, type Row } from "../books.ts";
import { toggled } from "../checkout.ts";
import { align, around, complete, DEEP, LONG, nameAt, resize, settle, type Plan, type Room } from "../plan.ts";
import { canEdit, sharingOf } from "../sharing.ts";
import type { Book, SharedLibrary, Sharing, Shelf, Shelves } from "../types.ts";
import { Bookcase, Card, hasPhotos } from "./Library.tsx";
import { Pointing } from "./Pointing.tsx";
import { Button } from "./ui.tsx";
import { LOCK, sideways } from "./useSwipe.ts";

interface Props {
  shelves: Shelves;
  shared: SharedLibrary[];
  sharing: Sharing[];
  text: string; // what is searched for
  plan: Plan | null; // as it was saved. Nothing while it loads, or if it couldn't be
  me: string;
  onText: (text: string) => void;
  onPlan: (plan: Plan) => void;
  onOpen: (room: string, bookcase: number, library?: SharedLibrary) => void;
  onShelf: (entry: Entry) => void;
  onCatalogue: () => void; // shows all that was found
  onSave: (id: string, shelf: Shelf, library?: string) => Promise<boolean>;
  say: (text: string) => void;
}
interface House { id: string; room: string; name: string; rows: Row[]; library?: SharedLibrary }
interface Chosen { id: string; bookcase: number; row?: string; index?: number } // with a book, if one was found or tapped

export function Floor({ shelves, shared, sharing, text, plan, me, onText, onPlan, onOpen, onShelf, onCatalogue, onSave, say }: Props) {
  const own = [...new Set([...sharing.map(s => norm(s.room)), ...Object.values(shelves).map(s => norm(s.room))])].sort();
  const houses: House[] = [
    ...own.map(room => { const rows = rowsIn(shelves, room), s = sharingOf(sharing, room); return { id: s?.id ?? room, room, name: rows[0]?.room ?? s!.room, rows }; }),
    ...shared.map(library => ({ id: library.id, room: norm(library.room), name: library.room, rows: rowsIn(library.shelves, norm(library.room)), library })),
  ];
  const casesOf = (rows: Row[]) => [...new Set(rows.map(r => r.bookcase))];
  const [draft, setDraft] = useState<Plan | null>(null); // while it is being arranged
  const shown = complete(houses.map(h => ({ id: h.id, cases: casesOf(h.rows), away: !!h.library && !canEdit(h.library) })), draft ?? plan ?? {}, innerHeight > innerWidth);
  const [chosen, setChosen] = useState<Chosen | null>(null), at = chosen && houses.find(h => h.id === chosen.id);
  const row = at?.rows.find(r => r.id === chosen!.row), book = row?.books[chosen!.index!];

  const standing = at?.rows.filter(r => r.bookcase === chosen!.bookcase) ?? [], books = useRef<HTMLDivElement>(null);
  const putBack = () => setChosen(c => c && { id: c.id, bookcase: c.bookcase });
  const put = (changed: Book[]) => { const { id, ...shelf } = row!; return onSave(id, { ...shelf, books: changed }, at!.library?.id); };

  const box = useRef<HTMLDivElement>(null), card = useRef<HTMLDivElement>(null), group = useRef<SVGGElement>(null);
  const all = around(Object.values(shown)), cam = useCamera(box, group), latest = useRef({ all, draft, shown });
  latest.current = { all, draft, shown };
  // What the card leaves free, so that what was chosen is in the middle of it.
  const free = useCallback(() => {
    const own = box.current!.getBoundingClientRect(), c = card.current, across = !!c && c.offsetWidth > innerWidth * .9; // its size, since it may still be sliding in
    return { w: own.width - (c && !across ? c.offsetWidth + 40 : 0), h: c && across ? Math.max(130, innerHeight - c.offsetHeight - own.top) : own.height };
  }, []);
  const whole = useCallback((quick = false) => {
    const { all } = latest.current, { w, h: high } = free(), top = 64, h = high - (latest.current.draft ? 104 : 0); // for the words at the bottom while it is arranged
    cam.to({ x: all.x + all.w / 2, y: all.y + all.h / 2, k: Math.min(1.6, (w - 32) / all.w, (h - top - 24) / all.h), at: [w / 2, top + (h - top) / 2], whole: !latest.current.draft }, quick);
  }, [cam, free]);
  const fly = useCallback((to: Chosen) => {
    const room = latest.current.shown[to.id], stand = room?.cases[to.bookcase], { w, h } = free();
    if (stand) cam.to({ x: room.x + stand.x, y: room.y + stand.y, k: Math.min(1.5, Math.max(.75, w / 480)), at: [w / 2, h / 2] });
  }, [cam, free]);
  const ids = houses.map(h => h.id).join();
  useLayoutEffect(() => { if (!latest.current.draft) whole(true); }, [whole, ids, plan]);
  const arranging = !!draft, arranged = useRef(arranging);
  useEffect(() => { if (arranging !== arranged.current) whole(); arranged.current = arranging; }, [arranging, whole]);
  const key = chosen && `${chosen.id} ${chosen.bookcase} ${!!book}`, was = useRef(key);
  useEffect(() => {
    if (chosen) fly(chosen); else if (was.current) whole();
    was.current = key;
  }, [key, fly, whole]);
  // The chosen book is brought into view on its bookshelf.
  useEffect(() => {
    const el = books.current?.querySelector("[data-book][aria-expanded=true]"), recess = el?.closest(".recess");
    if (!el || !recess) return;
    const b = el.getBoundingClientRect(), r = recess.getBoundingClientRect(), own = books.current!.getBoundingClientRect(), top = own.top + 46;
    if (b.left < r.left || b.right > r.right) recess.scrollLeft += b.left + b.width / 2 - r.left - r.width / 2;
    if (r.top < top || r.bottom > own.bottom) books.current!.scrollTop += r.top - top;
  }, [chosen]);
  useEffect(() => {
    const observer = new ResizeObserver(() => { if (!card.current) whole(true); });
    observer.observe(box.current!);
    return () => observer.disconnect();
  }, [whole]);
  useEffect(() => {
    const key = (e: globalThis.KeyboardEvent) => { if (e.key === "Escape" && !document.querySelector("dialog[open]")) setChosen(c => c?.row ? { id: c.id, bookcase: c.bookcase } : null); };
    addEventListener("keydown", key);
    return () => removeEventListener("keydown", key);
  }, []);

  /* Arranging: a bookshelf is dragged or tapped, which turns it. A room is dragged by its floor, and sized by its corner. */
  const held = useRef<{ kind: "case" | "room" | "grip"; id: string; bookcase: string; x: number; y: number; from: Room; moved: boolean } | null>(null);
  const change = (id: string, room: Room) => setDraft(d => d && { ...d, [id]: room });
  const grab = (e: PointerEvent<SVGSVGElement>) => {
    const on = (e.target as Element).closest<SVGElement>("[data-kind]"), { kind, id = "", bookcase = "" } = on?.dataset ?? {};
    if (!draft || !on || held.current || !e.isPrimary) return;
    e.stopPropagation(); // the plan itself stays where it is
    e.currentTarget.setPointerCapture(e.pointerId);
    held.current = { kind: kind as "case", id, bookcase, x: e.clientX, y: e.clientY, from: draft[id], moved: false };
  };
  const drag = (e: PointerEvent<SVGSVGElement>) => {
    const h = held.current;
    if (!h || !draft || !e.isPrimary) return;
    const dx = (e.clientX - h.x) / cam.scale(), dy = (e.clientY - h.y) / cam.scale(), { from } = h, stand = from.cases[h.bookcase];
    if (!h.moved && Math.hypot(e.clientX - h.x, e.clientY - h.y) < 6) return;
    h.moved = true;
    change(h.id, h.kind === "case" ? { ...from, cases: { ...from.cases, [h.bookcase]: settle({ ...stand, x: stand.x + dx, y: stand.y + dy }, from) } }
      : h.kind === "grip" ? resize(from, from.w + dx, from.h + dy)
      : align({ ...from, x: from.x + dx, y: from.y + dy }, Object.entries(draft).filter(([id]) => id !== h.id).map(([, r]) => r)));
  };
  const turn = (id: string, bookcase: string) => {
    const room = latest.current.draft![id], s = room.cases[bookcase];
    change(id, { ...room, cases: { ...room.cases, [bookcase]: settle({ ...s, up: !s.up }, room) } });
  };
  const drop = () => {
    const h = held.current;
    held.current = null;
    if (h?.kind === "case" && !h.moved) turn(h.id, h.bookcase);
  };
  const pick = (id: string, bookcase: number) => { if (draft) return; setChosen(c => c?.id === id && c.bookcase === bookcase ? null : { id, bookcase }); };
  const press = (e: KeyboardEvent, id: string, bookcase: number) => {
    if (e.key !== "Enter" && e.key !== " ") return;
    e.preventDefault();
    if (draft) turn(id, String(bookcase)); else pick(id, bookcase);
  };

  const found = text.trim() ? [...search(shelves, text), ...shared.flatMap(l => search(l.shelves, text, l))] : [];
  const find = (e: Entry) => {
    onText("");
    (document.activeElement as HTMLElement | null)?.blur();
    setDraft(null);
    setChosen({ id: e.library?.id ?? houses.find(h => !h.library && h.room === norm(e.row.room))!.id, bookcase: e.row.bookcase, row: e.row.id, index: e.index });
  };
  const close = () => setChosen(null);
  if (!houses.length) return <p className="py-4 text-mute">The floor plan fills up as you save rows. Each library becomes a room, with its bookshelves in it.</p>;
  return (
    <div ref={box} className="floor">
      <svg role="group" aria-label="Floor plan" className={`size-full touch-none select-none ${draft ? "" : "cursor-grab active:cursor-grabbing"}`}
        onPointerDownCapture={grab} onPointerMove={drag} onPointerUp={drop} onPointerCancel={() => { held.current = null; }}
        onClick={e => { const on = (e.target as Element).closest<SVGElement>("[data-kind=case]"); if (cam.dragged() || draft) return; if (on) pick(on.dataset.id!, Number(on.dataset.bookcase)); else close(); }}>
        <defs>
          <pattern id="boards" width="280" height="54" patternUnits="userSpaceOnUse"><path d="M0 0H280M0 18H280M0 36H280M60 0V18M205 18V36M130 36V54" className="stroke-line" strokeWidth="1" opacity=".5" /></pattern>
        </defs>
        <g ref={group}>
          {houses.map(h => {
            const r = shown[h.id], middle = nameAt(r);
            return (
              <g key={h.id} transform={`translate(${r.x} ${r.y})`} data-kind="room" data-id={h.id} className={draft ? "cursor-move" : ""}>
                <rect width={r.w} height={r.h} className="fill-paper" />
                <rect width={r.w} height={r.h} fill="url(#boards)" />
                <rect width={r.w} height={r.h} fill="none" strokeWidth="11" className="stroke-[light-dark(#5f5348,#0f0c09)]" />
                <text x={r.w / 2} y={middle} textAnchor="middle" className="fill-ink font-serif text-[25px] font-bold">{h.name}</text>
                <text x={r.w / 2} y={middle + 22} textAnchor="middle" className="fill-mute text-[17px]">{h.library ? `${h.library.owner}’s` : plural(countBooks(h.rows), "book")}</text>
                {Object.entries(r.cases).map(([n, s]) => {
                  const on = chosen?.id === h.id && chosen.bookcase === +n, first = h.rows.filter(x => x.bookcase === +n).toSorted((a, b) => b.books.length - a.books.length)[0], step = Math.min(8, (LONG - 12) / Math.max(1, first.books.length));
                  const spot = on && row ? -LONG / 2 + 6 + (LONG - 12) * ((chosen.index! + .5) / row.books.length) : 0;
                  return (
                    <g key={n} transform={`translate(${s.x} ${s.y})`} data-kind="case" data-id={h.id} data-bookcase={n} role="button" tabIndex={0} aria-label={`${h.name}, bookshelf ${n}`} aria-pressed={on} onKeyDown={e => press(e, h.id, +n)}
                      className={`stand-above ${draft ? "cursor-move" : "cursor-pointer"} ${chosen && !on ? "opacity-45" : ""}`}>
                      <g transform={s.up ? "rotate(90)" : undefined}>
                        <rect x={-LONG / 2 - 4} y={-DEEP / 2 - 6} width={LONG + 8} height={DEEP + 12} fill="#0000" pointerEvents="all" />
                        <rect x={-LONG / 2} y={-DEEP / 2} width={LONG} height={DEEP} rx="2" fill="#6b4425" stroke={on ? "var(--color-glow)" : "#24150a"} strokeWidth={on ? 4 : 1.5} />
                        <rect x={-LONG / 2 + 4} y={-DEEP / 2 + 4} width={LONG - 8} height={DEEP - 8} fill="#21130a" />
                        {first.books.map((b, i) => <rect key={i} x={-LONG / 2 + 6 + i * step} y={-DEEP / 2 + 7 + hash(b.title) % 4} width={step * .86} height={DEEP - 15} fill={leather(b)} />)}
                        {on && row && <circle cx={spot} r="17" className="floor-pulse" />}
                      </g>
                      <g className="floor-number"><circle r="15" /><text textAnchor="middle" dominantBaseline="central">{n}</text></g>
                    </g>
                  );
                })}
              </g>
            );
          })}
          {/* Over every room, or a neighbour would cover them. */}
          {draft && houses.map(h => { const r = shown[h.id]; return <g key={h.id} transform={`translate(${r.x + r.w - 20} ${r.y + r.h - 20})`} data-kind="grip" data-id={h.id} className="cursor-nwse-resize"><circle r="26" fill="#0000" pointerEvents="all" /><circle r="12" className="knob-above" /></g>; })}
        </g>
      </svg>
      <div className="pointer-events-none absolute inset-x-4 top-3 flex items-start justify-between gap-3 *:pointer-events-auto">
        {draft ? <>
          <Button onClick={() => setDraft(null)}>Cancel</Button>
          <Button look="go" onClick={() => { onPlan(draft); setDraft(null); }}>Done</Button>
        </> : <>
          <Button onClick={() => { if (chosen) close(); else whole(); }}>Show all</Button>
          <Button disabled={!plan} onClick={() => { close(); setDraft(shown); }}>Arrange</Button>
        </>}
      </div>
      {draft && <p className="pointer-events-none absolute inset-x-4 bottom-4 mx-auto w-fit max-w-[560px] rounded-[8px] border border-line bg-paper px-4 py-2.5 text-center text-[15px]/[1.4] text-balance">Drag a room or a bookshelf to move it. Tap a bookshelf to turn it. Pull a brass dot to make a room larger or smaller.</p>}
      {text.trim() && (
        <div className="absolute inset-x-4 top-2 z-2 mx-auto max-h-[70%] max-w-[640px] overflow-y-auto rounded-[10px] border border-line bg-paper shadow-[0_8px_30px_#0005]">
          {found.slice(0, 8).map(e => (
            <button key={entryKey(e)} type="button" onClick={() => find(e)} className="flex min-h-[54px] w-full items-center justify-between gap-4 border-b border-line px-4 py-2 text-left last:border-0 hover:bg-hi">
              <span><b className="block font-semibold">{nameOf(e.book)}</b><span className="text-[15px] text-mute">{byline(e.book) || "Unknown author"}</span></span>
              <span className="flex-none text-right text-sm text-mute">{e.row.room}<br />{e.library ? `${e.library.owner}’s` : `Bookshelf ${e.row.bookcase}`}</span>
            </button>
          ))}
          {!found.length && <p className="px-4 py-3.5 text-mute">No book matches that search.</p>}
          {found.length > 8 && <Button look="link" className="w-full text-ink" onClick={onCatalogue}>See all {found.length} in the catalogue</Button>}
        </div>
      )}
      {at && !draft && (
        <div ref={card} role="group" aria-label={`${at.name}, bookshelf ${chosen!.bookcase}`} className="sheet standing min-[800px]:right-7">
          <div className="flex-none pr-10 pb-3">
            <h2 className="truncate text-[21px]/[1.25]">{at.name}</h2>
            <p className="text-[15px] text-mute">{at.library && `${at.library.owner}’s. `}{plural(countBooks(standing), "book")}. <button type="button" className="font-semibold text-ink underline underline-offset-3" onClick={() => {
              if (book && row) onShelf({ book, row, index: chosen!.index!, library: at.library }); else onOpen(at.room, chosen!.bookcase, at.library);
            }}>Open in library</button></p>
          </div>
          <div ref={books} className={`books ${book ? "lamplight" : ""}`}>
            <Pointing rows={standing} quiet={!!book}>{pointed =>
              <Bookcase rows={standing} bookcase={chosen!.bookcase} stays pictured={hasPhotos(at.rows, at.library)} shared={!!at.library} pick={book ? { row: row!.id, index: chosen!.index! } : null} pointed={pointed} say={say}
                onChoose={(r, index) => setChosen({ id: at.id, bookcase: chosen!.bookcase, ...(row?.id !== r.id || index !== chosen!.index) && { row: r.id, index } })} />
            }</Pointing>
          </div>
          {book && row && (
            <div className="about">
              <Card key={`${row.id} ${chosen!.index}`} over={false} rows={at.rows} row={row} index={chosen!.index!} fixed={!!at.library && !canEdit(at.library)} onEditing={() => {}} onClose={putBack}
                onCheck={() => put(row.books.with(chosen!.index!, toggled(book, me)))} onEdit={b => put(row.books.with(chosen!.index!, b))}
                onRemove={async () => { if (await put(row.books.toSpliced(chosen!.index!, 1))) putBack(); }} />
            </div>
          )}
          <button type="button" aria-label="Close" onClick={close} className="absolute top-2 right-2 grid size-11 place-items-center text-[26px]/none text-mute">×</button>
        </div>
      )}
    </div>
  );
}

interface View { x: number; y: number; k: number; at: [number, number]; whole?: boolean } // the point of the plan that is at a point of the screen, and how large it is drawn. whole: all of it shows, so it can be swiped away
interface Camera { to: (view: View, quick?: boolean) => void; scale: () => number; dragged: () => boolean }
/* Moves and zooms the plan: dragged with a finger or the mouse, pinched, or with the wheel. It is drawn without React, so that it keeps up. */
function useCamera(box: { current: HTMLElement | null }, group: { current: SVGGElement | null }): Camera {
  const view = useRef<View>({ x: 0, y: 0, k: 1, at: [0, 0] }), frame = useRef(0), moved = useRef(0), camera = useRef<Camera>(null);
  const draw = () => { const { x, y, k, at } = view.current; group.current?.setAttribute("transform", `translate(${at[0]} ${at[1]}) scale(${k}) translate(${-x} ${-y})`); box.current?.toggleAttribute("data-whole", !!view.current.whole); };
  camera.current ??= {
    scale: () => view.current.k,
    dragged: () => moved.current > 6,
    to(next, quick) {
      cancelAnimationFrame(frame.current);
      const from = view.current, start = performance.now(), mix = (a: number, b: number, e: number) => a + (b - a) * e;
      if (quick || matchMedia("(prefers-reduced-motion: reduce)").matches) { view.current = next; draw(); return; }
      const step = (now: number) => {
        const p = Math.min(1, Math.max(0, now - start) / 650), e = p < .5 ? 4 * p ** 3 : 1 - (2 - 2 * p) ** 3 / 2;
        view.current = { x: mix(from.x, next.x, e), y: mix(from.y, next.y, e), k: mix(from.k, next.k, e), at: [mix(from.at[0], next.at[0], e), mix(from.at[1], next.at[1], e)] };
        if (p === 1) view.current = next;
        draw();
        if (p < 1) frame.current = requestAnimationFrame(step);
      };
      frame.current = requestAnimationFrame(step);
    },
  };
  useEffect(() => {
    const el = box.current?.querySelector("svg");
    if (!el) return;
    const fingers = new Map<number, [number, number]>();
    let apart = 0, start: [number, number] | null = null, left = false; // start: where a finger went down that may be swiping the plan away, and left: it is
    const pos = (e: MouseEvent): [number, number] => { const r = el.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
    const zoom = (by: number, [px, py]: [number, number]) => {
      const v = view.current, k = Math.min(4, Math.max(.12, v.k * by));
      // The point under the fingers stays there.
      view.current = { ...v, whole: false, k, x: v.x + (px - v.at[0]) * (1 / v.k - 1 / k), y: v.y + (py - v.at[1]) * (1 / v.k - 1 / k) };
      draw();
    };
    const down = (e: globalThis.PointerEvent) => {
      fingers.set(e.pointerId, pos(e));
      if (fingers.size === 1) moved.current = 0;
      start = fingers.size === 1 && e.pointerType === "touch" && view.current.whole ? [e.clientX, e.clientY] : null;
      left = false;
      apart = 0;
      cancelAnimationFrame(frame.current);
    };
    const move = (e: globalThis.PointerEvent) => {
      const a = fingers.get(e.pointerId), b = pos(e);
      if (!a) return;
      fingers.set(e.pointerId, b);
      moved.current += Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (moved.current < 6 || left) return;
      if (start) {
        const dx = e.clientX - start[0], dy = e.clientY - start[1];
        if (Math.hypot(dx, dy) < LOCK) return;
        start = null;
        left = dx > 0 && sideways(dx, dy);
        if (left) return;
      }
      const v = view.current;
      view.current = { ...v, whole: false, x: v.x - (b[0] - a[0]) / v.k / fingers.size, y: v.y - (b[1] - a[1]) / v.k / fingers.size };
      if (fingers.size === 2) {
        const [p, q] = [...fingers.values()], now = Math.hypot(p[0] - q[0], p[1] - q[1]);
        if (apart) zoom(now / apart, [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2]);
        apart = now;
      }
      draw();
    };
    const up = (e: globalThis.PointerEvent) => { fingers.delete(e.pointerId); apart = 0; };
    const wheel = (e: WheelEvent) => { e.preventDefault(); cancelAnimationFrame(frame.current); zoom(Math.exp(-e.deltaY / (e.ctrlKey ? 100 : 500)), pos(e)); };
    el.addEventListener("pointerdown", down);
    addEventListener("pointermove", move);
    addEventListener("pointerup", up);
    addEventListener("pointercancel", up);
    el.addEventListener("wheel", wheel, { passive: false });
    return () => {
      cancelAnimationFrame(frame.current);
      el.removeEventListener("pointerdown", down);
      removeEventListener("pointermove", move);
      removeEventListener("pointerup", up);
      removeEventListener("pointercancel", up);
      el.removeEventListener("wheel", wheel);
    };
  }, [box]);
  return camera.current;
}
