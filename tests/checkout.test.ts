import test from "node:test";
import assert from "node:assert/strict";
import type { Row } from "../src/books.ts";
import { describe } from "../src/changes.ts";
import { copiesOf, keepOut, nameFor, toggled } from "../src/checkout.ts";
import type { Match } from "../src/lookup.ts";
import type { Book } from "../src/types.ts";

const row = (id: string, books: Book[]): Row => ({ id, room: "Study", bookcase: 1, shelf: 1, photo: "", books });
const match = (title: string, author: string, more: Partial<Match> = {}): Match => ({ title, author, year: null, byAuthor: true, ...more });
const at = new Date("2026-12-31T12:00:00Z"), out = { by: "Sam", at: at.toISOString() };

test("checking out notes who and when, and checking in leaves the book as it was", () => {
  const dune = { title: "Dune", author: "Frank Herbert", x0: 0, x1: 1 }, gone = toggled(dune, "Sam", at);
  assert.deepEqual(gone, { ...dune, out });
  assert.deepEqual(toggled(gone, "Anna"), dune);
  assert.deepEqual([nameFor({ name: " Sam ", email: "s@example.com" }), nameFor({ email: "sam.r@example.com" }), nameFor({})], ["Sam", "sam.r", "Someone"]);
});

test("the history says that a book was checked out or returned", () => {
  const dune = { title: "Dune" }, emma = { title: "Emma" }, said = (before: Book[], after: Book[]) => describe({ id: 1, at: out.at, before: row("a", before), after: row("a", after) });
  assert.equal(said([dune, emma], [{ ...dune, out }, emma]), "Checked out “Dune”");
  assert.equal(said([{ ...dune, out }, emma], [dune, emma]), "Returned “Dune”");
  assert.equal(said([dune], [{ ...dune, category: "Fiction", out }]), "Changed the details of “Dune”");
});

test("a scanned book is found by its record, or by its title and author", () => {
  const rows = [row("a", [{ title: "Emma", author: "Jane Austen" }, { title: "Der Prozess", author: "Franz Kafka", ol: "/works/1" }]), row("b", [{ title: "Dune", author: "Frank Herbert" }])];
  const found = (m: Match) => { const { sure, copies } = copiesOf(rows, m); return [sure, ...copies.map(c => c.row.books[c.index].title)]; };
  assert.deepEqual(found(match("The Trial", "Franz Kafka", { ol: "/works/1" })), [true, "Der Prozess"]);
  assert.deepEqual(found(match("Dune", "Frank Herbert")), [true, "Dune"]);
  assert.deepEqual(found(match("Dune", "Someone Else")), [false]);
  assert.deepEqual(found(match("Persuasion", "Jane Austen")), [false]);
});

test("every copy is offered, and a book that only seems to fit is never sure", () => {
  const emma = { title: "Emma", author: "Jane Austen" }, twice = copiesOf([row("a", [emma]), row("b", [{ ...emma, out }])], match("Emma", "Jane Austen"));
  assert.deepEqual([twice.sure, twice.copies.length], [true, 2]);
  for (const book of [{ title: "The Hobbit", author: "J. R. R. Tolkien" }, { title: "The Hobbit, or There and Back Again", author: "" }]) {
    const { sure, copies } = copiesOf([row("a", [book])], match("The Hobbit, or There and Back Again", "J.R.R. Tolkien"));
    assert.deepEqual([sure, copies.length], [false, 1], book.title);
  }
  assert.equal(copiesOf([row("a", [{ title: "", unclear: true }])], match("Emma", "Jane Austen")).copies.length, 0);
});

test("photographing a row again keeps the books that are out, where they stood", () => {
  const book = (title: string, more: Partial<Book> = {}): Book => ({ title, x0: 0, x1: 1, ar: 2, ...more }), titles = (books: Book[]) => books.map(b => b.title + (b.out ? "*" : "")).join(" ");
  const before = [book("A", { out }), book("B"), book("C", { out }), book("D", { out }), book("E")];
  const kept = keepOut(before, [book("B"), book("E")]);
  assert.equal(titles(kept), "A* B C* D* E");
  assert.deepEqual(kept[2], { title: "C", out }, "without a place in the new photo");
  assert.equal(titles(keepOut(before, [book("A"), book("B"), book("E")])), "A B C* D* E", "one that was put back is in");
  assert.equal(titles(keepOut([book("A"), book("A", { out })], [book("A")])), "A A*");
  assert.equal(titles(keepOut([book("A"), book("A", { out })], [book("A"), book("A")])), "A A");
  assert.equal(titles(keepOut([book("A")], [])), "", "only those that are out");
});
