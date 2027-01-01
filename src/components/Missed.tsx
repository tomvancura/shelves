import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { api } from "../api.ts";
import { hasPlace } from "../books.ts";
import { drawBook, toJpeg } from "../photo.ts";
import { addOutlined, label, outlinedBook, startOutline, type Draft } from "../review.ts";
import { cornerOf, dragCorner, moveTo, outline, type Rectangle } from "../shape.ts";
import { Lens } from "./Crop.tsx";
import { NextStep, Pictures, Question } from "./Review.tsx";
import { Button, toTop } from "./ui.tsx";

const rad = Math.PI / 180, MOST = 45; // how far an outline can lean, in degrees

interface Props {
  draft: Draft;
  onChange: (step: (d: Draft) => Draft) => void;
  say: (text: string) => void;
  onClose: () => void;
  onUnseen?: () => void; // adds a book that isn't in the photo
}

/* Outlines a book that the scan missed. Its spine is then read like any other, and it takes its place in the row. */
export function Missed({ draft, onChange, say, onClose, onUnseen }: Props) {
  const ar = draft.row.width / draft.row.height, [box, setBox] = useState(() => startOutline(draft, ar)), [reading, setReading] = useState(false);
  useLayoutEffect(toTop, []);
  const degrees = Math.round(box.lean / rad);

  const add = async () => {
    let book = outlinedBook(box, ar);
    setReading(true);
    say("");
    try {
      const c = document.createElement("canvas");
      drawBook(c, draft, { ...book, dir: "across" }, false); // sent as photographed, since the lettering may run any way
      const read = await api.readSpines([await toJpeg(c)]);
      if (!Array.isArray(read) || read.length !== 1) throw new Error("unexpected answer");
      [book] = label([book], read);
    } catch {
      say("The book is added, but its spine couldn’t be read. Type the title below.");
    }
    onChange(d => d.id === draft.id ? addOutlined(d, book) : d);
    onClose();
  };
  return (
    <section className="mx-auto max-w-[620px]">
      <Pictures><Outliner draft={draft} ar={ar} box={box} onBox={reading ? undefined : setBox} /></Pictures>
      <Question hint="Tap the book, then drag the brass dots to its top left and bottom right corners. Swipe the photo to see the rest of the row.">Which book was missed?</Question>
      <label className="mt-3 flex min-h-11 items-center gap-3.5 font-semibold">
        Lean
        <input type="range" min={-MOST} max={MOST} value={degrees} disabled={reading} aria-valuetext={`${degrees} degrees`} onChange={e => setBox(b => ({ ...b, lean: +e.target.value * rad }))} className="h-11 min-w-0 flex-1 accent-green" />
        <span aria-hidden="true" className="w-10 text-right font-normal text-mute tabular-nums">{degrees}°</span>
      </label>
      {onUnseen && <Button look="link" disabled={reading} onClick={onUnseen}>It isn’t in the photo</Button>}
      <NextStep back="Cancel" onBack={reading ? undefined : onClose} disabled={reading} onNext={add}>{reading ? "Reading the spine…" : "Add this book"}</NextStep>
    </section>
  );
}

// The row, large enough to draw on, and wider than the screen if it has to be. Books that were found are dimmed, so the missed one stands out.
// All is measured in heights of the photo, so that angles are true.
function Outliner({ draft, ar, box, onBox }: { draft: Draft; ar: number; box: Rectangle; onBox?: (box: Rectangle) => void }) {
  const scroller = useRef<HTMLDivElement>(null), photo = useRef<HTMLDivElement>(null), [url, setUrl] = useState("");
  const drag = useRef<{ part: string; x: number; y: number; box: Rectangle }>(null), [lens, setLens] = useState<{ end: boolean; finger: { x: number; y: number }; width: number } | null>(null);
  useEffect(() => {
    const made = URL.createObjectURL(draft.blob);
    setUrl(made);
    return () => URL.revokeObjectURL(made);
  }, [draft.blob]);
  // Starts with the outline in the middle. The pictures are only on the page after the first time round.
  useLayoutEffect(() => {
    const el = scroller.current!;
    el.scrollLeft = photo.current!.offsetLeft + box.cx * photo.current!.clientHeight - el.clientWidth / 2;
  }, []);

  const at = (e: { clientX: number; clientY: number }) => {
    const r = photo.current!.getBoundingClientRect();
    return { x: (e.clientX - r.left) / r.height, y: (e.clientY - r.top) / r.height };
  };
  const look = (e: PointerEvent<HTMLElement>) => {
    const part = drag.current?.part;
    setLens(part && part !== "box" ? { end: part === "end", finger: { x: e.clientX, y: e.clientY }, width: photo.current!.clientWidth } : null);
  };
  const start = (e: PointerEvent<HTMLElement>) => {
    if (!onBox || e.button) return;
    drag.current = { part: (e.target as HTMLElement).dataset.corner ?? "box", ...at(e), box };
    e.currentTarget.setPointerCapture(e.pointerId);
    look(e);
  };
  const go = (e: PointerEvent<HTMLElement>) => {
    const d = drag.current;
    if (!d || !onBox) return;
    const p = at(e), dx = p.x - d.x, dy = p.y - d.y;
    look(e);
    if (d.part === "box") { onBox(moveTo(d.box, d.box.cx + dx, d.box.cy + dy, ar)); return; }
    const end = d.part === "end", [x, y] = cornerOf(d.box, end);
    onBox(dragCorner(d.box, end, x + dx, y + dy, ar));
  };
  const stop = () => { drag.current = null; setLens(null); };
  // With Shift the arrow keys drag the bottom right corner.
  const press = (e: KeyboardEvent) => {
    const by = ({ ArrowLeft: [-.01, 0], ArrowRight: [.01, 0], ArrowUp: [0, -.01], ArrowDown: [0, .01] } as Record<string, [number, number]>)[e.key];
    if (!by || !onBox) return;
    e.preventDefault();
    const [x, y] = e.shiftKey ? cornerOf(box, true) : [box.cx, box.cy];
    onBox(e.shiftKey ? dragCorner(box, true, x + by[0], y + by[1], ar) : moveTo(box, x + by[0], y + by[1], ar));
  };

  const style = { left: `${(box.cx - box.w / 2) / ar * 100}%`, top: `${(box.cy - box.h / 2) * 100}%`, width: `${box.w / ar * 100}%`, height: `${box.h * 100}%`, rotate: `${box.lean}rad` };
  const knob = "knob absolute -m-[22px] size-11 scale-[.6] rounded-full after:absolute after:-inset-3.5 after:rounded-full";
  const corner = lens && cornerOf(box, lens.end);
  return (
    <div ref={scroller} className="overflow-x-auto rounded-[5px] bg-[#17100a] select-none">
      <div className="mx-auto w-max px-6 py-5">
        <div ref={photo} className="relative h-[min(360px,40vh)]" style={{ aspectRatio: ar }}
          onClick={e => {
            if (!onBox || (e.target as Element).closest("[data-outline]")) return;
            const { x, y } = at(e);
            onBox(moveTo(box, x, Math.abs(y - box.cy) < box.h / 2 ? box.cy : y, ar)); // a tap anywhere on a spine moves it along, not up or down
          }}>
          {url && <img src={url} alt="The row you photographed" draggable={false} className="size-full max-w-none" />}
          <svg viewBox="0 0 1 1" preserveAspectRatio="none" aria-hidden="true" className="pointer-events-none absolute inset-0 size-full fill-[#0009] stroke-[#fff8] *:[vector-effect:non-scaling-stroke]">
            {draft.books.filter(hasPlace).map(b => <polygon key={b.id} points={outline(b).join(" ")} strokeWidth="1" />)}
          </svg>
          <div data-outline role="group" tabIndex={0} aria-label="Outline of the missed book. The arrow keys move it, and with Shift they change its size."
            className={`absolute touch-none border-3 border-glow shadow-[0_0_0_1px_#000,inset_0_0_0_1px_#000] ${onBox ? "cursor-move" : ""}`} style={style}
            onPointerDown={start} onPointerMove={go} onPointerUp={stop} onPointerCancel={stop} onKeyDown={press}>
            {onBox && <>
              <span data-corner="start" className={`${knob} top-0 left-0`} />
              <span data-corner="end" className={`${knob} top-full left-full`} />
            </>}
          </div>
        </div>
      </div>
      {corner && <Lens url={url} x={corner[0] / ar} y={corner[1]} finger={lens.finger} width={lens.width}><div className="absolute border-2 border-glow" style={style} /></Lens>}
    </div>
  );
}
