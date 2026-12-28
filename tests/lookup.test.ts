// Run with: npm test
import test from "node:test";
import assert from "node:assert/strict";
import { judge, surname, type Doc } from "../src/lookup.ts";

const doc = (title: string, author: string, more: Partial<Doc> = {}): Doc => ({ key: "/works/" + title, title, author_name: author ? [author] : [], first_publish_year: 1990, ...more });

test("finds the first author's surname", () => {
  assert.equal(surname("Ursula K. Le Guin"), "guin");
  assert.equal(surname("Arnell, Peter"), "arnell");
  assert.equal(surname("Karen Nichols & Patrick Burke (eds.)"), "nichols");
  assert.equal(surname("Luis Fernández-Galiano, ed."), "galiano");
  assert.equal(surname(""), "");
});

test("fills in only when the whole title and the author agree", () => {
  const dune = doc("Dune", "Frank Herbert", { cover_i: 1 });
  assert.equal(judge({ title: "DUNE", author: "Herbert" }, [doc("Dune Messiah", "Frank Herbert"), dune]).match!.title, "Dune");
  assert.equal(judge({ title: "Dune", author: "" }, [dune]).match, null, "no author was read");
  assert.equal(judge({ title: "Dune", author: "Smith" }, [dune]).match, null, "another author");
  assert.equal(judge({ title: "Post-Modern Architecture", author: "Jencks" }, [doc("The Language of Post-Modern Architecture", "Charles Jencks")]).match, null);
});

test("accepts a title with or without its subtitle", () => {
  const d = doc("Sapiens", "Yuval Noah Harari", { subtitle: "A Brief History of Humankind" });
  assert.ok(judge({ title: "Sapiens", author: "Harari" }, [d]).match);
  assert.ok(judge({ title: "Sapiens: A Brief History of Humankind", author: "Harari" }, [d]).match);
});

test("tells volumes apart by their years", () => {
  const docs = [doc("Collected Works", "Ann Lee"), doc("Collected Works 1981-1986", "Ann Lee"), doc("Collected Works, buildings, 1987-1992", "Ann Lee")];
  const r = judge({ title: "Collected Works 1987–1992", author: "Ann Lee" }, docs);
  assert.equal(r.match, null);
  assert.equal(r.options[0].title, "Collected Works, buildings, 1987-1992");
  assert.ok(!r.options.some(o => o.title.includes("1981")));
});

test("suggests the right book for a misspelling, and nothing for an unrelated one", () => {
  const r = judge({ title: "Norwegain Wood", author: "Murakami" }, [doc("Kafka on the Shore", "Haruki Murakami"), doc("Norwegian Wood", "Haruki Murakami")]);
  assert.equal(r.match, null);
  assert.deepEqual(r.options.map(o => o.title), ["Norwegian Wood"]);
});

test("prefers a book's main record over a stray duplicate", () => {
  const docs = [doc("Norwegian wood", "Haruki Murakami", { edition_count: 1, cover_i: 5, first_publish_year: 2012 }), doc("Norwegian Wood", "Haruki Murakami", { edition_count: 40, first_publish_year: 1987 })];
  assert.equal(judge({ title: "Norwegian Wood", author: "Murakami" }, docs).match!.year, 1987);
});

test("asks when two similar records disagree on the year", () => {
  const r = judge({ title: "Hans Hollein", author: "Hollein" }, [doc("Hans Hollein", "Hans Hollein", { first_publish_year: 1985 }), doc("Hans Hollein", "Hans Hollein", { first_publish_year: 1991 })]);
  assert.equal(r.match, null);
  assert.equal(r.options.length, 2);
});
