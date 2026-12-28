-- Public links: anyone who has a library's link can look at it without signing in, and approved people can keep it in their own Shelves.
-- Safe to paste into the Supabase SQL editor and run once. It runs as one transaction: if anything fails, nothing changes.
-- It deletes nothing and makes nothing public, and the app from before it keeps working. The rules on rows and photos stay as they are:
-- a visitor only reaches public_library(), which gives the books of one library and the name its owner chose. Never photos or addresses.

/* A library is public while it has a link */
create table private.library_links (
  library_id uuid primary key references public.libraries (id) on delete cascade,
  link text not null unique default replace(gen_random_uuid()::text, '-', ''), -- 122 random bits, so it can't be guessed
  shown_as text check (length(shown_as) between 1 and 80), -- what visitors see as the owner's name, or nothing for their Google name
  created_at timestamptz not null default now()
);
alter table private.library_links enable row level security;
revoke all on private.library_links from public, anon, authenticated;

-- People who kept a library from its link are viewers until the link ends, and never see its photos.
alter table private.library_viewers add column from_link boolean not null default false;

drop function private.viewable();
create function private.viewable() returns table (library_id uuid, opened_at timestamptz, role text, photos boolean)
language sql stable security definer set search_path = '' as $$
  select v.library_id, v.opened_at, v.role, v.role = 'editor' or (l.viewers_see_photos and not v.from_link)
  from private.library_viewers v join public.libraries l on l.id = v.library_id
  where public.is_approved() and private.plain_email(v.email) = private.address_of(auth.uid())
    and l.owner_id <> auth.uid() and private.is_approved_account(l.owner_id);
$$;
create or replace function public.shared_with_me() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', l.id, 'room', l.name, 'owner', private.name_of(l.owner_id), 'email', u.email,
      'role', mine.role, 'folder', l.owner_id, 'photos', mine.photos, 'fresh', mine.opened_at is null, 'rows', (
        select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'room', s.room, 'bookcase', s.bookcase, 'shelf', s.shelf,
          'photo', case when mine.photos then s.photo else '' end, 'books', s.books, 'version', s.updated_at)), '[]')
        from public.shelves s where s.library_id = l.id))
    order by lower(l.name), l.id), '[]')
  from private.viewable() mine join public.libraries l on l.id = mine.library_id join auth.users u on u.id = l.owner_id;
$$;
create or replace function private.may_see_photo(path text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from private.viewable() mine join public.libraries l on l.id = mine.library_id join public.shelves s on s.library_id = l.id
    where mine.photos and s.photo = path and split_part(path, '/', 1) = l.owner_id::text);
$$;

/* For the owner */
create or replace function public.my_sharing() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', l.id, 'room', l.name, 'photos', l.viewers_see_photos,
    'link', k.link, 'name', coalesce(k.shown_as, private.name_of(l.owner_id)), 'people', (
      select coalesce(jsonb_agg(jsonb_build_object('email', v.email, 'role', v.role, 'opened', v.opened_at is not null, 'kept', v.from_link, 'approved',
          exists (select 1 from private.approved_users a where private.plain_email(a.email) = private.plain_email(v.email)))
        order by v.added_at, v.email), '[]')
      from private.library_viewers v where v.library_id = l.id))), '[]')
  from public.libraries l left join private.library_links k on k.library_id = l.id where l.owner_id = auth.uid() and public.is_approved();
$$;

-- Makes a library public. If it already is, this changes the name that visitors see and keeps the link.
create function public.publish_library(library uuid, shown_as text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.must_own(library);
  insert into private.library_links as k (library_id, shown_as) values (library, left(nullif(btrim(publish_library.shown_as), ''), 80))
    on conflict (library_id) do update set shown_as = excluded.shown_as;
end $$;
-- Ends a library's link, for those who kept the library from it too. People added by email stay. With "renew", a new link takes its place.
create function public.end_link(library uuid, renew boolean default false) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.must_own(library);
  if renew then update private.library_links k set link = default, created_at = now() where k.library_id = library;
  else delete from private.library_links k where k.library_id = library;
  end if;
  delete from private.library_viewers v where v.library_id = library and v.from_link;
end $$;

-- As before, and making a library private ends its link too.
create or replace function public.stop_sharing(library uuid, person text default null) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.must_own(library);
  if person is null then
    delete from private.library_links k where k.library_id = library; -- first, so nobody can keep it meanwhile
    update public.libraries l set viewers_see_photos = false where l.id = library;
  end if;
  delete from private.library_viewers v where v.library_id = library and (person is null or private.plain_email(v.email) = private.plain_email(person));
end $$;
-- As before, and adding someone who had kept the library from its link makes them one of the people added by email.
create or replace function public.share_library(library uuid, emails text[], role text default 'viewer') returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.must_own(library);
  if exists (select 1 from unnest(emails) e where private.plain_email(e) = private.address_of(auth.uid())) then
    raise exception 'That’s your own address.';
  end if;
  perform 1 from public.libraries l where l.id = library for update; -- one at a time, so the count below holds
  update private.library_viewers v set role = share_library.role, from_link = false
    where v.library_id = library and v.from_link and private.plain_email(v.email) in (select private.plain_email(e) from unnest(emails) e);
  insert into private.library_viewers (library_id, email, role)
    select library, lower(btrim(e)), share_library.role from unnest(emails) e on conflict do nothing;
  if (select count(*) from private.library_viewers v where v.library_id = library) > 50 then
    raise exception 'A library can be shared with 50 people at most.';
  end if;
end $$;
create or replace function public.set_role(library uuid, person text, role text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.must_own(library);
  update private.library_viewers v set role = set_role.role, from_link = false where v.library_id = library and private.plain_email(v.email) = private.plain_email(person);
end $$;

/* For whoever has the link */
-- The library behind a link, or nothing if the link has ended. This is the only function that works without signing in.
create function public.public_library(link text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('room', l.name, 'owner', coalesce(k.shown_as, private.name_of(l.owner_id)),
    'mine', coalesce(l.owner_id = auth.uid() or l.id in (select v.library_id from private.viewable() v), false), 'rows', (
      select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'room', s.room, 'bookcase', s.bookcase, 'shelf', s.shelf, 'photo', '', 'books', s.books)), '[]')
      from public.shelves s where s.library_id = l.id))
  from private.library_links k join public.libraries l on l.id = k.library_id
  where k.link = public_library.link and private.is_approved_account(l.owner_id);
$$;

-- Keeps the library behind a link in the caller's own Shelves. Only approved people can. Gives the library's id.
create function public.keep_library(link text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  found_id uuid;
  owner uuid;
begin
  if not public.is_approved() then raise exception 'Only people approved for Shelves can keep a library.' using errcode = '42501'; end if;
  select l.id, l.owner_id into found_id, owner from private.library_links k join public.libraries l on l.id = k.library_id
    where k.link = keep_library.link and private.is_approved_account(l.owner_id) for update; -- waits for the owner, if they are ending it
  if found_id is null then raise exception 'This link has stopped working.'; end if;
  if owner <> auth.uid() then
    insert into private.library_viewers (library_id, email, opened_at, from_link)
      select found_id, lower(u.email), now(), true from auth.users u where u.id = auth.uid() on conflict do nothing;
    if (select count(*) from private.library_viewers v where v.library_id = found_id) > 50 then
      raise exception 'This library is already kept by as many people as it can be.';
    end if;
  end if;
  return found_id;
end $$;

/* Who may call what */
revoke all on all functions in schema private from public, anon, authenticated;
grant execute on function private.may_see_photo(text), private.may_add_photo(text) to authenticated; -- for the photo rules. The app can't reach this schema.
revoke all on function public.publish_library(uuid, text), public.end_link(uuid, boolean), public.public_library(text), public.keep_library(text) from public, anon, authenticated;
grant execute on function public.publish_library(uuid, text), public.end_link(uuid, boolean), public.public_library(text), public.keep_library(text) to authenticated;
grant execute on function public.public_library(text) to anon; -- visitors, who haven't signed in
