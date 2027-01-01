import test from "node:test";
import assert from "node:assert/strict";
import { arrange, asked, clean, editBook, leather, search, spoken } from "../src/books.ts";
import type { Match } from "../src/lookup.ts";
import * as review from "../src/review.ts";

const dune: Match = { title: "Dune", author: "Frank Herbert", year: 1965, cover: 7, ol: "/works/1", byAuthor: true };
function draft(...titles: string[]): review.Draft {
  const width = 1 / titles.length;
  return {
    id: 1, scan: "a", file: new Blob(), spot: { room: "Study", bookcase: 1, shelf: 1 }, blob: new Blob(), n: 0, trail: [], all: false, done: false,
    row: {} as HTMLCanvasElement, photo: {} as ImageBitmap, frame: { x: 0, y: 0, w: 400, h: 100 },
    books: review.withIds(titles.map((title, i) => clean({ title, author: "Frank Herbert", dir: "down", x0: i * width, x1: (i + 1) * width, y0: 0, y1: 1 }, 4))),
  };
}
const text = (title: string, author = "Frank Herbert") => ({ title, author, category: "" });
const query = (d: review.Draft, i = 0) => { const { id, title, author } = d.books[i]; return { id, title, author }; };
const found = (d: review.Draft, match: Match | null = dune, i = 0) => review.lookFinished(review.lookStarted(d, [query(d, i)]), query(d, i), { match, options: [dune] });

test("accepting moves to the next open book, back to a skipped one, then finishes", () => {
  let d = review.accept(review.goTo(draft("A", "B", "C"), 1));
  assert.equal(d.n, 2);
  d = review.accept(d);
  assert.equal(d.n, 0);
  d = review.accept(d);
  assert.ok(d.done);
  d = review.accept(review.again(d));
  assert.deepEqual([d.n, d.done], [1, false], "reviewing again goes through every book");
});

test("going back retraces the books shown, even after the last one", () => {
  let d = review.accept(review.accept(review.accept(draft("A", "B", "C"))));
  assert.ok(d.done);
  d = review.back(d);
  assert.deepEqual([d.n, d.done], [2, false]);
  d = review.back(review.goTo(d, 0));
  assert.equal(d.n, 2);
  d = review.back({ ...d, books: d.books.toSpliced(1, 1) });
  assert.deepEqual([d.n, d.trail], [0, []], "a book that is gone is passed over");
  assert.equal(review.back(d).n, 0);
});

test("moving on from a matched book leaves it as matched", () => {
  assert.ok(review.accept(found(draft("Dune"))).books[0].auto);
});

test("a book marked unclear keeps its place, with or without a title", () => {
  let d = review.markUnclear(draft("", "B", "C"));
  assert.deepEqual([d.n, review.standing(d.books[0])], [1, "unclear"]);
  d = review.accept(review.accept(d));
  assert.ok(d.done, "it isn’t asked about again");
  assert.deepEqual(review.toSave(d).map(b => [b.title, b.unclear]), [["", true], ["B", undefined], ["C", undefined]]);
  assert.equal(review.progress(d).unclear, 1);
  assert.equal(review.toSave(review.markUnclear(draft("Dun")))[0].title, "Dun");
  assert.equal(review.toSave(draft("")).length, 0, "an untitled book is only kept if it is marked");
});

test("an unclear book isn’t matched or given a year and cover", () => {
  const d = found(review.markUnclear(draft("Dune")));
  assert.deepEqual([review.standing(d.books[0]), review.progress(d).open], ["unclear", 0]);
  assert.deepEqual([review.toSave(d)[0].year, review.toSave(d)[0].ol], [undefined, undefined]);
});

test("reading an unclear book after all takes the mark off", () => {
  const d = review.back(review.markUnclear(draft("Dun")));
  assert.equal(review.standing(review.accept(d).books[0]), "accepted");
  assert.equal(review.standing(review.markReadable(d).books[0]), "open");
  assert.equal(review.standing(review.keep(d, text("Dun")).books[0]), "unclear");
  assert.equal(review.standing(review.keep(d, text("Dune")).books[0]), "open");
  assert.ok(!("unclear" in review.toSave(review.accept(d))[0]));
});

test("dropping a book shows the one that takes its place", () => {
  const d = review.drop(review.goTo(draft("A", "B", "C"), 1));
  assert.deepEqual([d.books.map(b => b.title), d.n], [["A", "C"], 1]);
  assert.ok(review.drop(draft("A")).done);
});

test("a book for later is passed over until nothing else is open, then waits for a decision", () => {
  let d = review.postpone(draft("A", "B", "C"));
  assert.deepEqual([d.n, review.standing(d.books[0])], [1, "later"]);
  d = review.accept(review.postpone(d));
  assert.deepEqual([d.done, review.progress(d).left, review.forLater(d).map(b => b.title)], [true, 0, ["A", "B"]]);
  d = review.accept(review.goTo(d, 1));
  assert.deepEqual([d.done, review.forLater(d).map(b => b.title)], [true, ["A"]], "looking at one again comes back to the list");
  assert.equal(review.forLater(review.postpone(review.goTo(d, 0))).length, 1, "it can be left for later again");
  d = review.accept(review.goTo(d, 0));
  assert.deepEqual([d.done, review.forLater(d).length], [true, 0]);
  assert.ok(review.toSave(d).every(b => !("later" in b)));
});

test("a book tapped past is still open, and comes before those for later", () => {
  const d = review.accept(review.goTo(review.postpone(draft("A", "B", "C")), 2));
  assert.deepEqual([d.n, d.done], [1, false]);
});

test("books for later can be marked unclear one by one or all at once", () => {
  const d = review.postpone(review.postpone(review.postpone(draft("A", "B", "C"))));
  const one = review.giveUp(d, [d.books[1]]), all = review.giveUp(d);
  assert.deepEqual([one.books.map(review.standing), one.done], [["later", "unclear", "later"], true]);
  assert.deepEqual(all.books.map(review.standing), ["unclear", "unclear", "unclear"]);
  assert.deepEqual(review.toSave(all).map(b => b.unclear), [true, true, true]);
});

test("a confident match that arrives after a book was left for later settles it", () => {
  const start = draft("Dune", "B"), q = query(start);
  const d = review.lookFinished(review.postpone(review.lookStarted(start, [q])), q, { match: dune, options: [dune] });
  assert.equal(review.standing(d.books[0]), "accepted");
  assert.equal(review.standing(review.keep({ ...d, n: 0 }, text("Emma")).books[0]), "open");
});

test("a confident match accepts a book, unless its spine was hard to read", () => {
  const d = draft("Dune");
  assert.ok(found(d).books[0].auto);
  assert.ok(!found({ ...d, books: [{ ...d.books[0], unsure: true }] }).books[0].ok);
  assert.ok(!found(d, null).books[0].ok);
});

test("changing the title withdraws the acceptance and the match, and searches only when asked", () => {
  const d = review.keep(found(draft("Dune")), text("Dune Messiah"));
  assert.equal(d.books[0].ok, false);
  assert.equal(review.toLookUp(d).length, 0);
  assert.equal(review.toSave(d)[0].ol, undefined);
  assert.deepEqual(review.toLookUp(review.lookAgain(d)).map(b => b.title), ["Dune Messiah"]);
  assert.equal(review.toLookUp(review.keep(found(draft("Dune")), text(" dune "))).length, 0, "the same words are the same book");
});

test("an answer that arrives after the title changed is ignored", () => {
  const start = draft("Dune"), q = query(start);
  const d = review.lookFinished(review.keep(review.lookStarted(start, [q]), text("Emma")), q, { match: dune, options: [dune] });
  assert.equal(d.books[0].ok, false);
  const [saved] = review.toSave(d);
  assert.equal(saved.year, undefined);
});

test("a title used as typed is accepted, and no search changes it afterwards", () => {
  const start = draft("Doon", "B"), q = query(start);
  const early = review.lookStarted(start, [q]), late = found(start, null);
  for (const before of [early, late, start]) {
    let d = review.accept(review.keep(before, text("My own title")));
    assert.deepEqual([d.n, review.standing(d.books[0]), review.toLookUp(d).some(b => b.id === q.id)], [1, "accepted", false]);
    d = review.googleFinished(review.lookFinished(d, q, { match: dune, options: [dune], more: true }), q, { match: dune, options: [dune] });
    const [saved] = review.toSave(d);
    assert.deepEqual([saved.title, saved.ol, saved.year, saved.cover], ["My own title", undefined, undefined, undefined]);
  }
});

test("a book added by hand is searched for when asked", () => {
  const d = review.keep(review.addMissed(found(draft("Dune"))), text("Emma", "Jane Austen"));
  assert.equal(review.toLookUp(d).length, 0);
  assert.deepEqual(review.toLookUp(review.lookAgain(d)).map(b => b.title), ["Emma"]);
});

test("the parts of a split book are searched for by themselves if they could be read", () => {
  const start = found(draft("Dune")), [a, b] = review.parts(start.books[0], [.5]);
  const d = review.split(start, start.books[0].id, [{ ...a, title: "Emma" }, b]);
  assert.deepEqual(review.toLookUp(d).map(x => x.title), ["Emma"]);
});

test("searching again for a book that was used as typed opens it again", () => {
  const d = review.lookAgain(review.back(review.accept(review.keep(found(draft("Doon", "B"), null), text("Dune")))));
  assert.equal(review.standing(d.books[0]), "open");
  assert.equal(review.toSave(found(d))[0].ol, "/works/1");
});

test("giving a suggestion back brings back what was typed", () => {
  let d = review.choose(review.choose(found(draft("Doon"), null), dune), null);
  d = review.choose(review.keep(d, text("Doom")), dune);
  assert.deepEqual([d.books[0].title, review.toSave(d)[0].ol], ["Dune", "/works/1"]);
  d = review.choose(d, null);
  assert.deepEqual([d.books[0].title, review.toSave(d)[0].ol, review.toLookUp(d).length], ["Doom", undefined, 0]);
  assert.notEqual(d.books[0].look!.asked, asked(d.books[0]), "so a search is still offered");
});

test("a suggestion can be taken and given back", () => {
  let d = review.choose(found(draft("Doon"), null), dune);
  assert.equal(d.books[0].title, "Dune");
  assert.equal(review.toLookUp(d).length, 0);
  assert.equal(review.toSave(d)[0].year, 1965);
  d = review.choose(d, null);
  assert.equal(d.books[0].title, "Doon");
  assert.equal(review.toSave(d)[0].ol, undefined);
});

test("splitting follows the turned picture and keeps shelf order", () => {
  const [b] = draft("A").books, cuts = [.25];
  const at = (dir: typeof b.dir) => review.parts({ ...b, dir }, cuts).map(p => [p.x0, p.x1, p.y0, p.y1]);
  assert.deepEqual(at("across"), [[0, 1, 0, .25], [0, 1, .25, 1]]);
  assert.deepEqual(at("over"), [[0, 1, 0, .75], [0, 1, .75, 1]]);
  assert.deepEqual(at("up"), [[0, .25, 0, 1], [.25, 1, 0, 1]]);
  assert.deepEqual(at("down"), [[0, .75, 0, 1], [.75, 1, 0, 1]]);
  const d = review.split(draft("A", "B"), -1, []);
  assert.equal(d.books.length, 2, "a book that is gone is left alone");
});

test("only what belongs to the book is stored", () => {
  const d = review.addMissed(review.keep(found(draft("Dune")), text("Dune")));
  assert.deepEqual(review.toSave(d), [{ title: "Dune", author: "Frank Herbert", category: "", dir: "down", ar: 4, x0: 0, y0: 0, x1: 1, y1: 1, ol: "/works/1", year: 1965, cover: 7 }]);
});

test("readings with bad corners or directions are still usable", () => {
  const b = clean({ title: " A ", dir: "sideways", x0: 5, x1: 2, y0: 0, y1: 1 }, 4);
  assert.deepEqual([b.title, b.dir, b.x0, asked(b)], ["A", "down", undefined, "a|"]);
});

test("a book chosen from Google Books is saved with its link and cover, and loses them if it becomes another book", () => {
  const google: Match = { title: "Dune", author: "Frank Herbert", year: 1984, gb: "abc", gcover: true, byAuthor: true };
  const start = draft("Dune"), q = query(start), early = review.lookFinished(review.lookStarted(start, [q]), q, { match: null, options: [dune], more: true });
  const more = { match: null, options: [google] }, d = review.googleFinished(early, q, more);
  assert.equal(review.googleFinished(review.choose(early, dune), q, more).books[0].look!.google!.length, 1, "it still shows if another was chosen");
  assert.equal(review.googleFinished(review.choose(early, null), q, more).books[0].look!.google, undefined, "nothing moves while they type");
  assert.equal(d.books[0].ok, undefined, "it is only a suggestion");
  assert.equal(review.progress(d).open, 1);
  const [saved] = review.toSave(review.choose(d, google));
  assert.deepEqual([saved.gb, saved.gcover, saved.year, saved.ol, saved.cover], ["abc", true, 1984, undefined, undefined]);
  const { gb, gcover } = editBook(saved, { title: "Emma", author: "Jane Austen", category: "" });
  assert.deepEqual([gb, gcover], [undefined, undefined]);
});

test("a sure match in Google Books is accepted like one in Open Library, but never over the person", () => {
  const google: Match = { title: "Dune", author: "Frank Herbert", year: 1965, gb: "abc", gcover: true, byAuthor: true }, sure = { match: google, options: [google] };
  const start = draft("Dune", "Emma"), q = query(start);
  const early = (options: Match[], d = start) => review.lookFinished(review.lookStarted(d, [q]), q, { match: null, options, more: true });
  const accepted = (d: review.Draft) => { const [b] = review.googleFinished(d, q, sure).books; return !!b.auto && b.look!.match === google; };
  const late = early([dune]), begun = { ...late, begun: true };
  assert.ok(accepted(late), "before the first book is shown");
  assert.equal(review.summary(late).looking, 2, "it may yet be identified");
  assert.ok(accepted({ ...early([]), begun: true }), "nothing was there to choose from yet");
  assert.ok(accepted(review.goTo({ ...begun, n: 1 }, 1)), "another book is on screen");
  assert.ok(!accepted(begun), "it is on screen with something to choose from");
  assert.ok(!accepted(review.goTo(begun, 1)), "it was shown and passed over");
  assert.ok(!accepted(review.choose(begun, dune)));
  assert.equal(review.googleFinished(review.choose(begun, dune), q, sure).books[0].look!.match, dune);
  assert.ok(!accepted(review.choose(begun, null)));
  assert.ok(!accepted(review.accept(late)));
  assert.ok(!accepted(review.markUnclear(late)));
  assert.ok(!accepted(early([], { ...start, books: start.books.with(0, { ...start.books[0], unsure: true }) })), "the spine was hard to read");
  const d = review.googleFinished(late, q, sure);
  assert.deepEqual([d.books[0].title, review.toSave(d)[0].gb, review.toSave(d)[0].ol, review.summary(d).identified], ["Dune", "abc", undefined, 1]);
  assert.equal(review.agreed(d.books), "Google Books");
  assert.equal(review.agreed(found(d, dune, 1).books), "Open Library or Google Books");
});

test("a sure match in Google Books makes up for Open Library failing", () => {
  const google: Match = { title: "Dune", author: "Frank Herbert", year: 1965, gb: "abc", byAuthor: true };
  const start = draft("Dune"), q = query(start);
  const d = review.googleFinished(review.lookFinished(review.lookStarted(start, [q]), q, { failed: true, more: true }), q, { match: google, options: [google] });
  assert.deepEqual([d.books[0].auto, d.books[0].look!.failed], [true, undefined]);
});

test("with no author read, the only suggestion from both catalogues together is accepted", () => {
  const ol: Match = { ...dune, byAuthor: false }, google: Match = { title: "Dune", author: "Frank Herbert", year: 1984, gb: "abc", byAuthor: false };
  const blank = (author = "", unsure = false) => { const d = draft("Dune", "B"); return { ...d, books: d.books.with(0, { ...d.books[0], author, unsure }) }; };
  const first = (options: Match[], more = false, start = blank(), partial = false) => review.lookFinished(review.lookStarted(start, [query(start)]), query(start), { match: null, options, more, partial });
  const then = (d: review.Draft, options: Match[], partial = false) => review.googleFinished(d, query(d), { match: null, options, partial });
  const taken = (d: review.Draft) => d.books[0].auto ? d.books[0].look!.match : undefined;

  assert.equal(taken(first([ol])), ol, "Google wasn’t asked");
  assert.equal(taken(then(first([ol], true), [])), ol, "only Open Library has one");
  assert.equal(taken(then(first([], true), [google])), google, "only Google has one");

  assert.equal(taken(first([ol], true)), undefined, "Google hasn’t answered yet");
  assert.equal(taken(then(first([ol], true), [google])), undefined, "one from each");
  assert.equal(taken(first([ol, { ...ol, ol: "/works/2" }])), undefined, "two in Open Library");
  assert.equal(taken(then(first([], true), [google, { ...google, gb: "def" }])), undefined, "two in Google");
  assert.equal(taken(first([])), undefined, "none at all");

  assert.equal(taken(then(first([ol], true), [], true)), undefined, "Google didn’t answer");
  assert.equal(taken(first([ol], false, blank(), true)), undefined, "Open Library answered in part");
  assert.equal(taken(then(first([ol], true, blank(), true), [])), undefined, "in part, then nothing from Google");
  const start = blank(), failed = review.lookFinished(review.lookStarted(start, [query(start)]), query(start), { failed: true, more: true });
  assert.equal(taken(then(failed, [google])), undefined, "Open Library failed");

  assert.equal(taken(first([ol], false, blank("Joe Ray"))), undefined, "another author was read");
  assert.equal(taken(first([ol], false, blank("", true))), undefined, "the spine was hard to read");
  assert.equal(taken(then({ ...first([ol], true), begun: true }, [])), undefined, "it is on screen with something to choose from");
});

test("a book accepted by its title alone gets its author, and can be given back", () => {
  const d = draft("Dnue"), start = { ...d, books: d.books.with(0, { ...d.books[0], author: "" }) }, q = query(start);
  const got = review.lookFinished(review.lookStarted(start, [q]), q, { match: null, options: [{ ...dune, byAuthor: false }] });
  const [saved] = review.toSave(got);
  assert.deepEqual([saved.title, saved.author, saved.ol, saved.year], ["Dune", "Frank Herbert", "/works/1", 1965]);
  assert.deepEqual([review.alone(got.books), review.alone(found(draft("Dune")).books)], [true, false]);
  assert.equal(review.toLookUp(got).length, 0, "it isn’t searched for again");
  const undone = review.choose(got, null);
  assert.deepEqual([undone.books[0].title, undone.books[0].author, review.standing(undone.books[0]), review.toSave(undone)[0].ol], ["Dnue", "", "open", undefined]);
});

test("the summary counts what was identified, what needs the person and what is still being looked up", () => {
  const start = draft("Dune", "Emma", "", "Salt");
  start.books[3].unsure = true;
  assert.deepEqual(review.summary(start), { found: 4, identified: 0, looking: 2, check: 2 }, "no title or a hard spine always needs the person");
  let d = review.lookStarted(start, [query(start), query(start, 1)]);
  assert.equal(review.summary(d).looking, 2);
  d = found(d);
  assert.deepEqual(review.summary(d), { found: 4, identified: 1, looking: 1, check: 2 });
  d = review.lookFinished(d, query(d, 1), { failed: true });
  assert.deepEqual(review.summary(d), { found: 4, identified: 1, looking: 0, check: 3 });
  assert.equal(review.summary({ ...d, books: d.books.with(1, { ...d.books[1], later: true }) }).check, 3, "one for later still needs the person");
});

test("the check begins at the first book that needs the person, at the one tapped, or at the end if none does", () => {
  const d = review.begin(found(draft("Dune", "Emma")));
  assert.deepEqual([d.n, d.done, d.trail], [1, false, []]);
  assert.equal(review.begin(found(draft("Dune", "Emma")), 0).n, 0);
  assert.ok(review.begin(found(draft("Dune"))).done);
});

test("a saved book without a title has a name to show, sort and search by", () => {
  const books = [{ title: "Zola" }, { title: "", unclear: true }, { title: "Dun", unclear: true }];
  const found = search({ a: { room: "Study", bookcase: 1, shelf: 1, photo: "", books } }, "unclear");
  assert.deepEqual(found.map(e => e.index), [1, 2]);
  assert.deepEqual(arrange(found, "title").map(([h]) => h), ["D", "Title unknown"]);
  assert.deepEqual(books.map(spoken), ["Zola", "Unclear book", "Dun, unclear"]);
  assert.notEqual(leather(books[1]), leather(books[0]));
});

test("correcting an unclear book can take its mark off", () => {
  const book = { title: "", unclear: true, x0: .1, x1: .2 }, text = { title: "Dune", author: "", category: "" };
  assert.deepEqual(editBook(book, { ...text, unclear: false }), { ...text, x0: .1, x1: .2 });
  assert.equal(editBook(book, { ...text, unclear: true }).unclear, true);
  assert.ok(!("unclear" in editBook({ title: "Emma" }, text)));
});

test("a review that was left comes back where it was, with new numbers and unfinished searches asked again", () => {
  let d = review.accept(draft("Dune", "B", "C", "D"));
  d = review.lookStarted(d, [query(d, 2)]);
  d = review.lookFinished(review.lookStarted(d, [query(d, 3)]), query(d, 3), { match: null, options: [dune], more: true });
  d = { ...d, typing: { id: d.books[1].id, ...text("Beloved") } };
  const { row, photo } = d, kept = structuredClone({ ...review.pack(d), blob: null, file: null }) as unknown as review.Kept, back = review.revive({ ...kept, row, photo });
  assert.deepEqual([back.n, back.scan, back.books[0].ok, back.typing!.title], [1, "a", true, "Beloved"]);
  assert.deepEqual([back.trail, back.typing!.id], [[back.books[0].id], back.books[1].id]);
  assert.notEqual(back.id, d.id);
  assert.ok(back.books.every(b => !d.books.some(x => x.id === b.id)));
  assert.deepEqual(review.toLookUp(back).map(b => b.title), ["Dune", "B", "C", "D"], "none of them had an answer");
  const chosen = review.revive(found(d, dune, 2));
  assert.equal(chosen.books[2].look!.match!.ol, dune.ol, "an answer is not asked for again");
});

test("a scanned barcode decides which book it is and moves on", () => {
  const first = draft("Dnue", "B"), q = query(first), waiting = review.lookStarted(first, [q]);
  let d = review.identify(waiting, q.id, dune);
  assert.deepEqual([d.n, review.standing(d.books[0]), d.books[0].title], [1, "accepted", "Dune"]);
  const { ol, year, cover } = review.toSave(review.lookFinished(d, q, { match: null, options: [] }))[0];
  assert.deepEqual([ol, year, cover], ["/works/1", 1965, 7], "a late answer to the search by title changes nothing");
  assert.equal(review.progress(d).auto, 0);
  d = review.choose(review.back(d), null);
  assert.deepEqual([d.books[0].title, review.standing(d.books[0])], ["Dnue", "open"], "it can be undone");
});

test("a scanned barcode settles a book that was marked unclear, and keeps the author read if the catalogue has none", () => {
  const d = review.markUnclear(draft("Dun", "B")), { id } = d.books[0];
  const after = review.identify(d, id, { ...dune, author: "" });
  assert.deepEqual([after.n, review.standing(after.books[0]), after.books[0].author], [1, "accepted", "Frank Herbert"]);
});

test("what was looked up while the app was closed is put in as if it had just arrived", () => {
  const google: Match = { ...dune, ol: undefined, cover: undefined, gb: "g" };
  const d = review.lookedUp(draft("Dune", "Emma", "Ubik", "Solaris"), [
    { result: { match: dune, options: [dune] } }, null, { result: { match: null, options: [], more: true }, google: { match: google, options: [google] } }, { result: { match: null, options: [] } },
  ]);
  assert.deepEqual(d.books.map(review.standing), ["accepted", "open", "accepted", "open"]);
  assert.deepEqual(review.toLookUp(d).map(b => b.title), ["Emma"], "only the rest is looked up");
  assert.equal(review.summary(d).looking, 1);
  const before = draft("Dune");
  assert.equal(review.lookedUp(before, undefined), before);
});

// Four books side by side, 100 wide each in a photo of 400 by 100, without the third.
const gappy = () => { const d = draft("A", "B", "C", "D"); return { ...d, begun: true, books: d.books.toSpliced(2, 1) }; };
test("outlining a missed book starts in the nearest gap, or beside the book being checked", () => {
  const at = (d: review.Draft) => { const { cx, w } = review.startOutline(d, 4); return [+cx.toFixed(3), +w.toFixed(3)]; };
  assert.deepEqual(at(gappy()), [2.5, 1]);
  const full = { ...draft("A", "B", "C", "D"), begun: true };
  assert.deepEqual(at(full), [1, 1], "over the edge between the first two");
  const empty = { ...full, books: full.books.slice(0, 1) };
  assert.deepEqual(at(empty), [1.5, 1], "a wide gap starts at its nearer end");
  assert.ok(at({ ...full, books: review.withIds([clean({ title: "A" }, 4)]) }).every(Number.isFinite), "no book has a place");
});

test("an outlined book takes its place in the row and is shown, from any screen of the check", () => {
  const { lean, ...box } = review.startOutline(gappy(), 4), book = { ...review.outlinedBook({ ...box, lean }, 4), title: "C" };
  const d = review.addOutlined(gappy(), book);
  assert.deepEqual([d.books.map(b => b.title), d.n, d.trail.length], [["A", "B", "C", "D"], 2, 1]);
  assert.deepEqual(review.toLookUp(d).filter(b => b.title === "C").length, 1, "it is looked up");
  assert.deepEqual([d.books[2].x0, d.books[2].x1, d.books[2].corners], [.5, .75, undefined]);
  const first = review.addOutlined({ ...gappy(), begun: false }, book);
  assert.deepEqual([first.begun, first.n, first.trail], [true, 2, []], "from the summary");
  let done: review.Draft = { ...gappy(), n: 3, done: true };
  done = review.addOutlined(done, book);
  assert.deepEqual([done.done, done.n], [false, 2], "from the end");
  const last = review.addOutlined(gappy(), { ...book, x0: .99, x1: 1 });
  assert.equal(last.n, 3);
});

test("a missed book in a pile goes by its height", () => {
  const d = draft("A"), flat = (title: string, y0: number) => clean({ title, dir: "across", x0: .1, x1: .5, y0, y1: y0 + .2 }, 4);
  const pile = { ...d, begun: true, books: review.withIds([flat("top", .2), flat("bottom", .8), clean({ title: "upright", x0: .6, x1: .7, y0: 0, y1: 1 }, 4)]) };
  const book = { ...flat("middle", .5), x0: .2, x1: .58 };
  assert.deepEqual(review.addOutlined(pile, book).books.map(b => b.title), ["top", "middle", "bottom", "upright"]);
});
