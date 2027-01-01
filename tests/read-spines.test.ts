// Runs the scan function with a stand-in for Supabase and Claude. Nothing is sent anywhere.
import test, { beforeEach } from "node:test";
import assert from "node:assert/strict";
import { createDecipheriv, createECDH, hkdfSync } from "node:crypto";

const env: Record<string, string> = { SUPABASE_URL: "https://db.example", SUPABASE_SECRET_KEYS: '{"default":"secret"}', ANTHROPIC_API_KEY: "key" };
let handle: (req: Request) => Promise<Response>;
Object.assign(globalThis, { Deno: { env: { get: (name: string) => env[name] }, serve: (f: typeof handle) => { handle = f; } } });
const file = "../supabase/functions/read-spines/index.ts"; // in a variable, because the type checker doesn't know Deno
await import(file);

let asking: { output_config: { format: { schema: { properties: { books: { items: { properties: object; required: string[] } } } } } } };
let answer: object, recording: () => Response, recorded: { headers: Record<string, string>; body: Record<string, unknown> }[];
// The functions for reading in the background. Without them, the scan function is ahead of the database.
let database: Record<string, (args: Record<string, unknown>) => unknown> = {}, pushed: RequestInit[] = [], background: Promise<unknown>[] = [], looking: RequestInit[] = [], lookedUp = () => Response.json({ looks: [null, null] });
Object.assign(globalThis, { EdgeRuntime: { waitUntil: (work: Promise<unknown>) => { background.push(work); } } });
beforeEach(() => {
  [database, pushed, background, looking] = [{}, [], [], []];
  lookedUp = () => Response.json({ looks: [null, null] });
  answer = { stop_reason: "end_turn", content: [{ type: "text", text: '{"books":[{"title":"Dune"},{"title":"Emma"}]}' }], usage: { input_tokens: 2500, output_tokens: 1200 } };
  recording = () => new Response(null, { status: 204 });
  recorded = [];
});
globalThis.fetch = async (url, init) => {
  if (String(url).endsWith("/take_scan")) return Response.json("ok");
  const name = String(url).split("/rpc/")[1];
  if (name in database) return Response.json(database[name](JSON.parse(String(init!.body))) ?? null);
  if (String(url).endsWith("/functions/v1/find-books")) { looking.push(init!); return lookedUp(); }
  if (String(url).startsWith("https://web.push.apple.com/")) { pushed.push(init!); return new Response(null, { status: 201 }); }
  if (String(url).endsWith("/messages")) { asking = JSON.parse(String(init!.body)); return Response.json(answer); }
  assert.equal(String(url), "https://db.example/rest/v1/rpc/record_scan");
  recorded.push({ headers: init!.headers as Record<string, string>, body: JSON.parse(String(init!.body)) });
  return recording();
};
const token = `x.${Buffer.from('{"sub":"anna","name":"Ž?>"}').toString("base64url")}.x`;
const scan = (more = {}) => handle(new Request("https://fn.example", { method: "POST", headers: { Authorization: `Bearer ${token}` }, body: JSON.stringify({ kind: "row", width: 10, height: 10, images: ["x"], ...more }) }));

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

// A phone that wants to be told, and how it reads what it gets, the other way round from push.ts.
const b64 = (b: ArrayBuffer | Uint8Array) => Buffer.from(b as Uint8Array).toString("base64url");
async function phone() {
  const pair = await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"]), mine = Buffer.from(await crypto.subtle.exportKey("raw", pair.publicKey)), auth = Buffer.from("0123456789abcdef");
  const open = (sent: Buffer) => {
    const ecdh = createECDH("prime256v1");
    return crypto.subtle.exportKey("jwk", pair.privateKey).then(({ d }) => {
      ecdh.setPrivateKey(Buffer.from(d!, "base64url"));
      const salt = sent.subarray(0, 16), theirs = sent.subarray(21, 86), sealed = sent.subarray(86);
      const secret = hkdfSync("sha256", ecdh.computeSecret(theirs), auth, Buffer.concat([Buffer.from("WebPush: info\0"), mine, theirs]), 32);
      const key = Buffer.from(hkdfSync("sha256", Buffer.from(secret), salt, "Content-Encoding: aes128gcm\0", 16)), iv = Buffer.from(hkdfSync("sha256", Buffer.from(secret), salt, "Content-Encoding: nonce\0", 12));
      const d2 = createDecipheriv("aes-128-gcm", key, iv).setAuthTag(sealed.subarray(-16)), text = Buffer.concat([d2.update(sealed.subarray(0, -16)), d2.final()]);
      assert.equal(text.at(-1), 2);
      return JSON.parse(text.subarray(0, -1).toString());
    });
  };
  return { push: { endpoint: "https://web.push.apple.com/abc", keys: { p256dh: b64(mine), auth: b64(auth) } }, open };
}
// A database that holds one reading.
function holding(fresh = true) {
  const row: Record<string, unknown> = {};
  let keys: unknown;
  database = {
    begin_reading: args => { if (fresh) Object.assign(row, args); return fresh; },
    push_keys: ({ made }) => keys ??= made,
    finish_reading: args => { Object.assign(row, args); },
    reading_waits: () => !row.seen,
    save_looks: ({ looks }) => { assert.equal(pushed.length, 0, "told before the books were looked up"); row.looks = looks; },
    reading_to_notify: () => row.seen ? null : row.push,
  };
  return { row, key: () => (keys as { public: string }).public };
}
const SCAN = "11111111-1111-1111-1111-111111111111";

test("a photo is read in the background, and the phone is told", async t => {
  t.mock.method(globalThis, "setTimeout", (f: () => void) => setImmediate(f));
  const { push, open } = await phone(), { row, key } = holding();
  const res = await scan({ scan: SCAN, push });
  assert.deepEqual([res.status, await res.json()], [200, { reading: true }]);
  await Promise.all(background);
  assert.deepEqual([row.person, row.scan, (row.books as unknown[]).length, row.error], ["anna", SCAN, 2, null]);
  assert.deepEqual(JSON.parse(String(looking[0].body)).books, [{ title: "Dune", author: "" }, { title: "Emma", author: "" }]);
  assert.equal((looking[0].headers as Record<string, string>).Authorization.startsWith("Bearer x."), true);
  assert.deepEqual(row.looks, [null, null]);
  assert.equal(recorded.length, 1);
  assert.equal(pushed.length, 1);
  assert.deepEqual(await open(Buffer.from(pushed[0].body as Uint8Array)), { title: "Your books are ready to check", body: "2 books found in your photo." });
  const [, token, signer] = /^vapid t=(.+), k=(.+)$/.exec((pushed[0].headers as Record<string, string>).Authorization)!, [head, claims, signature] = token.split(".");
  assert.equal(signer, key());
  const verifier = await crypto.subtle.importKey("raw", Buffer.from(signer, "base64url"), { name: "ECDSA", namedCurve: "P-256" }, false, ["verify"]);
  assert.ok(await crypto.subtle.verify({ name: "ECDSA", hash: "SHA-256" }, verifier, Buffer.from(signature, "base64url"), Buffer.from(`${head}.${claims}`)));
  assert.equal(JSON.parse(Buffer.from(claims, "base64url").toString()).aud, "https://web.push.apple.com");
});

test("nobody is told if the app has the answer, or if the address isn't a push service", async t => {
  t.mock.method(globalThis, "setTimeout", (f: () => void) => setImmediate(f));
  const { push } = await phone(), { row } = holding();
  row.seen = true;
  await scan({ scan: SCAN, push });
  await Promise.all(background);
  assert.ok(row.books);
  assert.equal(looking.length, 0, "the app looks them up itself");
  for (const endpoint of ["https://evil.example/", "http://web.push.apple.com/a", "https://web.push.apple.com.evil.example/"]) {
    const { row } = holding();
    await scan({ scan: SCAN, push: { ...push, endpoint } });
    assert.equal(row.push, null, endpoint);
  }
  await Promise.all(background);
  assert.equal(pushed.length, 0);
});

test("the phone is told even if the books can't be looked up", async t => {
  t.mock.method(globalThis, "setTimeout", (f: () => void) => setImmediate(f));
  const { push } = await phone(), { row } = holding();
  lookedUp = () => Response.json({ error: "no" }, { status: 502 });
  await scan({ scan: SCAN, push });
  await Promise.all(background);
  assert.deepEqual([pushed.length, row.looks], [1, undefined]);
});

test("a failed reading is kept and told too", async t => {
  t.mock.method(globalThis, "setTimeout", (f: () => void) => setImmediate(f));
  const { push, open } = await phone(), { row } = holding();
  Object.assign(answer, { stop_reason: "max_tokens" });
  await scan({ scan: SCAN, push });
  await Promise.all(background);
  assert.equal(row.books, null);
  assert.match(String(row.error), /incomplete/);
  assert.equal((await open(Buffer.from(pushed[0].body as Uint8Array))).title, "That photo couldn’t be read");
});

test("the same photo sent twice is read once", async () => {
  holding(false);
  assert.deepEqual(await (await scan({ scan: SCAN })).json(), { reading: true });
  assert.deepEqual([background.length, recorded.length], [0, 0]);
});

test("without the database functions, the books come in the reply", async () => {
  recording = () => new Response("no such function", { status: 404 });
  database = { begin_reading: () => { throw new Error("no such function"); } };
  assert.equal((await (await scan({ scan: SCAN })).json()).books.length, 2);
});
