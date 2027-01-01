import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from "react";
import { flushSync } from "react-dom";
import { api } from "../api.ts";
import { byIsbn, typedIsbn, type Match } from "../lookup.ts";
import { Button, Input } from "./ui.tsx";

export const canScan = !!navigator.mediaDevices?.getUserMedia; // only over a secure connection
const PAUSE = 150; // between two looks at the picture, so that the phone stays cool

type Camera = "starting" | "on" | { blocked: string };
type Step = { at: "waiting" } | { at: "asking" | "missing" | "failed"; isbn: string } | { at: "found"; match: Match }; // waiting for a barcode, or for a number typed by hand

/* The camera over the whole screen, with a frame to hold the barcode in, or the ISBN typed by hand if the barcode is missing or can't be read. A book that is found is only taken once the person says so. "instead" is what to do about one that no catalogue has. */
export function IsbnScanner({ instead = "type the title", onFound, onClose }: { instead?: string; onFound: (match: Match) => void; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null), video = useRef<HTMLVideoElement>(null), field = useRef<HTMLInputElement>(null);
  const [camera, setCamera] = useState<Camera>("starting"), [step, setStep] = useState<Step>({ at: "waiting" });
  const [byHand, setByHand] = useState(false), [typed, setTyped] = useState("");
  useLayoutEffect(() => { if (!dialog.current!.open) dialog.current!.showModal(); }, []);

  // The camera stays on until this closes, so that another barcode can be read at once.
  useEffect(() => {
    let stream: MediaStream | undefined, closed = false;
    const stop = () => stream?.getTracks().forEach(t => t.stop());
    (async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment", width: { ideal: 1920 }, height: { ideal: 1080 } } });
      } catch (e) {
        const denied = e instanceof DOMException && e.name === "NotAllowedError";
        if (!closed) setCamera({ blocked: denied ? "Shelves isn’t allowed to use the camera. Allow it in your browser’s settings, then try again." : "The camera couldn’t be started." });
        return;
      }
      if (closed) { stop(); return; }
      try {
        video.current!.srcObject = stream;
        await Promise.all([video.current!.play(), import("../barcode.ts").then(b => b.ready())]);
        if (!closed) setCamera("on");
      } catch { if (!closed) setCamera({ blocked: "The barcode reader couldn’t be loaded. Check your connection and try again." }); }
    })();
    return () => { closed = true; stop(); };
  }, []);

  const looking = camera === "on" && step.at === "waiting" && !byHand;
  useEffect(() => {
    if (!looking) return;
    let timer: ReturnType<typeof setTimeout>, over = false;
    const look = async () => {
      const isbn = await import("../barcode.ts").then(b => b.readIsbn(video.current!)).catch(() => null);
      if (over) return;
      if (isbn) setStep({ at: "asking", isbn }); else timer = setTimeout(look, PAUSE);
    };
    void look();
    return () => { over = true; clearTimeout(timer); };
  }, [looking]);

  useEffect(() => {
    if (step.at !== "asking") return;
    let over = false;
    byIsbn(step.isbn, api.findBooks).then(
      match => { if (!over) setStep(match ? { at: "found", match } : { at: "missing", isbn: step.isbn }); },
      () => { if (!over) setStep({ at: "failed", isbn: step.isbn }); });
    return () => { over = true; };
  }, [step]);

  const again = () => setStep({ at: "waiting" });
  // Phones only open the keyboard for a field that takes the focus during the tap itself.
  const type = () => { flushSync(() => { setByHand(true); again(); }); field.current!.focus(); };
  const blocked = typeof camera === "object", typing = byHand && step.at === "waiting", seen = step.at === "asking" || step.at === "found";
  return (
    <dialog ref={dialog} aria-labelledby="scanner" onClose={onClose} className="m-auto h-dvh max-h-none w-screen max-w-none overflow-hidden bg-[#1d120a] text-[#f3e6cd] sm:h-[min(720px,94dvh)] sm:w-[min(560px,94vw)] sm:rounded-[6px] backdrop:bg-[#120a05d9]">
      <video ref={video} muted playsInline className={`absolute inset-0 size-full object-cover ${byHand ? "invisible" : ""}`} />
      <div className="relative flex h-full flex-col">
        <div className="flex items-center justify-between bg-[#120a05d9] pt-[env(safe-area-inset-top,0px)] pr-2 pl-4">
          <h2 id="scanner" className="text-[19px]/[1.2] text-[#ecd08c]">{byHand ? "Type the ISBN" : "Scan the barcode"}</h2>
          <button type="button" aria-label="Close" onClick={() => dialog.current!.close()} className="grid size-12 place-items-center text-3xl/none">×</button>
        </div>
        {typing && <ByHand field={field} value={typed} onChange={setTyped} onIsbn={isbn => setStep({ at: "asking", isbn })} onCamera={blocked ? undefined : () => setByHand(false)} />}
        <div className="grid flex-1 place-items-center overflow-hidden">
          {!blocked && !byHand && (
            // Everything but the frame is darker. The shape is that of the barcode on a book.
            <div aria-hidden="true" className={`grid aspect-[8/5] w-[78%] place-items-center rounded-[10px] border-3 shadow-[0_0_0_100vmax_#120a0599] ${seen ? "border-[#8fe0ae]" : "border-glow"}`}>
              {looking && <span className="h-0.5 w-[88%] bg-glow opacity-80 motion-safe:animate-pulse" />}
            </div>
          )}
        </div>
        <div aria-live="polite" className={`${typing ? "hidden" : "grid"} min-h-[136px] content-center gap-2.5 bg-[#120a05d9] px-4 pt-3 pb-[calc(12px+env(safe-area-inset-bottom,0px))] text-center`}>
          {step.at === "waiting" && !byHand && <>
            <p>{blocked ? camera.blocked : camera === "starting" ? "Starting the camera…" : "Hold the barcode on the back cover inside the frame. It’s read by itself."}</p>
            <Button className="text-ink" onClick={type}>Type the ISBN instead</Button>
          </>}
          {step.at === "asking" && <p>Looking up ISBN {step.isbn}…</p>}
          {step.at === "found" && <p><b className="block font-serif text-lg/[1.2] wrap-anywhere"><span className="text-[#8fe0ae]">✓</span> {step.match.title}</b>{step.match.author || "Unknown author"}</p>}
          {step.at === "missing" && <p>No book catalogue has ISBN {step.isbn}. Close this and {instead} instead.</p>}
          {step.at === "failed" && <p>ISBN {step.isbn} couldn’t be looked up. Check your connection.</p>}
          {step.at === "found" && (
            <div className="flex gap-2.5 *:flex-1 max-sm:*:px-3!">
              <Button className="text-ink" onClick={byHand ? type : again}>{byHand ? "Change the ISBN" : "Scan again"}</Button>
              <Button look="go" onClick={() => onFound(step.match)}>Use this book</Button>
            </div>
          )}
          {step.at === "missing" && <Button look="go" onClick={byHand ? type : again}>{byHand ? "Change the ISBN" : "Scan again"}</Button>}
          {step.at === "failed" && <Button look="go" onClick={() => setStep({ at: "asking", isbn: step.isbn })}>Try again</Button>}
        </div>
      </div>
    </dialog>
  );
}

/* The ISBN as a number to type. It is at the top, as the keyboard covers the lower half of a phone. */
function ByHand({ field, value, onChange, onIsbn, onCamera }: { field: RefObject<HTMLInputElement | null>; value: string; onChange: (value: string) => void; onIsbn: (isbn: string) => void; onCamera?: () => void }) {
  const [wrong, setWrong] = useState("");
  const change = (text: string) => { setWrong(""); onChange(text); };
  const submit = () => {
    const isbn = typedIsbn(value);
    if (isbn) onIsbn(isbn);
    else {
      setWrong(value.length === 10 || value.length === 13 ? "That isn’t a book’s ISBN. Check it for a mistyped digit." : "An ISBN has 13 digits, or 10 in an older book.");
      field.current!.focus();
    }
  };
  return (
    <form noValidate onSubmit={e => { e.preventDefault(); submit(); }} className="grid gap-2.5 px-4 pt-4">
      <label htmlFor="isbn">The number by the barcode, or on the page with the publisher’s details. Leave out the dashes.</label>
      <div className="flex gap-2.5">
        {/* A phone shows its number pad, which has no X. Some older ISBNs end in one, so it has a button of its own. */}
        <Input ref={field} id="isbn" type="text" inputMode="numeric" autoComplete="off" enterKeyHint="search" value={value} aria-invalid={!!wrong} aria-describedby="isbn-wrong"
          onChange={e => change(e.target.value.replace(/isbn(-?1[03])?\b/i, "").toUpperCase().replace(/[^\dX]/g, "").slice(0, 13))} className="min-w-0 flex-1 text-[22px]! tracking-[.06em] text-ink" />
        <Button aria-label="Add an X at the end" disabled={!/^\d{9}$/.test(value)} className="w-14 flex-none text-ink" onClick={() => { change(value + "X"); field.current!.focus(); }}>X</Button>
      </div>
      <p id="isbn-wrong" role="alert" className="text-[#ffb9a3] empty:hidden">{wrong}</p>
      <Button type="submit" look="go" disabled={!value}>Look it up</Button>
      {onCamera && <Button look="link" onClick={onCamera}>Use the camera</Button>}
    </form>
  );
}
