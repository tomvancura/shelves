// How to use Shelves, in five pictures. New users see it once, and it opens again from the question mark in the header.
// One row of books runs through it: found in the film, then photographed, checked, searched for and shared.
// The film and photos are renders of made-up shelves, so nobody's real books are in them.
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import film from "../tour/film.mp4";
import filmEnd from "../tour/film-end.jpg";
import filmStart from "../tour/film-start.jpg";
import shelf from "../tour/shelf.jpg";
import shelfFound from "../tour/shelf-found.jpg";
import { Button, PhotoButton } from "./ui.tsx";

const still = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
const pct = (v: number) => `${v * 100}%`;
const after = (seconds: number) => ({ animationDelay: `${seconds}s` });

// onPhoto: given when a photo can be taken from here. While a scan is open it can't.
export function Tour({ onClose, onPhoto }: { onClose: () => void; onPhoto?: (file: File) => void }) {
  const dialog = useRef<HTMLDialogElement>(null), strip = useRef<HTMLDivElement>(null);
  const [at, setAt] = useState(0), last = at === STEPS.length - 1;
  useLayoutEffect(() => {
    if (!dialog.current!.open) dialog.current!.showModal();
    dialog.current!.focus();
  }, []);
  const go = (to: number) => {
    const el = strip.current!;
    if (to >= 0 && to < STEPS.length) el.scrollTo({ left: to * el.clientWidth, behavior: still() ? "auto" : "smooth" });
  };
  // Turning a phone or resizing the window changes how wide a step is, so the open one is brought back into place.
  const open = useRef(at);
  open.current = at;
  useEffect(() => {
    const el = strip.current!, watch = new ResizeObserver(() => { el.scrollLeft = open.current * el.clientWidth; });
    watch.observe(el);
    return () => watch.disconnect();
  }, []);
  return (
    <dialog ref={dialog} tabIndex={-1} aria-label="How to use Shelves" onClose={onClose}
      onClick={e => { if (e.target === e.currentTarget) e.currentTarget.close(); }}
      onKeyDown={e => {
        const by = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
        if (by) { e.preventDefault(); go(at + by); }
      }}
      className="tour m-auto max-h-none w-[min(95vw,1120px)] max-w-none overflow-hidden rounded-[8px] border border-deep bg-paper text-ink outline-none">
      <div className="flex h-full flex-col">
        <div ref={strip} className="tour-strip flex min-h-0 flex-1" onScroll={e => setAt(Math.round(e.currentTarget.scrollLeft / e.currentTarget.clientWidth))}>
          {STEPS.map((s, i) => <Page key={s.title} step={s} on={i === at} />)}
        </div>
        <div className="flex flex-none items-center justify-between gap-2 border-t border-line px-4 py-2.5 sm:px-6">
          <Button look="link" className={`${at ? "" : "invisible"}`} onClick={() => go(at - 1)}>Back</Button>
          <p className="flex max-[359px]:-mx-1" aria-label={`Step ${at + 1} of ${STEPS.length}`} role="status">
            {STEPS.map((s, i) => <span key={s.title} className={`mx-1 size-[9px] max-[359px]:mx-0.5 rounded-full border border-[#8a6826] ${i === at ? "bg-gold" : ""}`} />)}
          </p>
          <div>
            {!last ? <Button look="go" className="min-w-[96px]" onClick={() => go(at + 1)}>Next</Button>
              : onPhoto ? <PhotoButton className="whitespace-nowrap max-sm:px-3.5!" onPhoto={file => { dialog.current!.close(); onPhoto(file); }} />
              : <Button look="go" className="min-w-[96px]" onClick={() => dialog.current!.close()}>Done</Button>}
          </div>
        </div>
      </div>
      <button type="button" aria-label="Close" onClick={() => dialog.current!.close()} className="absolute top-2 right-2 grid size-11 place-items-center rounded-full bg-[#17100acc] text-2xl/none text-ivory">×</button>
    </dialog>
  );
}

// A picture plays when its step comes into view, and from the start each time after that.
function Page({ step: { title, text, Picture }, on }: { step: Step; on: boolean }) {
  const [turn, setTurn] = useState(0), was = useRef(false), seen = useRef(false);
  useEffect(() => {
    if (on && !was.current && seen.current) setTurn(t => t + 1);
    if (on) seen.current = true;
    was.current = on;
  }, [on]);
  return (
    <section aria-label={title} className="tour-page">
      <div aria-hidden="true" className={`tour-picture ${on ? "" : "tour-paused"}`}><Picture key={turn} on={on} /></div>
      <div className="tour-words">
        <h2 className="text-[clamp(23px,4.2vmin,38px)]">{title}</h2>
        <p className="mt-2 text-[17px]/[1.45] text-pretty text-mute sm:text-[19px]/[1.45]">{text}</p>
      </div>
    </section>
  );
}

// A photo that fills the picture. What is inside is placed as shares of the photo.
const Photo = ({ src, children }: { src: string; children?: ReactNode }) => <div className="tour-photo"><img src={src} alt="" className="size-full" />{children}</div>;

/* 1. A book is found on a long shelf. If the device doesn't play films by itself, the last moment stands in. */
function Film({ on }: { on: boolean }) {
  const video = useRef<HTMLVideoElement>(null), [over, setOver] = useState(still), [failed, setFailed] = useState(still);
  useEffect(() => {
    if (failed) return;
    const v = video.current!;
    if (!on) { v.pause(); return; }
    // Stopping it by leaving the step isn't a failure.
    v.play().catch((e: Error) => { if (e.name !== "AbortError") { setFailed(true); setOver(true); } });
  }, [on, failed]);
  return (
    <>
      {failed ? <Photo src={filmEnd} /> : (
        <div className="tour-photo">
          <video ref={video} src={film} poster={filmStart} muted playsInline preload="auto" disablePictureInPicture onEnded={() => setOver(true)} onError={() => { setFailed(true); setOver(true); }} className="size-full" />
        </div>
      )}
      {over && (
        <div className="tour-sheet justify-end pb-[1.6em]">
          <p className="tour-rise plate rounded-[.2em] px-[1.1em] py-[.5em] text-center text-sepia"><b className="block font-serif text-[1.15em]/[1.25]">Walden</b>Living room, bookshelf 1, row 2</p>
        </div>
      )}
    </>
  );
}

/* 2. The photo is taken, and the frame is drawn in around one row. */
const Framing = () => (
  <>
    <Photo src={shelf}>
      <div className="tour-frame absolute border-2 border-gold shadow-[0_0_0_2000px_#000a]" style={{ left: "8.5%", top: "31.5%", width: "83%", height: "35%" }}>
        <span className="knob absolute -m-[15px] size-[30px] rounded-full" />
        <span className="knob absolute top-full left-full -m-[15px] size-[30px] rounded-full" />
      </div>
    </Photo>
    <div className="tour-flash absolute inset-0 bg-white opacity-0" />
  </>
);

/* 3. Each spine is read, and the match for one of them is chosen. Places are shares of the photo. */
const FOOT = 0.649;
const SPINES = [[0.112, 0.171, 0.348], [0.172, 0.232, 0.351], [0.232, 0.284, 0.351], [0.285, 0.353, 0.375], [0.354, 0.402, 0.334], [0.404, 0.450, 0.325], [0.452, 0.522, 0.334], [0.524, 0.570, 0.350], [0.572, 0.622, 0.366], [0.624, 0.683, 0.355], [0.684, 0.745, 0.344], [0.746, 0.810, 0.354], [0.811, 0.886, 0.324]]; // left, right, top
const FOUND = 6;
const VIEW = { x: .085, y: .315, w: .83, h: .35 }; // the part of the photo that was framed
const Checking = () => (
  <div className="tour-sheet justify-center bg-stone">
    <div className="relative w-full overflow-hidden rounded-[.25em] border-2 border-oak" style={{ aspectRatio: VIEW.w * 4 / (VIEW.h * 5) }}>
      <div className="absolute" style={{ left: pct(-VIEW.x / VIEW.w), top: pct(-VIEW.y / VIEW.h), width: pct(1 / VIEW.w), height: pct(1 / VIEW.h) }}>
        <img src={shelf} alt="" className="size-full" />
        {SPINES.map(([x0, x1, top], i) => (
          <span key={i} className="tour-read absolute border border-[#ffe9b0]" style={{ left: pct(x0), width: pct(x1 - x0), top: pct(top), height: pct(FOOT - top), ...after(.5 + i * .11) }} />
        ))}
        <span className="tour-appear absolute border-3 border-glow shadow-[0_0_0_1px_#000,0_0_0_2000px_#0008]" style={{ left: pct(SPINES[FOUND][0]), width: pct(SPINES[FOUND][1] - SPINES[FOUND][0]), top: pct(SPINES[FOUND][2]), height: pct(FOOT - SPINES[FOUND][2]), ...after(2.2) }} />
      </div>
    </div>
    <div className="tour-rise mt-[.9em] w-full" style={after(2.5)}>
      <p className="font-serif text-[1.35em]/[1.2] font-bold">Which book is this?</p>
      <div className="relative mt-[.5em] flex items-center gap-[.7em] overflow-hidden rounded-[.4em] border border-line bg-paper p-[.45em]">
        <span className="tour-appear absolute inset-0 bg-green" style={after(4)} />
        <span className="tour-cover bg-[#5b1a20]" />
        <span className="tour-chosen relative flex-1 text-cream"><b className="block font-serif">Walden</b><span className="text-[.92em]">Henry David Thoreau, 1854</span></span>
        <span className="tour-pop relative mr-[.3em] grid size-[1.35em] flex-none place-items-center rounded-full bg-gold font-bold text-sepia" style={after(4.05)}>✓</span>
        <span className="tour-tap absolute right-[22%] bottom-0 size-[2.6em] rounded-full border-2 border-gold bg-[#d3ad5a66] opacity-0" />
      </div>
      <div className="mt-[.45em] flex items-center gap-[.7em] rounded-[.4em] border border-line bg-paper p-[.45em]">
        <span className="tour-cover bg-[#2f3f45]" />
        <span className="flex-1"><b className="block font-serif">Walden Two</b><span className="text-[.92em] text-mute">B. F. Skinner, 1948</span></span>
      </div>
    </div>
  </div>
);

/* 4. A search is typed, and the book comes forward on its shelf. */
const Finding = () => (
  <>
    <Photo src={shelf}><img src={shelfFound} alt="" className="tour-appear absolute inset-0 size-full" style={after(2.3)} /></Photo>
    <div className="tour-sheet justify-start pt-[1em]">
      <div className="mr-auto w-[calc(100%-2.6em)] rounded-[.35em] border border-line bg-paper px-[.9em] py-[.6em] shadow-[0_.2em_.8em_#0008]">
        {[..."walden"].map((c, i) => <span key={i} className="tour-letter" style={after(.6 + i * .14)}>{c}</span>)}<span className="tour-caret" />
      </div>
      <div className="tour-rise mt-[.5em] w-full rounded-[.35em] border border-line bg-paper px-[.9em] py-[.6em] leading-[1.35] shadow-[0_.2em_.8em_#0008]" style={after(1.7)}>
        <b className="block font-serif text-[1.1em]">Walden</b>
        <span className="text-mute">Living room, bookshelf 1, row 2, <b className="font-semibold text-ink">book {FOUND + 1}</b></span>
      </div>
    </div>
  </>
);

/* 5. A private library, then two people who can see it. */
const PEOPLE = [{ name: "Anna", may: "Viewer, can look", leather: "#1f2f4c" }, { name: "Ben", may: "Editor, can add and remove", leather: "#1e4334" }];
const Sharing = () => (
  <>
    <Photo src={shelf} />
    <div className="absolute inset-0 bg-[#120a05b0]" />
    <div className="tour-sheet justify-center gap-[.7em]">
      <p className="plate mb-[.4em] rounded-[.2em] px-[1.6em] py-[.7em] text-center text-sepia">
        <b className="block font-serif text-[1.4em]/[1.2]">Living room</b>
        <span className="grid *:[grid-area:1/1]"><span className="tour-vanish opacity-0" style={after(1)}>Private</span><span className="tour-appear" style={after(1.2)}>Shared with 2 people</span></span>
      </p>
      {PEOPLE.map((p, i) => (
        <div key={p.name} className="tour-rise flex w-[18em] max-w-full items-center gap-[.8em] rounded-[.4em] border border-line bg-paper p-[.6em] shadow-[0_.2em_.8em_#0008]" style={after(1.3 + i * .5)}>
          <span className="grid size-[2.5em] flex-none place-items-center rounded-full border border-gold font-serif text-[1.05em] font-bold text-[#ecd08c]" style={{ background: p.leather } as CSSProperties}>{p.name[0]}</span>
          <span className="flex-1 leading-[1.3]"><b className="block font-serif text-[1.05em]">{p.name}</b><span className="text-mute">{p.may}</span></span>
        </div>
      ))}
    </div>
  </>
);

/* The steps, in order */
interface Step { title: string; text: string; Picture: (props: { on: boolean }) => ReactNode }
const STEPS: Step[] = [
  { title: "Know where every book is", text: "Photograph your shelves once. After that, any book is a quick search away.", Picture: Film },
  { title: "Photograph one row", text: "Stand straight in front of it, close enough to read the spines. Then drag the brass dots to frame the row.", Picture: Framing },
  { title: "Check the titles", text: "Shelves reads each spine and looks up the book. Tap the one that matches. When the row is done, save it.", Picture: Checking },
  { title: "Find any book", text: "Search for a title or an author. Shelves tells you which row it’s in, and how far along.", Picture: Finding },
  { title: "Share it, if you like", text: "Your libraries are private. To let someone look, or help you fill one, open it and tap Share.", Picture: Sharing },
];
