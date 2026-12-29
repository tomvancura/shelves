// A review that was left before its row was saved: the way back to it, and the warning before another scan replaces it.
import { useLayoutEffect, useRef } from "react";
import { plural } from "../books.ts";
import { standing, type Kept } from "../review.ts";
import { Button, PhotoButton } from "./ui.tsx";

const placeOf = ({ spot }: Kept) => `${spot.room}, bookshelf\u00a0${spot.bookcase}, row\u00a0${spot.shelf}`;
function readyOf({ books }: Kept) {
  const ready = books.filter(b => ["accepted", "unclear"].includes(standing(b))).length;
  return ready === books.length ? `${plural(ready, "book")} ready to save` : `${ready} of ${plural(books.length, "book")} ready`;
}

export const Unfinished = ({ review, busy, onResume }: { review: Kept; busy: boolean; onResume: () => void }) => (
  <section aria-label="Unfinished review" className="leather mb-5 flex items-center justify-between gap-4 rounded-[6px] px-5 py-4 text-cream">
    <div>
      <h2 className="text-[20px]/[1.2]">Unfinished review</h2>
      <p className="mt-1 text-[15px]/[1.35] text-balance wrap-anywhere">{placeOf(review)}<span className="block">{readyOf(review)}</span></p>
    </div>
    <button type="button" disabled={busy} onClick={onResume} className="plate min-h-[46px] flex-none rounded-[4px] px-5 text-base/[1.2] font-semibold text-sepia disabled:opacity-60">Resume</button>
  </section>
);

export function Replace({ review, onClose, onResume, onPhoto }: { review: Kept; onClose: () => void; onResume: () => void; onPhoto: (file: File) => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => { if (!dialog.current!.open) dialog.current!.showModal(); }, []);
  return (
    <dialog ref={dialog} aria-labelledby="replace" onClose={onClose} onClick={e => { if (e.target === e.currentTarget) e.currentTarget.close(); }}
      className="m-auto w-[min(92vw,440px)] rounded-[8px] border border-deep bg-paper text-ink backdrop:bg-[#120a05b8]">
      <div className="p-5">
        <h2 id="replace" className="text-[23px]/[1.2]">Replace your unfinished review?</h2>
        <p className="mt-2">{placeOf(review)} isn’t saved yet: {readyOf(review)}. Once a new row is read, that review is discarded and can’t be brought back.</p>
        <div className="mt-4 grid gap-2.5">
          <Button look="go" onClick={onResume}>Resume the review</Button>
          <PhotoButton look="plain" className="flex items-center justify-center" onPhoto={file => { dialog.current!.close(); onPhoto(file); }}>Photograph a new row</PhotoButton>
          <Button look="link" onClick={() => dialog.current!.close()}>Cancel</Button>
        </div>
      </div>
    </dialog>
  );
}
