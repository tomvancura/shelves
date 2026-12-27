-- Shelf Finder: tables, access rules and photo storage.
-- Safe to paste into the Supabase SQL editor and run once.

create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

-- Who may use the app. Add people with:
--   insert into private.approved_users (email) values ('name@example.com');
create table private.approved_users (
  email text primary key check (email = lower(email)),
  added_at timestamptz not null default now()
);

-- One line per person per day, to cap Claude API spending.
create table private.scan_usage (
  user_id uuid not null references auth.users (id) on delete cascade,
  day date not null default current_date,
  scans int not null default 0,
  primary key (user_id, day)
);

-- True when the caller signed in with Google and their address is approved.
-- Checked on every request, so removing someone takes effect immediately.
create function public.is_approved() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(auth.jwt() -> 'app_metadata' ->> 'provider' = 'google', false)
     and exists (
       select 1 from private.approved_users a
       where a.email = lower(auth.jwt() ->> 'email')
     );
$$;

-- Called by the read-spines function before it spends any money.
create function public.take_scan() returns text
language plpgsql security definer set search_path = '' as $$
declare
  daily_limit constant int := 100;
  used int;
begin
  if auth.uid() is null or not public.is_approved() then
    return 'not_approved';
  end if;
  insert into private.scan_usage as u (user_id, scans) values (auth.uid(), 1)
  on conflict (user_id, day) do update set scans = u.scans + 1
    where u.scans < daily_limit
  returning u.scans into used;
  return case when used is null then 'limit' else 'ok' end;
end $$;

revoke all on function public.is_approved(), public.take_scan() from public, anon;
grant execute on function public.is_approved(), public.take_scan() to authenticated;

-- One line per row of books. "books" is the ordered list, left to right.
create table public.shelves (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  id text not null,
  room text not null,
  bookcase int not null check (bookcase > 0),
  shelf int not null check (shelf > 0),
  photo text not null default '',
  books jsonb not null default '[]' check (jsonb_typeof(books) = 'array'),
  updated_at timestamptz not null default now(),
  primary key (user_id, id)
);
alter table public.shelves enable row level security;
revoke all on public.shelves from anon, authenticated;
grant select, insert, update, delete on public.shelves to authenticated;

create policy "Approved people manage their own rows" on public.shelves
  for all to authenticated
  using (user_id = (select auth.uid()) and (select public.is_approved()))
  with check (user_id = (select auth.uid()) and (select public.is_approved()));

-- Private photo storage: each person has a folder named after their user id.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('shelves', 'shelves', false, 5242880, array['image/jpeg']);

create policy "Approved people read their own photos" on storage.objects
  for select to authenticated
  using (bucket_id = 'shelves' and (storage.foldername(name))[1] = (select auth.uid())::text and (select public.is_approved()));
create policy "Approved people add their own photos" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'shelves' and (storage.foldername(name))[1] = (select auth.uid())::text and (select public.is_approved()));
create policy "Approved people delete their own photos" on storage.objects
  for delete to authenticated
  using (bucket_id = 'shelves' and (storage.foldername(name))[1] = (select auth.uid())::text and (select public.is_approved()));
