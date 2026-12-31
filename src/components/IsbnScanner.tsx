import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { api } from "../api.ts";
import { byIsbn, type Match } from "../lookup.ts";
import { Button } from "./ui.tsx";

export const canScan = !!navigator.mediaDevices?.getUserMedia; // only over a secure connection
const PAUSE = 150; // between two looks at the picture, so that the phone stays cool

type Step = { at: "starting" | "looking" } | { at: "asking" | "missing" | "failed"; isbn: string } | { at: "found"; match: Match } | { at: "blocked"; text: string };

/* The camera over the whole screen, with a frame to hold the barcode in. A book that is found is only taken once the person says so, or at once if "instant". */
export function IsbnScanner({ instant, onFound, onClose }: { instant?: boolean; onFound: (match: Match) => void; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null), video = useRef<HTMLVideoElement>(null), [step, setStep] = useState<Step>({ at: "starting" });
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
        if (!closed) setStep({ at: "blocked", text: denied ? "Shelves isn’t allowed to use the camera. Allow it in your browser’s settings, then try again." : "The camera couldn’t be started." });
        return;
      }
      if (closed) { stop(); return; }
      try {
        video.current!.srcObject = stream;
        await Promise.all([video.current!.play(), import("../barcode.ts").then(b => b.ready())]);
        if (!closed) setStep({ at: "looking" });
      } catch { if (!closed) setStep({ at: "blocked", text: "The barcode reader couldn’t be loaded. Check your connection and try again." }); }
    })();
    return () => { closed = true; stop(); };
  }, []);

  useEffect(() => {
    if (step.at !== "looking") return;
    let timer: ReturnType<typeof setTimeout>, over = false;
    const look = async () => {
      const isbn = await import("../barcode.ts").then(b => b.readIsbn(video.current!)).catch(() => null);
      if (over) return;
      if (isbn) setStep({ at: "asking", isbn }); else timer = setTimeout(look, PAUSE);
    };
    void look();
    return () => { over = true; clearTimeout(timer); };
  }, [step]);

  useEffect(() => {
    if (step.at !== "asking") return;
    let over = false;
    byIsbn(step.isbn, api.findBooks).then(
      match => {
        if (over) return;
        if (match && instant) onFound(match);
        else setStep(match ? { at: "found", match } : { at: "missing", isbn: step.isbn });
      },
      () => { if (!over) setStep({ at: "failed", isbn: step.isbn }); });
    return () => { over = true; };
  }, [step]);

  const seen = step.at === "asking" || step.at === "found";
  return (
    <dialog ref={dialog} aria-labelledby="scanner" onClose={onClose} className="m-auto h-dvh max-h-none w-screen max-w-none overflow-hidden bg-black text-[#f3e6cd] sm:h-[min(720px,94dvh)] sm:w-[min(560px,94vw)] sm:rounded-[6px] backdrop:bg-[#120a05d9]">
      <video ref={video} muted playsInline className="absolute inset-0 size-full object-cover" />
      <div className="relative flex h-full flex-col">
        <div className="flex items-center justify-between bg-[#120a05d9] pt-[env(safe-area-inset-top,0px)] pr-2 pl-4">
          <h2 id="scanner" className="text-[19px]/[1.2] text-[#ecd08c]">Scan the barcode</h2>
          <button type="button" aria-label="Close" onClick={() => dialog.current!.close()} className="grid size-12 place-items-center text-3xl/none">×</button>
        </div>
        <div className="grid flex-1 place-items-center overflow-hidden">
          {step.at !== "blocked" && (
            // Everything but the frame is darker. The shape is that of the barcode on a book.
            <div aria-hidden="true" className={`grid aspect-[8/5] w-[78%] place-items-center rounded-[10px] border-3 shadow-[0_0_0_100vmax_#120a0599] ${seen ? "border-[#8fe0ae]" : "border-glow"}`}>
              {step.at === "looking" && <span className="h-0.5 w-[88%] bg-glow opacity-80 motion-safe:animate-pulse" />}
            </div>
          )}
        </div>
        <div aria-live="polite" className="grid min-h-[136px] content-center gap-2.5 bg-[#120a05d9] px-4 pt-3 pb-[calc(12px+env(safe-area-inset-bottom,0px))] text-center">
          {step.at === "starting" && <p>Starting the camera…</p>}
          {step.at === "looking" && <p>Hold the barcode on the back cover inside the frame. It’s read by itself.</p>}
          {step.at === "asking" && <p>Looking up ISBN {step.isbn}…</p>}
          {step.at === "found" && <p><b className="block font-serif text-lg/[1.2] wrap-anywhere"><span className="text-[#8fe0ae]">✓</span> {step.match.title}</b>{step.match.author || "Unknown author"}</p>}
          {step.at === "missing" && <p>No book catalogue has ISBN {step.isbn}. {instant ? "Close this and find the book on its bookshelf instead." : "Close this and type the title instead."}</p>}
          {step.at === "failed" && <p>ISBN {step.isbn} couldn’t be looked up. Check your connection.</p>}
          {step.at === "blocked" && <p>{step.text}</p>}
          {step.at === "found" && (
            <div className="flex gap-2.5 *:flex-1 max-sm:*:px-3!">
              <Button className="text-ink" onClick={() => setStep({ at: "looking" })}>Scan again</Button>
              <Button look="go" onClick={() => onFound(step.match)}>Use this book</Button>
            </div>
          )}
          {step.at === "missing" && <Button look="go" onClick={() => setStep({ at: "looking" })}>Scan again</Button>}
          {step.at === "failed" && <Button look="go" onClick={() => setStep({ at: "asking", isbn: step.isbn })}>Try again</Button>}
        </div>
      </div>
    </dialog>
  );
}
