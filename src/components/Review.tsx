import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { flushSync } from "react-dom";
import { api } from "../api.ts";
import { asked, hasPlace, listed, plural, where } from "../books.ts";
import type { Match } from "../lookup.ts";
import { drawBook, toJpeg } from "../photo.ts";
import { accept, addMissed, again, choose, drop, goTo, keep, label, lookAgain, parts, progress, split, turn, type Draft, type DraftBook, type Text } from "../review.ts";
import { pointAt } from "./Crop.tsx";
import { Button, Buttons, CategorySelect, Cover, Field, Input, Panel, TopRow } from "./ui.tsx";

interface Props {
  draft: Draft;
  onChange: (step: (d: Draft) => Draft) => void;
  onDiscard: () => void;
  say: (text: string) => void;
}

/* Check one book at a time */
export function Review({ draft, onChange, onDiscard, say }: Props) {
  const book = draft.books[draft.n], placed = hasPlace(book);
  // What is being typed, and any dividing lines, belong to one book and are ignored once another is shown.
  const [typing, setTyping] = useState<Text & { id: number }>(), [cutting, setCutting] = useState<{ id: number; lines: number[] }>();
  const [splitting, setSplitting] = useState(false), title = useRef<HTMLInputElement>(null);
  const text: Text = typing?.id === book.id ? typing : book, lines = cutting?.id === book.id ? cutting.lines : null;

  const type = (change: Partial<Text>) => setTyping({ id: book.id, title: text.title, author: text.author, category: text.category, ...change });
  // Puts what was typed into the draft, then takes the next step.
  const go = (step: (d: Draft) => Draft = d => d) => {
    onChange(d => step(keep(d, text)));
    setTyping(undefined);
  };
  const cut = (lines: number[]) => setCutting({ id: book.id, lines });

  const divide = async () => {
    let pieces = parts(book, lines!);
    setSplitting(true);
    say("");
    try {
      const pictures = [];
      for (const p of pieces) {
        const c = document.createElement("canvas");
        drawBook(c, draft, { ...p, dir: "across" }, false); // sent as photographed, since the lettering may run any way
        pictures.push(await toJpeg(c));
      }
      const read = await api.readSpines(pictures);
      if (!Array.isArray(read) || read.length !== pieces.length) throw new Error("unexpected answer");
      pieces = label(pieces, read);
    } catch {
      say("Split done, but the titles couldn’t be read. Type them in below.");
    }
    setSplitting(false);
    onChange(d => d.id === draft.id ? split(d, book.id, pieces) : d);
  };
  return (
    <section>
      <Panel>
        <Strip draft={draft} onPick={i => { if (!lines) go(d => goTo(d, i)); }} />
        <TopRow className="mt-3">
          <h2>{lines ? `Split into ${lines.length + 1}` : `Book ${draft.n + 1} of ${draft.books.length}`}</h2>
          <Button disabled={!placed} onClick={() => lines ? onChange(turn) : go(turn)}>Turn picture</Button>
        </TopRow>
        <CloseUp draft={draft} book={book} lines={lines} onLines={cut} />
        {lines
          ? (
            <div>
              <p className="mt-2.5">Drag each line to the gap between two books. If the books aren’t lying flat, turn the picture first.</p>
              <Buttons>
                <Button disabled={lines.length > 6} onClick={() => cut(even(lines.length + 1))}>Add a line</Button>
                <Button disabled={lines.length < 2} onClick={() => cut(even(lines.length - 1))}>Remove a line</Button>
              </Buttons>
              <Buttons>
                <Button onClick={() => setCutting(undefined)}>Cancel</Button>
                <Button look="go" disabled={splitting} onClick={divide}>{splitting ? "Reading each book…" : "Split here"}</Button>
              </Buttons>
            </div>
          )
          : (
            <div>
              {/* Typing counts once the field is left, or on Enter, so each letter isn't looked up. */}
              <div onBlur={() => { if (typing) go(); }} onKeyDown={e => { if (e.key === "Enter" && typing) go(); }}>
                {book.unsure && <p className="font-semibold text-warn">Hard to read, please check this one.</p>}
                <Field label="Title">
                  <Input ref={title} value={text.title} onChange={e => type({ title: e.target.value })}
                    className={`font-serif text-xl/[1.3]! font-bold ${book.unsure ? "border-2! border-warn!" : ""}`} />
                </Field>
                <Buttons>
                  <Field label="Author"><Input value={text.author} onChange={e => type({ author: e.target.value })} /></Field>
                  <Field label="Category"><CategorySelect value={text.category} onChange={e => type({ category: e.target.value })} /></Field>
                </Buttons>
              </div>
              <Buttons>
                <Button disabled={!draft.n} onClick={() => go(d => goTo(d, d.n - 1))}>Back</Button>
                <Button look="go" className="grow-2!" onClick={() => text.title.trim() ? go(accept) : title.current?.focus()}>Accept</Button>
              </Buttons>
              <Suggestions book={book} onChoose={m => go(d => choose(d, m))} onRetry={() => go(lookAgain)} />
              <Buttons>
                <Button disabled={!placed} onClick={() => { go(); cut([.5]); }}>Split into separate books</Button>
                {/* Phones only open the keyboard while the tap is being handled, so the new book has to be on screen by then. */}
                <Button onClick={() => { flushSync(() => go(addMissed)); title.current?.focus(); }}>Add a missed book</Button>
                <Button onClick={() => onChange(drop)}>Not a book</Button>
              </Buttons>
              <Button look="link" onClick={onDiscard}>Discard this scan</Button>
            </div>
          )}
      </Panel>
    </section>
  );
}
const even = (n: number) => Array.from({ length: n }, (_, i) => (i + 1) / (n + 1));
const pct = (v: number) => `${v * 100}%`;

// The whole row, with each book marked: green once accepted, framed while it is being checked.
function Strip({ draft, onPick }: { draft: Draft; onPick: (index: number) => void }) {
  const holder = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => holder.current!.replaceChildren(draft.row), [draft.row]);
  return (
    <div className="relative mt-3 border-4 border-oak bg-black">
      <div ref={holder} className="*:block *:max-h-[120px] *:w-full" />
      {draft.books.map((b, i) => hasPlace(b) && (
        <span key={b.id} title={b.title} onClick={() => onPick(i)}
          className={`absolute cursor-pointer ${i === draft.n ? "z-1 border-3 border-glow shadow-[0_0_0_1px_#000]" : `border border-[#fff5] ${b.ok ? "bg-[#2d8a5e88]" : "bg-[#0007]"}`}`}
          style={{ left: pct(b.x0!), top: pct(b.y0!), width: pct(b.x1! - b.x0!), height: pct(b.y1! - b.y0!) }} />
      ))}
    </div>
  );
}

// The book itself, turned to be read. While splitting it is larger, with lines to drag between the books.
// Books lie flat in the turned picture, so every line is level.
function CloseUp({ draft, book, lines, onLines }: { draft: Draft; book: DraftBook; lines: number[] | null; onLines: (lines: number[]) => void }) {
  const canvas = useRef<HTMLCanvasElement>(null), held = useRef(-1);
  const { photo, frame } = draft, { x0, x1, y0, y1, dir } = book, whole = !lines;
  useLayoutEffect(() => drawBook(canvas.current!, { photo, frame }, { x0, x1, y0, y1, dir }, whole), [photo, frame, x0, x1, y0, y1, dir, whole]);
  const move = (i: number, to: number) => onLines(lines!.with(i, Math.min(.97, Math.max(.03, to))));
  const drop = () => { held.current = -1; };
  return (
    <div className={`mt-3 grid min-h-[110px] items-center overflow-x-auto bg-[#17100a] p-2.5 text-center ${lines ? "justify-start" : ""}`}>
      <div className={`relative inline-block justify-self-center ${lines ? "max-w-none cursor-ns-resize touch-pan-x" : "max-w-full"}`}
        onPointerDown={e => {
          if (!lines) return;
          const { y } = pointAt(e);
          held.current = lines.reduce((near, v, i) => Math.abs(v - y) < Math.abs(lines[near] - y) ? i : near, 0);
          e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerMove={e => { if (lines && held.current >= 0) move(held.current, pointAt(e).y); }}
        onPointerUp={drop} onPointerCancel={drop}>
        <canvas ref={canvas} className={`mx-auto block ${lines ? "h-[210px] max-w-none" : "max-h-[38vh] max-w-full"}`} />
        {lines?.map((v, i) => (
          <div key={i} role="slider" tabIndex={0} aria-label={`Dividing line ${i + 1}`} aria-valuenow={Math.round(v * 100)} style={{ top: pct(v) }}
            className="absolute inset-x-0 -mt-[15px] h-[30px] bg-linear-[#0000_13px,var(--color-glow)_13px_17px,#0000_17px]"
            onKeyDown={e => {
              const by = { ArrowUp: -.01, ArrowDown: .01 }[e.key];
              if (by) { e.preventDefault(); move(i, v + by); }
            }} />
        ))}
      </div>
    </div>
  );
}

/* What Open Library found */
function Suggestions({ book, onChoose, onRetry }: { book: DraftBook; onChoose: (match: Match | null) => void; onRetry: () => void }) {
  const look = book.look?.asked === asked(book) ? book.look : undefined;
  let body: ReactNode = null;
  if (look?.wait) body = <p>Looking this up in Open Library…</p>;
  else if (look?.failed) body = <><p>Open Library couldn’t be reached.</p><Button look="link" className="text-ink" onClick={onRetry}>Try again</Button></>;
  else if (look?.options?.length) {
    body = (
      <>
        <p>{book.ok && book.auto ? "Accepted for you: the title and author match Open Library."
          : look.match ? "Found in Open Library"
          : look.kept ? "Keeping your title and author, without a cover or year."
          : "Is it one of these?"}</p>
        {look.options.map(o => (
          <Choice key={o.ol} chosen={look.match?.ol === o.ol} onChoose={() => onChoose(o)}>
            <span className="grid grid-cols-[44px_1fr] items-center gap-3">
              {o.cover ? <Cover key={o.cover} id={o.cover} className="h-16 w-11" /> : <span className="h-16 w-11 bg-oak shadow-[0_1px_3px_#0006]" />}
              <span className="col-start-2 row-start-1 wrap-anywhere">
                <b className="font-serif leading-[1.15] text-balance">{o.title}</b>
                <span className="block text-[15px]/[1.2] text-mute in-aria-pressed:text-[#dcd0b4]">{listed(o.author || "Unknown author", o.year)}</span>
              </span>
            </span>
          </Choice>
        ))}
        <Choice chosen={!!look.kept} onChoose={() => onChoose(null)}>None of these</Choice>
      </>
    );
  } else if (look) body = <p>Not in Open Library. Check the spelling, or keep it as it is.</p>;
  return <div aria-live="polite" className="mt-3 text-mute">{body}</div>;
}
const Choice = ({ chosen, onChoose, children }: { chosen: boolean; onChoose: () => void; children: ReactNode }) => (
  <button type="button" aria-pressed={chosen} onClick={() => { if (!chosen) onChoose(); }}
    className="mt-2 block min-h-[46px] w-full rounded-[3px] border border-l-4 border-line border-l-gold bg-hi p-2 text-left text-base/[1.2] text-ink aria-pressed:border-gold aria-pressed:bg-green aria-pressed:text-cream aria-pressed:shadow-[0_0_0_2px_var(--color-gold)]">
    {children}
  </button>
);

/* Every book is accepted */
export function Done({ draft, saving, onChange, onSave, onDiscard }: Omit<Props, "say"> & { saving: boolean; onSave: () => void }) {
  const { auto, waiting, open } = progress(draft);
  return (
    <section>
      <Panel>
        <h2>{plural(draft.books.length, "book")} ready for {where(draft.spot)}</h2>
        <p>{[
          auto && `${plural(auto, "book")} matched Open Library and ${auto === 1 ? "was" : "were"} accepted for you.`,
          waiting && `Still looking up ${plural(waiting, "book")}. Saving now keeps them without a cover or year.`,
          open && `${plural(open, "book")} ${open === 1 ? "has" : "have"} possible matches to choose from. Review again to see them.`,
        ].filter(Boolean).join(" ")}</p>
        <Buttons>
          <Button disabled={!draft.books.length} onClick={() => onChange(again)}>Review again</Button>
          <Button look="go" disabled={saving || !draft.books.length} onClick={onSave}>Save row</Button>
        </Buttons>
        <Button look="link" onClick={onDiscard}>Discard this scan</Button>
      </Panel>
    </section>
  );
}
