-- Create the public shared-cutouts Storage bucket for cutout PNGs and original images.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('shared-cutouts', 'shared-cutouts', true, 10485760, array['image/png', 'image/jpeg', 'image/webp'])
on conflict (id) do update set
  name = excluded.name,
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

create table if not exists public.shared_cutouts (
  id uuid primary key default gen_random_uuid(),
  object_path text not null unique,
  original_object_path text,
  owner_id uuid not null references auth.users (id) on delete cascade,
  name text not null default 'ナナシ',
  birthday text not null default '不明',
  created_at timestamptz not null default now()
);

alter table public.shared_cutouts
  add column if not exists name text not null default 'ナナシ',
  add column if not exists birthday text not null default '不明',
  add column if not exists original_object_path text;

alter table public.shared_cutouts enable row level security;
grant usage on schema public to anon, authenticated;
revoke all on table public.shared_cutouts from anon, authenticated;
grant select (id, object_path, original_object_path, name, birthday, created_at) on table public.shared_cutouts to anon, authenticated;
grant insert (object_path, original_object_path, owner_id, name, birthday) on table public.shared_cutouts to authenticated;
grant delete on table public.shared_cutouts to authenticated;
grant select, delete on table storage.objects to authenticated;

drop policy if exists "Anyone can view shared cutout records" on public.shared_cutouts;
create policy "Anyone can view shared cutout records"
on public.shared_cutouts
for select
to anon, authenticated
using (true);

drop policy if exists "Users can register their own shared cutouts" on public.shared_cutouts;
create policy "Users can register their own shared cutouts"
on public.shared_cutouts
for insert
to authenticated
with check (
  owner_id = (select auth.uid())
  and split_part(object_path, '/', 1) = (select auth.uid()::text)
);

drop policy if exists "Users can delete their own shared cutouts" on public.shared_cutouts;
create policy "Users can delete their own shared cutouts"
on public.shared_cutouts
for delete
to authenticated
using (owner_id = (select auth.uid()));

drop policy if exists "Users can upload to their own shared folder" on storage.objects;
create policy "Users can upload to their own shared folder"
on storage.objects
for insert
to authenticated
with check (
  bucket_id = 'shared-cutouts'
  and (storage.foldername(name))[1] = (select auth.uid()::text)
);

drop policy if exists "Users can inspect their own shared folder" on storage.objects;
create policy "Users can inspect their own shared folder"
on storage.objects
for select
to authenticated
using (
  bucket_id = 'shared-cutouts'
  and (storage.foldername(name))[1] = (select auth.uid()::text)
);

drop policy if exists "Users can remove their own shared files" on storage.objects;
create policy "Users can remove their own shared files"
on storage.objects
for delete
to authenticated
using (
  bucket_id = 'shared-cutouts'
  and (storage.foldername(name))[1] = (select auth.uid()::text)
);
-- Remove the matching public gallery row whenever Storage deletes an object.
create or replace function public.remove_shared_cutout_record()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if old.bucket_id = 'shared-cutouts' then
    delete from public.shared_cutouts
    where object_path = old.name or original_object_path = old.name;
  end if;

  return old;
end;
$$;

revoke all on function public.remove_shared_cutout_record() from public, anon, authenticated;

drop trigger if exists cleanup_shared_cutout_record on storage.objects;
create trigger cleanup_shared_cutout_record
after delete on storage.objects
for each row
execute function public.remove_shared_cutout_record();

-- Remove orphaned gallery rows left by files deleted before this trigger was installed.
delete from public.shared_cutouts as shared
where not exists (
    select 1 from storage.objects as object
    where object.bucket_id = 'shared-cutouts' and object.name = shared.object_path
  )
  or (
    shared.original_object_path is not null
    and not exists (
      select 1 from storage.objects as original
      where original.bucket_id = 'shared-cutouts' and original.name = shared.original_object_path
    )
  );

notify pgrst, 'reload schema';
