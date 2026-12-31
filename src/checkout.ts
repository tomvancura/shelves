// Taking a book off the shelf and putting it back, by hand or by its barcode.
import { asked, type Row } from "./books.ts";
import { agreement, type Match } from "./lookup.ts";
import type { Book, User } from "./types.ts";

// Who a book is checked out by. Without a name, the start of their address, since others who can see the library read it.
export const nameFor = ({ name, email }: Pick<User, "name" | "email">) => name?.trim() || email?.split("@")[0] || "Someone";

// Checks a book out, or in if it is out.
export function toggled({ out, ...book }: Book, by: string, at = new Date()): Book {
  return out ? book : { ...book, out: { by, at: at.toISOString() } };
}

export interface Copy { row: Row; index: number }
// The books in a library that a scanned one could be. "sure" means that they are that book, so a single one needs no question.
export function copiesOf(rows: Row[], match: Match): { sure: boolean; copies: Copy[] } {
  const all = rows.flatMap(row => row.books.map((book, index) => ({ row, index, fits: agreement(book, match) })));
  const sure = all.filter(c => c.fits === "same"), copies = sure.length ? sure : all.filter(c => c.fits === "maybe");
  return { sure: sure.length > 0, copies: copies.map(({ row, index }) => ({ row, index })) };
}

// A row that is photographed again lacks the books that are out. They stay in it, after the book they stood behind, but have no place in the
// new photo. One that is in the photo has been put back. Where there are several copies, the number still there tells how many are back.
export function keepOut(before: Book[], now: Book[]): Book[] {
  const next = [...now], count = (list: Book[], key: string) => list.filter(b => asked(b) === key).length;
  before.forEach((book, i) => {
    if (!book.out || count(next, asked(book)) >= count(before, asked(book))) return;
    const { x0: _, x1: __, y0: ___, y1: ____, corners: _____, ar: ______, ...kept } = book;
    let at = 0;
    for (let j = i - 1; j >= 0 && !at; j--) at = next.findLastIndex(b => asked(b) === asked(before[j])) + 1;
    next.splice(at, 0, kept);
  });
  return next;
}
