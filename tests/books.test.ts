import test from "node:test";
import assert from "node:assert/strict";
import { arrange, filedTitle, newRoom, search, shortNames } from "../src/books.ts";

test("a new library without a name never gets the name of one that is there", () => {
  assert.equal(newRoom([]), "Home");
  assert.equal(newRoom(["Study"]), "Home");
  assert.equal(newRoom(["Study", " home "]), "Home 2");
  assert.equal(newRoom(["Home", "Home 2", "Home 4"]), "Home 3");
});

test("the catalogue files titles without their article or accents, and what isn’t known last", () => {
  const books = ["The Hobbit", "Hamlet", "Émile", "Emma", "1984", ""].map(title => ({ title }));
  const groups = arrange(search({ a: { room: "Study", bookcase: 1, shelf: 1, photo: "", books } }, ""), "title");
  assert.deepEqual(groups.map(([h, list]) => [h, ...list.map(e => filedTitle(e.book))]), [["#", "1984"], ["E", "Émile", "Emma"], ["H", "Hamlet", "Hobbit, The"], ["Title unknown", "Unclear book"]]);
});

test("every library gets a short name of its own", () => {
  assert.deepEqual([...shortNames(["Living room", "living room", "Study", "Library room", "Storage", "ST"]).values()], ["LR", "ST", "LRO", "STO", "ST2"]);
});
