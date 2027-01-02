import test from "node:test";
import assert from "node:assert/strict";
import { addressOf, moveTo, placeIn, type Place } from "../src/place.ts";

const home: Place["home"] = { mode: "libraries", text: "", by: "title", only: null };

test("every screen's address leads back to it", () => {
  const places: [string, Place][] = [
    ["", { home }],
    ["#/catalogue", { home: { ...home, mode: "catalogue" } }],
    ["#/catalogue?q=%C4%8Dapek+%26+co&by=author&unclear=yes", { home: { mode: "catalogue", text: "čapek & co", by: "author", only: "unclear" } }],
    ["#/plan", { home: { ...home, mode: "plan" } }],
    ["#/loans", { page: "loans", home }],
    ["#/you", { page: "you", home }],
    ["#/library/living+room/2", { library: { room: "living room", bookcase: 2 }, page: null, home }],
    ["#/library/a%2Fb+%2B+%C4%8D/1", { library: { room: "a/b + č", bookcase: 1 }, page: null, home }],
    ["#/library/study/sharing", { library: { room: "study", bookcase: undefined }, page: "share", home }],
    ["#/shared/anna-1/3", { library: { room: "", from: "anna-1", bookcase: 3 }, home }],
    ["#/changelog", { page: "changelog", home }],
  ];
  for (const [address, place] of places) {
    assert.equal(addressOf(place), address);
    assert.deepEqual(placeIn(address), place);
  }
});

test("a search from the main screen has the catalogue's address", () => {
  assert.equal(addressOf({ home: { ...home, text: "dune" } }), "#/catalogue?q=dune");
  assert.equal(addressOf({ home: { ...home, text: " " } }), "");
});

test("the old address of the books that are out opens On loan", () => {
  assert.deepEqual(placeIn("#/catalogue?out=yes"), { page: "loans", home });
});

test("an address that makes no sense opens the main screen", () => {
  for (const a of ["#", "#/", "#/nowhere", "#/library", "#/library/%E0%A4%A", "#/scan", "#access_token=x"]) assert.deepEqual(placeIn(a), { home });
  assert.equal(placeIn("#/catalogue?by=colour").home.by, "title");
  assert.equal(placeIn("#/library/study/-1").library!.bookcase, undefined);
});

test("the browser's history follows the screens", () => {
  assert.equal(moveTo("#/library/study/1", ""), "push");
  assert.equal(moveTo("#/library/study/2", "#/library/study/1", ""), "replace"); // another bookshelf
  assert.equal(moveTo("#/catalogue?q=du", "#/catalogue?q=d", ""), "replace"); // typing
  assert.equal(moveTo("", "#/library/study/2", ""), "back"); // to where the user came from
  assert.equal(moveTo("", "#/library/study/2"), "push"); // opened by its address
  assert.equal(moveTo("#/library/study/1", "#/scan", ""), "replace"); // a scan was saved
  assert.equal(moveTo("#/scan", "", undefined), "push");
});
