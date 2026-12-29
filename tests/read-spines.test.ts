// Runs the scan function with a stand-in for Supabase and Claude. Nothing is sent anywhere.
import test, { beforeEach } from "node:test";
import assert from "node:assert/strict";

const env: Record<string, string> = { SUPABASE_URL: "https://db.example", SUPABASE_SECRET_KEYS: '{"default":"secret"}', ANTHROPIC_API_KEY: "key" };
let handle: (req: Request) => Promise<Response>;
Object.assign(globalThis, { Deno: { env: { get: (name: string) => env[name] }, serve: (f: typeof handle) => { handle = f; } } });
const file = "../supabase/functions/read-spines/index.ts"; // in a variable, because the type checker doesn't know Deno
await import(file);

let asking: { output_config: { format: { schema: { properties: { books: { items: { properties: object; required: string[] } } } } } } };
let answer: object, recording: () => Response, recorded: { headers: Record<string, string>; body: Record<string, unknown> }[];
beforeEach(() => {
  answer = { stop_reason: "end_turn", content: [{ type: "text", text: '{"books":[{"title":"Dune"},{"title":"Emma"}]}' }], usage: { input_tokens: 2500, output_tokens: 1200 } };
  recording = () => new Response(null, { status: 204 });
  recorded = [];
});
globalThis.fetch = async (url, init) => {
  if (String(url).endsWith("/take_scan")) return Response.json("ok");
  if (String(url).endsWith("/messages")) { asking = JSON.parse(String(init!.body)); return Response.json(answer); }
  assert.equal(String(url), "https://db.example/rest/v1/rpc/record_scan");
  recorded.push({ headers: init!.headers as Record<string, string>, body: JSON.parse(String(init!.body)) });
  return recording();
};
const token = `x.${Buffer.from('{"sub":"anna","name":"Ž?>"}').toString("base64url")}.x`;
const scan = () => handle(new Request("https://fn.example", { method: "POST", headers: { Authorization: `Bearer ${token}` }, body: JSON.stringify({ kind: "row", width: 10, height: 10, images: ["x"] }) }));

test("a scan is recorded with who asked, what it used and what it cost", async () => {
  const res = await scan();
  assert.deepEqual([res.status, (await res.json()).books.length], [200, 2]);
  assert.equal(recorded[0].headers.apikey, "secret");
  assert.deepEqual(recorded[0].body, { person: "anna", kind: "row", books: 2, model: "claude-sonnet-5-6", input_tokens: 2500, output_tokens: 1200, dollars: .017 });
});

test("an unusable answer is recorded too, because it is charged", async () => {
  Object.assign(answer, { stop_reason: "max_tokens" });
  assert.equal((await scan()).status, 502);
  assert.deepEqual([recorded[0].body.books, recorded[0].body.dollars], [null, .017]);
});

test("a cost that can't be recorded doesn't lose the scan", async () => {
  recording = () => new Response("no such function", { status: 404 });
  assert.equal((await scan()).status, 200);
  recording = () => { throw new Error("offline"); };
  assert.equal((await scan()).status, 200);
});

test("a row may have corners for books that lean, after the box that every book has", async () => {
  await scan();
  const { properties, required } = asking.output_config.format.schema.properties.books.items;
  assert.deepEqual(Object.keys(properties).slice(-5), ["x0", "y0", "x1", "y1", "corners"]);
  assert.deepEqual(required, Object.keys(properties));
});
