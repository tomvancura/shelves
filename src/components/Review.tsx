import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { createPortal, flushSync } from "react-dom";
import { api } from "../api.ts";
import { byline } from "../authors.ts";
import { asked, hasPlace, listed, plural } from "../books.ts";
import { googleUrl, recordUrl, sourceId, type Match } from "../lookup.ts";
import { drawBook, toJpeg } from "../photo.ts";
import { accept, addMissed, again, agreed, alone, back, begin, choose, drop, forLater, giveUp, goTo, identify, keep, label, lookAgain, markReadable, markUnclear, parts, postpone, progress, split, standing, summary, turn, type Draft, type DraftBook, type Text } from "../review.ts";
import { isShared } from "../sharing.ts";
import type { Sharing } from "../types.ts";
import { Authors } from "./Authors.tsx";
import { pointAt } from "./Crop.tsx";
import { canScan, IsbnScanner } from "./IsbnScanner.tsx";
import { Missed } from "./Missed.tsx";
import { EDGES, Edges, foot, outlined, tapped } from "./Outline.tsx";
import { Button, CategorySelect, Cover, Field, Input, OpenLibraryLogo, PoweredByGoogle, toTop } from "./ui.tsx";

interface Props {
  draft: Draft;
  onChange: (step: (d: Draft) => Draft) => void;
  say: (text: string) => void;
}

/* The pictures stay above the part that scrolls. The screens below fill this from where they are, as the pictures share their state. */
export const PicturesBar = () => <div id="pictures" className="bar steady band pb-2.5" />;
export function Pictures({ children }: { children: ReactNode }) {
  const [bar, setBar] = useState<Element | null>(null);
  useLayoutEffect(() => setBar(document.getElementById("pictures")), []); // before anything is painted
  return bar && createPortal(<div className="mx-auto max-w-[620px]">{children}</div>, bar);
}

/* Before the first book: how many were found, and how many need the person. The numbers settle while it is open. */
export function Summary({ draft, onChange, say }: Props) {
  const { found, identified, looking, check } = summary(draft), all = identified === found, by = agreed(draft.books), some = alone(draft.books), [adding, setAdding] = useState(false);
  if (adding) return <Missed draft={draft} onChange={onChange} say={say} onClose={() => setAdding(false)} />;
  return (
    <section className="mx-auto max-w-[620px]">
      <Pictures><Strip draft={{ ...draft, n: -1 }} onPick={i => onChange(d => begin(d, i))} /></Pictures>
      <h2 className="mt-2.5 text-[23px]/[1.2]">{all ? `${plural(found, "book")} ready` : `${plural(found, "book")} found`}</h2>
      <p role="status" className="mt-0.5 text-mute">{
        looking ? "These numbers settle within about half a minute. You can start now."
          : all ? some ? `Every book was found in ${by}.` : `The title and author of every book agree with ${by}.`
          : draft.books.some(b => b.look?.failed) ? "Open Library couldn’t be reached for some books, so compare those with their spines."
          : "Every book has been looked up."
      }</p>
      <dl className="mt-4 rounded-[6px] border border-line bg-paper">
        <Count n={identified} name="Identified" what={some ? `Found in ${by}` : `The title and author agree with ${by}`} />
        {!all && <Count n={check} name={check === 1 ? "Needs you" : "Need you"} what="Choose the right book or correct the title" />}
        {looking > 0 && <Count n={looking} name="Still being looked up" what="They move up as answers arrive" />}
      </dl>
      <Button look="link" className="mt-1" onClick={() => setAdding(true)}>Add a missed book</Button>
      <NextStep onNext={() => onChange(d => begin(d))}>{all ? "Continue" : looking ? "Start checking" : `Check ${plural(check, "book")}`}</NextStep>
    </section>
  );
}
const Count = ({ n, name, what }: { n: number; name: string; what: string }) => (
  <div className="flex items-center gap-3.5 border-b border-line px-3.5 py-2.5 last:border-0">
    <dt><b className="block font-semibold">{name}</b><span className="block text-[15px]/[1.3] text-mute">{what}</span></dt>
    <dd className="order-first w-10 flex-none text-right font-serif text-[27px]/[1] font-bold tabular-nums">{n}</dd>
  </div>
);

/* Check one book at a time. Each asks one question, and the green button at the bottom is always the next step. */
export function Review({ draft, onChange, say }: Props) {
  const book = draft.books[draft.n], placed = hasPlace(book);
  // What is being typed, any dividing lines and the open help belong to one book and are ignored once another is shown.
  const { typing } = draft, [cutting, setCutting] = useState<{ id: number; lines: number[] }>();
  const [helping, setHelping] = useState<number>(), [splitting, setSplitting] = useState(false), [scanning, setScanning] = useState(false), [adding, setAdding] = useState(false), title = useRef<HTMLInputElement>(null);
  const text: Text = typing?.id === book.id ? typing : book, lines = cutting?.id === book.id ? cutting.lines : null;
  useLayoutEffect(() => { toTop(); }, [book.id, !lines]); // a new book, or its picture to split

  const type = (change: Partial<Text>) => onChange(d => ({ ...d, typing: { id: book.id, title: text.title, author: text.author, category: text.category, ...change } }));
  // Puts what was typed into the draft, then takes the next step.
  const go = (step: (d: Draft) => Draft = d => d, typed = text) => onChange(d => step(keep({ ...d, typing: undefined }, typed)));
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

  const { question, hint, options, google, more, fields, waiting, chosen } = ask(book);
  const { left, later } = progress(draft);
  // What is typed differs from what was searched for. It is only searched for when asked, and can also be used as it is.
  const typed = !!fields && !!text.title.trim() && asked(text) !== book.look?.asked, searchable = typed || (!!fields && !!book.look?.failed);
  // Choosing "None of these" opens the title and author, which may be off the screen.
  const pick = (match: Match | null) => {
    flushSync(() => go(d => choose(d, match)));
    if (!match) title.current?.scrollIntoView({ block: "center" });
  };
  if (adding) {
    return <Missed draft={draft} onChange={onChange} say={say} onClose={() => { setAdding(false); setHelping(undefined); }}
      // Phones only open the keyboard while the tap is being handled, so the new book has to be on screen by then.
      onUnseen={() => { flushSync(() => { setAdding(false); setHelping(undefined); onChange(addMissed); }); title.current?.focus(); }} />;
  }
  return (
    <section className="mx-auto max-w-[620px]">
      <Pictures>
        <Strip draft={draft} onPick={i => { if (!lines) go(d => goTo(d, i)); }} />
        <p className="mt-1.5 flex justify-between text-[15px] text-mute">
          <span>{draft.spot.room}, row {draft.spot.shelf}: book {draft.n + 1} of {draft.books.length}</span><span>{listed(left && `${left} to check`, later && `${later} for later`) || "All checked"}</span>
        </p>
        {placed
          ? <CloseUp draft={draft} book={book} lines={lines} onLines={cut} onTurn={() => lines ? onChange(turn) : go(turn)} />
          : <p className="mt-3 rounded-[5px] bg-[#17100a] p-7 text-center text-[#e9d9b8]">There’s no picture of this book.</p>}
      </Pictures>
      {lines
        ? (
          <>
            <Question hint={`Drag ${lines.length > 1 ? "each line" : "the line"} to the gap between two books. If they aren’t lying flat, turn the picture first.`}>Where does one book end?</Question>
            <div className="mt-1 flex gap-6">
              <Button look="link" disabled={lines.length > 6} onClick={() => cut(even(lines.length + 1))}>Add a line</Button>
              {lines.length > 1 && <Button look="link" onClick={() => cut(even(lines.length - 1))}>Remove a line</Button>}
            </div>
            <NextStep back="Cancel" onBack={splitting ? undefined : () => setCutting(undefined)} disabled={splitting} onNext={divide}>
              {splitting ? "Reading each book…" : `Split into ${lines.length + 1}`}
            </NextStep>
          </>
        )
        : (
          <>
            <div aria-live="polite">
              <Question hint={hint}>{question}</Question>
              {canScan && (!book.ok || book.unclear) && (
                <Button className="mt-3 flex w-full items-center justify-center gap-2.5" onClick={() => setScanning(true)}><Barcode />Scan the barcode on its back</Button>
              )}
              {!book.unclear && !fields && book.look?.failed && <Button look="link" onClick={() => go(lookAgain)}>Try again</Button>}
              {book.unclear && <Button look="link" onClick={() => {
                flushSync(() => go(markReadable));
                title.current?.focus();
              }}>I can read it now</Button>}
              {waiting && <p className="mt-3 rounded-[6px] border border-line bg-paper px-3.5 py-3 text-mute"><b className="block font-serif text-lg/[1.2] text-ink">{book.title}</b>{book.author || "Unknown author"}</p>}
              {options && <Options options={options} google={google} more={more} chosen={chosen} none={!!book.look?.kept} onChoose={pick} />}
            </div>
            {scanning && <IsbnScanner onClose={() => setScanning(false)} onFound={match => { setScanning(false); go(d => identify(d, book.id, match)); }} />}
            {fields && (
              <div className="mt-3 grid gap-2.5" onKeyDown={e => {
                if (e.key !== "Enter" || e.nativeEvent.isComposing || !(e.target instanceof HTMLInputElement)) return;
                e.target.blur();
                if (searchable) go(lookAgain);
              }}>
                <Field label="Title"><Input autoCapitalize="words" enterKeyHint="search" ref={title} value={text.title} onChange={e => type({ title: e.target.value })} className="font-serif text-lg/[1.3]! font-bold" /></Field>
                <Authors key={book.id} value={text.author} onChange={author => type({ author })} enterKeyHint="search" />
                {searchable && <Button onClick={() => go(lookAgain)}>{book.look?.asked ? "Search again" : "Search for this book"}</Button>}
              </div>
            )}
            {(fields || chosen) && (
              <Field label="Category" className="mt-2.5"><CategorySelect value={text.category} onChange={e => go(undefined, { ...text, category: e.target.value })} /></Field>
            )}
            <Help open={helping === book.id} onToggle={open => setHelping(open ? book.id : undefined)}>
              {placed && <Fix name="It shows more than one book" what="Split it into separate books" onPick={() => { go(); cut([.5]); setHelping(undefined); }} />}
              <Fix name="A book next to it was missed" what="Outline it on the photo to add it" onPick={() => { go(); setAdding(true); }} />
              {!book.unclear && <Fix name="I can’t make it out" what="Save it as unclear, to look at another time" onPick={() => { go(markUnclear); setHelping(undefined); }} />}
              <Fix name="It isn’t a book" what="Leave it out" onPick={() => onChange(drop)} />
            </Help>
            <NextStep onBack={draft.trail.length ? () => go(back) : undefined} onLater={() => go(postpone)} onNext={() => go(book.unclear ? markUnclear : accept)}
              disabled={!book.unclear && (!text.title.trim() || (!book.ok && !!options && !chosen && !fields))}>
              {book.ok && asked(text) === asked(book) ? "Next" : typed ? "Use as typed" : fields || waiting ? "Use this title" : chosen ? "Use this book" : "Choose a book"}
            </NextStep>
          </>
        )}
    </section>
  );
}
const Barcode = () => <svg viewBox="0 0 24 24" aria-hidden="true" className="size-6 flex-none fill-none stroke-current stroke-2"><path d="M3 5v14M7 5v14M10.5 5v14M15 5v14M18 5v14M21 5v14" /></svg>;
const even = (n: number) => Array.from({ length: n }, (_, i) => (i + 1) / (n + 1));
const pct = (v: number) => `${v * 100}%`;

// What to ask about a book, from what was read and what the catalogues said.
function ask(book: DraftBook): { question: string; hint: string; options?: Match[]; google?: Match[]; more?: boolean; chosen?: Match | null; fields?: boolean; waiting?: boolean } {
  const { look } = book;
  if (book.unclear) return { question: book.title || "Unclear book", hint: "It’s marked as unclear, and is saved in its place in the row." };
  if (!book.title) {
    return hasPlace(book)
      ? { question: "What does the spine say?", hint: "Type what you can see. The title is enough.", fields: true }
      : { question: "Which book was missed?", hint: "Type its title. The author helps too.", fields: true };
  }
  if (!look || look.wait) return { question: "Looking for this book…", hint: "Checking the title in book catalogues.", waiting: true };
  // The button at the bottom still works meanwhile, so nobody has to wait for this.
  if (look.more && !look.options?.length) return { question: "Looking for this book…", hint: "It isn’t in Open Library, so Google Books is being checked.", waiting: true };
  if (look.options?.length || look.google?.length) {
    const { options = [], google = [], match, kept } = look;
    if (match && look.isbn) return { question: "Matched", hint: "Found by the ISBN on its back cover.", options, google, chosen: match };
    if (match && book.auto) return { question: "Matched", hint: alone([book]) ? `No author was read, but this is the only book found, in ${agreed([book])}.` : `The title and author agree with ${agreed([book])}.`, options, google, chosen: match };
    return {
      question: "Which book is this?", options, google, more: !!look.more, chosen: match, fields: kept,
      hint: kept ? "Correct the title and author if they’re wrong." : book.unsure ? "This one was hard to read, so compare it with the spine." : "Tap the one that matches the spine.",
    };
  }
  return {
    question: "Is this right?", fields: true,
    hint: look.asked !== asked(book) ? "This is what you typed. You can use it as it is, or search for it."
      : look.failed ? "Open Library couldn’t be reached, so check it against the spine."
      : book.unsure ? "This one was hard to read. Correct what you can."
      : "It wasn’t found, so check the spelling.",
  };
}

export const Question = ({ hint, children }: { hint: string; children: ReactNode }) => (
  <>
    <h2 className="mt-1 text-[23px]/[1.2]">{children}</h2>
    <p className="mt-0.5 text-mute">{hint}</p>
  </>
);

// The way on, always in the same place.
interface NextStepProps { back?: string; onBack?: () => void; onLater?: () => void; disabled?: boolean; onNext: () => void; children: ReactNode }
export const NextStep = ({ back = "Back", onBack, onLater, disabled, onNext, children }: NextStepProps) => (
  <div className="steady band fixed inset-x-0 bottom-0 z-2 border-t border-line bg-stone pt-2.5 pb-[calc(10px+env(safe-area-inset-bottom,0px))]">
    <div className="mx-auto flex max-w-[620px] gap-2.5">
      <Button disabled={!onBack} onClick={onBack} className={`${onLater ? "w-[70px] px-2!" : "w-[84px]"} flex-none`}>{back}</Button>
      {onLater && <Button aria-label="Later: come back to this book at the end" onClick={onLater} className="w-[70px] flex-none px-2!">Later</Button>}
      <Button look="go" disabled={disabled} onClick={onNext} className="flex-1 max-sm:px-3!">{children}</Button>
    </div>
  </div>
);

const Help = ({ open, onToggle, children }: { open: boolean; onToggle: (open: boolean) => void; children: ReactNode }) => {
  const list = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => { if (open) list.current?.scrollIntoView({ block: "center" }); }, [open]);
  return (
    <div className="mt-4 border-t border-line">
      <button type="button" aria-expanded={open} onClick={() => onToggle(!open)} className="flex min-h-12 w-full items-center justify-between font-semibold text-mute">
        Something wrong with this book?<span aria-hidden="true">{open ? "−" : "+"}</span>
      </button>
      {open && <div ref={list} className="overflow-hidden rounded-[6px] border border-line bg-paper">{children}</div>}
    </div>
  );
};
const Fix = ({ name, what, onPick }: { name: string; what: string; onPick: () => void }) => (
  <button type="button" onClick={onPick} className="block min-h-[54px] w-full border-b border-line px-3.5 py-2 text-left last:border-0">
    <b className="block font-semibold">{name}</b><span className="text-[15px] text-mute">{what}</span>
  </button>
);

// How a book is marked in the row. Whatever lies over the photo is see-through, so that the spine can still be read.
const MARKS = {
  accepted: { say: "accepted", look: "bg-[#1f9a5266] inset-ring inset-ring-[#8fe0ae]", sign: "✓", tint: "bg-green text-cream" },
  unclear: { say: "unclear", look: "bg-[#d5cec1a6] inset-ring inset-ring-[#f4efe5]", sign: "?", tint: "bg-[#f4efe5] text-[#17100a]" },
  later: { say: "for later", look: "bg-[#d0840085] inset-ring inset-ring-[#f0b545]", sign: "…", tint: "bg-gold text-sepia" },
  open: { say: "to check", look: "border border-[#fff8]", sign: "", tint: "" },
};
// The whole row. Books already accepted are green with a tick, unclear ones pale with a question mark, and the one being checked is framed.
function Strip({ draft, onPick }: { draft: Draft; onPick: (index: number) => void }) {
  const holder = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => holder.current!.replaceChildren(draft.row), [draft.row]);
  return (
    // A tall photo is made narrower, so that it keeps its proportions and leaves room for the rest.
    <div className="relative mx-auto box-content max-w-[calc(100%-4px)] overflow-hidden rounded-[4px] border-2 border-oak bg-black"
      style={{ width: `calc(min(112px, 14vh) * ${draft.row.width / draft.row.height})` }}>
      <div ref={holder} className="*:block *:h-auto *:w-full" />
      {draft.books.map((b, i) => {
        if (!hasPlace(b)) return null;
        const here = !draft.done && i === draft.n, mark = MARKS[standing(b)];
        return (
          <button key={b.id} type="button" onClick={e => onPick(tapped(e, draft.books, i))} aria-current={here}
            aria-label={`Book ${i + 1}, ${b.title || "no title"}, ${mark.say}`}
            className={`absolute ${here ? "z-1 border-3 border-glow shadow-[0_0_0_1px_#000]" : mark.look}`}
            style={outlined(b)}>
            <Edges of={b} chosen={here} line={here ? "stroke-glow" : EDGES[standing(b)]} />
            {!here && mark.sign && (
              <span aria-hidden="true" style={foot(b)} className={`absolute bottom-0 left-1/2 grid h-3 w-full max-w-3 -translate-x-1/2 place-items-center overflow-hidden text-[10px]/none font-bold ${mark.tint}`}>{mark.sign}</span>
            )}
          </button>
        );
      })}
    </div>
  );
}

// The book itself, turned to be read. While splitting it is larger, with lines to drag between the books.
// Books lie flat in the turned picture, so every line is level.
interface CloseUpProps { draft: Draft; book: DraftBook; lines: number[] | null; onLines: (lines: number[]) => void; onTurn: () => void }
function CloseUp({ draft, book, lines, onLines, onTurn }: CloseUpProps) {
  const canvas = useRef<HTMLCanvasElement>(null), held = useRef(-1);
  const { photo, frame } = draft, { x0, x1, y0, y1, corners, dir } = book, whole = !lines;
  useLayoutEffect(() => drawBook(canvas.current!, { photo, frame }, { x0, x1, y0, y1, corners, dir }, whole), [photo, frame, x0, x1, y0, y1, corners, dir, whole]);
  const move = (i: number, to: number) => onLines(lines!.with(i, Math.min(.97, Math.max(.03, to))));
  const drop = () => { held.current = -1; };
  return (
    <div className="mt-3 flex items-center rounded-[5px] bg-[#17100a]">
      <div className={`grid min-h-[96px] min-w-0 flex-1 items-center overflow-x-auto py-2.5 pl-2.5 text-center ${lines ? "justify-start" : ""}`}>
        <div className={`relative inline-block justify-self-center ${lines ? "max-w-none cursor-ns-resize touch-pan-x" : "max-w-full"}`}
          onPointerDown={e => {
            if (!lines) return;
            const { y } = pointAt(e);
            held.current = lines.reduce((near, v, i) => Math.abs(v - y) < Math.abs(lines[near] - y) ? i : near, 0);
            e.currentTarget.setPointerCapture(e.pointerId);
          }}
          onPointerMove={e => { if (lines && held.current >= 0) move(held.current, pointAt(e).y); }}
          onPointerUp={drop} onPointerCancel={drop}>
          <canvas ref={canvas} className={`mx-auto block ${lines ? "h-[min(210px,28vh)] max-w-none" : "max-h-[20vh] max-w-full"}`} />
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
      <button type="button" aria-label="Turn the picture" title="Turn the picture" onClick={onTurn} className="grid min-h-[76px] w-12 flex-none place-items-center text-[#ecd08c]">
        <svg viewBox="0 0 24 24" aria-hidden="true" className="size-6 fill-none stroke-current stroke-2 [stroke-linecap:round] [stroke-linejoin:round]"><path d="M20 12a8 8 0 1 1-2.6-5.9L20 8.5M20 3.5v5h-5" /></svg>
      </button>
    </div>
  );
}

/* What was found. Every suggestion stays on screen, with the chosen one marked. Google wants its own kept apart, under its name, each with a link, and Open Library's look the same. */
interface OptionsProps { options: Match[]; google?: Match[]; more?: boolean; chosen?: Match | null; none: boolean; onChoose: (match: Match | null) => void }
const Options = ({ options, google = [], more, chosen, none, onChoose }: OptionsProps) => (
  <div className="mt-2.5 grid gap-[7px]">
    {options.length > 0 && (
      <From name="Open Library" logo={<OpenLibraryLogo />}>
        {options.map(o => <Linked key={o.ol} book={o} chosen={sourceId(chosen) === o.ol} onChoose={() => onChoose(o)} href={recordUrl(o.ol!)} site="Open Library" />)}
      </From>
    )}
    {more && <p className="mt-2 text-[15px] text-mute">Looking in Google Books too…</p>}
    {google.length > 0 && (
      <From name="Google Books" logo={<PoweredByGoogle />}>
        {google.map(o => <Linked key={o.gb} book={o} chosen={sourceId(chosen) === o.gb} onChoose={() => onChoose(o)} href={googleUrl(o.gb!)} site="Google Books" />)}
      </From>
    )}
    <Choice chosen={none} onChoose={() => onChoose(null)}><span className="flex-1 pl-1">None of these</span></Choice>
  </div>
);
// The suggestions from one catalogue, under its name.
const From = ({ name, logo, children }: { name: string; logo?: ReactNode; children: ReactNode }) => (
  <div role="group" aria-label={`${name} search results`} className="grid gap-[7px] not-first:mt-3">
    <h3 className="flex min-h-[26px] items-center justify-between gap-3 border-b border-line pb-1 text-[17px]/[1.2]">{name} search results{logo}</h3>
    {children}
  </div>
);
// One suggestion, with a link to its page. The link can't be inside the button, so the text leaves room for it.
interface LinkedProps { book: Match; chosen: boolean; onChoose: () => void; href: string; site: string }
const Linked = ({ book, chosen, onChoose, href, site }: LinkedProps) => (
  <div className="relative">
    <Choice chosen={chosen} onChoose={onChoose}>
      <span className="relative h-14 w-[38px] flex-none rounded-[2px] bg-oak shadow-[0_1px_3px_#0006]"><Cover of={book} className="absolute inset-0 size-full rounded-[2px]" /></span>
      <span className="flex-1 pb-7 wrap-anywhere">
        <b className="block font-serif leading-[1.2] text-balance">{book.title}</b>
        <span className="block text-[15px]/[1.3] text-mute in-aria-pressed:text-[#dcd0b4]">{listed((chosen ? book.author : byline(book)) || "Unknown author", book.year)}</span>
      </span>
    </Choice>
    <a href={href} target="_blank" rel="noopener" aria-label={`${book.title} on ${site}`}
      className="absolute bottom-0 left-[59px] flex h-9 items-center text-[15px] underline underline-offset-3 peer-aria-pressed:text-cream">View on {site}</a>
  </div>
);
const Choice = ({ chosen, onChoose, children }: { chosen: boolean; onChoose: () => void; children: ReactNode }) => (
  <button type="button" aria-pressed={chosen} onClick={() => { if (!chosen) onChoose(); }}
    className="group peer flex min-h-[46px] w-full items-center gap-3 rounded-[6px] border border-line bg-paper py-1.5 pr-3 pl-2 text-left aria-pressed:border-green aria-pressed:bg-green aria-pressed:text-cream">
    {children}
    <span aria-hidden="true" className="grid size-[21px] flex-none place-items-center rounded-full border-[1.5px] border-line text-sm/none font-bold text-transparent group-aria-pressed:border-gold group-aria-pressed:bg-gold group-aria-pressed:text-sepia">✓</span>
  </button>
);

/* Nothing is open any more, but some books were left for later. Each is looked at again or marked unclear before the row can be saved. */
export function Later({ draft, onChange }: Omit<Props, "say">) {
  const books = forLater(draft), one = books.length === 1, review = (b: DraftBook) => onChange(d => goTo(d, d.books.findIndex(x => x.id === b.id)));
  return (
    <section className="mx-auto max-w-[620px]">
      <Pictures><Strip draft={draft} onPick={i => onChange(d => goTo(d, i))} /></Pictures>
      <Question hint={`Look at ${one ? "it" : "them"} again, or mark ${one ? "it" : "them"} unclear. Unclear books keep their place, and you can find them in the catalogue another day.`}>{plural(books.length, "book")} for later</Question>
      <ul className="mt-3 overflow-hidden rounded-[6px] border border-line bg-paper">
        {books.map(b => (
          <li key={b.id} className="border-b border-line p-3 last:border-0">
            {hasPlace(b) && <Lettering draft={draft} book={b} />}
            <b className="block font-serif text-[17px]/[1.2] wrap-anywhere">{b.title || "No title yet"}</b>
            <span className="block text-[15px]/[1.4] text-mute">{listed(byline(b), `book ${draft.books.indexOf(b) + 1} from the left`)}</span>
            <div className="mt-2.5 grid grid-cols-2 gap-2.5 *:px-2">
              <Button onClick={() => review(b)}>Review now</Button>
              <Button onClick={() => onChange(d => giveUp(d, [b]))}>Mark unclear</Button>
            </div>
          </li>
        ))}
      </ul>
      {!one && <Button look="link" onClick={() => onChange(d => giveUp(d))}>Mark them all unclear</Button>}
      <NextStep onBack={draft.trail.length ? () => onChange(back) : undefined} onNext={() => review(books[0])}>{one ? "Review it now" : "Review the first one"}</NextStep>
    </section>
  );
}
// A book's spine, turned to be read.
function Lettering({ draft: { photo, frame }, book: { x0, x1, y0, y1, corners, dir } }: { draft: Draft; book: DraftBook }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useLayoutEffect(() => drawBook(canvas.current!, { photo, frame }, { x0, x1, y0, y1, corners, dir }, false), [photo, frame, x0, x1, y0, y1, corners, dir]);
  return <div className="mb-2.5 rounded-[4px] bg-[#17100a] p-1.5"><canvas ref={canvas} className="mx-auto block max-h-[64px] max-w-full" /></div>;
}

/* Every book is accepted or marked unclear */
export function Done({ draft, saving, sharing, owner, onChange, onSave, say }: Props & { saving: boolean; sharing?: Sharing; owner?: string; onSave: () => void }) {
  const { auto, unclear, waiting, open } = progress(draft), none = !draft.books.length, [adding, setAdding] = useState(false);
  if (adding) return <Missed draft={draft} onChange={onChange} say={say} onClose={() => setAdding(false)} />;
  return (
    <section className="mx-auto max-w-[620px]">
      <Pictures><Strip draft={draft} onPick={i => onChange(d => goTo(d, i))} /></Pictures>
      <div className="mx-auto mt-7 max-w-[38ch] text-center">
        <h2 className="text-[23px]/[1.2]">{plural(draft.books.length, "book")} ready</h2>
        <p className="mt-1.5 text-mute">{[
          auto && `${plural(auto, "book")} matched on ${auto === 1 ? "its" : "their"} own.`,
          unclear && `${plural(unclear, "book")} marked unclear, to look at another time.`,
          waiting && `Still looking up ${plural(waiting, "book")}. Saving now keeps them without a cover or year.`,
          open && `${plural(open, "book")} ${open === 1 ? "has" : "have"} possible matches you haven’t chosen from.`,
          !none && "Tap any book in the row to look again.",
          owner && `This row goes into ${owner}’s library.`,
          sharing?.link ? "Anyone with its link can see this library." : isShared(sharing) && `${plural(sharing!.people.length, "other person", "other people")} can see this library.`,
        ].filter(Boolean).join(" ")}</p>
        <div className="flex flex-wrap justify-center gap-x-6">
          {!none && <Button look="link" disabled={saving} onClick={() => onChange(again)}>Go through them all again</Button>}
          <Button look="link" disabled={saving} onClick={() => setAdding(true)}>Add a missed book</Button>
        </div>
      </div>
      <NextStep onBack={draft.trail.length ? () => onChange(back) : undefined} disabled={saving || none} onNext={onSave}>{saving ? "Saving…" : "Save row"}</NextStep>
    </section>
  );
}
