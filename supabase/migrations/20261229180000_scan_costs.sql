-- What each photo reading cost and who asked for it, shown only to whoever manages Shelves.
-- It adds one table and two functions, and changes and deletes nothing that is there.

-- One line per answer from Claude, written by the read-spines function. A line outlives the account, so that totals stay right.
create table private.scan_costs (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  user_id uuid references auth.users (id) on delete set null,
  kind text not null check (kind in ('row', 'split')), -- a photo of a row, or spines cut from one and read again
  books int check (books >= 0), -- nothing if the answer couldn't be used. It is charged all the same
  model text not null,
  input_tokens int not null check (input_tokens >= 0),
  output_tokens int not null check (output_tokens >= 0),
  dollars numeric(12, 6) check (dollars >= 0) -- at the price of the day, or nothing if the function doesn't know the model's price
);
create index scan_costs_user on private.scan_costs (user_id);
alter table private.scan_costs enable row level security;

-- Only the server's secret key may call this, so nobody can write costs of their own.
create function public.record_scan(person uuid, kind text, books int, model text, input_tokens int, output_tokens int, dollars numeric) returns void
language sql security definer set search_path = '' as $$
  insert into private.scan_costs (user_id, kind, books, model, input_tokens, output_tokens, dollars)
  values (person, kind, books, model, input_tokens, output_tokens, dollars);
$$;

-- Totals for each person, most spent first, and the latest scans, newest first.
create function public.scan_costs(count int, older_than bigint default null) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.must_manage();
  return jsonb_build_object(
    'since', (select min(c.at) from private.scan_costs c),
    'unpriced', (select count(*) from private.scan_costs c where c.dollars is null),
    'people', (select coalesce(jsonb_agg(jsonb_build_object('name', private.name_of(p.user_id), 'email', (select u.email from auth.users u where u.id = p.user_id),
        'month', p.month, 'month_scans', p.month_scans, 'total', p.total, 'scans', p.scans) order by p.total desc, p.user_id), '[]') from (
      select c.user_id, coalesce(sum(c.dollars), 0) as total, count(*) as scans,
        coalesce(sum(c.dollars) filter (where c.at > now() - interval '30 days'), 0) as month,
        count(*) filter (where c.at > now() - interval '30 days') as month_scans
      from private.scan_costs c group by c.user_id) p),
    'scans', (select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'at', s.at, 'by', private.name_of(s.user_id), 'kind', s.kind, 'books', s.books, 'dollars', s.dollars)
        order by s.id desc), '[]') from (
      select * from private.scan_costs c where older_than is null or c.id < older_than
      order by c.id desc limit least(greatest(scan_costs.count, 0), 100)) s));
end $$;

revoke all on function public.record_scan(uuid, text, int, text, int, int, numeric), public.scan_costs(int, bigint) from public, anon, authenticated;
grant execute on function public.record_scan(uuid, text, int, text, int, int, numeric) to service_role;
grant execute on function public.scan_costs(int, bigint) to authenticated;
