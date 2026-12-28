-- Fixes "column reference "owner" is ambiguous", which stopped every row from being saved.
-- save_shelf() had a variable called "owner", and Supabase's table of photos has a column of that name. The variable is now "whose".
-- Nothing else about the function changes, and this touches no rows, photos or access rules.

-- Saves a row of books. "seen" is the version the caller has, or empty for a row that is new to them.
create or replace function public.save_shelf(library uuid, id text, room text, bookcase int, shelf int, photo text, books jsonb, seen timestamptz) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  whose uuid := private.owner_to_edit(library);
  place text := room;
  old public.shelves;
  saved timestamptz := clock_timestamp();
begin
  if octet_length(books::text) > 1000000 then raise exception 'That’s too much for one row.'; end if;
  if library is not null then
    select l.name into place from public.libraries l where l.id = library for update; -- two people can't add the same row at once
  end if;
  if seen is not null then
    old := private.row_as_seen(whose, library, id, seen);
  elsif exists (select 1 from public.shelves s where s.user_id = whose and ((library is null and s.id = save_shelf.id)
      or (lower(btrim(s.room)) = lower(btrim(place)) and s.bookcase = save_shelf.bookcase and s.shelf = save_shelf.shelf))) then
    raise exception 'Someone has added this row since.' using errcode = 'SH409';
  end if;
  -- An editor can keep a row's photo or use one they stored for this owner. Naming any other would show it to them.
  if library is not null and photo <> '' and photo is distinct from old.photo and not exists (
    select 1 from storage.objects o where o.bucket_id = 'shelves' and o.name = photo
      and o.owner_id = auth.uid()::text and split_part(o.name, '/', 1) = whose::text) then
    raise exception 'That photo can’t be used here.' using errcode = '42501';
  end if;
  if old.id is not null then
    saved := greatest(saved, old.updated_at + interval '1 microsecond');
    update public.shelves s set photo = save_shelf.photo, books = save_shelf.books, updated_at = saved where s.user_id = whose and s.id = old.id;
  else
    old.id := case when library is null then coalesce(id, gen_random_uuid()::text) else gen_random_uuid()::text end;
    insert into public.shelves (user_id, id, room, bookcase, shelf, photo, books, updated_at) values (whose, old.id, place, bookcase, shelf, photo, books, saved);
  end if;
  return jsonb_build_object('id', old.id, 'version', saved);
end $$;
