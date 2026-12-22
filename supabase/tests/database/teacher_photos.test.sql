-- Teacher photos (20261226130000_teacher_photos.sql; odd/tasks/site-content-db
-- S1 S5): the path of an uploaded photo on the teacher, and the public bucket
-- `teacher-photos`, where only the admin writes. The Storage API enforces the
-- bucket's size and type, so here only its settings are read. Roles are switched
-- with `set local role`; the outer rollback undoes everything.
begin;

select plan(16);

-- ---- fixtures (as postgres) ----
insert into auth.users (
  id, instance_id, aud, role, email, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at
) values
  (
    'ed000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-000000000000',
    'authenticated', 'authenticated', 'photos-admin@example.com', now(),
    '{"provider":"email","providers":["email"]}',
    '{"full_name":"Admin Photos","consent_version":"2026-01-01"}', now(), now()
  ),
  (
    'ed000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-000000000000',
    'authenticated', 'authenticated', 'photos-member@example.com', now(),
    '{"provider":"email","providers":["email"]}',
    '{"full_name":"Member Photos","consent_version":"2026-01-01"}', now(), now()
  );
update public.profiles set is_admin = true where id = 'ed000000-0000-0000-0000-0000000000a1';
insert into public.teachers (id, name) values ('photo-test-teacher', 'Photo Test');

-- ---- a visitor (anon) ----
set local role anon;
select results_eq(
  $$ select photo_path from public.teachers where id = 'photo-test-teacher' $$,
  $$ values (null::text) $$, 'a visitor reads the path; a teacher starts without an uploaded photo'
);
select throws_ok(
  $$ insert into storage.objects (bucket_id, name) values ('teacher-photos', 'anon.jpg') $$,
  '42501', null, 'a visitor cannot upload a photo'
);
reset role;

-- ---- a member who is not the admin ----
set local role authenticated;
set local request.jwt.claims to '{"sub":"ed000000-0000-0000-0000-0000000000b1","role":"authenticated"}';
select is_empty(
  $$ update public.teachers set photo_path = '11111111-1111-4111-8111-111111111111.jpg'
     where id = 'photo-test-teacher' returning id $$,
  'a member cannot change the photo of a teacher'
);
select throws_ok(
  $$ insert into storage.objects (bucket_id, name) values ('teacher-photos', 'member.jpg') $$,
  '42501', null, 'a member cannot upload a photo'
);
reset role;

-- ---- the admin ----
set local role authenticated;
set local request.jwt.claims to '{"sub":"ed000000-0000-0000-0000-0000000000a1","role":"authenticated"}';
select results_eq(
  $$ update public.teachers set photo_path = '11111111-1111-4111-8111-111111111111.jpg'
     where id = 'photo-test-teacher' returning photo_path $$,
  $$ values ('11111111-1111-4111-8111-111111111111.jpg') $$, 'the admin sets the photo of a teacher'
);
select throws_ok(
  $$ update public.teachers set photo_path = '../news/other.jpg' where id = 'photo-test-teacher' $$,
  '23514', null, 'a path outside the bucket''s own names is refused'
);
select throws_ok(
  $$ update public.teachers set photo_path = 'https://evil.test/a.jpg' where id = 'photo-test-teacher' $$,
  '23514', null, 'an address is refused: the path is a file name'
);
select lives_ok(
  $$ update public.teachers set photo_path = null where id = 'photo-test-teacher' $$,
  'the admin removes the photo of a teacher'
);
select lives_ok(
  $$ insert into storage.objects (bucket_id, name) values ('teacher-photos', 'admin.jpg') $$,
  'the admin uploads a photo'
);
select results_eq(
  $$ select name from storage.objects where bucket_id = 'teacher-photos' and name = 'admin.jpg' $$,
  $$ values ('admin.jpg') $$, 'the admin sees the photos of the bucket'
);
reset role;

set local role authenticated;
set local request.jwt.claims to '{"sub":"ed000000-0000-0000-0000-0000000000b1","role":"authenticated"}';
-- Storage refuses direct deletes unless this is set, as its API does.
set local storage.allow_delete_query to 'true';
select is_empty(
  $$ delete from storage.objects where bucket_id = 'teacher-photos' returning name $$,
  'a member cannot delete a photo'
);
set local request.jwt.claims to '{"sub":"ed000000-0000-0000-0000-0000000000a1","role":"authenticated"}';
select results_eq(
  $$ delete from storage.objects where bucket_id = 'teacher-photos' and name = 'admin.jpg' returning name $$,
  $$ values ('admin.jpg') $$, 'the admin deletes a photo'
);
reset role;

-- ---- the bucket ----
select is((select public from storage.buckets where id = 'teacher-photos'), true, 'the bucket is public');
select is(
  (select file_size_limit from storage.buckets where id = 'teacher-photos'),
  1048576::bigint, 'the bucket takes photos up to 1 MB'
);
select is(
  (select allowed_mime_types from storage.buckets where id = 'teacher-photos'),
  array['image/jpeg'], 'the bucket takes JPG only'
);
select is(
  (select count(*)::int from pg_policies
   where schemaname = 'storage' and tablename = 'objects' and policyname like 'teacher_photos_%' and 'anon' = any (roles)),
  0, 'no policy of the bucket is granted to visitors'
);

select * from finish();
rollback;
