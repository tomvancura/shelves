// Checking books out and in by their barcode. By hand it is a button on the opened book: see Card in Library.tsx.
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { listed, nameOf, type Row } from "../books.ts";
import { copiesOf, toggled, type Copy } from "../checkout.ts";
import type { Match } from "../lookup.ts";
import type { Book, SharedLibrary } from "../types.ts";
import { canScan, IsbnScanner } from "./IsbnScanner.tsx";
import { DrawnRow, PhotoRow } from "./Library.tsx";
import { Button, OutNote } from "./ui.tsx";

const Barcode = () => <svg viewBox="0 0 24 24" aria-hidden="true" className="size-5 flex-none fill-none stroke-current stroke-2"><path d="M3 5v14M7 5v14M10 5v14M17 5v14M21 5v14" /><path d="M13.5 5v14" strokeWidth="3" /></svg>;

type Step = { at: "scanning" | "saving" } | { at: "missing"; match: Match } | { at: "asking"; match: Match; copies: Copy[] } | { at: "done"; copy: Copy };
interface Props {
  rows: Row[]; // of the open library
  shared?: SharedLibrary; // set when it is someone else's
  me: string;
  onSave: (row: Row, books: Book[]) => Promise<boolean>; // false if it couldn't, having said why
  onShow: (copy: Copy) => void; // opens the book on its bookshelf, behind this
  say: (text: string) => void;
}

/* The button that opens the scanner, and what follows. Once the person takes the book that was found, it is checked out or in, or they choose if it could be several. */
export function ScanBook({ rows, shared, me, onSave, onShow, say }: Props) {
  const [step, setStep] = useState<Step | null>(null), close = () => setStep(null);
  const check = async ({ row, index }: Copy) => {
    setStep({ at: "saving" });
    const books = row.books.with(index, toggled(row.books[index], me));
    if (!await onSave(row, books)) { close(); return; }
    onShow({ row, index });
    setStep({ at: "done", copy: { row: { ...row, books }, index } });
  };
  const found = (match: Match) => {
    const { sure, copies } = copiesOf(rows, match);
    if (sure && copies.length === 1) void check(copies[0]);
    else setStep(copies.length ? { at: "asking", match, copies } : { at: "missing", match });
  };
  const spot = (copy: Copy) => <Spot {...copy} shared={shared} say={say} />;
  const again = <Button look="go" onClick={() => setStep({ at: "scanning" })}>Scan another book</Button>;
  if (!canScan || !rows.length) return null;
  return (
    <>
      <Button className="ml-auto inline-flex h-[44px] min-h-0! flex-none items-center gap-2 py-0! max-sm:px-3! max-sm:text-[15px]! text-ink" onClick={() => { say(""); setStep({ at: "scanning" }); }}><Barcode />Borrow/Return</Button>
      {step?.at === "scanning" && <IsbnScanner instead="find the book on its bookshelf" onFound={found} onClose={close} />}
      {step?.at === "saving" && <Sheet title="Saving…" onClose={() => {}} />}
      {step?.at === "missing" && (
        <Sheet title="Not in this library" onClose={close}>
          <p>The barcode is for <b>{step.match.title}</b>{step.match.author && ` by ${step.match.author}`}. If it’s here under another title, find it on its bookshelf and borrow it there.</p>
          <div className="mt-4 grid gap-2.5">{again}<Button onClick={close}>Close</Button></div>
        </Sheet>
      )}
      {step?.at === "asking" && (
        <Sheet title={step.copies.length > 1 ? "Which book is it?" : "Is it this book?"} onClose={close}>
          <p>The barcode is for <b>{step.match.title}</b>{step.match.author && ` by ${step.match.author}`}.</p>
          <ul className="mt-4 grid gap-5">
            {step.copies.map(copy => {
              const book = copy.row.books[copy.index];
              return (
                <li key={`${copy.row.id} ${copy.index}`}>
                  <h3>{nameOf(book)}</h3>
                  <p className="text-[15px]/[1.4] text-mute">{listed(book.author || "Unknown author", book.year)}. {placeOf(copy)}</p>
                  <OutNote of={book} />
                  {spot(copy)}
                  <Button look="go" className="mt-2.5 w-full" onClick={() => check(copy)}>{book.out ? "Return this one" : "Borrow this one"}</Button>
                </li>
              );
            })}
          </ul>
          <Button className="mt-5 w-full" onClick={close}>Cancel</Button>
        </Sheet>
      )}
      {step?.at === "done" && <Done copy={step.copy} spot={spot(step.copy)} again={again} onClose={close} />}
    </>
  );
}

function Done({ copy, spot, again, onClose }: { copy: Copy; spot: ReactNode; again: ReactNode; onClose: () => void }) {
  const { row, index } = copy, book = row.books[index], [left, right] = [row.books[index - 1], row.books[index + 1]];
  return (
    <Sheet title={book.out ? "Checked out" : "Put it back here"} onClose={onClose}>
      <p><b>{nameOf(book)}</b> {book.out ? "is checked out to you. Scan it again to return it." : "is returned."}</p>
      {!book.out && <>
        <p className="mt-2 text-lg/[1.35] font-semibold">{placeOf(copy)}</p>
        {(left || right) && <p className="text-mute">{left && right ? `Between ${nameOf(left)} and ${nameOf(right)}` : left ? `After ${nameOf(left)}` : `Before ${nameOf(right)}`}</p>}
        {spot}
      </>}
      <div className="mt-4 grid gap-2.5">{again}<Button onClick={onClose}>Done</Button></div>
    </Sheet>
  );
}

const placeOf = ({ row, index }: Copy) => `Bookshelf ${row.bookcase}, row ${row.shelf}, book ${index + 1} from the left`;

/* The row a book is in, with the book marked and in the middle. Only to look at. */
function Spot({ row, index, shared, say }: Copy & { shared?: SharedLibrary; say: (text: string) => void }) {
  const box = useRef<HTMLDivElement>(null);
  const centre = () => {
    const el = box.current!, book = el.querySelector("[aria-expanded=true]")?.getBoundingClientRect(), own = el.getBoundingClientRect();
    if (book) el.scrollLeft += book.x + book.width / 2 - own.x - own.width / 2;
  };
  useLayoutEffect(centre, [row, index]);
  const looks = { row, chosen: index, lit: -1, onChoose: () => {} };
  return (
    <div className="case mt-2.5 rounded-[3px] px-2 pb-2">
      <div ref={box} inert onLoadCapture={centre} className="recess overflow-x-auto px-2.5 pt-4">
        {row.photo && (!shared || shared.photos) ? <PhotoRow {...looks} shared={!!shared} say={say} /> : <DrawnRow {...looks} delay={0} />}
      </div>
    </div>
  );
}

function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children?: ReactNode }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => { if (!dialog.current!.open) dialog.current!.showModal(); }, []);
  // The name takes the focus, or a screen reader would start with the button at the end.
  useEffect(() => { dialog.current!.querySelector("h2")!.focus(); }, []);
  return (
    <dialog ref={dialog} aria-labelledby="checkout" onClose={onClose} onCancel={e => { if (!children) e.preventDefault(); }}
      className="m-auto max-h-[94dvh] w-[min(94vw,560px)] overflow-y-auto rounded-[8px] border border-deep bg-paper text-ink backdrop:bg-[#120a05b8]">
      <div className="p-5">
        <h2 id="checkout" tabIndex={-1} className="mb-2 text-[23px]/[1.2] outline-none">{title}</h2>
        {children}
      </div>
    </dialog>
  );
}
