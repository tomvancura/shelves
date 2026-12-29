-- How many searches Shelves has sent to Google Books each day, shown only to whoever manages Shelves.
-- It adds one table and two functions, and changes and deletes nothing that is there.

-- One line per day with any searches. Google's day starts at midnight Pacific time, so these days do too. Nothing says what was searched for, or by whom.
create table private.google_searches (
  day date primary key default (now() at time zone 'America/Los_Angeles')::date,
  searches int not null default 1 check (searches > 0)
);
alter table private.google_searches enable row level security;

-- Counts one search. Only the server's secret key may call this, so nobody can change the count.
create function public.record_search() returns void
language sql security definer set search_path = '' as $$
  insert into private.google_searches as g default values on conflict (day) do update set searches = g.searches + 1;
$$;

-- Today's count, and the total and busiest day of the last 30, today included.
create function public.search_usage() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare today date := (now() at time zone 'America/Los_Angeles')::date;
begin
  perform private.must_manage();
  return (select jsonb_build_object(
    'since', min(g.day),
    'today', coalesce(sum(g.searches) filter (where g.day = today), 0),
    'month', coalesce(sum(g.searches) filter (where g.day > today - 30), 0),
    'busiest', coalesce(max(g.searches) filter (where g.day > today - 30), 0)
  ) from private.google_searches g);
end $$;

revoke all on function public.record_search(), public.search_usage() from public, anon, authenticated;
grant execute on function public.record_search() to service_role;
grant execute on function public.search_usage() to authenticated;
