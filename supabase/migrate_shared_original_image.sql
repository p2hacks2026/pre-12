-- Add support for publishing and displaying the pre-cutout original image.
alter table public.shared_cutouts
  add column if not exists name text not null default 'ナナシ',
  add column if not exists birthday text not null default '不明',
  add column if not exists original_object_path text;

alter table public.shared_cutouts enable row level security;
grant usage on schema public to anon, authenticated;

update storage.buckets
set file_size_limit = 10485760,
    allowed_mime_types = array['image/png', 'image/jpeg', 'image/webp']
where id = 'shared-cutouts';

grant select (id, object_path, original_object_path, name, birthday, created_at)
  on public.shared_cutouts to anon, authenticated;
grant insert (object_path, original_object_path, owner_id, name, birthday)
  on public.shared_cutouts to authenticated;
grant delete on public.shared_cutouts to authenticated;
grant select, delete on table storage.objects to authenticated;

drop policy if exists "Users can delete their own shared cutouts" on public.shared_cutouts;
create policy "Users can delete their own shared cutouts"
on public.shared_cutouts
for delete
to authenticated
using (owner_id = (select auth.uid()));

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

-- Remove rows for either image that was deleted before this trigger was installed.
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
