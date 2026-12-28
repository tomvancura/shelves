-- People who can change a library shared with them, and a check that nobody overwrites a change they haven't seen.
-- Safe to paste into the Supabase SQL editor and run once. It runs as one transaction: if anything fails, nothing changes.
-- It deletes nothing, everyone who can look at a library now still only looks, and the app from before it keeps working.
-- The rule on rows stays as it is: only their owner reads or writes them directly. Editors go through save_shelf and remove_shelf.

/* Viewers and editors */
alter table private.library_viewers add column role text not null default 'viewer' check (role in ('viewer', 'editor'));

drop function private.viewable();
create function private.viewable() returns table (library_id uuid, opened_at timestamptz, role text)
language sql stable security definer set search_path = '' as $$
  select v.library_id, v.opened_at, v.role from private.library_viewers v join public.libraries l on l.id = v.library_id
  where public.is_approved() and private.plain_email(v.email) = private.address_of(auth.uid())
    and l.owner_id <> auth.uid() and private.is_approved_account(l.owner_id);
$$;

-- Adding someone who is already there changes nothing. The new last part is optional, so older copies of the app still work.
drop function public.share_library(uuid, text[]);
create function public.share_library(library uuid, emails text[], role text default 'viewer') returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.must_own(library);
  if exists (select 1 from unnest(emails) e where private.plain_email(e) = private.address_of(auth.uid())) then
    raise exception 'That’s your own address.';
  end if;
  perform 1 from public.libraries l where l.id = library for update; -- one at a time, so the count below holds
  insert into private.library_viewers (library_id, email, role)
    select library, lower(btrim(e)), share_library.role from unnest(emails) e on conflict do nothing;
  if (select count(*) from private.library_viewers v where v.library_id = library) > 50 then
    raise exception 'A library can be shared with 50 people at most.';
  end if;
end $$;
create function public.set_role(library uuid, person text, role text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.must_own(library);
  update private.library_viewers v set role = set_role.role where v.library_id = library and private.plain_email(v.email) = private.plain_email(person);
end $$;

create or replace function public.my_sharing() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', l.id, 'room', l.name, 'photos', l.viewers_see_photos, 'people', (
    select coalesce(jsonb_agg(jsonb_build_object('email', v.email, 'role', v.role, 'opened', v.opened_at is not null, 'approved',
        exists (select 1 from private.approved_users a where private.plain_email(a.email) = private.plain_email(v.email)))
      order by v.added_at, v.email), '[]')
    from private.library_viewers v where v.library_id = l.id))), '[]')
  from public.libraries l where l.owner_id = auth.uid() and public.is_approved();
$$;

-- Editors always get the photos. "folder" is where they store new ones, and "version" tells whether a row has changed since.
create or replace function public.shared_with_me() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', l.id, 'room', l.name, 'owner', private.name_of(l.owner_id), 'email', u.email,
      'role', mine.role, 'folder', l.owner_id, 'photos', l.viewers_see_photos or mine.role = 'editor', 'fresh', mine.opened_at is null, 'rows', (
        select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'room', s.room, 'bookcase', s.bookcase, 'shelf', s.shelf,
          'photo', case when l.viewers_see_photos or mine.role = 'editor' then s.photo else '' end, 'books', s.books, 'version', s.updated_at)), '[]')
        from public.shelves s where s.library_id = l.id))
    order by lower(l.name), l.id), '[]')
  from private.viewable() mine join public.libraries l on l.id = mine.library_id join auth.users u on u.id = l.owner_id;
$$;

/* Changing rows */
-- Whose rows the caller is about to change: their own when no library is named, otherwise those of a library they can edit.
create function private.owner_to_edit(library uuid) returns uuid
language plpgsql stable security definer set search_path = '' as $$
declare
  owner uuid;
begin
  if library is null then
    if public.is_approved() then owner := auth.uid(); end if;
  else
    select l.owner_id into owner from private.viewable() mine join public.libraries l on l.id = mine.library_id
      where l.id = library and mine.role = 'editor';
  end if;
  if owner is null then raise exception 'You can no longer change this library.' using errcode = '42501'; end if;
  return owner;
end $$;

-- Finds a row the caller saw earlier, and stops if someone has changed or removed it since.
create function private.row_as_seen(owner uuid, library uuid, id text, seen timestamptz) returns public.shelves
language plpgsql security definer set search_path = '' as $$
declare
  found_row public.shelves;
begin
  select * into found_row from public.shelves s
    where s.user_id = owner and s.id = row_as_seen.id and (library is null or s.library_id = library) for update;
  if found_row.id is null or found_row.updated_at <> seen then
    raise exception 'Someone has changed this row since.' using errcode = 'SH409';
  end if;
  return found_row;
end $$;

-- Saves a row of books. "seen" is the version the caller has, or empty for a row that is new to them.
create function public.save_shelf(library uuid, id text, room text, bookcase int, shelf int, photo text, books jsonb, seen timestamptz) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  owner uuid := private.owner_to_edit(library);
  place text := room;
  old public.shelves;
  saved timestamptz := clock_timestamp();
begin
  if octet_length(books::text) > 1000000 then raise exception 'That’s too much for one row.'; end if;
  if library is not null then
    select l.name into place from public.libraries l where l.id = library for update; -- two people can't add the same row at once
  end if;
  if seen is not null then
    old := private.row_as_seen(owner, library, id, seen);
  elsif exists (select 1 from public.shelves s where s.user_id = owner and ((library is null and s.id = save_shelf.id)
      or (lower(btrim(s.room)) = lower(btrim(place)) and s.bookcase = save_shelf.bookcase and s.shelf = save_shelf.shelf))) then
    raise exception 'Someone has added this row since.' using errcode = 'SH409';
  end if;
  -- An editor can keep a row's photo or use one they stored for this owner. Naming any other would show it to them.
  if library is not null and photo <> '' and photo is distinct from old.photo and not exists (
    select 1 from storage.objects o where o.bucket_id = 'shelves' and o.name = photo
      and o.owner_id = auth.uid()::text and split_part(o.name, '/', 1) = owner::text) then
    raise exception 'That photo can’t be used here.' using errcode = '42501';
  end if;
  if old.id is not null then
    saved := greatest(saved, old.updated_at + interval '1 microsecond');
    update public.shelves s set photo = save_shelf.photo, books = save_shelf.books, updated_at = saved where s.user_id = owner and s.id = old.id;
  else
    old.id := case when library is null then coalesce(id, gen_random_uuid()::text) else gen_random_uuid()::text end;
    insert into public.shelves (user_id, id, room, bookcase, shelf, photo, books, updated_at) values (owner, old.id, place, bookcase, shelf, photo, books, saved);
  end if;
  return jsonb_build_object('id', old.id, 'version', saved);
end $$;

create function public.remove_shelf(library uuid, id text, seen timestamptz) returns void
language plpgsql security definer set search_path = '' as $$
declare
  owner uuid := private.owner_to_edit(library);
  old public.shelves := private.row_as_seen(owner, library, id, seen);
begin
  delete from public.shelves s where s.user_id = owner and s.id = old.id;
end $$;

-- As before, except that a library an editor empties stays, still shared, until its owner ends it.
create or replace function private.keep_change() returns trigger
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
  -- A library goes when its owner removes its last row.
  if tg_op <> 'INSERT' and coalesce(auth.uid(), old.user_id) = old.user_id then
    delete from public.libraries l where l.id = old.library_id
      and not exists (select 1 from public.shelves s where s.library_id = l.id);
  end if;
  return null;
end $$;

-- Ends a library that an editor emptied. One with rows is never touched.
create function public.end_library(library uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.must_own(library);
  delete from public.libraries l where l.id = library and not exists (select 1 from public.shelves s where s.library_id = l.id);
  if not found then raise exception 'This library has rows again.'; end if;
end $$;

-- The caller's recent changes, newest first, with who made each one if it wasn't them.
create function public.my_changes(count int, older_than bigint default null) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'at', c.changed_at, 'before', c.before, 'after', c.after,
      'by', case when c.changed_by <> c.owner_id then coalesce(private.name_of(c.changed_by), 'Someone') end) order by c.id desc), '[]')
  from (select * from public.shelf_changes s where s.owner_id = auth.uid() and s.changed_at > now() - interval '30 days' and public.is_approved()
      and (older_than is null or s.id < older_than) order by s.id desc limit least(count, 100)) c;
$$;

/* Photos */
create or replace function private.may_see_photo(path text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from private.viewable() mine join public.libraries l on l.id = mine.library_id join public.shelves s on s.library_id = l.id
    where (l.viewers_see_photos or mine.role = 'editor') and s.photo = path and split_part(path, '/', 1) = l.owner_id::text);
$$;
-- Editors store photos with the library's owner, who then keeps them.
create function private.may_add_photo(path text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from private.viewable() mine join public.libraries l on l.id = mine.library_id
    where mine.role = 'editor' and split_part(path, '/', 1) = l.owner_id::text);
$$;
create policy "Editors add photos to libraries shared with them" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'shelves' and private.may_add_photo(name));
create policy "Editors see photos they have just added" on storage.objects
  for select to authenticated
  using (bucket_id = 'shelves' and owner_id = (select auth.uid())::text and private.may_add_photo(name));

/* Who may call what: only people who are signed in, and only the functions the app uses. Each of them checks the caller itself. */
revoke all on all functions in schema private from public, anon, authenticated;
grant execute on function private.may_see_photo(text), private.may_add_photo(text) to authenticated; -- for the photo rules. The app can't reach this schema.
revoke all on function public.share_library(uuid, text[], text), public.set_role(uuid, text, text), public.save_shelf(uuid, text, text, int, int, text, jsonb, timestamptz),
  public.remove_shelf(uuid, text, timestamptz), public.end_library(uuid), public.my_changes(int, bigint) from public, anon, authenticated;
grant execute on function public.share_library(uuid, text[], text), public.set_role(uuid, text, text), public.save_shelf(uuid, text, text, int, int, text, jsonb, timestamptz),
  public.remove_shelf(uuid, text, timestamptz), public.end_library(uuid), public.my_changes(int, bigint) to authenticated;
