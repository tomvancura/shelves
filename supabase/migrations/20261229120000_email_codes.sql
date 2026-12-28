-- Signing in with a code sent by email, for people without a Google account. The approved list still decides who gets in.
-- Safe to paste into the Supabase SQL editor and run once. It runs as one transaction: if anything fails, nothing changes.
-- It changes no rows, tables or rules, only the functions that say who someone is. Google sign-in works as before.

/* Who someone is */
-- The address an account has proved is its own, or nothing. As before, Google counts while the account still has the address Google confirmed.
-- An address confirmed by email counts too, unless the account ever asked to change it: then someone could be talked into
-- confirming their address for another person's account. The app never changes addresses.
create or replace function private.address_of(account uuid) returns text
language sql stable security definer set search_path = '' as $$
  select private.plain_email(u.email) from auth.users u join auth.identities i on i.user_id = u.id
  where u.id = account and lower(i.identity_data ->> 'email') = lower(u.email)
    and (i.provider = 'google' or (i.provider = 'email' and u.email_confirmed_at is not null and u.email_change_sent_at is null))
  limit 1;
$$;

-- True when the caller signed in with Google or an emailed code. Supabase accepts passwords too, but they never count here:
-- if its email confirmation were ever switched off, anyone could set one for an address that isn't theirs.
create function private.proved_address() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(auth.jwt() -> 'amr' @> '[{"method": "oauth"}]' or auth.jwt() -> 'amr' @> '[{"method": "otp"}]', false);
$$;
create or replace function public.is_approved() returns boolean
language sql stable security definer set search_path = '' as $$
  select private.proved_address() and private.is_approved_account(auth.uid());
$$;
create or replace function public.my_access() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('access', case
    when public.is_approved() then 'approved'
    when private.proved_address()
      and exists (select 1 from private.library_viewers v where private.plain_email(v.email) = private.address_of(auth.uid())) then 'waiting'
    else 'no' end, 'manages', private.manages());
$$;

/* What someone is called */
-- The name on their Google account, if they have one. A name given any other way could be anyone's.
create function private.google_name(account uuid) returns text
language sql stable security definer set search_path = '' as $$
  select left(coalesce(nullif(btrim(i.identity_data ->> 'full_name'), ''), nullif(btrim(i.identity_data ->> 'name'), '')), 80)
  from auth.identities i where i.user_id = account and i.provider = 'google' limit 1;
$$;
-- For people they share with, who see their address anyway.
create or replace function private.name_of(account uuid) returns text
language sql stable security definer set search_path = '' as $$
  select coalesce(private.google_name(u.id), left(u.email, 80)) from auth.users u where u.id = account;
$$;

-- As before, but without a Google name the owner has to type one before making a library public. Visitors never see an address.
create or replace function public.my_sharing() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', l.id, 'room', l.name, 'photos', l.viewers_see_photos,
    'link', k.link, 'name', coalesce(k.shown_as, private.google_name(l.owner_id), ''), 'people', (
      select coalesce(jsonb_agg(jsonb_build_object('email', v.email, 'role', v.role, 'opened', v.opened_at is not null, 'kept', v.from_link, 'approved',
          exists (select 1 from private.approved_users a where private.plain_email(a.email) = private.plain_email(v.email)))
        order by v.added_at, v.email), '[]')
      from private.library_viewers v where v.library_id = l.id))), '[]')
  from public.libraries l left join private.library_links k on k.library_id = l.id where l.owner_id = auth.uid() and public.is_approved();
$$;
create or replace function public.public_library(link text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('room', l.name, 'owner', coalesce(k.shown_as, private.google_name(l.owner_id), 'Someone'),
    'mine', coalesce(l.owner_id = auth.uid() or l.id in (select v.library_id from private.viewable() v), false), 'rows', (
      select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'room', s.room, 'bookcase', s.bookcase, 'shelf', s.shelf, 'photo', '', 'books', s.books)), '[]')
      from public.shelves s where s.library_id = l.id))
  from private.library_links k join public.libraries l on l.id = k.library_id
  where k.link = public_library.link and private.is_approved_account(l.owner_id);
$$;

revoke all on function private.proved_address(), private.google_name(uuid) from public, anon, authenticated;

/* Check that everyone who could sign in still can. If not, everything above is undone. */
do $$
begin
  if exists (
    select 1 from auth.identities i join auth.users u on u.id = i.user_id join private.approved_users a on private.plain_email(a.email) = private.plain_email(u.email)
    where i.provider = 'google' and lower(i.identity_data ->> 'email') = lower(u.email) and not private.is_approved_account(u.id)
  ) then raise exception 'Someone approved would be locked out. Nothing was saved.';
  end if;
end $$;
