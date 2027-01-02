import { useState } from "react";
import { byline } from "../authors.ts";
import { entryKey, leather, listed, nameOf, plural, where, type Entry } from "../books.ts";
import { canEdit } from "../sharing.ts";
import { day } from "../when.ts";
import { Button, Cover } from "./ui.tsx";

/* Every book that is off its shelf, the longest away first */
export function Loans({ out, me, onReturn, onShelf }: { out: Entry[]; me: string; onReturn: (entry: Entry) => Promise<unknown>; onShelf: (entry: Entry) => void }) {
  const [busy, setBusy] = useState<string>(), sorted = out.toSorted((a, b) => a.book.out!.at.localeCompare(b.book.out!.at));
  return (
    <section className="mx-auto max-w-[760px]">
      <h2>On loan</h2>
      <p className="mt-1 mb-4 text-mute">{out.length ? `${plural(out.length, "book")} away from the shelves.` : "Every book is on its shelf. Open a book and tap Borrow when you take it away."}</p>
      <ul>
        {sorted.map(e => {
          const { book, library } = e, key = entryKey(e), by = book.out!.by;
          return (
            <li key={key} className="flex items-start gap-4 border-t border-line py-4">
              <div className="relative h-[92px] w-[62px] flex-none overflow-hidden rounded-[2px_4px_4px_2px] shadow-[0_2px_6px_#0004]" style={{ background: leather(book) }}>
                <span className="absolute inset-[5px] border border-[#d3ad5a88]" />
                <Cover of={book} className="absolute inset-0 size-full" />
              </div>
              <div className="flex-1 text-[15px]/[1.45] text-mute">
                <h3 className="text-ink">{nameOf(book)}</h3>
                <p>{listed(byline(book) || "Unknown author")}</p>
                <p className="font-semibold text-warn">{by ? `With ${by === me ? "you" : by}` : "On loan"} since {day(book.out!.at)}</p>
                <p>{where(e.row)}{library && `, ${library.owner}’s`}</p>
                <div className="mt-2.5 flex flex-wrap gap-2.5">
                  {(!library || canEdit(library)) && <Button look="go" disabled={!!busy} onClick={async () => { setBusy(key); await onReturn(e); setBusy(undefined); }}>Return</Button>}
                  <Button className="text-ink" onClick={() => onShelf(e)}>Show on shelf</Button>
                </div>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
