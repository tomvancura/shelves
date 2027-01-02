-- Lets a photo have a small copy beside it: "<name>.small.jpg" next to "<name>.jpg". The app stores it and shows it first.
-- A small copy follows its photo in every rule: whoever may see the photo may see the copy, and neither can be deleted while a row or an undo needs the photo.
-- This changes three access rules and nothing else. It touches no rows and no photos, and deletes nothing.

-- Without this, the app would take small copies for unused photos after 30 days and delete them.
create or replace function public.unused_photos() returns setof text
language sql stable set search_path = '' as $$
  select o.name from storage.objects o
  where o.bucket_id = 'shelves' and (storage.foldername(o.name))[1] = (select auth.uid())::text
    and o.created_at < now() - interval '30 days'
    and not exists (select 1 from public.shelves s where s.photo = replace(o.name, '.small.jpg', '.jpg'))
    and not exists (select 1 from public.shelf_changes c where replace(o.name, '.small.jpg', '.jpg') in (c.before ->> 'photo', c.after ->> 'photo'));
$$;

alter policy "Approved people delete their own photos" on storage.objects
  using (bucket_id = 'shelves' and (storage.foldername(name))[1] = (select auth.uid())::text and (select public.is_approved())
    and not exists (select 1 from public.shelves s where s.photo = replace(objects.name, '.small.jpg', '.jpg'))
    and not exists (select 1 from public.shelf_changes c where replace(objects.name, '.small.jpg', '.jpg') in (c.before ->> 'photo', c.after ->> 'photo')));

create or replace function private.may_see_photo(path text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from private.viewable() mine join public.libraries l on l.id = mine.library_id join public.shelves s on s.library_id = l.id
    where mine.photos and s.photo = replace(path, '.small.jpg', '.jpg') and split_part(path, '/', 1) = l.owner_id::text);
$$;
