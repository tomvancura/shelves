import test from "node:test";
import assert from "node:assert/strict";
import { authorsOf, byline, familyName, filedName, joinAuthors } from "../src/authors.ts";
import { arrange, editBook, entryKey, movedTo, search } from "../src/books.ts";
import { fromGoogle, judge, type Doc } from "../src/lookup.ts";
import type { Book, Shelves } from "../src/types.ts";

const split = (author?: string) => authorsOf({ author });

test("splits the names of several authors", () => {
  assert.deepEqual(split("Ann Lee, Joe Ray"), ["Ann Lee", "Joe Ray"]);
  for (const s of ["Ann Lee & Joe Ray", "Ann Lee and Joe Ray", "Ann Lee; Joe Ray", "Ann Lee, and Joe Ray", "Ann Lee / Joe Ray", "Ann Lee, Joe Ray (eds.)", "Ann Lee, Joe Ray, eds.", "Ann Lee, Joe Ray et al.", "Ann Lee, Joe Ray, Ann Lee"]) {
    assert.deepEqual(split(s), ["Ann Lee", "Joe Ray"], s);
  }
  assert.deepEqual(split("Gamma, Helm, Johnson & Vlissides"), ["Gamma", "Helm", "Johnson", "Vlissides"]);
  assert.deepEqual(split("Strunk & White"), ["Strunk", "White"]);
  assert.deepEqual(split("Lee, Ray & Fox"), ["Lee", "Ray", "Fox"]);
  assert.deepEqual(split(""), []);
  assert.deepEqual(split(undefined), []);
  assert.deepEqual(split("et al."), []);
});

test("keeps one person as one", () => {
  for (const s of ["Arnell, Peter", "Arnell, P.", "Le Guin, Ursula K.", "Tolkien, J. R. R.", "Tolkien, J.R.R.", "van der Rohe, Ludwig", "Martin Luther King, Jr.", "Anderson Cooper", "Ed Ruscha", "Ruscha, Ed", "Herodotus", "Alexander McCall Smith"]) assert.deepEqual(split(s), [s]);
  assert.deepEqual(split("Luis Fernández-Galiano, ed."), ["Luis Fernández-Galiano"]);
  assert.deepEqual(split("Ann Lee (ed.)"), ["Ann Lee"]);
  assert.deepEqual(split("Arnell, Peter & Bickford, Ted (eds.)"), ["Arnell, Peter", "Bickford, Ted"]);
  assert.deepEqual(split("Strunk, William and E. B. White"), ["Strunk, William", "E. B. White"]);
});

test("joins names so that they can be split again", () => {
  assert.equal(joinAuthors(["Ann Lee", " Joe Ray ", "", "ann lee", "Ray, Joe"]), "Ann Lee, Joe Ray");
  assert.equal(joinAuthors(["Herzog & de Meuron"]), "Herzog & de Meuron");
  for (const names of [["Ann Lee", "Joe Ray", "Kim Fox"], ["Plato", "Aristotle"], ["Plato", "Benjamin Jowett"], ["Lee, Ann", "Joe Ray"], ["Lee, Ann", "Ray, Joe"], ["Martin Luther King, Jr.", "Ann Lee"]]) {
    assert.deepEqual(split(joinAuthors(names)), names);
  }
  assert.deepEqual(split(joinAuthors(["Lee & Ray", "Fox"])), ["Lee", "Ray", "Fox"]);
});

test("cuts a long list short, and leaves a short one as it is written", () => {
  assert.equal(byline({ author: "Ann Lee & Joe Ray" }), "Ann Lee & Joe Ray");
  assert.equal(byline({ author: "Ann Lee, Joe Ray, Kim Fox, Lou Poe" }), "Ann Lee, Joe Ray and 2 others");
});

const shelves = (...books: Book[]): Shelves => ({ a: { room: "Study", bookcase: 1, shelf: 1, photo: "", books } });

test("lists a book under each of its authors, each place on its own", () => {
  const found = search(shelves({ title: "Two", author: "Joe Ray & Ann Lee" }, { title: "One", author: "Ann Lee" }, { title: "None" }), "");
  assert.equal(found.length, 3);
  const groups = arrange(found, "author");
  assert.deepEqual(groups.map(([h, list]) => [h, list.map(e => e.book.title)]), [["L", ["One", "Two"]], ["R", ["Two"]], ["Unknown author", ["None"]]]);
  const keys = groups.flatMap(([, list]) => list.map(entryKey));
  assert.equal(new Set(keys).size, 4);
  assert.deepEqual(arrange(found, "title").flatMap(([, list]) => list).length, 3);
  // After an edit the book stays open where it was, or moves if that author is gone.
  const [, [two]] = groups[1], to = (author: string) => movedTo(two, { title: "Two", author });
  assert.deepEqual([to("Joe Ray, Kim Fox").under, to("Ann Lee, Kim Fox").under, to("Ann Lee").under], ["Joe Ray", "Ann Lee", undefined]);
});

test("keeps the cover and year when an author is added, but not for another book", () => {
  const book: Book = { title: "Dune", author: "Ann Lee", year: 1965, cover: 7, ol: "/works/1" }, edit = (title: string, author: string) => editBook(book, { title, author, category: "" }).cover;
  assert.equal(edit("Dune", "Ann Lee, Joe Ray"), 7);
  assert.equal(edit("Dune", "Joe Ray"), undefined);
  assert.equal(edit("Emma", "Ann Lee, Joe Ray"), undefined);
});

const record = (title: string, ...author_name: string[]): Doc => ({ key: "/works/" + title, title, author_name, first_publish_year: 1990 });

test("keeps every author, and accepts a match when any author read agrees", () => {
  const all = ["Ann Lee", "Joe Ray", "Kim Fox", "Lou Poe"], doc = record("Collected Works", ...all);
  const match = (author: string, title = "Collected Works") => judge({ title, author }, [doc]).match;
  assert.equal(match("Lee")!.author, all.join(", "));
  assert.ok(match("Unknown & Joe Ray"));
  assert.ok(match("Someone Else, Kim Fox"));
  assert.ok(match("Poe, Lou"));
  assert.equal(match("Someone Else & Another One"), null);
  assert.equal(match("Someone, Lee"), null, "a given name isn't enough");
  assert.equal(match("Joe Ray", "Collected Works and More"), null, "the title still has to agree");
  const [g] = fromGoogle({ title: "Collected Works", author: "Unknown & Kim Fox" }, [{ id: "a", title: "Collected Works", subtitle: "", authors: all, date: "1990", cover: false }]).options;
  assert.deepEqual([g.author, g.byAuthor], [all.join(", "), true]);
});

test("files people under their family name", () => {
  for (const [name, filed, family] of [
    ["J. R. R. Tolkien", "Tolkien, J. R. R.", "Tolkien"], ["Ursula K. Le Guin", "Le Guin, Ursula K.", "Le Guin"], ["Simone de Beauvoir", "Beauvoir, Simone de", "de Beauvoir"],
    ["Ludwig Mies van der Rohe", "Rohe, Ludwig Mies van der", "van der Rohe"], ["Le Corbusier", "Le Corbusier", "Le Corbusier"], ["Herodotus", "Herodotus", "Herodotus"],
    ["Martin Luther King, Jr.", "King, Martin Luther, Jr.", "King"], ["Lee, Ann", "Lee, Ann", "Lee"], ["Museum of Modern Art", "Museum of Modern Art", "Museum of Modern Art"],
  ]) assert.deepEqual([filedName(name), familyName(name)], [filed, family]);
});
