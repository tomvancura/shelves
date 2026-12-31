// Saying what a change did to a row, and working out how to undo it.
import { nameOf, norm, plural, where } from "./books.ts";
import type { Book, Change, Shelf, Spot } from "./types.ts";

const quoted = (books: Book[]) => books.length < 3 ? books.map(b => `“${nameOf(b)}”`).join(" and ") : plural(books.length, "book");
const text = (v: unknown) => JSON.stringify(v);

// The books of one list that the other lacks, copies counted.
function missing(from: Book[], other: Book[]) {
  const key = (b: Book) => `${norm(b.title)}|${norm(b.author)}`, left = other.map(key);
  return from.filter(b => {
    const at = left.indexOf(key(b));
    if (at >= 0) left.splice(at, 1);
    return at < 0;
  });
}

export function describe({ before, after }: Change) {
  if (!before) return `Added the row, with ${plural(after!.books.length, "book")}`;
  if (!after) return `Removed the row, with ${plural(before.books.length, "book")}`;
  if (after.photo !== before.photo) return `Photographed again: ${plural(before.books.length, "book")} before, ${after.books.length} after`;
  const gone = missing(before.books, after.books), come = missing(after.books, before.books);
  if (gone.length === 1 && come.length === 1 && before.books.length === after.books.length) {
    return gone[0].title === come[0].title ? `Changed the author of ${quoted(come)}` : `Changed ${quoted(gone)} to ${quoted(come)}`;
  }
  if (gone.length && come.length) return `Added ${quoted(come)} and removed ${quoted(gone)}`;
  if (come.length) return `Added ${quoted(come)}`;
  if (gone.length) return `Removed ${quoted(gone)}`;
  const edited = after.books.filter((b, i) => text(b) !== text(before.books[i]));
  const [book] = edited, was = before.books.find((b, i) => text(b) !== text(after.books[i]));
  if (edited.length === 1 && !!book.out !== !!was!.out && text({ ...book, out: 0 }) === text({ ...was, out: 0 })) return `${book.out ? "Checked out" : "Returned"} ${quoted(edited)}`;
  return edited.length ? `Changed the details of ${quoted(edited)}` : "Changed the row";
}

// The row a change was made to, as it was or as it became.
export const rowOf = (c: Change): Shelf => (c.before ?? c.after)!;
export const samePlace = (a: Spot, b: Spot) => where({ ...a, room: norm(a.room) }) === where({ ...b, room: norm(b.room) });

// How many later changes to the same row undoing this one would undo too, or null if the row is already as it was.
// The changes come newest first, with none left out before this one.
export function laterChanges(changes: Change[], change: Change): number | null {
  const later = changes.slice(0, changes.indexOf(change)).filter(c => samePlace(rowOf(c), rowOf(change)));
  return text((later[0] ?? change).after) === text(change.before) ? null : later.length;
}
