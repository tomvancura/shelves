-- Books can now be checked out, which is stored with each book as "out": when, and by whom. This keeps that name from people who only
-- have a library's public link. They still see that a book is out, and since when.
-- It changes two functions that only read, and no rows, tables or access rules. The app from before it keeps working.

create function private.without_borrowers(books jsonb) returns jsonb
language sql immutable set search_path = '' as $$
  select coalesce(jsonb_agg(case when jsonb_typeof(b.book -> 'out') = 'object' then jsonb_set(b.book, '{out}', (b.book -> 'out') - 'by') else b.book end order by b.place), '[]')
  from jsonb_array_elements(books) with ordinality as b (book, place);
$$;
revoke all on function private.without_borrowers(jsonb) from public, anon, authenticated;

-- As before, without the names of who has a book.
create or replace function public.public_library(link text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('room', l.name, 'owner', coalesce(k.shown_as, private.google_name(l.owner_id), 'Someone'),
    'mine', coalesce(l.owner_id = auth.uid() or l.id in (select v.library_id from private.viewable() v), false), 'rows', (
      select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'room', s.room, 'bookcase', s.bookcase, 'shelf', s.shelf, 'photo', '', 'books', private.without_borrowers(s.books))), '[]')
      from public.shelves s where s.library_id = l.id))
  from private.library_links k join public.libraries l on l.id = k.library_id
  where k.link = public_library.link and private.is_approved_account(l.owner_id);
$$;

-- As before, without those names for someone who kept the library from its link. People added by email see them.
create or replace function public.shared_with_me() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', l.id, 'room', l.name, 'owner', private.name_of(l.owner_id), 'email', u.email,
      'role', mine.role, 'folder', l.owner_id, 'photos', mine.photos, 'fresh', mine.opened_at is null, 'rows', (
        select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'room', s.room, 'bookcase', s.bookcase, 'shelf', s.shelf,
          'photo', case when mine.photos then s.photo else '' end, 'version', s.updated_at,
          'books', case when exists (select 1 from private.library_viewers v where v.library_id = l.id and v.from_link
            and private.plain_email(v.email) = private.address_of(auth.uid())) then private.without_borrowers(s.books) else s.books end)), '[]')
        from public.shelves s where s.library_id = l.id))
    order by lower(l.name), l.id), '[]')
  from private.viewable() mine join public.libraries l on l.id = mine.library_id join auth.users u on u.id = l.owner_id;
$$;
