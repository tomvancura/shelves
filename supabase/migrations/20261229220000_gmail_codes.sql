-- Lets people with a Gmail address sign in with an emailed code too. Gmail ignores dots, but Supabase makes a separate account for
-- each way of writing an address. So someone who signs in to an empty account is told if their libraries are in another of theirs.
-- It changes no rows, tables or rules. "my_access" answers as before, except to them.

-- The address of the account that has the caller's libraries, if the one they are signed in to has none. Only accounts whose address
-- is the same but for its dots count, and both must be proved, so it never tells anyone about another person.
create function private.libraries_under() returns text
language sql stable security definer set search_path = '' as $$
  select u.email from auth.users u join public.libraries l on l.owner_id = u.id
  where public.is_approved() and u.id <> auth.uid()
    and private.plain_email(u.email) = private.address_of(auth.uid()) and private.address_of(u.id) = private.address_of(auth.uid())
    and not exists (select 1 from public.libraries mine where mine.owner_id = auth.uid())
  order by l.created_at limit 1;
$$;
revoke all on function private.libraries_under() from public, anon, authenticated;

create or replace function public.my_access() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_strip_nulls(jsonb_build_object('access', case
    when public.is_approved() then 'approved'
    when private.proved_address()
      and exists (select 1 from private.library_viewers v where private.plain_email(v.email) = private.address_of(auth.uid())) then 'waiting'
    else 'no' end, 'manages', private.manages(), 'under', private.libraries_under()));
$$;
