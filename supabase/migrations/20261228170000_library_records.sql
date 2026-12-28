-- A record for each library, and 30 days of undo for every row of books.
-- Safe to paste into the Supabase SQL editor and run once. It runs as one transaction: if anything fails, nothing changes.
-- It deletes nothing, and the app from before it keeps working.

lock table public.shelves in exclusive mode; -- nobody saves a row while it is counted
create temporary table shelves_before on commit drop as select * from public.shelves;

/* Libraries */
-- Until now a library was only the name on each of its rows. Upper and lower case don't matter in it.
create table public.libraries (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users (id) on delete cascade,
  name text not null check (btrim(name) <> ''),
  created_at timestamptz not null default now()
);
create unique index libraries_owner_name on public.libraries (owner_id, lower(btrim(name)));
alter table public.libraries enable row level security;
revoke all on public.libraries from anon, authenticated;
grant select on public.libraries to authenticated;
create policy "Approved people see their own libraries" on public.libraries
  for select to authenticated
  using (owner_id = (select auth.uid()) and (select public.is_approved()));

insert into public.libraries (owner_id, name)
  select distinct on (user_id, lower(btrim(room))) user_id, btrim(room)
  from public.shelves order by user_id, lower(btrim(room)), bookcase, shelf;

-- Deferred, because deleting an account removes its libraries and rows in either order.
alter table public.shelves add column library_id uuid references public.libraries (id) deferrable initially deferred;
update public.shelves s set library_id = l.id
  from public.libraries l where l.owner_id = s.user_id and lower(btrim(l.name)) = lower(btrim(s.room));
set constraints all immediate; -- check the new links now, so that the table can be changed again
alter table public.shelves alter column library_id set not null;
create index shelves_library on public.shelves (library_id);

-- A row's library always follows from its owner and its room, whatever the app sends. Saving to a new room starts a library.
create function private.place_shelf() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.libraries (owner_id, name) values (new.user_id, btrim(new.room))
    on conflict (owner_id, lower(btrim(name))) do nothing;
  select l.id into strict new.library_id from public.libraries l
    where l.owner_id = new.user_id and lower(btrim(l.name)) = lower(btrim(new.room));
  return new;
end $$;
create trigger place_shelf before insert or update on public.shelves
  for each row execute function private.place_shelf();

/* Undo */
-- One line per change to a row, with the row before and after it. "before" is empty for a new row, "after" for a removed one.
create table public.shelf_changes (
  id bigint generated always as identity primary key,
  owner_id uuid not null references auth.users (id) on delete cascade,
  shelf_id text not null,
  changed_by uuid, -- empty for a change made in the Supabase dashboard
  changed_at timestamptz not null default now(),
  before jsonb,
  after jsonb
);
create index shelf_changes_owner on public.shelf_changes (owner_id, changed_at);
alter table public.shelf_changes enable row level security;
revoke all on public.shelf_changes from anon, authenticated;
grant select on public.shelf_changes to authenticated;
create policy "Approved people see changes to their own rows" on public.shelf_changes
  for select to authenticated
  using (owner_id = (select auth.uid()) and changed_at > now() - interval '30 days' and (select public.is_approved()));

-- Written by the database itself, so no copy of the app can skip it.
create function private.keep_change() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  owner uuid;
  shelf_id text;
  was jsonb;
  became jsonb;
begin
  if tg_op <> 'INSERT' then
    owner := old.user_id;
    shelf_id := old.id;
    was := jsonb_build_object('room', old.room, 'bookcase', old.bookcase, 'shelf', old.shelf, 'photo', old.photo, 'books', old.books);
  end if;
  if tg_op <> 'DELETE' then
    owner := new.user_id;
    shelf_id := new.id;
    became := jsonb_build_object('room', new.room, 'bookcase', new.bookcase, 'shelf', new.shelf, 'photo', new.photo, 'books', new.books);
  end if;
  -- When an account is deleted, its history goes with it.
  if was is distinct from became and exists (select 1 from auth.users u where u.id = owner) then
    insert into public.shelf_changes (owner_id, shelf_id, changed_by, before, after) values (owner, shelf_id, auth.uid(), was, became);
    delete from public.shelf_changes c where c.owner_id = owner and c.changed_at < now() - interval '30 days';
  end if;
  -- A library goes when its last row does.
  if tg_op <> 'INSERT' then
    delete from public.libraries l where l.id = old.library_id
      and not exists (select 1 from public.shelves s where s.library_id = l.id);
  end if;
  return null;
end $$;
create trigger keep_change after insert or update or delete on public.shelves
  for each row execute function private.keep_change();

/* Photos */
-- A photo can't be deleted while a row uses it, or while a change that could be undone needs it.
drop policy "Approved people delete their own photos" on storage.objects;
create policy "Approved people delete their own photos" on storage.objects
  for delete to authenticated
  using (bucket_id = 'shelves' and (storage.foldername(name))[1] = (select auth.uid())::text and (select public.is_approved())
    and not exists (select 1 from public.shelves s where s.photo = objects.name)
    and not exists (select 1 from public.shelf_changes c where objects.name in (c.before ->> 'photo', c.after ->> 'photo')));

-- The caller's photos that nothing has needed for 30 days. The app deletes these, because files can't be deleted from here.
create function public.unused_photos() returns setof text
language sql stable set search_path = '' as $$
  select o.name from storage.objects o
  where o.bucket_id = 'shelves' and (storage.foldername(o.name))[1] = (select auth.uid())::text
    and o.created_at < now() - interval '30 days'
    and not exists (select 1 from public.shelves s where s.photo = o.name)
    and not exists (select 1 from public.shelf_changes c where o.name in (c.before ->> 'photo', c.after ->> 'photo'));
$$;

revoke all on function private.place_shelf(), private.keep_change(), public.unused_photos() from public, anon, authenticated;
grant execute on function public.unused_photos() to authenticated;

/* Check that every row is exactly as it was, and in a library of its owner. If not, everything above is undone. */
do $$
begin
  if exists (
    (select user_id, id, room, bookcase, shelf, photo, books, updated_at from shelves_before
     except select user_id, id, room, bookcase, shelf, photo, books, updated_at from public.shelves)
    union all
    (select user_id, id, room, bookcase, shelf, photo, books, updated_at from public.shelves
     except select user_id, id, room, bookcase, shelf, photo, books, updated_at from shelves_before)
  ) or exists (
    select 1 from public.shelves s join public.libraries l on l.id = s.library_id
    where l.owner_id <> s.user_id or lower(btrim(l.name)) <> lower(btrim(s.room))
  ) or (select count(*) from public.libraries) <> (select count(distinct (user_id, lower(btrim(room)))) from shelves_before)
  then raise exception 'The rows changed. Nothing was saved.';
  end if;
end $$;
