// Runs the Google Books function with a stand-in for Supabase and Google. Nothing is sent anywhere.
import test, { beforeEach } from "node:test";
import assert from "node:assert/strict";

const env: Record<string, string> = { SUPABASE_URL: "https://db.example" };
let handle: (req: Request) => Promise<Response>;
Object.assign(globalThis, { Deno: { env: { get: (name: string) => env[name] }, serve: (f: typeof handle) => { handle = f; } } });
const file = "../supabase/functions/find-books/index.ts"; // in a variable, because the type checker doesn't know Deno
await import(file);

let access: string, answers: Response[], sent: { url: URL; key: string }[];
beforeEach(() => {
  env.GOOGLE_BOOKS_KEY = "secret";
  access = "approved";
  answers = [Response.json({ items: [{ id: "a", volumeInfo: { title: "Dune", authors: ["Frank Herbert"], publishedDate: "1984", imageLinks: { thumbnail: "x" } } }, { id: "b" }] })];
  sent = [];
});
globalThis.fetch = async (url, init) => {
  if (String(url) === "https://db.example/rest/v1/rpc/my_access") return Response.json({ access, manages: false });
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
  assert.equal(sent.length, 0);
});

test("tries once more when Google stumbles, but not when the day's searches are used up", async () => {
  answers.unshift(new Response("", { status: 503 }));
  assert.equal((await find()).status, 200);
  answers = [new Response("", { status: 429 })];
  assert.equal((await find()).status, 502);
  assert.equal(sent.length, 3);
});
