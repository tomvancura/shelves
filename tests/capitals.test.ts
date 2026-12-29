import test from "node:test";
import assert from "node:assert/strict";
import { capitals, finished, type Name } from "../src/capitals.ts";

// Types one letter after another at the "|" (or at the end), with "<" for backspace.
function type(keys: string, name: Name = "title", start = "|"): string {
  let [head, tail] = start.split("|");
  for (const key of keys) {
    const was = head + tail;
    head = key === "<" ? head.slice(0, -1) : head + key;
    const text = capitals(was, head + tail, head.length, name);
    assert.equal(text.length, head.length + tail.length);
    head = text.slice(0, head.length);
    tail = text.slice(head.length);
  }
  return head + tail;
}

test("words get a capital as they are typed", () => {
  assert.equal(type("s"), "s");
  assert.equal(type("sh"), "Sh");
  assert.equal(type("great expectations"), "Great Expectations");
  assert.equal(type("jean-paul sartre", "author"), "Jean-Paul Sartre");
  assert.equal(type("j.r.r. tolkien", "author"), "J.R.R. Tolkien");
  assert.equal(type("élan “vital” ändern"), "Élan “Vital” Ändern");
  assert.equal(type("e\u0301lan"), "E\u0301lan");
  assert.equal(type("don't look 20th o’clock"), "Don't Look 20th O’clock");
});

test("small words stay as typed unless they come first", () => {
  assert.equal(type("the lord of the rings"), "The Lord of the Rings");
  assert.equal(type("a history: the story of forever and then"), "A History: The Story of Forever and Then");
  assert.equal(type("War And Peace"), "War And Peace");
  assert.equal(type("ludwig mies van der rohe and vandana shiva", "author"), "Ludwig Mies van der Rohe and Vandana Shiva");
  assert.equal(type("le corbusier", "author"), "Le Corbusier");
});

test("other letters are never touched", () => {
  assert.equal(type("iPhone and the eBay"), "iPhone and the eBay");
  assert.equal(type("cormac McCarthy", "author"), "Cormac McCarthy");
  assert.equal(type("NASA"), "NASA");
  assert.equal(type("ßa 東京 ab"), "ßa 東京 Ab");
});

test("text that was already there stays", () => {
  assert.equal(type(" hat", "title", "the cat|"), "the cat Hat");
  assert.equal(type("s", "title", "the cat|"), "the cats");
  assert.equal(type("<<", "title", "the cats|"), "the ca");
  assert.equal(type("big ", "title", "the |cat sat"), "the Big cat sat");
  assert.equal(type(" big", "title", "the| cat sat"), "the Big cat sat");
});

test("a capital that is taken out stays out", () => {
  assert.equal(type("<b", "author", "B|ell hooks"), "bell hooks");
  assert.equal(type("<i", "title", "I|Phone"), "iPhone");
});

test("several words can arrive at once, and may replace others", () => {
  assert.equal(capitals("", "the art of war", 14, "title"), "The Art of War");
  assert.equal(capitals("the xx cat", "the big cat", 7, "title"), "the Big cat");
});

test("the last word is settled when typing is over", () => {
  assert.equal(finished("", "Plan b ", "title"), "Plan B ");
  assert.equal(finished("", "Malcolm x", "author"), "Malcolm X");
  assert.equal(finished("", "Made of", "title"), "Made of");
  assert.equal(finished("Plan b", "The Plan b", "title"), "The Plan b");
  assert.equal(finished("Plan B", "Plan b", "title"), "Plan b");
  assert.equal(finished("the cat", "the cat", "title"), "the cat");
  assert.equal(finished("", "", "title"), "");
});
