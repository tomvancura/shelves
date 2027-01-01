import test from "node:test";
import assert from "node:assert/strict";
import { readRow, type Screen } from "../src/reading.ts";
import type { Reading, RowState } from "../src/types.ts";

const row = { scan: "s", blob: new Blob(), width: 10, height: 10 }, books: Reading[] = [{ title: "Dune" }];
const open: Screen = { shown: async () => {}, left: () => new Promise(() => {}) };
// Runs it against a server that gives these answers in turn. An error is thrown.
function run(starts: (Reading[] | null | Error | Promise<null>)[], states: (RowState | Error)[], more: { again?: boolean; view?: Screen; stop?: AbortSignal } = {}) {
  const log: string[] = [], next = <T>(list: (T | Error)[], name: string) => {
    log.push(name);
    const answer = list.shift();
    if (answer === undefined) throw new Error(`asked too often: ${log}`);
    if (answer instanceof Error) throw answer;
    return answer;
  };
  const done = readRow(row, { startRow: async () => next(starts, "start"), rowState: async () => next(states, "state") }, {
    stop: new AbortController().signal, view: open, onStarted: () => { log.push("started"); }, onOffline: off => { if (off) log.push("offline"); },
    pause: ms => new Promise(ok => { if (ms < 10_000) setImmediate(ok); }), ...more,
  });
  return { done, log };
}
const reading: RowState = { state: "reading" }, unknown: RowState = { state: "unknown" }, finished: RowState = { state: "done", books };

test("a photo is sent once, and its books fetched when they are there", async () => {
  const { done, log } = run([null], [reading, finished]);
  assert.deepEqual((await done).books, books);
  assert.deepEqual(log, ["start", "state", "started", "state"]);
});

test("after the app was closed, a reading goes on without sending the photo again", async () => {
  const { done, log } = run([], [new Error("offline"), reading, finished], { again: true });
  assert.deepEqual((await done).books, books);
  assert.deepEqual(log, ["state", "offline", "state", "started", "state"]);
});

test("a photo that never arrived is sent again, but not for ever", async () => {
  const { done, log } = run([null], [unknown, finished], { again: true });
  assert.deepEqual((await done).books, books);
  assert.deepEqual(log, ["state", "start", "state"]);
  await assert.rejects(run(Array(9).fill(new Error("cut off")), Array(9).fill(unknown)).done, /couldn’t be sent/);
});

test("a request that the phone stopped is not waited for", async () => {
  const view: Screen = { shown: async () => {}, left: async () => {} };
  assert.deepEqual(await run([new Promise<null>(() => {})], [finished], { view }).done.then(r => r.books), books);
});

test("what the server itself refuses, or couldn't read, is said at once", async () => {
  await assert.rejects(run([Object.assign(new Error("limit"), { told: true })], []).done, /limit/);
  await assert.rejects(run([null], [{ state: "failed", error: "blurred" }]).done, /blurred/);
});

test("the books may come in the reply, and nothing is asked once it is cancelled", async () => {
  assert.deepEqual(await run([books], []).done, { books });
  const { done, log } = run([], [], { stop: AbortSignal.abort() });
  await assert.rejects(done);
  assert.deepEqual(log, []);
});
