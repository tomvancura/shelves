// Runs the Google Books function with a stand-in for Supabase and Google. Nothing is sent anywhere.
import test, { beforeEach } from "node:test";
import assert from "node:assert/strict";

const env: Record<string, string> = { SUPABASE_URL: "https://db.example", SUPABASE_SECRET_KEYS: '{"default":"server"}' };
let handle: (req: Request) => Promise<Response>;
Object.assign(globalThis, { Deno: { env: { get: (name: string) => env[name] }, serve: (f: typeof handle) => { handle = f; } } });
const file = "../supabase/functions/find-books/index.ts"; // in a variable, because the type checker doesn't know Deno
await import(file);

let counting: () => Response, counted: string[], access: string, answers: Response[], sent: { url: URL; key: string }[];
beforeEach(() => {
  env.GOOGLE_BOOKS_KEY = "secret";
  access = "approved";
  answers = [Response.json({ items: [{ id: "a", volumeInfo: { title: "Dune", authors: ["Frank Herbert"], publishedDate: "1984", imageLinks: { thumbnail: "x" } } }, { id: "b" }] })];
  sent = [];
  counting = () => new Response(null, { status: 204 });
  counted = [];
});
globalThis.fetch = async (url, init) => {
  if (String(url) === "https://db.example/rest/v1/rpc/my_access") return Response.json({ access, manages: false });
  if (String(url) === "https://db.example/rest/v1/rpc/record_search") {
    counted.push((init!.headers as Record<string, string>).apikey);
    assert.equal(init!.body, "{}", "nothing about the search is kept");
    return counting();
  }
  if (String(url).startsWith("https://openlibrary.org/")) return Response.json({ docs: [{ key: "/works/1", title: "Emma", author_name: ["Jane Austen"] }] });
  sent.push({ url: new URL(String(url)), key: (init!.headers as Record<string, string>)["X-Goog-Api-Key"] });
  return answers.shift()!;
};
const find = (body: unknown = { q: "dune herbert" }) => handle(new Request("https://fn.example", { method: "POST", body: JSON.stringify(body) }));

test("searches Google Books and passes on only what the app uses", async () => {
  const res = await find();
  assert.deepEqual(await res.json(), { volumes: [
    { id: "a", title: "Dune", subtitle: "", authors: ["Frank Herbert"], date: "1984", cover: true },
    { id: "b", title: "", subtitle: "", authors: [], date: "", cover: false },
  ] });
  assert.deepEqual([sent[0].url.host, sent[0].url.searchParams.get("q"), sent[0].key], ["books.googleapis.com", "dune herbert", "secret"]);
  assert.ok(!sent[0].url.href.includes("secret"));
});

test("asks Google nothing for someone who isn't approved, without a key or without a title", async () => {
  access = "waiting";
  assert.equal((await find()).status, 403);
  access = "approved";
  for (const body of [{}, null, { q: " " }, { q: 5 }, { q: "x".repeat(401) }]) assert.equal((await find(body)).status, 400);
  delete env.GOOGLE_BOOKS_KEY;
  assert.equal((await find()).status, 503);
  assert.deepEqual([sent.length, counted.length], [0, 0]);
});

test("tries once more when Google stumbles, but not when the day's searches are used up", async () => {
  answers.unshift(new Response("", { status: 503 }));
  assert.equal((await find()).status, 200);
  answers = [new Response("", { status: 429 })];
  assert.equal((await find()).status, 502);
  assert.equal(sent.length, 3);
  assert.deepEqual(counted, ["server", "server", "server"], "each search is counted, the second try too");
});

test("a search that can't be counted still gives its books", async () => {
  const book = answers[0].clone();
  counting = () => new Response("no such function", { status: 404 });
  assert.equal((await find()).status, 200);
  answers = [book];
  counting = () => { throw new Error("offline"); };
  assert.equal((await find()).status, 200);
});

test("looks up a row's books in both catalogues, for approved people only", { timeout: 15000 }, async () => {
  const books = [{ title: "Emma", author: "Jane Austen" }, { title: "Dune", author: "Frank Herbert" }];
  const { looks } = await (await find({ books })).json();
  assert.deepEqual([looks[0].result.match.ol, looks[1].google.match.gb], ["/works/1", "a"]);
  assert.deepEqual(sent.map(s => s.url.searchParams.get("q")), ["dune herbert"]);
  for (const wrong of [[{ title: 5, author: "" }], [null], Array(121).fill(books[0])]) assert.equal((await find({ books: wrong })).status, 400);
  access = "no";
  assert.equal((await find({ books })).status, 403);
});
