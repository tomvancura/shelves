-- Where each person has put their rooms and bookshelves on the floor plan. One plan a person, which only they can see or change:
-- someone a library is shared with arranges their own. It only adds a table. Nothing that is there is changed or removed.
create table public.floor_plans (
  user_id uuid primary key default auth.uid() references auth.users on delete cascade,
  plan jsonb not null check (jsonb_typeof(plan) = 'object' and length(plan::text) < 200000), -- by library id: see src/plan.ts
  updated_at timestamptz not null default now()
);
alter table public.floor_plans enable row level security;
revoke all on public.floor_plans from anon, authenticated;
grant select, insert, update on public.floor_plans to authenticated;
create policy "Approved people manage their own floor plan" on public.floor_plans
  for all to authenticated
  using (user_id = (select auth.uid()) and (select public.is_approved()))
  with check (user_id = (select auth.uid()) and (select public.is_approved()));
