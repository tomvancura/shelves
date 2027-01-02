// Runs the real migrations on a throwaway Postgres in memory, with made-up people. It never contacts Supabase.
import test, { before } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";

const ANNA = "00000000-0000-0000-0000-00000000000a", BEN = "00000000-0000-0000-0000-00000000000b", STRANGER = "00000000-0000-0000-0000-00000000000c", CARA = "00000000-0000-0000-0000-00000000000d";
const db = new PGlite(), folder = "supabase/migrations/";
const [first, ...rest] = readdirSync(folder).sort().map(f => readFileSync(folder + f, "utf8"));

// The parts of Supabase the migrations rely on. Its tables have every column they have live, because one can clash with a name in a function.
const SUPABASE = `
  create role anon; create role authenticated; create role service_role;
  create schema auth; create schema storage;
  grant usage on schema public, auth, storage to anon, authenticated, service_role;
  alter default privileges in schema public grant all on tables to anon, authenticated;
  create table auth.users (id uuid primary key, email text, raw_app_meta_data jsonb default '{"provider":"google"}', email_confirmed_at timestamptz default now(), email_change_sent_at timestamptz,
    instance_id uuid, aud text, role text, encrypted_password text, invited_at timestamptz, confirmation_token text, confirmation_sent_at timestamptz, recovery_token text, recovery_sent_at timestamptz,
    email_change_token_new text, email_change text, last_sign_in_at timestamptz, raw_user_meta_data jsonb, is_super_admin boolean, created_at timestamptz, updated_at timestamptz, phone text,
    phone_confirmed_at timestamptz, phone_change text, phone_change_token text, phone_change_sent_at timestamptz, confirmed_at timestamptz, email_change_token_current text, email_change_confirm_status smallint,
    banned_until timestamptz, reauthentication_token text, reauthentication_sent_at timestamptz, is_sso_user boolean, deleted_at timestamptz, is_anonymous boolean);
  create table auth.identities (user_id uuid references auth.users on delete cascade, provider text default 'google', identity_data jsonb,
    id uuid, provider_id text, email text, last_sign_in_at timestamptz, created_at timestamptz, updated_at timestamptz);
  create function auth.jwt() returns jsonb language sql stable as $$ select nullif(current_setting('request.jwt.claims', true), '')::jsonb $$;
  create function auth.uid() returns uuid language sql stable as $$ select (auth.jwt() ->> 'sub')::uuid $$;
  create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[],
    owner uuid, owner_id text, created_at timestamptz, updated_at timestamptz, avif_autodetection boolean, type text, versioning_status text, lifecycle_configuration jsonb, lifecycle_configuration_generation uuid);
  create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text, name text, owner_id text default (auth.jwt() ->> 'sub'), created_at timestamptz default now(),
    owner uuid, updated_at timestamptz, last_accessed_at timestamptz, metadata jsonb, path_tokens text[], version text, user_metadata jsonb, archived_at timestamptz, is_delete_marker boolean, is_versioned boolean);
  alter table storage.objects enable row level security;
  grant all on storage.objects to authenticated;
  create function storage.foldername(name text) returns text[] language sql immutable as $$ select (string_to_array(name, '/'))[1:array_length(string_to_array(name, '/'), 1) - 1] $$;
`;
interface Rows { [column: string]: unknown }
// Runs SQL the way the app does for one person: their token, and no more rights than the app has.
async function as(who: string, sql: string, params: unknown[] = [], method = "oauth") {
  return db.transaction(async tx => {
    await tx.query("select set_config('request.jwt.claims', $1, true)", [JSON.stringify({ sub: who, email: `${who.at(-1)}@Example.com`, app_metadata: { provider: method === "oauth" ? "google" : "email" }, amr: [{ method }] })]);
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
    insert into auth.users values ('${ANNA}', 'a@example.com'), ('${BEN}', 'b@example.com'), ('${STRANGER}', 'c@example.com'), ('${CARA}', 'd@example.com');
    insert into auth.identities (user_id, identity_data) select id, jsonb_build_object('email', initcap(email), 'full_name', 'Reader ' || left(email, 1)) from auth.users;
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
    assert.equal((await as(ANNA, `select 1 from public.${table}`, [], "password")).length, 0, `${table}, signed in with a password`);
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

/* Sharing */
interface Person { email: string; role: string; opened: boolean; approved: boolean; kept: boolean }
interface SharedRow { id: string; room: string; bookcase: number; shelf: number; photo: string; books: { title: string }[]; version: string }
interface Shared { id: string; owner: string; email: string; role: string; photos: boolean; fresh: boolean; rows: SharedRow[] }
const call = async <T>(who: string, f: string, params: unknown[] = []) => (await as(who, `select public.${f}(${params.map((_, i) => `$${i + 1}`)}) as answer`, params))[0].answer as T;
const libraryOf = async (who: string, name: string) => (await all(`select id from public.libraries where owner_id = '${who}' and name = '${name}'`))[0].id as string;
const viewers = async (who: string, room: string) => (await call<{ room: string; people: Person[] }[]>(who, "my_sharing")).find(l => l.room === room)!.people;
const shared = (who: string) => call<Shared[]>(who, "shared_with_me");
const people = () => call<{ waiting: { email: string; by: string; yours: boolean }[]; approved: { email: string; manages: boolean }[] }>(ANNA, "people");
const approve = (email: string, yes: boolean) => call(ANNA, "approve_person", [email, yes]);

test("people see a library only while it is shared with them, and only that one", async () => {
  await db.exec("update private.approved_users set manages = true where email = 'a@example.com'");
  const study = await libraryOf(ANNA, "Study");
  assert.deepEqual(await shared(BEN), []);
  await call(ANNA, "share_library", [study, [" B@Example.com ", "b@example.com", "d@example.com"]]);
  assert.deepEqual(await viewers(ANNA, "Study"), [{ email: "b@example.com", role: "viewer", opened: false, approved: true, kept: false }, { email: "d@example.com", role: "viewer", opened: false, approved: false, kept: false }]);
  const [library, ...others] = await shared(BEN);
  assert.deepEqual([library.id, library.owner, library.email, library.fresh, library.rows.length, others.length], [study, "Reader a", "a@example.com", true, 2, 0]);
  assert.deepEqual(library.rows.map(r => r.photo), ["", ""], "photos are hidden at first");
  assert.equal((await as(BEN, `select 1 from public.shelves where user_id = '${ANNA}'`)).length, 0, "rows are never read directly");
  await as(BEN, "update public.shelves set room = 'Mine' where library_id = $1", [study]);
  assert.equal((await as(ANNA, "select 1 from public.shelves where room = 'Mine'")).length, 0);
  await call(BEN, "opened_library", [study]);
  assert.equal((await shared(BEN))[0].fresh, false);
  assert.equal((await viewers(ANNA, "Study"))[0].opened, true);
  await call(ANNA, "stop_sharing", [study, "B@example.com"]);
  assert.deepEqual(await shared(BEN), []);
  assert.deepEqual((await viewers(ANNA, "Study")).map(p => p.email), ["d@example.com"]);
  await call(ANNA, "share_library", [study, ["b@example.com"]]);
  await call(BEN, "leave_library", [study]);
  assert.deepEqual(await shared(BEN), []);
});

test("only the owner can share, and only sensibly", async () => {
  const study = await libraryOf(ANNA, "Study");
  await call(ANNA, "share_library", [study, ["b@example.com"]]);
  for (const who of [BEN, STRANGER, CARA]) {
    await assert.rejects(call(who, "share_library", [study, ["c@example.com"]]), /isn’t yours/);
    await assert.rejects(call(who, "stop_sharing", [study, null]), /isn’t yours/);
    await assert.rejects(call(who, "show_photos", [study, true]), /isn’t yours/);
    await assert.rejects(call(who, "people"), /Only the person/);
    await assert.rejects(call(who, "approve_person", ["c@example.com", true]), /Only the person/);
  }
  await assert.rejects(call(ANNA, "share_library", [study, ["A@example.com"]]), /your own/);
  await assert.rejects(call(ANNA, "share_library", [study, ["nobody"]]), /check constraint/);
  await assert.rejects(call(ANNA, "share_library", [study, Array.from({ length: 60 }, (_, i) => `p${i}@example.com`)]), /50 people/);
  assert.equal((await viewers(ANNA, "Study")).length, 2);
  await assert.rejects(as(BEN, "select 1 from private.library_viewers"), /permission denied/);
  await assert.rejects(as(BEN, "update public.libraries set viewers_see_photos = true"), /permission denied/);
  await assert.rejects(db.transaction(async tx => { await tx.exec("set local role anon"); await tx.query("select public.shared_with_me()"); }), /permission denied/);
  assert.deepEqual(await call(STRANGER, "shared_with_me"), []);
  assert.deepEqual(await call(STRANGER, "my_sharing"), []);
});

test("a small copy goes with its photo", async () => {
  const study = await libraryOf(ANNA, "Study"), photo = `${ANNA}/with-copy.jpg`, copy = `${ANNA}/with-copy.small.jpg`, loose = `${ANNA}/loose.small.jpg`;
  const sees = async (name: string) => (await as(BEN, "select 1 from storage.objects where name = $1", [name])).length;
  const remove = async (name: string) => (await as(ANNA, "delete from storage.objects where name = $1 returning 1", [name])).length;
  const unused = async () => (await as(ANNA, "select unused_photos() as name")).map(r => r.name).filter(n => [photo, copy, loose].includes(n as string));
  for (const name of [photo, copy, loose]) await db.query("insert into storage.objects (bucket_id, name, created_at) values ('shelves', $1, now() - interval '90 days')", [name]);
  await save(ANNA, "study-1-9", "Study", 9, ["Emma"], photo);
  assert.deepEqual([await unused(), await remove(copy), await sees(copy)], [[loose], 0, 0]);
  await call(ANNA, "show_photos", [study, true]);
  assert.deepEqual([await sees(photo), await sees(copy), await sees(loose)], [1, 1, 0]);
  await call(ANNA, "show_photos", [study, false]);
  await as(ANNA, "delete from public.shelves where id = 'study-1-9'");
  assert.deepEqual([await unused(), await remove(copy)], [[loose], 0], "needed to undo");
  await db.query("delete from public.shelf_changes where owner_id = $1 and coalesce(before, after) ->> 'photo' = $2", [ANNA, photo]);
  assert.deepEqual([(await unused()).length, await remove(photo), await remove(copy), await remove(loose)], [3, 1, 1, 1]);
});

test("viewers see photos only where the owner shows them", async () => {
  const study = await libraryOf(ANNA, "Study"), next = `${ANNA}/next.jpg`, sees = async (who: string, name = next) => (await as(who, "select 1 from storage.objects where name = $1", [name])).length;
  assert.equal(await sees(ANNA), 1);
  assert.equal(await sees(BEN), 0);
  await call(ANNA, "show_photos", [study, true]);
  assert.equal(await sees(BEN), 1);
  assert.equal(await sees(CARA), 0, "invited, not approved");
  assert.ok((await shared(BEN))[0].rows.some(r => r.photo === next));
  await db.query("insert into storage.objects (bucket_id, name) values ('shelves', $1)", [`${ANNA}/unused.jpg`]);
  assert.equal(await sees(BEN, `${ANNA}/unused.jpg`), 0, "not on a shared row");
  assert.equal((await as(BEN, "delete from storage.objects where name = $1 returning 1", [next])).length, 0);
  // Naming someone's photo on your own row doesn't show it to the people you share with, or to you.
  await call(ANNA, "stop_sharing", [study, null]);
  assert.equal(await sees(BEN), 0);
  await save(BEN, "trap-1-1", "Trap", 1, [], next);
  const trap = await libraryOf(BEN, "Trap");
  await approve("d@example.com", true);
  await call(BEN, "share_library", [trap, ["d@example.com"]]);
  await call(BEN, "show_photos", [trap, true]);
  assert.equal((await shared(CARA)).length, 1);
  assert.equal(await sees(CARA), 0);
  assert.equal(await sees(BEN), 0);
  await as(BEN, "delete from public.shelves where id = 'trap-1-1'");
  await call(ANNA, "share_library", [study, ["b@example.com"]]);
  assert.equal((await shared(BEN))[0].photos, false, "sharing again starts afresh");
});

test("someone invited waits until they are approved", async () => {
  const study = await libraryOf(ANNA, "Study"), attic = await libraryOf(BEN, "Attic"), access = (who: string) => call<{ access: string; manages: boolean }>(who, "my_access");
  assert.deepEqual(await access(ANNA), { access: "approved", manages: true });
  assert.deepEqual(await access(BEN), { access: "approved", manages: false });
  assert.equal((await access(STRANGER)).access, "no");
  await call(ANNA, "share_library", [study, ["c@example.com"]]);
  assert.equal((await access(STRANGER)).access, "waiting");
  assert.deepEqual(await shared(STRANGER), []);
  assert.deepEqual((await people()).waiting, [{ email: "c@example.com", by: "Reader a", yours: true }]);
  await call(BEN, "share_library", [attic, ["C@example.com"]]);
  assert.deepEqual((await people()).waiting, [{ email: "c@example.com", by: "Reader a, Reader b", yours: false }]);
  await approve("C@example.com", true);
  assert.equal((await shared(STRANGER)).length, 2);
  assert.deepEqual((await people()).waiting, []);
  await approve("c@example.com", false);
  assert.equal((await access(STRANGER)).access, "waiting");
  assert.deepEqual(await shared(STRANGER), []);
  const now = await people();
  assert.deepEqual([now.waiting.map(p => p.email), now.approved.some(p => p.email === "c@example.com")], [["c@example.com"], false], "removed, but still invited");
  await assert.rejects(approve("a@example.com", false), /can’t be removed/);
  await assert.rejects(approve("nobody", true), /full email/);
  await approve(" New.Person@Example.com ", true);
  assert.ok((await people()).approved.some(p => p.email === "new.person@example.com" && !p.manages), "added without being invited");
});

test("what someone shared stops showing when they are removed, and comes back with them", async () => {
  assert.equal((await shared(BEN)).length, 1);
  await call(BEN, "share_library", [await libraryOf(BEN, "Attic"), ["a@example.com"]]);
  assert.equal((await shared(ANNA)).length, 1);
  await approve("b@example.com", false);
  assert.deepEqual([await shared(ANNA), await shared(BEN), (await as(BEN, "select 1 from public.shelves")).length], [[], [], 0]);
  await approve("b@example.com", true);
  assert.equal((await shared(ANNA)).length, 1);
});

test("dots in a Gmail address don't matter, and the address must be the one Google confirmed", async () => {
  const plain = async (e: string) => (await db.query<{ e: string }>("select private.plain_email($1) as e", [e])).rows[0].e;
  assert.equal(await plain(" J.Ane.Doe@GoogleMail.com"), "janedoe@gmail.com");
  assert.equal(await plain("J.Doe@example.com"), "j.doe@example.com");
  const access = async () => (await call<{ access: string }>(CARA, "my_access")).access;
  assert.equal(await access(), "approved");
  // An account that changes its own address to an approved one gains nothing.
  await db.exec(`update auth.users set email = 'x@example.com' where id = '${CARA}'`);
  assert.equal(await access(), "no");
  await db.exec(`update auth.users set email = 'd@example.com' where id = '${CARA}'`);
});

test("sharing ends with a library's last row, and undoing that doesn't share it again", async () => {
  await save(ANNA, "porch-1-1", "Porch", 1, ["Emma"]);
  await call(ANNA, "share_library", [await libraryOf(ANNA, "Porch"), ["b@example.com"]]);
  assert.equal((await shared(BEN)).length, 2);
  await as(ANNA, "delete from public.shelves where id = 'porch-1-1'");
  assert.equal((await shared(BEN)).length, 1);
  await save(ANNA, "porch-1-1", "Porch", 1, ["Emma"]);
  assert.deepEqual(await viewers(ANNA, "Porch"), []);
});

/* Editing. By now Ben can look at Anna's Study, and Cara is approved. */
const put = (who: string, library: string | null, row: Partial<SharedRow>, titles: string[]) => call<{ id: string; version: string }>(who, "save_shelf",
  [library, row.id ?? null, row.room ?? "", row.bookcase, row.shelf, row.photo ?? "", JSON.stringify(titles.map(title => ({ title }))), row.version ?? null]);
const drop = (who: string, library: string | null, row: SharedRow) => call(who, "remove_shelf", [library, row.id, row.version]);
const annas = async (who = BEN) => (await shared(who)).find(l => l.email === "a@example.com")!;
const titlesAt = async (shelf: number) => (await all(`select books from public.shelves where user_id = '${ANNA}' and room ilike 'study%' and shelf = ${shelf}`)).map(r => (r.books as { title: string }[]).map(b => b.title));

test("an editor changes, adds and removes rows, and a viewer can't", async () => {
  const study = await libraryOf(ANNA, "Study");
  const [row] = (await annas()).rows;
  for (const who of [BEN, CARA, STRANGER]) {
    await assert.rejects(put(who, study, row, ["Mine"]), /no longer change/);
    await assert.rejects(put(who, study, { bookcase: 5, shelf: 5 }, ["Mine"]), /no longer change/);
    await assert.rejects(drop(who, study, row), /no longer change/);
    await assert.rejects(call(who, "set_role", [study, "b@example.com", "editor"]), /isn’t yours/);
    await assert.rejects(call(who, "end_library", [study]), /isn’t yours/);
  }
  await call(ANNA, "set_role", [study, "B@example.com", "editor"]);
  assert.equal((await viewers(ANNA, "Study")).find(p => p.email === "b@example.com")!.role, "editor");
  const seen = (await annas()).rows.find(r => r.shelf === 1)!;
  await put(BEN, study, seen, ["Dune"]);
  assert.deepEqual(await titlesAt(1), [["Dune"]]);
  const added = await put(BEN, study, { id: "hall-1-1", room: "Elsewhere", bookcase: 1, shelf: 7 }, ["Emma"]);
  assert.notEqual(added.id, "hall-1-1");
  assert.deepEqual(await all(`select user_id, room, library_id from public.shelves where id = '${added.id}'`), [{ user_id: ANNA, room: "Study", library_id: study }]);
  const changes = await call<{ by: string | null; before: unknown; after: unknown }[]>(ANNA, "my_changes", [2]);
  assert.deepEqual(changes.map(c => [c.by, !!c.before]), [["Reader b", false], ["Reader b", true]]);
  assert.deepEqual((await call<{ by: string }[]>(BEN, "my_changes", [100])).filter(c => c.by), [], "only the owner has the history");
  await drop(BEN, study, (await annas()).rows.find(r => r.shelf === 7)!);
  assert.deepEqual(await titlesAt(7), []);
  await assert.rejects(call(BEN, "share_library", [study, ["x@example.com"]]), /isn’t yours/);
  await assert.rejects(put(BEN, study, { bookcase: 1, shelf: 8 }, ["x".repeat(1_100_000)]), /too much/);
});

test("an editor reaches only the library shared with them", async () => {
  const study = await libraryOf(ANNA, "Study");
  await save(ANNA, "secret-1-1", "Secret", 1, ["Diary"]);
  const version = (await all("select updated_at::text as version from public.shelves where id = 'secret-1-1'"))[0].version as string;
  await assert.rejects(put(BEN, study, { id: "secret-1-1", bookcase: 1, shelf: 1, version }, ["Mine"]), /changed this row/);
  await assert.rejects(call(BEN, "remove_shelf", [study, "secret-1-1", version]), /changed this row/);
  await assert.rejects(put(BEN, await libraryOf(ANNA, "Secret"), { id: "secret-1-1", bookcase: 1, shelf: 1, version }, ["Mine"]), /no longer change/);
  assert.equal((await as(BEN, `select 1 from public.shelves where user_id = '${ANNA}'`)).length, 0);
});

test("nobody overwrites a change they haven't seen", async () => {
  const study = await libraryOf(ANNA, "Study"), row = (await annas()).rows.find(r => r.shelf === 1)!;
  const mine = await put(ANNA, null, row, ["Dune", "Salt"]);
  await assert.rejects(put(BEN, study, row, ["Emma"]), (e: { code?: string }) => e.code === "SH409");
  await assert.rejects(drop(BEN, study, row), (e: { code?: string }) => e.code === "SH409");
  assert.deepEqual(await titlesAt(1), [["Dune", "Salt"]]);
  await put(BEN, study, (await annas()).rows.find(r => r.shelf === 1)!, ["Emma"]);
  await assert.rejects(put(ANNA, null, { ...row, version: mine.version }, ["Dune"]), (e: { code?: string }) => e.code === "SH409");
  await assert.rejects(put(ANNA, null, { id: "other", room: " STUDY", bookcase: 1, shelf: 1 }, ["Dune"]), /added this row/, "a row they didn't know was there");
  // A clock that runs ahead on an older copy of the app doesn't get in the way.
  await db.exec(`update public.shelves set updated_at = now() + interval '1 hour' where user_id = '${ANNA}' and id = '${row.id}'`);
  const ahead = (await annas()).rows.find(r => r.shelf === 1)!, next = await put(BEN, study, ahead, ["Dune"]);
  assert.ok(next.version > ahead.version);
  await put(BEN, study, { ...ahead, version: next.version }, ["Dune", "Emma"]);
});

test("editors see and add photos, but can't use them to see others", async () => {
  const study = await libraryOf(ANNA, "Study"), row = (await annas()).rows.find(r => r.shelf === 1)!;
  const add = (who: string, name: string) => as(who, "insert into storage.objects (bucket_id, name) values ('shelves', $1)", [name]);
  const sees = async (who: string, name: string) => (await as(who, "select 1 from storage.objects where name = $1", [name])).length;
  const fresh = `${ANNA}/from-ben.jpg`, secret = `${ANNA}/secret.jpg`;
  await add(ANNA, secret);
  await add(BEN, fresh);
  await assert.rejects(add(CARA, `${ANNA}/from-cara.jpg`), /row-level security/);
  await assert.rejects(add(BEN, `${CARA}/from-ben.jpg`), /row-level security/);
  await assert.rejects(put(BEN, study, { ...row, photo: secret }, ["Dune"]), /photo can’t be used/);
  await put(BEN, study, { ...row, photo: fresh }, ["Dune"]);
  assert.deepEqual([await sees(BEN, fresh), await sees(ANNA, fresh), await sees(BEN, secret)], [1, 1, 0]);
  assert.equal((await as(BEN, "delete from storage.objects where name = $1 returning 1", [fresh])).length, 0);
  await call(ANNA, "set_role", [study, "b@example.com", "viewer"]);
  assert.equal(await sees(BEN, fresh), 0);
  await assert.rejects(add(BEN, `${ANNA}/late.jpg`), /row-level security/);
  await assert.rejects(put(BEN, study, (await annas()).rows[0], ["Late"]), /no longer change/);
  await call(ANNA, "set_role", [study, "b@example.com", "editor"]);
});

test("a library an editor empties stays until its owner ends it", async () => {
  await save(ANNA, "shed-1-1", "Shed", 1, ["Walden"]);
  const shed = await libraryOf(ANNA, "Shed"), bens = async () => (await shared(BEN)).find(l => l.id === shed);
  await call(ANNA, "share_library", [shed, ["b@example.com"], "editor"]);
  await assert.rejects(call(ANNA, "end_library", [shed]), /has rows/);
  await drop(BEN, shed, (await bens())!.rows[0]);
  assert.deepEqual((await bens())!.rows, []);
  assert.equal((await viewers(ANNA, "Shed")).length, 1);
  await put(BEN, shed, { bookcase: 1, shelf: 1 }, ["Walden"]);
  await drop(BEN, shed, (await bens())!.rows[0]);
  await call(ANNA, "end_library", [shed]);
  assert.equal(await bens(), undefined);
});

/* Public links */
interface Visit { room: string; owner: string; mine: boolean; rows: SharedRow[] }
// What someone sees who hasn't signed in.
const visit = (link: string) => db.transaction(async tx => {
  await tx.exec("set local role anon");
  return (await tx.query<{ answer: Visit | null }>("select public.public_library($1) as answer", [link])).rows[0].answer;
});
const linkTo = async (room: string) => (await call<{ room: string; link: string | null; name: string }[]>(ANNA, "my_sharing")).find(l => l.room === room)!;

test("a public link shows one library's books to anyone, and nothing else", async () => {
  await save(ANNA, "den-1-1", "Den", 1, ["Emma"], `${ANNA}/den.jpg`);
  await db.query("insert into storage.objects (bucket_id, name) values ('shelves', $1)", [`${ANNA}/den.jpg`]);
  const den = await libraryOf(ANNA, "Den");
  assert.equal((await linkTo("Den")).link, null, "private at first");
  for (const who of [BEN, STRANGER]) {
    await assert.rejects(call(who, "publish_library", [den, "Mine"]), /isn’t yours/);
    await assert.rejects(call(who, "end_link", [den, false]), /isn’t yours/);
  }
  await call(ANNA, "show_photos", [den, true]);
  await call(ANNA, "publish_library", [den, " Anna "]);
  const { link, name } = await linkTo("Den");
  assert.match(link!, /^[0-9a-f]{32}$/);
  assert.equal(name, "Anna");
  const seen = (await visit(link!))!;
  assert.deepEqual([seen.room, seen.owner, seen.mine, seen.rows.length, seen.rows[0].books[0].title], ["Den", "Anna", false, 1, "Emma"]);
  assert.ok(!JSON.stringify(seen).includes(ANNA) && !JSON.stringify(seen).includes("example.com"), "no account, address or photo");
  for (const wrong of ["", "nothing", link!.slice(1), den]) assert.equal(await visit(wrong), null);
  assert.equal(await visit(null as unknown as string), null);
  await call(ANNA, "publish_library", [den, " "]);
  assert.deepEqual([(await linkTo("Den")).link, (await visit(link!))!.owner], [link, "Reader a"], "the name can change, and the link stays");
  // Without signing in, that is all there is.
  for (const sql of ["select public.my_sharing()", "select public.shared_with_me()", `select public.keep_library('${link}')`, "select 1 from private.library_links", "select 1 from public.shelves"]) {
    await assert.rejects(db.transaction(async tx => { await tx.exec("set local role anon"); await tx.query(sql); }), /permission denied/, sql);
  }
  await assert.rejects(as(BEN, "select 1 from private.library_links"), /permission denied/);
});

test("approved people can keep a library from its link, without its photos, until the link ends", async () => {
  const den = await libraryOf(ANNA, "Den"), { link } = await linkTo("Den"), bens = async () => (await shared(BEN)).find(l => l.id === den);
  const sees = async () => (await as(BEN, "select 1 from storage.objects where name = $1", [`${ANNA}/den.jpg`])).length;
  await assert.rejects(call(STRANGER, "keep_library", [link]), /Only people approved/);
  assert.equal(await call(ANNA, "keep_library", [link]), den);
  assert.deepEqual(await viewers(ANNA, "Den"), [], "the owner doesn't join their own library");
  assert.equal(await call(BEN, "keep_library", [link]), den);
  await call(BEN, "keep_library", [link]);
  assert.deepEqual(await viewers(ANNA, "Den"), [{ email: "b@example.com", role: "viewer", opened: true, approved: true, kept: true }]);
  assert.equal((await call<Visit>(BEN, "public_library", [link])).mine, true);
  assert.deepEqual([(await bens())!.photos, (await bens())!.rows[0].photo, await sees()], [false, "", 0], "the owner shows photos only to people they added");
  await assert.rejects(put(BEN, den, { bookcase: 1, shelf: 2 }, ["Dune"]), /no longer change/);
  // A new link ends the old one, and what was kept from it.
  await call(ANNA, "end_link", [den, true]);
  const next = (await linkTo("Den")).link!;
  assert.notEqual(next, link);
  assert.deepEqual([await visit(link!), (await visit(next))!.room, await bens()], [null, "Den", undefined]);
  await assert.rejects(call(BEN, "keep_library", [link]), /stopped working/);
  // Adding someone by email outlasts the link.
  await call(BEN, "keep_library", [next]);
  await call(ANNA, "share_library", [den, ["B@example.com", "d@example.com"]]);
  assert.deepEqual([(await bens())!.photos, await sees()], [true, 1]);
  await call(ANNA, "end_link", [den]);
  assert.equal(await visit(next), null);
  assert.equal((await viewers(ANNA, "Den")).length, 2);
  // So does changing what they can do.
  await call(ANNA, "stop_sharing", [den, "b@example.com"]);
  await call(ANNA, "publish_library", [den, null]);
  await call(BEN, "keep_library", [(await linkTo("Den")).link]);
  await call(ANNA, "set_role", [den, "b@example.com", "editor"]);
  await call(ANNA, "end_link", [den]);
  assert.equal((await bens())!.role, "editor");
});

test("a public link shows that a book is out, but not who has it", async () => {
  const out = { by: "Reader a", at: "2026-12-31T12:00:00Z" }, books = [{ title: "Emma", out }, { title: "Dune" }, { title: "Salt", out: "odd" }];
  await as(ANNA, "insert into public.shelves (id, room, bookcase, shelf, books) values ('loft-1-1', 'Loft', 1, 1, $1)", [JSON.stringify(books)]);
  await as(ANNA, "insert into public.shelves (id, room, bookcase, shelf) values ('loft-1-2', 'Loft', 1, 2)");
  const loft = await libraryOf(ANNA, "Loft"), bens = async () => (await shared(BEN)).find(l => l.id === loft)!.rows.find(r => r.shelf === 1)!.books;
  await call(ANNA, "publish_library", [loft, "Anna"]);
  const { link } = await linkTo("Loft"), hidden = [{ title: "Emma", out: { at: out.at } }, ...books.slice(1)], rows = (await visit(link!))!.rows;
  assert.deepEqual(rows.find(r => r.shelf === 1)!.books, hidden);
  assert.deepEqual(rows.find(r => r.shelf === 2)!.books, []);
  await call(BEN, "keep_library", [link]);
  assert.deepEqual(await bens(), hidden, "kept from the link");
  await call(ANNA, "share_library", [loft, ["b@example.com"]]);
  assert.deepEqual(await bens(), books, "added by email");
  await assert.rejects(as(BEN, "select private.without_borrowers('[]')"), /permission denied/);
  await as(ANNA, "delete from public.shelves where room = 'Loft'");
});

test("a link ends with sharing, with its owner's approval and with the library", async () => {
  const den = await libraryOf(ANNA, "Den"), publish = async () => { await call(ANNA, "publish_library", [den, null]); return (await linkTo("Den")).link!; };
  const first = await publish();
  await call(ANNA, "stop_sharing", [den, "b@example.com"]);
  assert.ok(await visit(first), "taking one person off leaves the link");
  await call(ANNA, "stop_sharing", [den, null]);
  assert.deepEqual([await visit(first), (await linkTo("Den")).link, await viewers(ANNA, "Den")], [null, null, []]);
  const second = await publish();
  await db.exec("update private.approved_users set email = 'away@example.com' where email = 'a@example.com'");
  assert.equal(await visit(second), null);
  await assert.rejects(call(BEN, "keep_library", [second]), /stopped working/);
  await db.exec("update private.approved_users set email = 'a@example.com' where email = 'away@example.com'");
  assert.ok(await visit(second));
  await as(ANNA, "delete from public.shelves where id = 'den-1-1'");
  assert.equal(await visit(second), null);
});

/* Emailed codes */
test("a code sent to an approved address opens Shelves, and a password or a changed address doesn't", async () => {
  const EVE = "00000000-0000-0000-0000-00000000000e", access = async (method: string) => (await as(EVE, "select public.my_access() as answer", [], method))[0].answer;
  const [no, waiting, approved] = ["no", "waiting", "approved"].map(access => ({ access, manages: false }));
  await db.exec(`
    insert into auth.users values ('${EVE}', 'e@example.com', '{"provider":"email"}', null);
    insert into auth.identities values ('${EVE}', 'email', '{"email":"e@example.com","full_name":"Reader a"}');
    insert into private.approved_users (email) values ('e@example.com');`);
  assert.deepEqual(await access("otp"), no, "not confirmed yet");
  await db.exec(`update auth.users set email_confirmed_at = now() where id = '${EVE}'`);
  assert.deepEqual([await access("otp"), await access("password"), await access("anonymous")], [approved, no, no]);
  // A name they gave themselves isn't shown, and their address never is on a public link.
  await as(EVE, "insert into public.shelves (id, room, bookcase, shelf) values ('loft-1-1', 'Loft', 1, 1)", [], "otp");
  const [{ answer }] = await as(EVE, "select public.my_sharing() as answer", [], "otp"), [{ id, name }] = answer as { id: string; name: string }[];
  assert.equal(name, "");
  await as(EVE, "select public.publish_library($1, null), public.share_library($1, array['a@example.com'])", [id], "otp");
  const [{ link }] = await all(`select link from private.library_links where library_id = '${id}'`);
  assert.equal((await visit(link as string))!.owner, "Someone");
  assert.equal((await shared(ANNA)).find(l => l.id === id)!.owner, "e@example.com");
  // Someone who was invited waits, as with Google.
  await db.exec("delete from private.approved_users where email = 'e@example.com'");
  assert.deepEqual(await access("otp"), no);
  await call(ANNA, "share_library", [await libraryOf(ANNA, "Study"), ["e@example.com"]]);
  assert.deepEqual([await access("otp"), await access("password")], [waiting, no]);
  // An account that has asked for another address no longer counts, whatever was confirmed.
  await db.exec(`insert into private.approved_users (email) values ('e@example.com'); update auth.users set email_change_sent_at = now() where id = '${EVE}'`);
  assert.deepEqual(await access("otp"), no);
  // Unless Google confirms the address it has now.
  await db.exec(`insert into auth.identities values ('${EVE}', 'google', '{"email":"E@example.com","name":"Eve"}')`);
  assert.deepEqual([await access("otp"), await access("oauth")], [approved, approved]);
});

/* Costs */
test("the server records what scans cost, and only the person who runs Shelves sees it", async () => {
  type Seen = { since: string | null; unpriced: number; people: { name: string | null; total: number; month: number; month_scans: number; scans: number }[]; scans: { id: number; by: string; books: number | null; dollars: number | null }[] };
  const costs = (who: string, ...params: unknown[]) => call<Seen>(who, "scan_costs", params);
  assert.deepEqual(await costs(ANNA, 30), { since: null, unpriced: 0, people: [], scans: [] });
  const record = (...params: unknown[]) => db.transaction(async tx => {
    await tx.exec("set local role service_role");
    await tx.query("select public.record_scan($1, $2, $3, 'claude-sonnet-5-6', 2000, 3000, $4)", params);
  });
  await record(BEN, "row", 30, .034);
  await db.exec("update private.scan_costs set at = now() - interval '40 days'");
  await record(BEN, "split", 2, .006);
  await record(ANNA, "row", null, .02);
  await record(ANNA, "row", 9, null);
  const seen = await costs(ANNA, 2);
  assert.deepEqual(seen.people.map(p => [p.name, p.total, p.month, p.scans, p.month_scans]), [["Reader b", .04, .006, 2, 1], ["Reader a", .02, .02, 2, 2]]);
  assert.deepEqual([seen.unpriced, seen.scans.map(s => [s.by, s.books, s.dollars])], [1, [["Reader a", 9, null], ["Reader a", null, .02]]]);
  assert.deepEqual((await costs(ANNA, 30, seen.scans[1].id)).scans.map(s => s.books), [2, 30]);
  for (const who of [BEN, STRANGER]) await assert.rejects(costs(who, 30), /Only the person/);
  await assert.rejects(call(ANNA, "record_scan", [ANNA, "row", 1, "x", 1, 1, 1]), /permission denied/);
  await assert.rejects(as(ANNA, "select 1 from private.scan_costs"), /permission denied/);
});

test("the server counts Google searches by Google's day, and only the person who runs Shelves sees the count", async () => {
  const usage = (who: string) => call(who, "search_usage", []);
  assert.deepEqual(await usage(ANNA), { since: null, today: 0, month: 0, busiest: 0 });
  const search = () => db.transaction(async tx => {
    await tx.exec("set local role service_role");
    await tx.query("select public.record_search()");
  });
  await search();
  await search();
  const [{ day }] = await all("select (day = (now() at time zone 'America/Los_Angeles')::date) as day from private.google_searches");
  assert.equal(day, true);
  await db.exec(`insert into private.google_searches select day - ago, n from private.google_searches, (values (29, 5), (30, 7)) as v (ago, n)`);
  const { since, ...counts } = await usage(ANNA) as { since: string };
  assert.match(since, /^\d{4}-\d\d-\d\d$/);
  assert.deepEqual(counts, { today: 2, month: 7, busiest: 5 });
  for (const who of [BEN, STRANGER]) await assert.rejects(usage(who), /Only the person/);
  await assert.rejects(call(ANNA, "record_search", []), /permission denied/);
  await assert.rejects(as(ANNA, "select 1 from private.google_searches"), /permission denied/);
});

test("deleting an account removes its rows, libraries and history", async () => {
  await db.exec(`delete from auth.users where id = '${BEN}'`);
  for (const [table, owner] of [["shelves", "user_id"], ["libraries", "owner_id"], ["shelf_changes", "owner_id"]]) {
    assert.equal((await all(`select 1 from public.${table} where ${owner} = '${BEN}'`)).length, 0, table);
  }
  assert.equal((await all("select 1 from private.scan_costs where user_id is null")).length, 2, "what it spent still counts");
});

test("someone who writes their Gmail address with other dots is told where their libraries are", async () => {
  const GOOGLE = "00000000-0000-0000-0000-0000000000e1", CODE = "00000000-0000-0000-0000-0000000000e2", UNPROVED = "00000000-0000-0000-0000-0000000000e3", OTHER = "00000000-0000-0000-0000-0000000000e4";
  const under = async (who: string, method = "otp") => ({ under: null, ...(await as(who, "select public.my_access() as answer", [], method))[0].answer as { access: string; under?: string } });
  await db.exec(`
    insert into auth.users (id, email, email_confirmed_at) values ('${GOOGLE}', 'j.smith@gmail.com', now()), ('${CODE}', 'jsmith@gmail.com', now()),
      ('${UNPROVED}', 'js.mith@gmail.com', null), ('${OTHER}', 'j.smithe@gmail.com', now());
    insert into auth.identities (user_id, provider, identity_data) select id, case id when '${GOOGLE}' then 'google' else 'email' end, jsonb_build_object('email', email) from auth.users where email like '%@gmail.com';
    insert into private.approved_users (email) values ('jsmith@gmail.com'), ('jsmithe@gmail.com');`);
  assert.deepEqual([(await under(CODE)).access, (await under(CODE)).under], ["approved", null], "nothing anywhere yet");
  await save(GOOGLE, "study-1-1", "Study", 1, ["Dune"]);
  assert.equal((await under(CODE)).under, "j.smith@gmail.com");
  assert.equal((await under(GOOGLE)).under, null, "with a code, in the account that has them");
  for (const who of [UNPROVED, OTHER, STRANGER]) assert.equal((await under(who)).under, null, "someone else");
  assert.equal((await under(CODE, "password")).under, null, "a password proves nothing");
  await assert.rejects(as(CODE, "select private.libraries_under()"), /permission denied/);
  // Once both have libraries, neither is closed off.
  await save(CODE, "hall-1-1", "Hall", 1, ["Emma"]);
  assert.deepEqual([(await under(CODE)).under, (await under(GOOGLE)).under], [null, null]);
  // It works the other way round too, when the code came first.
  await db.exec(`delete from public.shelves where user_id = '${GOOGLE}'`);
  assert.equal((await under(GOOGLE, "oauth")).under, "jsmith@gmail.com");
});

test("a photo being read is its own person's, and is read and told once", async () => {
  const ONE = "00000000-0000-0000-0000-0000000000f1", TWO = "00000000-0000-0000-0000-0000000000f2", PUSH = { endpoint: "https://web.push.apple.com/a" };
  const server = async (sql: string) => (await all(`select ${sql} as answer`))[0].answer;
  const state = async (who: string, scan: string) => (await as(who, "select public.my_reading($1) as answer", [scan]))[0].answer;
  assert.equal(await server(`public.begin_reading('${ANNA}', '${ONE}', null)`), true);
  assert.equal(await server(`public.begin_reading('${ANNA}', '${ONE}', null)`), false);
  assert.deepEqual([await state(ANNA, ONE), await state(CARA, ONE), await state(ANNA, TWO)], [{ state: "reading" }, { state: "unknown" }, { state: "unknown" }]);
  // The first pair of keys stays, and only its public half reaches the app.
  for (const n of [1, 2]) assert.deepEqual(await server(`public.push_keys('{"public":"p${n}","private":{"d":"${n}"}}')`), { public: "p1", private: { d: "1" } });
  await as(ANNA, "select public.cancel_reading($1)", [TWO]);
  assert.equal((await as(ANNA, "select public.notify_reading($1, $2) as answer", [ONE, JSON.stringify(PUSH)]))[0].answer, "p1");
  assert.equal(await server(`public.reading_to_notify('${ONE}')`), null, "not done yet");
  await server(`public.finish_reading('${ONE}', '[{"title":"Dune"}]', null)`);
  assert.deepEqual(await server(`public.reading_to_notify('${ONE}')`), PUSH);
  assert.equal(await server(`public.reading_waits('${ONE}')`), true);
  await server(`public.save_looks('${ONE}', '[null]')`);
  for (let i = 0; i < 2; i++) assert.deepEqual(await state(ANNA, ONE), { state: "done", books: [{ title: "Dune" }], looks: [null] });
  assert.equal(await server(`public.reading_waits('${ONE}')`), false);
  assert.equal(await server(`public.reading_to_notify('${ONE}')`), null, "already seen");
  // One that failed, one that was cut off, and one that is cancelled.
  await server(`public.begin_reading('${ANNA}', '${TWO}', null)`);
  await db.exec(`update private.readings set at = now() - interval '4 minutes' where scan = '${TWO}'`);
  assert.deepEqual(await state(ANNA, TWO), { state: "failed", error: "Reading was cut off." });
  await server(`public.finish_reading('${TWO}', null, 'Too blurred.')`);
  assert.deepEqual(await state(ANNA, TWO), { state: "failed", error: "Too blurred." });
  await as(CARA, "select public.cancel_reading($1)", [TWO]);
  assert.equal((await all("select 1 from private.readings")).length, 2, "someone else's can't be cancelled");
  await as(ANNA, "select public.cancel_reading($1)", [TWO]);
  await db.exec("update private.readings set at = now() - interval '8 days'");
  await server(`public.begin_reading('${ANNA}', '${TWO}', null)`);
  assert.deepEqual((await all("select scan from private.readings")).map(r => r.scan), [TWO], "old ones go");
  for (const sql of ["public.finish_reading(null, null, null)", "public.push_keys('{}')", "public.reading_to_notify(null)", "public.reading_waits(null)", "public.save_looks(null, null)", `public.begin_reading('${CARA}', '${ONE}', null)`]) await assert.rejects(as(ANNA, `select ${sql}`), /permission denied/);
  for (const table of ["readings", "push_keys"]) await assert.rejects(as(ANNA, `select 1 from private.${table}`), /permission denied/);
});

test("a floor plan is its owner's alone", async () => {
  const keep = (who: string, plan: unknown) => as(who, "insert into public.floor_plans (plan) values ($1) on conflict (user_id) do update set plan = excluded.plan", [JSON.stringify(plan)]);
  await keep(ANNA, { study: { x: 0 } });
  await keep(ANNA, { study: { x: 5 } });
  assert.deepEqual(await as(ANNA, "select plan from public.floor_plans"), [{ plan: { study: { x: 5 } } }]);
  assert.deepEqual(await as(BEN, "select plan from public.floor_plans"), []);
  await as(BEN, "update public.floor_plans set plan = '{}'");
  assert.deepEqual(await as(ANNA, "select plan from public.floor_plans"), [{ plan: { study: { x: 5 } } }]);
  await assert.rejects(as(BEN, "insert into public.floor_plans (user_id, plan) values ($1, '{}')", [ANNA]), /row-level security|duplicate/);
  await assert.rejects(keep(STRANGER, {}), /row-level security/);
  await assert.rejects(keep(ANNA, []), /check constraint/);
  await assert.rejects(as(ANNA, "delete from public.floor_plans"), /permission denied/);
});
