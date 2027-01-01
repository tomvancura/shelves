import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { api } from "../api.ts";
import { clean, countBooks, newRoom, nextFreeRow, norm, plural, idFor, reason, roomKeys, rowsIn } from "../books.ts";
import { LENS, lensAt, ZOOM } from "../lens.ts";
import { askToNotify, notices } from "../notices.ts";
import { cropRow, drawn, toJpeg, type Frame } from "../photo.ts";
import { readRow, type Sent } from "../reading.ts";
import { lookedUp, newId, withIds, type Draft } from "../review.ts";
import { canEdit } from "../sharing.ts";
import type { SharedLibrary, Sharing, Shelves, Spot } from "../types.ts";
import { Shelving } from "./Shelving.tsx";
import { Button, Buttons, Field, Input, Panel, Select, toTop } from "./ui.tsx";

export interface Photo { id: number; url: string; image: ImageBitmap; file: Blob; row?: Sent } // row: one that was being read when the app was closed

interface Props {
  photo: Photo;
  shelves: Shelves;
  shared: SharedLibrary[];
  sharing: Sharing[]; // the user's own libraries, with those that have no rows left
  start: { room: string; bookcase: string; library?: string }; // library: a shared one, if the row goes there
  onStart: (start: Props["start"]) => void; // kept if another photo is picked for this scan
  onSend: (row: Sent) => Promise<unknown>; // keeps it, as the app can be closed from here on
  onFailed: () => void;
  onRead: (draft: Draft) => void;
  onCancel: () => void;
  say: (text: string) => void;
}

export function Crop({ photo, shelves, shared, sharing, start, onStart, onSend, onFailed, onRead, onCancel, say }: Props) {
  const [box, setBox] = useState<Frame>(() => {
    const { row, image } = photo;
    return row ? { l: row.frame.x / image.width, t: row.frame.y / image.height, r: (row.frame.x + row.frame.w) / image.width, b: (row.frame.y + row.frame.h) / image.height } : { l: .05, t: .35, r: .95, b: .65 };
  });
  const editable = shared.filter(canEdit), rowsOf = (library?: string) => editable.find(l => l.id === library)?.shelves ?? shelves;
  const nextRow = (at: Props["start"]) => String(nextFreeRow(rowsOf(at.library), at.room, +at.bookcase));
  const [shelf, setShelf] = useState(() => photo.row ? String(photo.row.spot.shelf) : nextRow(start));
  const [reading, setReading] = useState<{ scan: string; started: boolean; offline: boolean } | null>(() => photo.row ? { scan: photo.row.scan, started: false, offline: false } : null), [found, setFound] = useState(false), stop = useRef<AbortController>(null), heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (photo.row) void follow(photo.row, true);
    return () => stop.current?.abort();
  }, []);
  // The button pressed is far down the page, and what replaces it starts at the top.
  useLayoutEffect(() => {
    toTop();
    if (reading) heading.current?.focus({ preventScroll: true });
  }, [!reading]);

  const move = (to: Props["start"]) => { onStart(to); setShelf(nextRow(to)); };
  const filled = roomKeys(shelves), own = [...filled.map(r => rowsIn(shelves, r)[0].room), ...sharing.map(s => s.room).filter(r => !filled.includes(norm(r)))];
  const unnamed = newRoom(own), spot: Spot = { room: start.room.trim() || unnamed, bookcase: Math.max(1, +start.bookcase || 1), shelf: Math.max(1, +shelf || 1) };
  const there = rowsOf(start.library), taken = there[idFor(there, spot)];
  // The libraries a row can go into. A shared one is named with its owner, as two people can each have a Living room.
  const targets: { name: string; to: Props["start"] }[] = [
    ...own.map(room => ({ name: room, to: { room, bookcase: "1" } })),
    ...editable.map(l => ({ name: `${l.room}, ${l.owner}`, to: { room: l.room, bookcase: "1", library: l.id } })),
  ];
  const [naming, setNaming] = useState(false), known = targets.findIndex(t => t.to.library === start.library && norm(t.to.room) === norm(start.room));
  const target = naming ? -1 : known;

  // Has a row read and goes on to check its books. "again" if it was being read when the app was closed.
  const follow = async (row: Sent, again: boolean) => {
    const { signal } = stop.current = new AbortController(), { scan, spot, library, seen, blob, file, frame } = row;
    setReading({ scan, started: false, offline: false });
    say("");
    try {
      if (!again) await onSend(row);
      const { books: found, looks } = await readRow(row, api, {
        again, stop: signal,
        onStarted: () => setReading(r => r && { ...r, started: true }),
        onOffline: offline => setReading(r => r && { ...r, offline }),
      });
      if (found.length) {
        const books = withIds(found.map(o => clean(o, frame.w / frame.h, row.width, row.height))), canvas = await drawn(blob);
        signal.throwIfAborted();
        setFound(true);
        await new Promise(done => setTimeout(done, 250)); // the books fade out
        signal.throwIfAborted();
        onRead(lookedUp({ id: newId(), scan, spot, library, seen, blob, row: canvas, photo: photo.image, file, frame, books, n: 0, trail: [], all: false, done: false }, looks));
        return;
      }
      say("No spines found. Adjust the frame and try again.");
    } catch (e) {
      if (signal.aborted) return;
      say(`Couldn’t read the photo (${reason(e)}). Try again.`);
    }
    onFailed();
    setReading(null);
  };
  const send = async () => {
    try {
      const { row, frame } = cropRow(photo.image, box), blob = await toJpeg(row);
      await follow({ scan: crypto.randomUUID(), spot, library: start.library, seen: { version: taken?.version }, frame, width: row.width, height: row.height, blob, file: photo.file }, false);
    } catch (e) { say(`Couldn’t read the photo (${reason(e)}). Try again.`); }
  };
  if (reading) {
    const { scan, started, offline } = reading;
    return (
      <section>
        <Panel className={`text-center transition-opacity duration-250 ${found ? "opacity-0" : ""}`}>
          <h2 ref={heading} tabIndex={-1} className="outline-none">Reading the spines…</h2>
          <p className="mt-1 text-mute">{offline ? "No connection. Still trying…" : started ? "This usually takes about half a minute. You can close Shelves meanwhile." : "Sending the photo. Keep Shelves open for a moment."}</p>
          <Shelving />
          {started && <Notify scan={scan} />}
          <Button className="mt-4 min-w-[130px]" onClick={onCancel}>Cancel</Button>
        </Panel>
      </section>
    );
  }
  return (
    <section>
      <Panel>
        <h2>Frame one row</h2>
        <p>Drag the brass dots to the row’s top left and bottom right corners.</p>
        <Framer url={photo.url} box={box} onBox={setBox} />
        <Buttons>
          <Field label="Library" className="basis-full!">
            <Select value={target} onChange={e => { const t = targets[+e.target.value]; setNaming(!t); move(t?.to ?? { room: "", bookcase: "1" }); }}>
              {targets.map((t, i) => <option key={i} value={i}>{t.name}</option>)}
              <option value={-1}>New library…</option>
            </Select>
          </Field>
          {target < 0 && <Field label="Its name" className="basis-full!"><Input value={start.room} placeholder={unnamed} onChange={e => { setNaming(true); move({ ...start, room: e.target.value }); }} /></Field>}
          <Field label="Bookshelf"><Input type="number" min="1" value={start.bookcase} onChange={e => move({ ...start, bookcase: e.target.value })} /></Field>
          <Field label="Row from top"><Input type="number" min="1" value={shelf} onChange={e => setShelf(e.target.value)} /></Field>
        </Buttons>
        <p className="font-semibold text-warn">{taken && `This row already holds ${plural(countBooks([taken]), "book")}. Saving replaces them.`}</p>
        <Buttons>
          <Button onClick={onCancel}>Cancel</Button>
          <Button look="go" onClick={send}>Read this row</Button>
        </Buttons>
      </Panel>
    </section>
  );
}

// Offers a notification for when the row is read, where this device can show one and hasn't been asked before.
function Notify({ scan }: { scan: string }) {
  const [state, setState] = useState(notices);
  useEffect(() => { if (state === "on") api.notifyRow(scan).catch(() => setState("failed")); }, [state, scan]);
  if (state === "off") return null;
  return (
    <div className="mt-4">
      {state === "ask" ? <Button look="go" onClick={async () => setState(await askToNotify())}>Notify me when it’s done</Button>
        : <p role="status">{state === "on" ? "You’ll get a notification when it’s done." : "Notifications couldn’t be turned on. Open Shelves again in a minute to see the books."}</p>}
    </div>
  );
}

const within = (low: number, v: number, high: number) => Math.max(low, Math.min(high, v));
// Where a finger is on an element, from 0 to 1 each way.
export function pointAt(e: PointerEvent<HTMLElement>) {
  const r = e.currentTarget.getBoundingClientRect();
  return { x: within(0, (e.clientX - r.left) / r.width, 1), y: within(0, (e.clientY - r.top) / r.height, 1) };
}

// The photo with a frame to move, or to resize by its two brass corners.
function Framer({ url, box, onBox }: { url: string; box: Frame; onBox: (box: Frame) => void }) {
  const drag = useRef<{ corner?: string; from: { x: number; y: number }; box: Frame }>(null);
  const [lens, setLens] = useState<{ corner: string; finger: { x: number; y: number }; width: number } | null>(null); // width: the photo's, on screen
  const look = (e: PointerEvent<HTMLElement>) => {
    const corner = drag.current?.corner;
    setLens(corner ? { corner, finger: { x: e.clientX, y: e.clientY }, width: e.currentTarget.clientWidth } : null);
  };
  const start = (e: PointerEvent<HTMLElement>) => {
    drag.current = { corner: (e.target as HTMLElement).dataset.corner, from: pointAt(e), box };
    e.currentTarget.setPointerCapture(e.pointerId);
    look(e);
  };
  const go = (e: PointerEvent<HTMLElement>) => {
    if (!drag.current) return;
    look(e);
    const { corner, from, box: o } = drag.current, p = pointAt(e);
    if (corner === "start") onBox({ ...o, l: Math.min(p.x, o.r - .05), t: Math.min(p.y, o.b - .05) });
    else if (corner === "end") onBox({ ...o, r: Math.max(p.x, o.l + .05), b: Math.max(p.y, o.t + .05) });
    else {
      const dx = within(-o.l, p.x - from.x, 1 - o.r), dy = within(-o.t, p.y - from.y, 1 - o.b);
      onBox({ l: o.l + dx, r: o.r + dx, t: o.t + dy, b: o.b + dy });
    }
  };
  const stop = () => { drag.current = null; setLens(null); };
  const knob = "knob absolute -m-[22px] size-11 rounded-full";
  return (
    <div className="relative mt-3 touch-none overflow-hidden select-none" onPointerDown={start} onPointerMove={go} onPointerUp={stop} onPointerCancel={stop}>
      <img src={url} alt="Your photo" draggable={false} className="w-full" />
      <div className="absolute border-2 border-gold shadow-[0_0_0_2000px_#000a]"
        style={{ left: `${box.l * 100}%`, top: `${box.t * 100}%`, width: `${(box.r - box.l) * 100}%`, height: `${(box.b - box.t) * 100}%` }}>
        <span data-corner="start" className={`${knob} top-0 left-0`} />
        <span data-corner="end" className={`${knob} top-full left-full`} />
      </div>
      {lens && (
        <Lens url={url} x={lens.corner === "start" ? box.l : box.r} y={lens.corner === "start" ? box.t : box.b} finger={lens.finger} width={lens.width}>
          <div className="absolute border-2 border-gold shadow-[0_0_0_2000px_#0006]"
            style={{ left: `${box.l * 100}%`, top: `${box.t * 100}%`, width: `${(box.r - box.l) * 100}%`, height: `${(box.b - box.t) * 100}%` }} />
        </Lens>
      )}
    </div>
  );
}

// The photo around the corner being dragged, enlarged, with that corner in the middle. "children" is the frame, drawn on it.
// It is outside the page's own layout, so nothing there can cut it off.
interface LensProps { url: string; x: number; y: number; finger: { x: number; y: number }; width: number; children: ReactNode }
export function Lens({ url, x, y, finger, width, children }: LensProps) {
  const at = lensAt(finger, { w: window.innerWidth, h: window.innerHeight });
  return createPortal(
    <div aria-hidden="true" className="lens pointer-events-none fixed z-10 overflow-hidden rounded-full" style={{ width: LENS, height: LENS, left: at.x - LENS / 2, top: at.y - LENS / 2 }}>
      <div className="absolute top-1/2 left-1/2" style={{ width: width * ZOOM, transform: `translate(${-x * 100}%, ${-y * 100}%)` }}>
        <img src={url} alt="" className="w-full max-w-none" />
        {children}
      </div>
    </div>, document.body);
}
