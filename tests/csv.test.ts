import test from "node:test";
import assert from "node:assert/strict";
import { fileName, toCsv } from "../src/csv.ts";
import type { Book, Shelves } from "../src/types.ts";

const row = (room: string, bookcase: number, shelf: number, ...books: Book[]) => ({ room, bookcase, shelf, photo: "", books });
const HEAD = "\ufeffLibrary,Bookshelf,Row,Book,Title,Author,Category,Year,Unclear,Link\r\n";
const shelves: Shelves = {
  c: row("Study", 2, 1, { title: "Emma" }),
  b: row("Study", 1, 10, { title: "", unclear: true }),
  a: row("Study", 1, 2, { title: "Dune", author: "Frank Herbert", category: "Fiction", year: 1965, ol: "/works/OL1W" }, { title: "Salt", gb: "x1" }),
  d: row("Hall", 1, 1, { title: "Solaris", author: "Stanisław Lem" }),
};

test("books are listed library by library, in the order they stand", () => {
  const study = "Study,1,2,1,Dune,Frank Herbert,Fiction,1965,,https://openlibrary.org/works/OL1W\r\n"
    + "Study,1,2,2,Salt,,,,,https://books.google.com/books?id=x1\r\nStudy,1,10,1,,,,,yes,\r\nStudy,2,1,1,Emma,,,,,\r\n";
  assert.equal(toCsv(shelves), `${HEAD}Hall,1,1,1,Solaris,Stanisław Lem,,,,\r\n${study}`);
  assert.equal(toCsv(shelves, "study"), HEAD + study);
});

test("commas, quotes and formulas stay part of the text", () => {
  const line = (title: string) => toCsv({ a: row("Study", 1, 1, { title }) }).slice(HEAD.length);
  assert.equal(line('Say "Yes", Ann'), 'Study,1,1,1,"Say ""Yes"", Ann",,,,,\r\n');
  assert.equal(line("Two\nlines"), 'Study,1,1,1,"Two\nlines",,,,,\r\n');
  assert.equal(line('=HYPERLINK("x")'), `Study,1,1,1,"'=HYPERLINK(""x"")",,,,,\r\n`);
});

test("a file is named after the library and the day", () => {
  const day = new Date(2026, 0, 5);
  assert.equal(fileName("Living room", day), "Living room 2026-01-05.csv");
  assert.equal(fileName(" A/B: C? ", day), "A B C 2026-01-05.csv");
  assert.equal(fileName("..", day), "Shelves 2026-01-05.csv");
});
