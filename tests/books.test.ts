import test from "node:test";
import assert from "node:assert/strict";
import { newRoom } from "../src/books.ts";

test("a new library without a name never gets the name of one that is there", () => {
  assert.equal(newRoom([]), "Home");
  assert.equal(newRoom(["Study"]), "Home");
  assert.equal(newRoom(["Study", " home "]), "Home 2");
  assert.equal(newRoom(["Home", "Home 2", "Home 4"]), "Home 3");
});
