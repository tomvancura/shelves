import test from "node:test";
import assert from "node:assert/strict";
import { arrange, search } from "../src/books.ts";
import { addresses, linkIn, sharingOf, status } from "../src/sharing.ts";
import type { SharedLibrary, Shelves } from "../src/types.ts";

test("addresses are read from whatever is typed or pasted", () => {
  assert.deepEqual(addresses(" Ann@Example.com, bob@example.com;ann@example.com "), { emails: ["ann@example.com", "bob@example.com"] });
  assert.deepEqual(addresses(""), { emails: [] });
  assert.deepEqual(addresses("ann@example.com bob"), { wrong: "“bob” isn’t a full email address." });
  assert.deepEqual(addresses("Me@example.com", "me@Example.com"), { wrong: "That’s your own address." });
});

test("a library is private until someone is added", () => {
  const people = [{ email: "ann@example.com", role: "viewer" as const, opened: false, approved: true, kept: false }], all = [{ id: "1", room: "Study ", photos: false, link: null, name: "Ann", people }];
  assert.equal(status(sharingOf(all, "study")), "Shared with 1");
  assert.equal(status(sharingOf(all, "hall")), "Private");
  assert.equal(status({ ...all[0], people: [], link: "abc" }), "Public link");
});

test("only a public link's address opens the visitor's page", () => {
  assert.equal(linkIn("#s/0123abcd"), "0123abcd");
  for (const hash of ["", "#", "#s/", "#error=access_denied", "#s/a/b", "#s/a?b"]) assert.equal(linkIn(hash), undefined);
});

test("other people's books keep their owner, and libraries of the same name stay apart", () => {
  const rows = (title: string): Shelves => ({ "study-1-1": { room: "Study", bookcase: 1, shelf: 1, photo: "", books: [{ title }] } });
  const library: SharedLibrary = { id: "1", room: "Study", role: "viewer", folder: "", owner: "Ann", email: "ann@example.com", photos: false, fresh: false, shelves: rows("Emma") };
  const found = [...search(library.shelves, "", library), ...search(rows("Dune"), "")];
  const headings = (by: "owner" | "room") => arrange(found, by).map(([heading, entries]) => [heading, entries[0].book.title]);
  assert.deepEqual(headings("owner"), [["Yours", "Dune"], ["Ann", "Emma"]]);
  assert.deepEqual(headings("room"), [["Study", "Dune"], ["Study, Ann", "Emma"]]);
});
