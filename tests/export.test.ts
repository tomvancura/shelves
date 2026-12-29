import test from "node:test";
import assert from "node:assert/strict";
import { fileName, rowsOf, toCsv, toZip } from "../src/export.ts";
import type { Book, Shelves } from "../src/types.ts";
import { zip } from "../src/zip.ts";

const row = (room: string, bookcase: number, shelf: number, ...books: Book[]) => ({ room, bookcase, shelf, photo: "", books });
const HEAD = "\ufeffLibrary,Bookshelf,Row,Book,Title,Author,Category,Year,Unclear,Link,Photo\r\n";
const shelves: Shelves = {
  c: row("Study", 2, 1, { title: "Emma" }),
  b: row("Study", 1, 10, { title: "", unclear: true }),
  a: row("Study", 1, 2, { title: "Dune", author: "Frank Herbert", category: "Fiction", year: 1965, ol: "/works/OL1W" }, { title: "Salt", gb: "x1" }),
  d: row("Hall", 1, 1, { title: "Solaris", author: "Stanisław Lem" }),
};

test("books are listed library by library, in the order they stand", () => {
  const study = "Study,1,2,1,Dune,Frank Herbert,Fiction,1965,,https://openlibrary.org/works/OL1W,\r\n"
    + "Study,1,2,2,Salt,,,,,https://books.google.com/books?id=x1,\r\nStudy,1,10,1,,,,,yes,,\r\nStudy,2,1,1,Emma,,,,,,\r\n";
  assert.equal(toCsv(rowsOf(shelves), new Map()), `${HEAD}Hall,1,1,1,Solaris,Stanisław Lem,,,,,\r\n${study}`);
  assert.equal(toCsv(rowsOf(shelves, "study"), new Map()), HEAD + study);
});

test("commas, quotes and formulas stay part of the text", () => {
  const line = (title: string) => toCsv([row("Study", 1, 1, { title })], new Map()).slice(HEAD.length);
  assert.equal(line('Say "Yes", Ann'), 'Study,1,1,1,"Say ""Yes"", Ann",,,,,,\r\n');
  assert.equal(line("Two\nlines"), 'Study,1,1,1,"Two\nlines",,,,,,\r\n');
  assert.equal(line('=HYPERLINK("x")'), `Study,1,1,1,"'=HYPERLINK(""x"")",,,,,,\r\n`);
});

test("a file is named after the library and the day", () => {
  const day = new Date(2026, 0, 5);
  assert.equal(fileName("Living room", day), "Living room 2026-01-05.zip");
  assert.equal(fileName(" A/B: C? ", day), "A B C 2026-01-05.zip");
  assert.equal(fileName("..", day), "Shelves 2026-01-05.zip");
});

test("a ZIP has the books and the photos, and says how many photos are missing", async () => {
  const rows = [
    { ...row("A/B", 1, 1, { title: "Dune" }), photo: "one" }, { ...row("A:B", 1, 1, { title: "Emma" }), photo: "two" },
    { ...row("Hall", 1, 2, { title: "Salt" }), photo: "gone" }, row("Hall", 1, 3, { title: "Cosmos" }),
  ];
  const steps: number[] = [];
  const { file, missing } = await toZip(rows, async path => { if (path === "gone") throw new Error("404"); return new Blob([`photo ${path}`]); }, n => steps.push(n));
  const text = await file.text();
  assert.equal(missing, 1);
  assert.deepEqual(steps, [1, 2, 3]);
  for (const part of ["photo one", "photo two", 'Dune,,,,,,"photos/A B, bookshelf 1, row 1.jpg"', 'Emma,,,,,,"photos/A B, bookshelf 1, row 1 (2).jpg"', "Salt,,,,,,\r\n", "Cosmos,,,,,,\r\n"]) assert.ok(text.includes(part), part);
});

test("a ZIP is laid out as the format asks", async () => {
  const data = new Uint8Array(await (await zip([{ name: "é.txt", data: new Blob(["123456789"]) }], new Date(2026, 11, 29, 18, 30, 10))).arrayBuffer()), view = new DataView(data.buffer);
  assert.equal(view.getUint32(14, true), 0xcbf43926); // the known checksum of these nine digits
  const end = data.length - 22, index = view.getUint32(end + 16, true);
  assert.equal(view.getUint32(end, true), 0x06054b50);
  assert.equal(view.getUint32(index, true), 0x02014b50);
  assert.equal(index + view.getUint32(end + 12, true), end);
});
