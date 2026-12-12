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
    where object_path = old.name;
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
  select 1
  from storage.objects as object
  where object.bucket_id = 'shared-cutouts'
    and object.name = shared.object_path
);
