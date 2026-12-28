import test from "node:test";
import assert from "node:assert/strict";
import { idFor, rowId } from "../src/books.ts";
import { describe, laterChanges } from "../src/changes.ts";
import type { Book, Change, Shelf } from "../src/types.ts";

const row = (books: (string | Book)[], more: Partial<Shelf> = {}): Shelf => ({ room: "Study", bookcase: 1, shelf: 1, photo: "a", books: books.map(b => typeof b === "string" ? { title: b, author: "Someone" } : b), ...more });
const change = (before: Shelf | null, after: Shelf | null, id = 1): Change => ({ id, at: "2026-12-28T12:00:00Z", before, after });

test("a change is described by what it did", () => {
  const said = (before: Shelf | null, after: Shelf | null) => describe(change(before, after));
  assert.equal(said(null, row(["Dune"])), "Added the row, with 1 book");
  assert.equal(said(row(["Dune", "Emma"]), null), "Removed the row, with 2 books");
  assert.equal(said(row(["Dune", "Emma"]), row(["Emma"])), "Removed “Dune”");
  assert.equal(said(row(["Dune", "Dune"]), row(["Dune"])), "Removed “Dune”");
  assert.equal(said(row(["Dune"]), row(["Dune", "Emma", "Salt"])), "Added “Emma” and “Salt”");
  assert.equal(said(row(["Dnue", "Emma"]), row(["Dune", "Emma"])), "Changed “Dnue” to “Dune”");
  assert.equal(said(row(["Dune"]), row([{ title: "Dune", author: "Frank Herbert" }])), "Changed the author of “Dune”");
  assert.equal(said(row(["Dune"]), row([{ title: "Dune", author: "Someone", category: "Fiction" }])), "Changed the details of “Dune”");
  assert.equal(said(row(["Dune"]), row(["Emma", "Salt"], { photo: "b" })), "Photographed again: 1 book before, 2 after");
});

test("undoing counts later changes to the same row only", () => {
  const added = change(null, row(["Dune"]), 1), elsewhere = change(null, row(["Salt"], { shelf: 2 }), 2);
  const edited = change(row(["Dune"]), row(["Emma"], { room: "study" }), 3), list = [edited, elsewhere, added];
  assert.equal(laterChanges(list, edited), 0);
  assert.equal(laterChanges(list, elsewhere), 0);
  assert.equal(laterChanges(list, added), 1);
  const undone = change(row(["Emma"]), row(["Dune"]), 4);
  assert.equal(laterChanges([undone, ...list], edited), null, "already undone");
  assert.equal(laterChanges([undone, ...list], undone), 0);
});

test("two places never share an id", () => {
  const one = { room: "č", bookcase: 1, shelf: 1 }, other = { room: "ď", bookcase: 1, shelf: 1 };
  assert.equal(rowId(one), rowId(other));
  const shelves = { [rowId(one)]: row([], one) };
  assert.equal(idFor(shelves, { ...one, room: "Č " }), rowId(one));
  assert.notEqual(idFor(shelves, other), rowId(one));
});
