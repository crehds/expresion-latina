-- Teacher photos (odd/tasks/site-content-db S1 S5): the admin uploads them from
-- the teacher's form. Additive: the site already in production selects the
-- teachers' columns by name and does not read this one.
--
-- photo_path is the file's name inside the public `teacher-photos` bucket. The
-- site shows it first, then the photo of the repository that image_key names,
-- then the initials. Anyone fetches a photo by its public URL; only the admin
-- uploads, sees the listing of, or deletes them. The form reduces each photo to a
-- JPG before the upload, so 1 MB is plenty.
alter table public.teachers
  add column photo_path text check (photo_path ~ '^[0-9a-f-]{36}\.jpg$');

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('teacher-photos', 'teacher-photos', true, 1048576, array['image/jpeg']);

create policy teacher_photos_admin_select on storage.objects for select to authenticated
using (bucket_id = 'teacher-photos' and (select private.is_admin ()));
create policy teacher_photos_admin_insert on storage.objects for insert to authenticated
with check (bucket_id = 'teacher-photos' and (select private.is_admin ()));
create policy teacher_photos_admin_update on storage.objects for update to authenticated
using (bucket_id = 'teacher-photos' and (select private.is_admin ()))
with check (bucket_id = 'teacher-photos' and (select private.is_admin ()));
create policy teacher_photos_admin_delete on storage.objects for delete to authenticated
using (bucket_id = 'teacher-photos' and (select private.is_admin ()));
