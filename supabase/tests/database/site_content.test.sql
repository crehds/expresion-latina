-- Site content (20261226120000_site_content.sql; odd/tasks/site-content-db S1 S3
-- S5): the studio's data, the videos and the reviews. Anyone reads them; only the
-- admin writes, the studio is one row nobody adds or deletes, and a link outside
-- the allowed sites is refused. Roles are switched with `set local role`; the
-- outer rollback undoes everything. The reads of videos and reviews look only at
-- this file's rows (ids ef1..., ef2...), so the site's own content does not count.
begin;

select plan(59);

-- ---- fixtures (as postgres) ----
insert into auth.users (
  id, instance_id, aud, role, email, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at
) values
  (
    'ef000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-000000000000',
    'authenticated', 'authenticated', 'content-admin@example.com', now(),
    '{"provider":"email","providers":["email"]}',
    '{"full_name":"Admin Content","consent_version":"2026-01-01"}', now(), now()
  ),
  (
    'ef000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-000000000000',
    'authenticated', 'authenticated', 'content-member@example.com', now(),
    '{"provider":"email","providers":["email"]}',
    '{"full_name":"Member Content","consent_version":"2026-01-01"}', now(), now()
  );
update public.profiles set is_admin = true where id = 'ef000000-0000-0000-0000-0000000000a1';

update public.studio set name = 'Test studio';
insert into public.videos (id, title, asset_key, position) values
  ('ef100000-0000-0000-0000-000000000001', 'File', 'file_one.mp4', 1);
insert into public.videos (id, title, youtube_id, genre_id, position) values
  ('ef100000-0000-0000-0000-000000000002', 'YouTube', 'AbCdEf12345', 'no-such-genre', 2);
insert into public.reviews (id, author, body, position) values
  ('ef200000-0000-0000-0000-000000000001', 'Ana', 'Good', 1);

select is(
  (select count(*)::int from pg_class
   where oid in ('public.studio'::regclass, 'public.videos'::regclass, 'public.reviews'::regclass)
     and relrowsecurity),
  3, 'RLS is enabled on studio, videos and reviews'
);
select is((select count(*)::int from public.studio), 1, 'the studio is one row');
select throws_ok(
  $$ insert into public.studio (name) values ('Second') $$,
  '23505', null, 'a second studio row is refused, even as the owner of the table'
);
select throws_ok(
  $$ insert into public.studio (id, name) values (false, 'Second') $$,
  '23514', null, 'the studio row has one possible id'
);

-- ---- a visitor (anon) ----
set local role anon;
select results_eq($$ select name from public.studio $$, $$ values ('Test studio') $$, 'a visitor reads the studio');
select results_eq(
  $$ select title from public.videos where id::text like 'ef1%' order by position $$,
  $$ values ('File'), ('YouTube') $$, 'a visitor reads the videos'
);
select results_eq(
  $$ select author from public.reviews where id::text like 'ef2%' $$,
  $$ values ('Ana') $$, 'a visitor reads the reviews'
);
select throws_ok($$ update public.studio set name = 'X' $$, '42501', null, 'a visitor cannot change the studio');
select throws_ok(
  $$ insert into public.videos (title, youtube_id) values ('X', 'AbCdEf12345') $$,
  '42501', null, 'a visitor cannot add a video'
);
select throws_ok($$ update public.videos set title = 'X' $$, '42501', null, 'a visitor cannot change a video');
select throws_ok($$ delete from public.videos $$, '42501', null, 'a visitor cannot delete a video');
select throws_ok(
  $$ insert into public.reviews (author, body) values ('X', 'X') $$,
  '42501', null, 'a visitor cannot add a review'
);
select throws_ok($$ update public.reviews set body = 'X' $$, '42501', null, 'a visitor cannot change a review');
select throws_ok($$ delete from public.reviews $$, '42501', null, 'a visitor cannot delete a review');
reset role;

-- ---- a member who is not the admin ----
set local role authenticated;
set local request.jwt.claims to '{"sub":"ef000000-0000-0000-0000-0000000000b1","role":"authenticated"}';
select results_eq($$ select name from public.studio $$, $$ values ('Test studio') $$, 'a member reads the studio');
select results_eq(
  $$ select title from public.videos where id::text like 'ef1%' order by position $$,
  $$ values ('File'), ('YouTube') $$, 'a member reads the videos'
);
select results_eq(
  $$ select author from public.reviews where id::text like 'ef2%' $$,
  $$ values ('Ana') $$, 'a member reads the reviews'
);
select is_empty($$ update public.studio set name = 'X' returning name $$, 'a member cannot change the studio');
select throws_ok(
  $$ insert into public.videos (title, youtube_id) values ('X', 'AbCdEf12345') $$,
  '42501', null, 'a member cannot add a video'
);
select is_empty($$ update public.videos set title = 'X' returning id $$, 'a member cannot change a video');
select is_empty($$ delete from public.videos returning id $$, 'a member cannot delete a video');
select throws_ok(
  $$ insert into public.reviews (author, body) values ('X', 'X') $$,
  '42501', null, 'a member cannot add a review'
);
select is_empty($$ update public.reviews set body = 'X' returning id $$, 'a member cannot change a review');
select is_empty($$ delete from public.reviews returning id $$, 'a member cannot delete a review');
reset role;

-- ---- the admin: the studio ----
set local role authenticated;
set local request.jwt.claims to '{"sub":"ef000000-0000-0000-0000-0000000000a1","role":"authenticated"}';
select results_eq(
  $$ update public.studio set name = 'New name', address = 'Street 1', city = 'Lima', country = 'Perú',
       whatsapp = '+51900000000', email = 'hola@example.test',
       facebook_url = 'https://www.facebook.com/academy', instagram_url = 'https://instagram.com/academy',
       map_embed_url = 'https://www.google.com/maps/embed?pb=!1m18!2sNew%20name!5e0'
     returning name $$,
  $$ values ('New name') $$, 'the admin changes the studio'
);
select lives_ok(
  $$ update public.studio set address = null, city = null, country = null, whatsapp = null, email = null,
       facebook_url = null, instagram_url = null, map_embed_url = null $$,
  'everything but the name can be left empty'
);
select throws_ok(
  $$ insert into public.studio (name) values ('Second') $$,
  '42501', null, 'nobody inserts a studio row, not even the admin'
);
select throws_ok($$ delete from public.studio $$, '42501', null, 'nobody deletes the studio row, not even the admin');
select throws_ok($$ update public.studio set name = '  ' $$, '23514', null, 'the studio needs a name');
select throws_ok(
  $$ update public.studio set whatsapp = '900 000 000' $$,
  '23514', null, 'a WhatsApp number without its country code is refused'
);
select throws_ok($$ update public.studio set email = 'not an email' $$, '23514', null, 'an address that is no email is refused');

-- One statement per refused link: the column, the link and why.
select throws_ok(
  format('update public.studio set %I = %L', refused.col, refused.link), '23514', null,
  format('%s refuses %s', refused.col, refused.why)
)
from (values
  ('facebook_url', 'http://www.facebook.com/academy', 'http'),
  ('facebook_url', 'https://evil.test/www.facebook.com/academy', 'another host'),
  ('facebook_url', 'https://notfacebook.com/academy', 'a host that only ends alike'),
  ('facebook_url', 'https://www.facebook.com@evil.test/academy', 'a host hidden behind @'),
  ('facebook_url', 'javascript:alert(1)//https://www.facebook.com/', 'a javascript url'),
  ('instagram_url', 'http://www.instagram.com/academy', 'http'),
  ('instagram_url', 'https://www.facebook.com/academy', 'another host'),
  ('instagram_url', 'https://www.instagram.com@evil.test/', 'a host hidden behind @'),
  ('instagram_url', 'javascript:alert(1)', 'a javascript url'),
  ('map_embed_url', 'http://www.google.com/maps/embed?pb=!1m18', 'http'),
  ('map_embed_url', 'https://evil.test/maps/embed?pb=!1m18', 'another host'),
  ('map_embed_url', 'https://www.google.com@evil.test/maps/embed?pb=!1m18', 'a host hidden behind @'),
  ('map_embed_url', 'javascript:alert(1)', 'a javascript url'),
  ('map_embed_url', 'https://www.google.com/maps/place/Academy', 'a map that is not the embed')
) as refused (col, link, why);

-- ---- the admin: videos ----
select throws_ok(
  $$ insert into public.videos (title, asset_key) values ('X', 'other.mp4') $$,
  '42501', null, 'asset_key cannot be written when a video is added'
);
select throws_ok(
  $$ update public.videos set asset_key = 'other.mp4' where id = 'ef100000-0000-0000-0000-000000000001' $$,
  '42501', null, 'asset_key cannot be changed'
);
select throws_ok(
  $$ update public.videos set youtube_id = 'AbCdEf12345' where id = 'ef100000-0000-0000-0000-000000000001' $$,
  '23514', null, 'a video has one source: the file or YouTube, never both'
);
select throws_ok(
  $$ insert into public.videos (title) values ('X') $$,
  '23514', null, 'a video without a source is refused'
);
select throws_ok(
  $$ insert into public.videos (title, youtube_id) values ('X', '"onload=x()') $$,
  '23514', null, 'a YouTube id with other characters is refused'
);
select throws_ok(
  $$ insert into public.videos (title, youtube_id, genre_id, teacher_id) values ('X', 'AbCdEf12345', 'salsa', 'ana') $$,
  '23514', null, 'a video belongs to a genre or to a teacher, not to both'
);
select results_eq(
  $$ insert into public.videos (id, title, youtube_id, teacher_id, position)
     values ('ef100000-0000-0000-0000-000000000003', 'New', '-_CdEf12345', 'ana', 3) returning title $$,
  $$ values ('New') $$, 'the admin adds a YouTube video'
);
select results_eq(
  $$ update public.videos set title = 'Renamed', position = 9 where id = 'ef100000-0000-0000-0000-000000000001' returning title $$,
  $$ values ('Renamed') $$, 'the admin renames and moves a video of the site'
);
select results_eq(
  $$ delete from public.videos where id = 'ef100000-0000-0000-0000-000000000003' returning title $$,
  $$ values ('New') $$, 'the admin deletes a video'
);

-- ---- the admin: reviews ----
select results_eq(
  $$ insert into public.reviews (id, author, body, source, source_url, position)
     values ('ef200000-0000-0000-0000-000000000002', 'Luz', 'Nice', 'Google', 'https://maps.app.goo.gl/abc', 2) returning author $$,
  $$ values ('Luz') $$, 'the admin adds a review'
);
select throws_ok(
  format('update public.reviews set source_url = %L where id = %L', refused.link, 'ef200000-0000-0000-0000-000000000001'),
  '23514', null, format('a review refuses %s', refused.why)
)
from (values
  ('http://www.instagram.com/p/abc', 'http'),
  ('https://evil.test/p/abc', 'another host'),
  ('https://www.instagram.com@evil.test/p/abc', 'a host hidden behind @'),
  ('javascript:alert(1)', 'a javascript url')
) as refused (link, why);
reset role;

select * from finish();
rollback;
