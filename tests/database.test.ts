// Runs the real migrations on a throwaway Postgres in memory, with made-up people. It never contacts Supabase.
import test, { before } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";

const ANNA = "00000000-0000-0000-0000-00000000000a", BEN = "00000000-0000-0000-0000-00000000000b", STRANGER = "00000000-0000-0000-0000-00000000000c";
const db = new PGlite(), folder = "supabase/migrations/";
const [first, ...rest] = readdirSync(folder).sort().map(f => readFileSync(folder + f, "utf8"));

// The parts of Supabase the migrations rely on.
const SUPABASE = `
  create role anon; create role authenticated;
  create schema auth; create schema storage;
  grant usage on schema public, auth, storage to anon, authenticated;
  alter default privileges in schema public grant all on tables to anon, authenticated;
  create table auth.users (id uuid primary key, email text);
  create function auth.jwt() returns jsonb language sql stable as $$ select nullif(current_setting('request.jwt.claims', true), '')::jsonb $$;
  create function auth.uid() returns uuid language sql stable as $$ select (auth.jwt() ->> 'sub')::uuid $$;
  create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
  create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text, name text, created_at timestamptz default now());
  alter table storage.objects enable row level security;
  grant all on storage.objects to authenticated;
  create function storage.foldername(name text) returns text[] language sql immutable as $$ select (string_to_array(name, '/'))[1:array_length(string_to_array(name, '/'), 1) - 1] $$;
`;
interface Rows { [column: string]: unknown }
// Runs SQL the way the app does for one person: their token, and no more rights than the app has.
async function as(who: string, sql: string, params: unknown[] = [], provider = "google") {
  return db.transaction(async tx => {
    await tx.query("select set_config('request.jwt.claims', $1, true)", [JSON.stringify({ sub: who, email: `${who.at(-1)}@Example.com`, app_metadata: { provider } })]);
    await tx.exec("set local role authenticated");
    return (await tx.query<Rows>(sql, params)).rows;
  });
}
const all = async (sql: string) => (await db.query<Rows>(sql)).rows;
const save = (who: string, id: string, room: string, shelf: number, titles: string[], photo = "") => as(who, `
  insert into public.shelves (id, room, bookcase, shelf, photo, books) values ($1, $2, 1, $3, $4, $5)
  on conflict (user_id, id) do update set room = excluded.room, shelf = excluded.shelf, photo = excluded.photo, books = excluded.books, updated_at = now()`,
  [id, room, shelf, photo, JSON.stringify(titles.map(title => ({ title })))]);
const libraries = async (who: string) => (await as(who, "select name from public.libraries order by name")).map(l => l.name);

before(async () => {
  await db.exec(SUPABASE);
  await db.exec(first);
  await db.exec(`
    insert into auth.users values ('${ANNA}', 'a@example.com'), ('${BEN}', 'b@example.com'), ('${STRANGER}', 'c@example.com');
    insert into private.approved_users (email) values ('a@example.com'), ('b@example.com');`);
  // Rows saved before the later migrations.
  await save(ANNA, "study-1-1", "Study", 1, ["Dune", "Emma"], `${ANNA}/old.jpg`);
  await save(ANNA, "study-1-2", "study ", 2, ["Ulysses"]);
  await save(ANNA, "hall-1-1", "Hall", 1, []);
  await save(BEN, "study-1-1", "Study", 1, ["Beloved"]);
  const rows = "select user_id, id, room, bookcase, shelf, photo, books, updated_at from public.shelves order by user_id, id";
  const was = await all(rows);
  for (const sql of rest) await db.exec(sql);
  assert.deepEqual(await all(rows), was, "the migrations changed a saved row");
});

test("each person gets a record for each library, whatever its capitals", async () => {
  assert.deepEqual(await libraries(ANNA), ["Hall", "Study"]);
  assert.deepEqual(await libraries(BEN), ["Study"]);
  assert.equal((await all("select 1 from public.shelf_changes")).length, 0);
});

test("a migration that would alter a row saves nothing", async () => {
  const spoilt = new PGlite();
  await spoilt.exec(SUPABASE);
  await spoilt.exec(first);
  await spoilt.exec(`insert into auth.users values ('${ANNA}'); insert into public.shelves (user_id, id, room, bookcase, shelf) values ('${ANNA}', 'x', 'Study', 1, 1)`);
  await assert.rejects(spoilt.exec(rest[0].replace("set library_id = l.id", "set library_id = l.id, shelf = 2")), /Nothing was saved/);
  await spoilt.exec("rollback");
  assert.equal((await spoilt.query("select shelf from public.shelves where shelf = 1")).rows.length, 1);
  await assert.rejects(spoilt.query("select 1 from public.libraries"));
});

test("people see only their own libraries, rows and changes", async () => {
  await save(BEN, "attic-1-1", "Attic", 1, ["Persuasion"]);
  for (const table of ["shelves", "libraries", "shelf_changes"]) {
    const owner = table === "shelves" ? "user_id" : "owner_id";
    assert.ok((await as(BEN, `select 1 from public.${table}`)).length, table);
    assert.equal((await as(ANNA, `select 1 from public.${table} where ${owner} <> '${ANNA}'`)).length, 0, table);
    assert.equal((await as(STRANGER, `select 1 from public.${table}`)).length, 0, `${table}, not approved`);
    assert.equal((await as(ANNA, `select 1 from public.${table}`, [], "email")).length, 0, `${table}, not signed in with Google`);
    await assert.rejects(db.transaction(async tx => { await tx.exec("set local role anon"); await tx.query(`select 1 from public.${table}`); }), /permission denied/);
  }
});

test("nobody can write libraries or history themselves", async () => {
  await assert.rejects(as(ANNA, "insert into public.libraries (owner_id, name) values (auth.uid(), 'Mine')"), /permission denied/);
  await assert.rejects(as(ANNA, "update public.libraries set owner_id = auth.uid()"), /permission denied/);
  await assert.rejects(as(ANNA, "delete from public.shelf_changes"), /permission denied/);
  await assert.rejects(as(ANNA, "select private.keep_change()"), /permission denied/);
  await assert.rejects(as(STRANGER, "insert into public.shelves (id, room, bookcase, shelf) values ('x', 'Study', 1, 1)"), /row-level security/);
  await assert.rejects(as(ANNA, `insert into public.shelves (user_id, id, room, bookcase, shelf) values ('${BEN}', 'x', 'Study', 1, 1)`), /row-level security/);
});

test("a row can't be put in someone else's library", async () => {
  const [{ id }] = await as(BEN, "select id from public.libraries where name = 'Study'");
  await as(ANNA, "insert into public.shelves (id, room, bookcase, shelf, library_id) values ('study-9-9', 'STUDY', 9, 9, $1)", [id]);
  const [row] = await all("select l.owner_id, l.name from public.shelves s join public.libraries l on l.id = s.library_id where s.id = 'study-9-9'");
  assert.deepEqual(row, { owner_id: ANNA, name: "Study" });
  await as(ANNA, "delete from public.shelves where id = 'study-9-9'");
});

test("every change is kept with the row before and after it, and can be put back", async () => {
  const latest = async () => (await as(ANNA, "select * from public.shelf_changes order by id desc limit 1"))[0] as { before: { books: unknown[]; photo: string } | null; after: { books: unknown[] } | null; changed_by: string };
  await save(ANNA, "study-1-1", "Study", 1, ["Dune"], `${ANNA}/old.jpg`);
  const change = await latest();
  assert.deepEqual([change.before?.books, change.after?.books, change.changed_by], [[{ title: "Dune" }, { title: "Emma" }], [{ title: "Dune" }], ANNA]);
  const count = async () => (await as(ANNA, "select 1 from public.shelf_changes")).length, n = await count();
  await save(ANNA, "study-1-1", "Study", 1, ["Dune"], `${ANNA}/old.jpg`);
  assert.equal(await count(), n, "saving the same thing isn't a change");
  await save(ANNA, "study-1-1", "Study", 1, ["Dune", "Emma"], change.before!.photo);
  await as(ANNA, "delete from public.shelves where id = 'study-1-1'");
  assert.equal((await latest()).after, null);
  await save(ANNA, "study-1-1", "Study", 1, ["Dune", "Emma"], change.before!.photo);
  assert.equal((await latest()).before, null);
});

test("a library goes with its last row, and comes back with it", async () => {
  await as(ANNA, "delete from public.shelves where id = 'hall-1-1'");
  assert.deepEqual(await libraries(ANNA), ["Study"]);
  assert.equal((await as(ANNA, "select 1 from public.shelf_changes where before ->> 'room' = 'Hall'")).length, 1);
  await save(ANNA, "hall-1-1", "Hall", 1, []);
  assert.deepEqual(await libraries(ANNA), ["Hall", "Study"]);
  await save(ANNA, "hall-1-1", "Landing", 1, []);
  assert.deepEqual(await libraries(ANNA), ["Landing", "Study"]);
});

test("photos stay while a row or an undo needs them, and for 30 days", async () => {
  const photo = (name: string, days = 0) => db.query("insert into storage.objects (bucket_id, name, created_at) values ('shelves', $1, now() - make_interval(days => $2))", [name, days]);
  const remove = async (who: string, name: string) => (await as(who, "delete from storage.objects where name = $1 returning name", [name])).length;
  const unused = async (who: string) => (await as(who, "select unused_photos() as name")).map(r => r.name);
  const [old, next, spare] = ["old", "next", "spare"].map(n => `${ANNA}/${n}.jpg`);
  await photo(old, 90); await photo(next); await photo(spare, 90); await photo(`${BEN}/spare.jpg`, 90);
  assert.equal(await remove(ANNA, old), 0, "in use");
  await save(ANNA, "study-1-1", "Study", 1, ["Dune", "Emma"], next);
  assert.equal(await remove(ANNA, old), 0, "needed to undo");
  assert.deepEqual(await unused(ANNA), [spare]);
  assert.deepEqual(await unused(STRANGER), []);
  assert.equal(await remove(BEN, spare), 0, "someone else's");
  assert.equal(await remove(ANNA, spare), 1);
  await db.exec("update public.shelf_changes set changed_at = now() - interval '31 days'");
  assert.equal((await as(ANNA, "select 1 from public.shelf_changes")).length, 0, "changes are shown for 30 days");
  assert.deepEqual(await unused(ANNA), [old]);
  assert.equal(await remove(ANNA, old), 1);
  assert.equal(await remove(ANNA, next), 0);
  await save(ANNA, "study-1-2", "Study", 2, []);
  assert.equal((await all(`select 1 from public.shelf_changes where owner_id = '${ANNA}'`)).length, 1, "older changes are cleared");
});

test("deleting an account removes its rows, libraries and history", async () => {
  await db.exec(`delete from auth.users where id = '${BEN}'`);
  for (const [table, owner] of [["shelves", "user_id"], ["libraries", "owner_id"], ["shelf_changes", "owner_id"]]) {
    assert.equal((await all(`select 1 from public.${table} where ${owner} = '${BEN}'`)).length, 0, table);
  }
});
