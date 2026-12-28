-- Sharing a library with people who can look at it, and approving people inside the app.
-- Safe to paste into the Supabase SQL editor and run once. It runs as one transaction: if anything fails, nothing changes.
-- It deletes nothing, shares nothing, and leaves the rule on rows as it is: only their owner reads or writes them directly.
-- Everyone else goes through the functions below, which check what they may do every time.

/* Who someone is */
-- One way of writing each address. Capitals never matter, and Gmail ignores dots.
create function private.plain_email(email text) returns text
language sql immutable set search_path = '' as $$
  select case when split_part(e, '@', 2) in ('gmail.com', 'googlemail.com')
    then replace(split_part(e, '@', 1), '.', '') || '@gmail.com' else e end
  from (select lower(btrim(email)) as e) as written;
$$;

-- The address Google confirmed for an account, or nothing if the account has since been given another one.
create function private.address_of(account uuid) returns text
language sql stable security definer set search_path = '' as $$
  select private.plain_email(u.email) from auth.users u join auth.identities i on i.user_id = u.id
  where u.id = account and i.provider = 'google' and lower(i.identity_data ->> 'email') = lower(u.email)
  limit 1;
$$;
create function private.name_of(account uuid) returns text
language sql stable security definer set search_path = '' as $$
  select left(coalesce(nullif(btrim(i.identity_data ->> 'full_name'), ''), nullif(btrim(i.identity_data ->> 'name'), ''), i.identity_data ->> 'email'), 80)
  from auth.identities i where i.user_id = account and i.provider = 'google' limit 1;
$$;

/* Approving people */
create unique index approved_users_plain on private.approved_users (private.plain_email(email));
alter table private.approved_users add column manages boolean not null default false; -- may approve others
update private.approved_users set manages = true where (select count(*) from private.approved_users) = 1;

-- People who were declined, or removed later. Inviting them again doesn't ask again.
create table private.declined_users (
  email text primary key check (email = private.plain_email(email)),
  declined_at timestamptz not null default now()
);
alter table private.declined_users enable row level security;

create function private.is_approved_account(account uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from private.approved_users a where private.plain_email(a.email) = private.address_of(account));
$$;
-- As before, but the address must also be the one Google confirmed.
create or replace function public.is_approved() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(auth.jwt() -> 'app_metadata' ->> 'provider' = 'google', false) and private.is_approved_account(auth.uid());
$$;
create function private.manages() returns boolean
language sql stable security definer set search_path = '' as $$
  select public.is_approved() and exists (
    select 1 from private.approved_users a where a.manages and private.plain_email(a.email) = private.address_of(auth.uid()));
$$;

/* Sharing */
-- Whoever signs in with this address may look at this library. It goes when the library does.
create table private.library_viewers (
  library_id uuid not null references public.libraries (id) on delete cascade,
  email text not null check (email = lower(btrim(email)) and email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' and length(email) <= 254),
  added_at timestamptz not null default now(),
  opened_at timestamptz
);
create unique index library_viewers_person on private.library_viewers (library_id, private.plain_email(email));
create index library_viewers_email on private.library_viewers (private.plain_email(email));
alter table private.library_viewers enable row level security;
alter table public.libraries add column viewers_see_photos boolean not null default false;

-- Stops anyone who isn't the library's approved owner.
create function private.must_own(library uuid) returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_approved() or not exists (select 1 from public.libraries l where l.id = library and l.owner_id = auth.uid()) then
    raise exception 'This library isn’t yours to share.' using errcode = '42501';
  end if;
end $$;
create function private.must_manage() returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.manages() then raise exception 'Only the person who runs Shelves can do this.' using errcode = '42501'; end if;
end $$;

-- What the caller may do: "approved", "waiting" if someone has invited them, or "no".
create function public.my_access() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('access', case
    when public.is_approved() then 'approved'
    when coalesce(auth.jwt() -> 'app_metadata' ->> 'provider' = 'google', false)
      and exists (select 1 from private.library_viewers v where private.plain_email(v.email) = private.address_of(auth.uid())) then 'waiting'
    else 'no' end, 'manages', private.manages());
$$;

-- The caller's own libraries, and who may look at each.
create function public.my_sharing() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', l.id, 'room', l.name, 'photos', l.viewers_see_photos, 'people', (
    select coalesce(jsonb_agg(jsonb_build_object('email', v.email, 'opened', v.opened_at is not null, 'approved',
        exists (select 1 from private.approved_users a where private.plain_email(a.email) = private.plain_email(v.email)))
      order by v.added_at, v.email), '[]')
    from private.library_viewers v where v.library_id = l.id))), '[]')
  from public.libraries l where l.owner_id = auth.uid() and public.is_approved();
$$;

create function public.share_library(library uuid, emails text[]) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.must_own(library);
  if exists (select 1 from unnest(emails) e where private.plain_email(e) = private.address_of(auth.uid())) then
    raise exception 'That’s your own address.';
  end if;
  perform 1 from public.libraries l where l.id = library for update; -- one at a time, so the count below holds
  insert into private.library_viewers (library_id, email)
    select library, lower(btrim(e)) from unnest(emails) e on conflict do nothing;
  if (select count(*) from private.library_viewers v where v.library_id = library) > 50 then
    raise exception 'A library can be shared with 50 people at most.';
  end if;
end $$;

-- Takes one person off, or everyone when no address is given.
create function public.stop_sharing(library uuid, person text default null) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.must_own(library);
  delete from private.library_viewers v where v.library_id = library and (person is null or private.plain_email(v.email) = private.plain_email(person));
  if person is null then update public.libraries l set viewers_see_photos = false where l.id = library; end if;
end $$;

create function public.show_photos(library uuid, shown boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.must_own(library);
  update public.libraries l set viewers_see_photos = shown where l.id = library;
end $$;

/* Looking */
-- The libraries the caller may look at. Both sides have to be approved.
create function private.viewable() returns table (library_id uuid, opened_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select v.library_id, v.opened_at from private.library_viewers v join public.libraries l on l.id = v.library_id
  where public.is_approved() and private.plain_email(v.email) = private.address_of(auth.uid())
    and l.owner_id <> auth.uid() and private.is_approved_account(l.owner_id);
$$;

create function public.shared_with_me() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', l.id, 'owner', private.name_of(l.owner_id), 'email', u.email,
      'photos', l.viewers_see_photos, 'fresh', mine.opened_at is null, 'rows', (
        select jsonb_agg(jsonb_build_object('id', s.id, 'room', s.room, 'bookcase', s.bookcase, 'shelf', s.shelf,
          'photo', case when l.viewers_see_photos then s.photo else '' end, 'books', s.books))
        from public.shelves s where s.library_id = l.id))
    order by lower(l.name), l.id), '[]')
  from private.viewable() mine join public.libraries l on l.id = mine.library_id join auth.users u on u.id = l.owner_id;
$$;

-- Remembers that the caller has opened a library shared with them.
create function public.opened_library(library uuid) returns void
language sql security definer set search_path = '' as $$
  update private.library_viewers v set opened_at = now()
  where v.library_id = library and v.opened_at is null and private.plain_email(v.email) = private.address_of(auth.uid())
    and library in (select mine.library_id from private.viewable() mine);
$$;
-- Takes the caller off a library shared with them. Its owner can add them again.
create function public.leave_library(library uuid) returns void
language sql security definer set search_path = '' as $$
  delete from private.library_viewers v
  where v.library_id = library and public.is_approved() and private.plain_email(v.email) = private.address_of(auth.uid());
$$;

-- Photos of the rows the caller may look at, where the owner has switched that on. A row only counts for its owner's photos.
create function private.may_see_photo(path text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from private.viewable() mine join public.libraries l on l.id = mine.library_id join public.shelves s on s.library_id = l.id
    where l.viewers_see_photos and s.photo = path and split_part(path, '/', 1) = l.owner_id::text);
$$;
create policy "People see photos of libraries shared with them" on storage.objects
  for select to authenticated
  using (bucket_id = 'shelves' and (storage.foldername(name))[1] <> (select auth.uid())::text and private.may_see_photo(name));

/* The People page */
create function public.people() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.must_manage();
  return jsonb_build_object(
    'waiting', (select coalesce(jsonb_agg(jsonb_build_object('email', w.email, 'by', w.by, 'yours', w.yours) order by w.email), '[]') from (
      select min(v.email) as email, string_agg(distinct private.name_of(l.owner_id), ', ') as by, bool_and(l.owner_id = auth.uid()) as yours
      from private.library_viewers v join public.libraries l on l.id = v.library_id
      where private.is_approved_account(l.owner_id)
        and not exists (select 1 from private.approved_users a where private.plain_email(a.email) = private.plain_email(v.email))
        and not exists (select 1 from private.declined_users d where d.email = private.plain_email(v.email))
      group by private.plain_email(v.email)) w),
    'approved', (select jsonb_agg(jsonb_build_object('email', a.email, 'manages', a.manages) order by a.manages desc, a.email) from private.approved_users a),
    'declined', (select coalesce(jsonb_agg(d.email order by d.email), '[]') from private.declined_users d));
end $$;

-- Lets someone in, or keeps them out. Nobody's books are deleted.
create function public.approve_person(person text, approved boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.must_manage();
  if approved then
    delete from private.declined_users d where d.email = private.plain_email(person);
    insert into private.approved_users (email) values (lower(btrim(person))) on conflict do nothing;
  elsif exists (select 1 from private.approved_users a where a.manages and private.plain_email(a.email) = private.plain_email(person)) then
    raise exception 'The person who runs Shelves can’t be removed.';
  else
    delete from private.approved_users a where private.plain_email(a.email) = private.plain_email(person);
    insert into private.declined_users (email) values (private.plain_email(person)) on conflict do nothing;
  end if;
end $$;

/* Who may call what: only people who are signed in, and only the functions the app uses. Each of them checks the caller itself. */
revoke all on all functions in schema private from public, anon, authenticated;
revoke all on function public.my_access(), public.my_sharing(), public.share_library(uuid, text[]), public.stop_sharing(uuid, text), public.show_photos(uuid, boolean),
  public.shared_with_me(), public.opened_library(uuid), public.leave_library(uuid), public.people(), public.approve_person(text, boolean) from public, anon, authenticated;
grant execute on function public.my_access(), public.my_sharing(), public.share_library(uuid, text[]), public.stop_sharing(uuid, text), public.show_photos(uuid, boolean),
  public.shared_with_me(), public.opened_library(uuid), public.leave_library(uuid), public.people(), public.approve_person(text, boolean) to authenticated;
grant execute on function private.may_see_photo(text) to authenticated; -- for the photo rule. The app can't reach this schema.

/* Check that everyone who could sign in still can. If not, everything above is undone. */
do $$
begin
  if exists (
    select 1 from auth.users u join private.approved_users a on a.email = lower(u.email)
    where u.raw_app_meta_data ->> 'provider' = 'google' and not private.is_approved_account(u.id)
  ) then raise exception 'Someone approved would be locked out. Nothing was saved.';
  end if;
end $$;
