-- Novedades (20261218120000_news.sql; odd/tasks/news-admin S4 S5): the posters
-- the home page shows between two dates. Anyone reads only those visible today
-- in Lima; only the admin reads the rest and writes. Their images live in the
-- public `news` bucket, where only the admin writes. Roles are switched with
-- `set local role`; the outer rollback undoes everything. The reads look only at
-- this file's rows (ids ee1...), so posters already in the database do not count.
begin;

select plan(28);

-- ---- fixtures (as postgres) ----
insert into auth.users (
  id, instance_id, aud, role, email, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at
) values
  (
    'ee000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-000000000000',
    'authenticated', 'authenticated', 'news-admin@example.com', now(),
    '{"provider":"email","providers":["email"]}',
    '{"full_name":"Admin News","consent_version":"2026-01-01"}', now(), now()
  ),
  (
    'ee000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-000000000000',
    'authenticated', 'authenticated', 'news-member@example.com', now(),
    '{"provider":"email","providers":["email"]}',
    '{"full_name":"Member News","consent_version":"2026-01-01"}', now(), now()
  );
update public.profiles set is_admin = true where id = 'ee000000-0000-0000-0000-0000000000a1';

-- Relative to today in Lima: one visible with an end, one visible with no end,
-- one scheduled (starts in 5 days), one expired (ended yesterday).
create temporary table lima as select (now() at time zone 'America/Lima')::date as today;
grant select on lima to anon, authenticated;
insert into public.news (id, image_path, description, show_from, show_until)
select * from (values
  ('ee100000-0000-0000-0000-000000000001'::uuid, 'visible.jpg', 'Visible', (select today from lima) - 1, (select today from lima) + 1),
  ('ee100000-0000-0000-0000-000000000002'::uuid, 'open.jpg', 'Open', (select today from lima) - 10, null::date),
  ('ee100000-0000-0000-0000-000000000003'::uuid, 'scheduled.jpg', 'Scheduled', (select today from lima) + 5, null::date),
  ('ee100000-0000-0000-0000-000000000004'::uuid, 'expired.jpg', 'Expired', (select today from lima) - 10, (select today from lima) - 1)
) as rows (id, image_path, description, show_from, show_until);

select ok(
  (select relrowsecurity from pg_class where oid = 'public.news'::regclass),
  'RLS is enabled on news'
);

-- ---- the table's own rules (as postgres) ----
select throws_ok(
  $$ insert into public.news (image_path, description, show_from, show_until)
     values ('a.jpg', 'Backwards', '2031-03-10', '2031-03-09') $$,
  '23514', null, 'the end cannot come before the start'
);
select lives_ok(
  $$ insert into public.news (image_path, description, show_from, show_until)
     values ('same.jpg', 'One day', '2031-03-10', '2031-03-10') $$,
  'a poster can show for a single day'
);
select throws_ok(
  $$ insert into public.news (image_path, description, show_from) values ('a.jpg', '   ', '2031-03-10') $$,
  '23514', null, 'a blank description is refused: no description is null'
);
select lives_ok(
  $$ insert into public.news (image_path, show_from) values ('same.jpg', '2031-03-11') $$,
  'a poster may have no description'
);
select throws_ok(
  $$ insert into public.news (image_path, description, show_from) values ('a.jpg', repeat('x', 501), '2031-03-10') $$,
  '23514', null, 'a description over 500 characters is refused'
);
select throws_ok(
  $$ insert into public.news (image_path, description, show_from) values ('', 'No image', '2031-03-10') $$,
  '23514', null, 'an empty image path is refused'
);
delete from public.news where image_path = 'same.jpg';

-- ---- a visitor (anon) ----
set local role anon;
select results_eq(
  $$ select description from public.news where id::text like 'ee1%' order by description $$,
  $$ values ('Open'), ('Visible') $$,
  'a visitor reads only the posters visible today'
);
select throws_ok(
  $$ insert into public.news (image_path, description, show_from) values ('a.jpg', 'Anon', '2031-03-10') $$,
  '42501', null, 'a visitor cannot add a poster'
);
reset role;

-- ---- a member who is not the admin ----
set local role authenticated;
set local request.jwt.claims to '{"sub":"ee000000-0000-0000-0000-0000000000b1","role":"authenticated"}';
select results_eq(
  $$ select description from public.news where id::text like 'ee1%' order by description $$,
  $$ values ('Open'), ('Visible') $$,
  'a member reads only the posters visible today'
);
select throws_ok(
  $$ insert into public.news (image_path, description, show_from) values ('a.jpg', 'Member', '2031-03-10') $$,
  '42501', null, 'a member cannot add a poster'
);
select is_empty(
  $$ update public.news set description = 'Changed' where id = 'ee100000-0000-0000-0000-000000000001' returning id $$,
  'a member cannot change a poster'
);
select is_empty(
  $$ delete from public.news where id = 'ee100000-0000-0000-0000-000000000002' returning id $$,
  'a member cannot delete a poster'
);
select throws_ok(
  $$ insert into storage.objects (bucket_id, name) values ('news', 'member.jpg') $$,
  '42501', null, 'a member cannot upload an image to the news bucket'
);
select is_empty(
  $$ select name from storage.objects where bucket_id = 'news' $$,
  'a member cannot list the images of the news bucket'
);
reset role;

-- ---- the admin ----
set local role authenticated;
set local request.jwt.claims to '{"sub":"ee000000-0000-0000-0000-0000000000a1","role":"authenticated"}';
select results_eq(
  $$ select description from public.news where id::text like 'ee1%' order by description $$,
  $$ values ('Expired'), ('Open'), ('Scheduled'), ('Visible') $$,
  'the admin reads every poster, scheduled and expired too'
);
select lives_ok(
  $$ insert into public.news (id, image_path, description, show_from)
     values ('ee100000-0000-0000-0000-000000000005', 'new.jpg', 'New', '2031-03-10') $$,
  'the admin adds a poster'
);
select results_eq(
  $$ update public.news set description = 'Renamed' where id = 'ee100000-0000-0000-0000-000000000005' returning description $$,
  $$ values ('Renamed') $$,
  'the admin changes a poster'
);
select results_eq(
  $$ delete from public.news where id = 'ee100000-0000-0000-0000-000000000005' returning id $$,
  $$ values ('ee100000-0000-0000-0000-000000000005'::uuid) $$,
  'the admin deletes a poster'
);
select lives_ok(
  $$ insert into storage.objects (bucket_id, name) values ('news', 'admin.jpg') $$,
  'the admin uploads an image to the news bucket'
);
select results_eq(
  $$ select name from storage.objects where bucket_id = 'news' and name = 'admin.jpg' $$,
  $$ values ('admin.jpg') $$,
  'the admin sees the images of the news bucket'
);
-- Storage refuses direct deletes unless this is set, as its API does.
set local storage.allow_delete_query to 'true';
select results_eq(
  $$ delete from storage.objects where bucket_id = 'news' and name = 'admin.jpg' returning name $$,
  $$ values ('admin.jpg') $$,
  'the admin deletes an image of the news bucket'
);
reset role;

-- An image of another bucket is beyond the news policies, even for the admin.
insert into storage.buckets (id, name, public) values ('news-test-other', 'news-test-other', false);
set local role authenticated;
set local request.jwt.claims to '{"sub":"ee000000-0000-0000-0000-0000000000a1","role":"authenticated"}';
select throws_ok(
  $$ insert into storage.objects (bucket_id, name) values ('news-test-other', 'admin.jpg') $$,
  '42501', null, 'the news policies give the admin nothing in another bucket'
);
reset role;

-- ---- the bucket ----
select is((select public from storage.buckets where id = 'news'), true, 'the news bucket is public');
select is((select file_size_limit from storage.buckets where id = 'news'), 5242880::bigint, 'the news bucket takes images up to 5 MB');
select is(
  (select allowed_mime_types from storage.buckets where id = 'news'),
  array['image/jpeg', 'image/png', 'image/webp'],
  'the news bucket takes JPG, PNG and WebP only'
);
select is(
  (select count(*)::int from pg_policies where schemaname = 'storage' and tablename = 'objects' and policyname like 'news_images_%' and 'anon' = any (roles)),
  0,
  'no news storage policy is granted to visitors'
);
select is(
  (select count(*)::int from pg_policies where schemaname = 'public' and tablename = 'news' and cmd in ('INSERT', 'UPDATE', 'DELETE') and 'anon' = any (roles)),
  0,
  'no write policy on news is granted to visitors'
);

select * from finish();
rollback;
