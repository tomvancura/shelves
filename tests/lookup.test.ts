// Run with: npm test
import test from "node:test";
import assert from "node:assert/strict";
import { byIsbn, covered, fromGoogle, isbnIn, judge, lookUp, lookUpAll, readable, surname, typedIsbn, type Doc, type Failed, type Match, type Result, type Volume } from "../src/lookup.ts";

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

const titles = (title: string, author: string, docs: Doc[]) => judge({ title, author }, docs).options.map(o => o.title);

test("leaves out books that only share common words", () => {
  assert.deepEqual(titles("The Power Broker", "Robert A. Caro", [doc("The Path to Power", "Robert A. Caro"), doc("The Passage of Power", "Robert A. Caro")]), []);
  assert.deepEqual(titles("Real Analysis", "", [doc("Real Estate", "Ann Lee"), doc("Functional Analysis", "Walter Rudin")]), []);
  assert.deepEqual(titles("Dune Messiah", "Frank Herbert", [doc("Dune", "Frank Herbert"), doc("Children of Dune", "Frank Herbert")]), []);
  assert.deepEqual(titles("Ariel", "", [doc("Ariel and the Sea", "Ann Lee")]), [], "one word is too little without an author");
});

test("still suggests the right book when more or less of its title was read", () => {
  assert.deepEqual(titles("The Power Broker", "Caro", [doc("The Power Broker: Robert Moses and the Fall of New York", "Robert A. Caro")]).length, 1);
  assert.deepEqual(titles("The Years of Lyndon Johnson: Master of the Senate", "Caro", [doc("Master of the Senate", "Robert A. Caro")]), ["Master of the Senate"]);
  assert.deepEqual(titles("Postmodern Visions", "Klotz", [doc("Post-Modern Visions", "Heinrich Klotz")]), ["Post-Modern Visions"]);
  assert.deepEqual(titles("Silent Sprnig", "Rachel Carson", [doc("Silent Spring", "Rachel Carson")]), ["Silent Spring"]);
  assert.deepEqual(titles("Letters 1941–1956", "Beckett", [doc("Letters of Samuel Beckett, 1941-1956", "Samuel Beckett")]).length, 1);
});

test("leaves the rest out once the author has a book with that title", () => {
  assert.deepEqual(titles("Emma", "Jane Austen", [doc("Emma", "Alexander McCall Smith"), doc("Emma, Lady Hamilton", "Jane Austen"), doc("Emma", "Jane Austen")]), ["Emma"]);
  assert.deepEqual(titles("Late Architecture", "Lee", [doc("Post Architecture", "Ann Lee"), doc("The Language of Late Architecture", "Ann Lee")]), ["The Language of Late Architecture"]);
});

test("suggests someone else's book only when the whole title agrees", () => {
  assert.deepEqual(titles("The Architecture of Frank Furness", "Museum of Art", [doc("The Architecture of Frank Furness", "James O'Gorman"), doc("The Architecture of Frank Gehry", "Ann Lee")]), ["The Architecture of Frank Furness"]);
});

test("leaves out guides to a book, unless one was read", () => {
  const guides = [doc("Hamlet: Study Guide", "SparkNotes"), doc("Summary of Hamlet", "William Shakespeare")];
  assert.deepEqual(titles("Hamlet", "Shakespeare", guides), []);
  assert.equal(titles("Hamlet Study Guide", "SparkNotes", guides).length, 1);
});

test("tells numbered volumes apart, however they are written", () => {
  const docs = [doc("Capital Volume 1", "Karl Marx"), doc("Capital Volume 2", "Karl Marx")];
  assert.deepEqual(titles("Capital, Vol. II", "Marx", docs), ["Capital Volume 2"]);
  assert.equal(judge({ title: "Capital, Vol. II", author: "Marx" }, docs).match, null);
  assert.ok(!covered({ title: "Persepolis", author: "Satrapi" }, [{ title: "Persepolis 2", author: "Marjane Satrapi", year: 2001, byAuthor: true }]));
});

test("without the years that were read, a book must be recent enough to cover them", () => {
  const book = { title: "The Age of Extremes 1914–1991", author: "Hobsbawm" };
  const years = (docs: Doc[]) => judge(book, docs).options.map(o => o.year);
  assert.deepEqual(years([1994, 1962].map(first_publish_year => doc("The Age of Extremes", "Eric Hobsbawm", { first_publish_year }))), [1994]);
  assert.deepEqual(years([doc("The Age of Revolution", "Eric Hobsbawm", { first_publish_year: 2020 })]), []);
});

const volume = (id: string, title: string, subtitle = "", more: Partial<Volume> = {}): Volume => ({ id, title, subtitle, authors: ["Ann Lee"], date: "1992-05", cover: true, ...more });

test("keeps Google's order, and leaves out other books and repeats", () => {
  const { options: got } = fromGoogle({ title: "Collected Works", author: "Ann Lee" }, [
    volume("a", "Orchid Biology"), volume("b", "The Collected Works", "", { date: "", authors: [] }), volume("c", "Collected Works"), volume("d", "Collected works"), volume("e", "Collected Works", "", { date: "1999" }),
  ]);
  assert.deepEqual(got.map(m => [m.gb, m.author, m.year]), [["b", "", null], ["c", "Ann Lee", 1992], ["e", "Ann Lee", 1999]]);
});

test("takes the copy with a cover when Google has a book twice, in the first one's place", () => {
  const { options: got } = fromGoogle({ title: "Collected Works", author: "Lee" }, [volume("a", "Collected Works", "", { cover: false }), volume("b", "Collected Works", "", { date: "1999" }), volume("c", "Collected Works")]);
  assert.deepEqual(got.map(m => [m.gb, m.gcover]), [["c", true], ["b", true]]);
});

test("reads a volume's years from Google's subtitle, and shows them", () => {
  const { options: got } = fromGoogle({ title: "Ann Lee 1987–1992", author: "Lee" }, [volume("a", "Ann Lee", "Buildings 1981-1986"), volume("b", "Ann Lee", "Buildings 1987-1992")]);
  assert.deepEqual(got.map(m => m.title), ["Ann Lee: Buildings 1987-1992"]);
});

test("takes a book from Google as sure by the same rule as from Open Library", () => {
  const match = (title: string, author: string, ...volumes: Volume[]) => fromGoogle({ title, author }, volumes).match?.gb;
  const works = volume("a", "Collected Works", "Buildings and Projects");
  assert.equal(match("Collected Works", "Ann Lee", volume("z", "Collected Works", "", { authors: ["Joe Ray"] }), works), "a");
  assert.equal(match("Collected Works", "", works), undefined, "no author was read");
  assert.equal(match("Collected Work", "Lee", works), undefined, "the title differs");
  assert.equal(match("Collected Works", "Lee", works, volume("b", "Collected Works", "", { date: "2004" })), undefined, "two years to choose from");
  assert.equal(match("Collected Works", "Lee", volume("c", "Collected Works", "1987-1992")), undefined, "years that weren’t read");
  assert.equal(match("Collected Works", "Lee", volume("d", "Collected Works", "Volume 2")), undefined, "a volume that wasn’t read");
  assert.equal(match("Collected Works 1987–1992", "Lee", volume("e", "Collected Works", "1987-1992")), "e");
});

test("asks Google only about books that Open Library doesn't have, after giving what it has", async () => {
  const real = globalThis.fetch, asked: string[] = [], got: Record<string, (Result | Failed)[]> = {};
  const note = (b: { title: string }, r: Result | Failed) => { (got[b.title] ??= []).push(r); };
  globalThis.fetch = async () => Response.json({ docs: [doc("Dune", "Frank Herbert"), doc("Emma", "Jane Austen"), doc("Emma", "Jane Austen", { first_publish_year: 1815 })] });
  const books = [["Dune", "Frank Herbert"], ["Emma", "Jane Austen"], ["Collected Works", "Ann Lee"], ["Lost", ""]].map(([title, author]) => ({ title, author }));
  try {
    await lookUp(books, { done: note, more: note }, () => true, async q => {
      asked.push(q);
      if (q === "lost") throw new Error("offline");
      return [volume("c", "Collected Works")];
    });
    await new Promise(done => setTimeout(done));
  } finally { globalThis.fetch = real; }
  assert.deepEqual(asked, ["collected works lee", "lost"]);
  assert.deepEqual([got.Dune.length, got.Emma.length], [1, 1]);
  assert.equal((got["Collected Works"][0] as Result).more, true);
  assert.equal((got["Collected Works"][1] as Result).options[0].gb, "c");
  assert.deepEqual(got.Lost[1], { match: null, options: [], partial: true }, "no answer isn’t the same as no books");
});

test("books that aren't found share looser searches, and only a short title needs all of its author's books", { timeout: 15000 }, async () => {
  const real = globalThis.fetch, asked: string[] = [], got = new Map<string, Result | Failed>();
  globalThis.fetch = async url => {
    const q = new URL(String(url)).searchParams.get("q")!;
    asked.push(q);
    return Response.json({ docs: q === '(author:"gibson")' ? [doc("Neuromancer", "William Gibson")] : [] });
  };
  const long = ["One Red Apple", "Two Green Pears", "Three Blue Plums", "Four Black Figs", "Five White Limes"].map(title => ({ title, author: "Ann Lee" }));
  try {
    await lookUp([...long, { title: "Neuromancr", author: "William Gibson" }], { done: (b, r) => { got.set(b.title, r); } });
  } finally { globalThis.fetch = real; }
  assert.equal(asked.length, 6, "one exact search, two of each looser kind, and one for the short title");
  assert.equal(asked.at(-1)!.replace(/[()]/g, ""), 'author:"gibson"');
  assert.equal((got.get("Neuromancr") as Result).options[0].title, "Neuromancer");
  assert.equal(got.size, 6);
});

test("searches start without waiting for answers, and a discarded scan stops asking", { timeout: 15000 }, async () => {
  const real = globalThis.fetch, starts: number[] = [], told: string[] = [];
  let wanted = true, answer = () => {};
  const held = new Promise<void>(done => { answer = done; });
  globalThis.fetch = async () => {
    starts.push(Date.now());
    if (starts.length === 2) { wanted = false; answer(); }
    await held;
    return Response.json({ docs: [] });
  };
  const books = Array.from({ length: 30 }, (_, i) => ({ title: `Book about ${i}`, author: "Ann Lee" }));
  try { await lookUp(books, { done: b => { told.push(b.title); } }, () => wanted); } finally { globalThis.fetch = real; }
  assert.equal(starts.length, 2, "the second started while the first had no answer, and the third never did");
  assert.ok(starts[1] - starts[0] >= 1000, "at most one a second");
  assert.deepEqual(told, []);
});

test("when a shared search fails, each of its books says so", async () => {
  const real = globalThis.fetch, got: (Result | Failed)[] = [];
  globalThis.fetch = async () => new Response("", { status: 503 });
  try { await lookUp([{ title: "Dune", author: "Frank Herbert" }, { title: "Emma", author: "" }], { done: (_, r) => { got.push(r); } }); } finally { globalThis.fetch = real; }
  assert.deepEqual(got, [{ failed: true }, { failed: true }]);
});

test("a suggestion counts as found when title, years and author agree", () => {
  const option = (title: string, byAuthor = true): Match => ({ title, author: "", year: null, byAuthor });
  assert.ok(covered({ title: "The Hobbit", author: "Tolkien" }, [option("Hobbit")]));
  assert.ok(!covered({ title: "Hobbit", author: "Tolkien" }, [option("Hobbit", false)]), "someone else's");
  assert.ok(covered({ title: "Hobbit", author: "" }, [option("Hobbit", false)]), "no author was read");
  assert.ok(!covered({ title: "Ann Lee 1987–1992", author: "" }, [option("Ann Lee")]), "no years");
  assert.ok(covered({ title: "Ann Lee 1987–1992", author: "" }, [option("Ann Lee, buildings, 1987-1992")]));
  assert.ok(!covered({ title: "Ann Lee 1987–1992", author: "" }, [option("Joe Ray, 1987-1992")]), "only the years agree");
});

test("turns HTML codes in a catalogue's text into what they stand for", () => {
  assert.equal(readable("Homer&nbsp;"), "Homer");
  assert.equal(readable("Brenda A. &nbsp; LeFrançois"), "Brenda A. LeFrançois");
  assert.equal(readable("Tips &amp;amp;amp; Tricks for Today&amp;#39;s Host"), "Tips & Tricks for Today's Host");
  assert.equal(readable("Andr&eacute; &#x201C;Dre&#8221; M&uuml;ller"), "André “Dre” Müller");
  for (const kept of ["Herzog & de Meuron", "AT&T; a history", "Q&A", "&constructor; &#0; &#99999999;"]) assert.equal(readable(kept), kept);
});

test("cleans what both catalogues send before it is compared or suggested", async () => {
  const real = globalThis.fetch, got: (Result | Failed)[] = [];
  globalThis.fetch = async () => Response.json({ docs: [doc("Odyssey", "Homer&nbsp;", { subtitle: "Books 1 &amp; 2" })] });
  try {
    const note = (_: unknown, r: Result | Failed) => { got.push(r); };
    await lookUp([{ title: "Odyssey", author: "Homer" }, { title: "Visions & Cants", author: "Joan Maragall" }], { done: note, more: note }, () => true, async () =>
      [{ id: "v", title: "Visions &amp; Cants", subtitle: "", authors: ["Joan&nbsp;Maragall"], date: "1900", cover: false }]);
    await new Promise(done => setTimeout(done));
  } finally { globalThis.fetch = real; }
  const matches = got.flatMap(r => "match" in r && r.match ? [[r.match.title, r.match.author]] : []);
  assert.deepEqual(matches, [["Odyssey", "Homer"], ["Visions & Cants", "Joan Maragall"]]);
});

test("only a book's barcode is taken for an ISBN", () => {
  assert.equal(isbnIn("9780141439518"), "9780141439518");
  assert.equal(isbnIn("9791032305690"), "9791032305690");
  for (const code of ["9780141439519", "9790260000438", "5901234123457", "978014143951", ""]) assert.equal(isbnIn(code), null, code);
});

test("a typed ISBN can be the older, shorter kind, which may end in X", () => {
  assert.equal(typedIsbn("978-0-14-143951-8"), "9780141439518");
  assert.equal(typedIsbn("0-14-143951-3"), "9780141439518");
  assert.equal(typedIsbn("080442957X"), "9780804429573");
  assert.equal(typedIsbn("080442957x"), "9780804429573");
  for (const text of ["0141439514", "0804429570", "080442957", "X804429570", "9780141439519", "978014143951X", "5901234123457", ""]) assert.equal(typedIsbn(text), null, text);
});

test("an ISBN gives the edition in hand, from Google Books if Open Library doesn't have it", async () => {
  const real = globalThis.fetch, asked: string[] = [];
  let answer: () => Response = () => Response.json({ docs: [doc("The Trial", "Franz Kafka", { cover_i: 1, editions: { docs: [{ title: "Proces &amp; jiné", cover_i: 2 }] } })] });
  globalThis.fetch = async url => { asked.push(new URL(String(url)).searchParams.get("q")!); return answer(); };
  const volume: Volume = { id: "g", title: "Proces", subtitle: "", authors: ["Franz Kafka"], date: "1925-04", cover: true };
  const search = async (q: string) => { asked.push(q); return [volume]; }, broken = async () => { throw new Error("down"); };
  try {
    assert.deepEqual(await byIsbn("9780141439518", search), { title: "Proces & jiné", author: "Franz Kafka", year: 1990, cover: 2, ol: "/works/The Trial", byAuthor: true });
    assert.deepEqual(asked, ["isbn:9780141439518"], "Google isn't asked");
    answer = () => Response.json({ docs: [] });
    assert.deepEqual(await byIsbn("9780141439518", search), { title: "Proces", author: "Franz Kafka", year: 1925, gb: "g", gcover: true, byAuthor: true });
    assert.equal(await byIsbn("9780141439518", async () => []), null);
    await assert.rejects(byIsbn("9780141439518", broken), "it may be in the one that didn't answer");
    answer = () => new Response(null, { status: 500 });
    assert.equal((await byIsbn("9780141439518", search))?.gb, "g");
    await assert.rejects(byIsbn("9780141439518", async () => []));
  } finally { globalThis.fetch = real; }
});

test("looks up a whole row at once, and leaves out what it couldn't ask or hadn't finished", { timeout: 15000 }, async () => {
  const real = globalThis.fetch, books = [["Dune", "Frank Herbert"], ["Collected Works", "Ann Lee"], ["", ""]].map(([title, author]) => ({ title, author }));
  globalThis.fetch = async () => Response.json({ docs: [doc("Dune", "Frank Herbert")] });
  try {
    const [dune, works, empty] = await lookUpAll(books, async () => [volume("c", "Collected Works")], 9000);
    assert.equal(dune?.result.match?.title, "Dune");
    assert.equal(works?.google?.options[0].gb, "c");
    assert.deepEqual(empty?.result.options, []);
    assert.deepEqual((await lookUpAll([books[0], { title: "Selected Works", author: "Ann Lee" }], () => new Promise(() => {}), 4500)).map(Boolean), [true, false], "Google was still being asked");
    globalThis.fetch = async () => { throw new Error("offline"); };
    assert.deepEqual(await lookUpAll(books.slice(0, 1), async () => [], 3000), [null]);
    let calls = 0;
    globalThis.fetch = async () => { if (!calls++) throw new Error("dropped"); return Response.json({ docs: [doc("Dune", "Frank Herbert")] }); };
    assert.equal((await lookUpAll(books.slice(0, 1), async () => [], 9000))[0]?.result.match?.title, "Dune", "asked a second time");
  } finally { globalThis.fetch = real; }
});
