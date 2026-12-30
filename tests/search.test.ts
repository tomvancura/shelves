import test from "node:test";
import assert from "node:assert/strict";
import { search } from "../src/books.ts";

const finds = (text: string, title: string, author = "") =>
  search({ a: { room: "Study", bookcase: 1, shelf: 1, photo: "", books: [{ title, author }] } }, text).length === 1;

test("a search finds letters with and without their accents, both ways", () => {
  for (const [accented, bare] of [
    ["Karel Čapek", "Karel Capek"], ["Charlotte Brontë", "Charlotte Bronte"], ["Antonín Dvořák", "Antonin Dvorak"], ["Stanisław Lem", "Stanislaw Lem"],
    ["Jo Nesbø", "Jo Nesbo"], ["Đorđe", "Dorde"], ["Nguyễn Du", "Nguyen Du"], ["Günter Graß", "Gunter Grass"], ["Straße", "Strasse"], ["STRAẞE", "Strasse"], ["Mircea Cărtărescu, Ștefan", "Mircea Cartarescu, Stefan"], ["Æsop", "Aesop"],
    ["Halldór Þórðarson", "Halldor Thordarson"], ["Işık", "Isik"], ["İstanbul", "Istanbul"], ["Jun’ichirō Tanizaki", "Jun’ichiro Tanizaki"],
  ]) {
    for (const typed of [bare, accented, bare.toLowerCase(), accented.toUpperCase(), accented.normalize("NFD")]) {
      assert.ok(finds(typed, "A book", accented), `${typed} finds ${accented}`);
      assert.ok(finds(typed, "A book", bare), `${typed} finds ${bare}`);
    }
  }
});

test("a search still finds other scripts, and only what was typed", () => {
  assert.ok(finds("村上", "海辺のカフカ", "村上春樹"));
  assert.ok(finds("ガ", "ガラス"));
  assert.ok(!finds("カ", "ガラス"), "another letter, not an accent");
  assert.ok(finds("достоевский", "Идиот", "Достоевский"));
  assert.ok(finds(" emma ", "Emma"));
  assert.ok(finds("unclear", ""));
  assert.ok(!finds("capek", "Kafka"));
});
