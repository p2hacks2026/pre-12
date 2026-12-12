-- Add support for publishing and displaying the pre-cutout original image.
alter table public.shared_cutouts
  add column if not exists name text not null default 'ナナシ',
  add column if not exists birthday text not null default '不明',
  add column if not exists original_object_path text;

update storage.buckets
set file_size_limit = 10485760,
    allowed_mime_types = array['image/png', 'image/jpeg', 'image/webp']
where id = 'shared-cutouts';

grant select (id, object_path, original_object_path, name, birthday, created_at)
  on public.shared_cutouts to anon, authenticated;
grant insert (object_path, original_object_path, owner_id, name, birthday)
  on public.shared_cutouts to authenticated;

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

notify pgrst, 'reload schema';
