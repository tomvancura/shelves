-- Lets a photo be read while the app is closed, and a phone be told when that is done.
-- It adds two tables and seven functions, and changes nothing that is there. It deletes nothing when it runs.
-- Later, the new functions delete from the new "readings" table only: a reading that is cancelled, and a person's readings older than 7 days.

-- One line per photo of a row that the read-spines function is reading or has read, until the app has the books.
create table private.readings (
  scan uuid primary key, -- made up by the app, so that it can ask again after being closed
  user_id uuid not null references auth.users (id) on delete cascade,
  at timestamptz not null default now(),
  done boolean not null default false,
  books jsonb, -- as Claude read them, or else what went wrong
  error text,
  seen boolean not null default false, -- the app has the answer, so nobody needs to be told
  push jsonb -- where to send the notification, if the person wants one
);
create index readings_user on private.readings (user_id);
alter table private.readings enable row level security;

-- The one pair of keys that notifications are signed with. The function makes it the first time. They can't open anything else.
create table private.push_keys (
  single boolean primary key default true check (single),
  public text not null,
  private jsonb not null
);
alter table private.push_keys enable row level security;

/* For the read-spines function, with the server's secret key */
-- Says whether this is a new reading. The app sends a photo again if it can't tell whether it arrived, and it must be read only once.
create function public.begin_reading(person uuid, scan uuid, push jsonb) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  delete from private.readings r where r.user_id = person and r.at < now() - interval '7 days';
  insert into private.readings (scan, user_id, push) values (begin_reading.scan, person, begin_reading.push) on conflict do nothing;
  return found;
end $$;

create function public.finish_reading(scan uuid, books jsonb, error text) returns void
language sql security definer set search_path = '' as $$
  update private.readings r set done = true, books = finish_reading.books, error = finish_reading.error where r.scan = finish_reading.scan;
$$;

-- Where to send the notification, or nothing if it isn't wanted or needed.
create function public.reading_to_notify(scan uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select r.push from private.readings r where r.scan = reading_to_notify.scan and r.done and not r.seen;
$$;

-- Keeps the first pair it is ever given, and always answers with that one.
create function public.push_keys(made jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  insert into private.push_keys (public, private) values (made ->> 'public', made -> 'private') on conflict do nothing;
  return (select jsonb_build_object('public', k.public, 'private', k.private) from private.push_keys k);
end $$;

/* For the app. Each person reaches only their own readings. */
-- How a reading is going. One with no answer after three minutes was cut off, as the function can't run that long.
create function public.my_reading(scan uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare r private.readings;
begin
  update private.readings x set seen = x.done where x.scan = my_reading.scan and x.user_id = auth.uid() and public.is_approved() returning * into r;
  return case
    when r.scan is null then jsonb_build_object('state', 'unknown')
    when r.done and r.books is not null then jsonb_build_object('state', 'done', 'books', r.books)
    when r.done or r.at < now() - interval '3 minutes' then jsonb_build_object('state', 'failed', 'error', coalesce(r.error, 'Reading was cut off.'))
    else jsonb_build_object('state', 'reading') end;
end $$;

-- Asks for a notification when it is done. With nothing, gives only the public key, which a phone needs to agree to them.
create function public.notify_reading(scan uuid default null, push jsonb default null) returns text
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_approved() then return null; end if;
  update private.readings r set push = notify_reading.push where r.scan = notify_reading.scan and r.user_id = auth.uid();
  return (select k.public from private.push_keys k);
end $$;

create function public.cancel_reading(scan uuid) returns void
language sql security definer set search_path = '' as $$
  delete from private.readings r where r.scan = cancel_reading.scan and r.user_id = auth.uid();
$$;

revoke all on function public.begin_reading(uuid, uuid, jsonb), public.finish_reading(uuid, jsonb, text), public.reading_to_notify(uuid), public.push_keys(jsonb),
  public.my_reading(uuid), public.notify_reading(uuid, jsonb), public.cancel_reading(uuid) from public, anon, authenticated;
grant execute on function public.begin_reading(uuid, uuid, jsonb), public.finish_reading(uuid, jsonb, text), public.reading_to_notify(uuid), public.push_keys(jsonb) to service_role;
grant execute on function public.my_reading(uuid), public.notify_reading(uuid, jsonb), public.cancel_reading(uuid) to authenticated;
