-- Lets the books of a photo that was read while the app is closed be looked up too, before the phone is told.
-- It adds one empty column to the "readings" table and two functions, and changes my_reading() to give that column as well. It deletes nothing.

alter table private.readings add column looks jsonb; -- what the catalogues said about each book, in the same order. Nothing for one that is still to be looked up

-- Whether the app hasn't come for the books yet. If it has, it looks them up itself.
create function public.reading_waits(scan uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from private.readings r where r.scan = reading_waits.scan and r.done and not r.seen);
$$;

create function public.save_looks(scan uuid, looks jsonb) returns void
language sql security definer set search_path = '' as $$
  update private.readings r set looks = save_looks.looks where r.scan = save_looks.scan;
$$;

-- As before, with what the catalogues said.
create or replace function public.my_reading(scan uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare r private.readings;
begin
  update private.readings x set seen = x.done where x.scan = my_reading.scan and x.user_id = auth.uid() and public.is_approved() returning * into r;
  return case
    when r.scan is null then jsonb_build_object('state', 'unknown')
    when r.done and r.books is not null then jsonb_build_object('state', 'done', 'books', r.books, 'looks', r.looks)
    when r.done or r.at < now() - interval '3 minutes' then jsonb_build_object('state', 'failed', 'error', coalesce(r.error, 'Reading was cut off.'))
    else jsonb_build_object('state', 'reading') end;
end $$;

revoke all on function public.reading_waits(uuid), public.save_looks(uuid, jsonb) from public, anon, authenticated;
grant execute on function public.reading_waits(uuid), public.save_looks(uuid, jsonb) to service_role;
