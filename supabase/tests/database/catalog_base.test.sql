-- Catalog base (business model delivery 1): rooms, genres, teachers,
-- teacher_genres, teacher_accounts, holidays, courses, course_cycles and
-- cycle_slots. Proves the Database Security Contract of
-- 20261128120000_catalog_base.sql as 20261201120000_course_cycles.sql left
-- it: the public site reads the catalog with no session (anon), only an
-- admin writes it, and teacher_accounts stays invisible to everyone else.
-- Cycle prices and the cycle rules are proven in course_cycles.test.sql.
--
-- Every write that RLS could silently filter (an UPDATE or DELETE affects
-- no rows and raises nothing) is proven by reading the row back, never by
-- lives_ok alone. A policy weakened to `true`, or an is_admin/consent check
-- removed, must make at least one assertion here fail.
--
-- Same conventions as paid_periods.test.sql: fixtures are inserted into
-- auth.users as `postgres`, identity is switched with `set local role` plus
-- `request.jwt.claims`, and the outer `rollback;` undoes everything.
begin;

select plan(61);

-- Admin, a consented and confirmed member (linkable as a teacher), and a
-- member who never confirmed their email (not linkable).
insert into auth.users (
  id, instance_id, aud, role, email, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at
) values (
  'c0000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000000',
  'authenticated', 'authenticated', 'cat-admin@example.com', now(),
  '{"provider":"email","providers":["email"]}',
  '{"full_name":"Admin Catalog","consent_version":"2026-01-01"}', now(), now()
);
update public.profiles set is_admin = true where id = 'c0000000-0000-0000-0000-000000000001';

insert into auth.users (
  id, instance_id, aud, role, email, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at
) values (
  'c0000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000000',
  'authenticated', 'authenticated', 'cat-member@example.com', now(),
  '{"provider":"email","providers":["email"]}',
  '{"full_name":"Member Catalog","consent_version":"2026-01-01"}', now(), now()
);

insert into auth.users (
  id, instance_id, aud, role, email, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at
) values (
  'c0000000-0000-0000-0000-000000000003', '00000000-0000-0000-0000-000000000000',
  'authenticated', 'authenticated', 'cat-unconfirmed@example.com', null,
  '{"provider":"email","providers":["email"]}',
  '{"full_name":"Unconfirmed Catalog","consent_version":"2026-01-01"}', now(), now()
);

-- A Google sign-up that has not accepted the privacy notice yet (not linkable).
insert into auth.users (
  id, instance_id, aud, role, email, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at
) values (
  'c0000000-0000-0000-0000-000000000004', '00000000-0000-0000-0000-000000000000',
  'authenticated', 'authenticated', 'cat-pending@example.com', now(),
  '{"provider":"google","providers":["google"]}',
  '{"full_name":"Pending Catalog"}', now(), now()
);

-- A second teacher with no linked account, so each link rejection below
-- fails for its own reason and not because the teacher is already linked.
insert into public.teachers (id, name) values ('second-teacher', 'Second Teacher');

-- ============================================================
-- Group A: the migration ships the one room the academy has (S8)
-- ============================================================
select is(
  (select name from public.rooms where id = 'sala-1'),
  'Sala 1',
  'the single room "Sala 1" exists with the id the attendance room_key uses'
);

-- ============================================================
-- Group B: an admin writes the whole catalog
-- ============================================================
set local role authenticated;
set local request.jwt.claims to '{"sub":"c0000000-0000-0000-0000-000000000001","role":"authenticated"}';

select lives_ok(
  $$insert into public.genres (id, name, kind, position) values ('test-genre', 'Test Genre', 'class', 100)$$,
  'an admin can create a genre'
);

select lives_ok(
  $$insert into public.teachers (id, name, short_name, position) values ('test-teacher', 'Test Teacher', 'Test', 100)$$,
  'an admin can create a teacher'
);

select lives_ok(
  $$insert into public.teacher_genres (teacher_id, genre_id, position) values ('test-teacher', 'test-genre', 0)$$,
  'an admin can assign a genre to a teacher'
);

select lives_ok(
  $$insert into public.holidays (day, name) values ('2026-12-24', 'Nochebuena')$$,
  'an admin can add a holiday'
);

select lives_ok(
  $$insert into public.courses (id, genre_id, teacher_id, room_id, level, starts_on, course_price)
    values ('c1000000-0000-0000-0000-000000000001', 'test-genre', 'test-teacher', 'sala-1', 'Básico', '2026-11-30', 150)$$,
  'an admin can create a course with a course price'
);

select lives_ok(
  $$insert into public.course_cycles (id, course_id, starts_on, ends_on, monthly_price)
    values ('c1100000-0000-0000-0000-000000000001', 'c1000000-0000-0000-0000-000000000001', '2026-11-30', '2026-12-31', 40)$$,
  'an admin can create a cycle whose start is moved before the month (S4)'
);

-- Sunday at 08:00: the seed puts its rentals on dates relative to the reset day,
-- and none of them uses this hour, so the slot never clashes with one.
select lives_ok(
  $$insert into public.cycle_slots (cycle_id, weekday, starts_at, ends_at)
    values ('c1100000-0000-0000-0000-000000000001', 0, '08:00', '09:30')$$,
  'an admin can add a weekly slot to a cycle'
);

select lives_ok(
  $$update public.genres set name = 'Test Genre Renamed' where id = 'test-genre'$$,
  'an admin can rename a genre'
);

select is(
  (select name from public.genres where id = 'test-genre'),
  'Test Genre Renamed',
  'the rename is applied'
);

select lives_ok(
  $$insert into public.teacher_accounts (teacher_id, profile_id) values ('test-teacher', 'c0000000-0000-0000-0000-000000000002')$$,
  'an admin can link a teacher to a consented, confirmed account (S9)'
);

select throws_ok(
  $$insert into public.teacher_accounts (teacher_id, profile_id) values ('second-teacher', 'c0000000-0000-0000-0000-000000000003')$$,
  '42501',
  null,
  'an admin cannot link a teacher to an account whose email is unconfirmed'
);

select throws_ok(
  $$insert into public.teacher_accounts (teacher_id, profile_id) values ('second-teacher', 'c0000000-0000-0000-0000-000000000004')$$,
  '42501',
  null,
  'an admin cannot link a teacher to an account that has not accepted the privacy notice'
);

select lives_ok(
  $$insert into public.holidays (day, name) values ('2027-01-02', 'Fiesta de prueba')$$,
  'an admin can add a second holiday'
);

select lives_ok(
  $$delete from public.holidays where day = '2027-01-02'$$,
  'an admin can delete a holiday'
);

-- A DELETE that RLS filters out affects no rows and raises nothing, so the
-- delete above only proves something once the row is read back.
select is(
  (select count(*)::int from public.holidays where day = '2027-01-02'),
  0,
  'the holiday delete is applied'
);

select is(
  (select count(*)::int from public.course_cycles where course_id = 'c1000000-0000-0000-0000-000000000001'),
  1,
  'an admin can read course cycles'
);

reset role;

-- ============================================================
-- Group C: constraints (as postgres, so only the CHECKs decide)
-- ============================================================
select throws_ok(
  $$insert into public.genres (id, name) values ('Not A Slug', 'Bad')$$,
  '23514',
  null,
  'a genre id must be a slug'
);

select throws_ok(
  $$insert into public.genres (id, name, kind) values ('bad-kind', 'Bad', 'party')$$,
  '23514',
  null,
  'a genre kind must be class or rehearsal'
);

select throws_ok(
  $$insert into public.teachers (id, name, birth_date) values ('bad-birth', 'Bad', '97')$$,
  '23514',
  null,
  'a teacher birth date must be a year or a full date'
);

select throws_ok(
  $$insert into public.cycle_slots (cycle_id, weekday, starts_at, ends_at)
    values ('c1100000-0000-0000-0000-000000000001', 3, '20:00', '19:00')$$,
  '23514',
  null,
  'a cycle slot must end after it starts'
);

select throws_ok(
  $$insert into public.cycle_slots (cycle_id, weekday, starts_at, ends_at)
    values ('c1100000-0000-0000-0000-000000000001', 7, '19:00', '20:00')$$,
  '23514',
  null,
  'a cycle slot weekday is 0 (Sunday) to 6'
);

select throws_ok(
  $$insert into public.cycle_slots (cycle_id, weekday, starts_at, ends_at)
    values ('c1100000-0000-0000-0000-000000000001', 0, '08:00', '09:30')$$,
  '23505',
  null,
  'a cycle cannot have the same weekday and start time twice'
);

select throws_ok(
  $$insert into public.course_cycles (course_id, starts_on, ends_on)
    values ('c1000000-0000-0000-0000-000000000001', '2026-12-15', '2027-01-31')$$,
  '23P01',
  null,
  'two cycles of the same course cannot overlap'
);

select throws_ok(
  $$insert into public.course_cycles (course_id, starts_on, ends_on)
    values ('c1000000-0000-0000-0000-000000000001', '2027-02-28', '2027-02-01')$$,
  '23514',
  null,
  'a cycle must end on or after it starts'
);

select throws_ok(
  $$insert into public.courses (genre_id, room_id, starts_on, ends_on) values ('test-genre', 'sala-1', '2026-12-01', '2026-11-01')$$,
  '23514',
  null,
  'a course must end on or after it starts'
);

select throws_ok(
  $$insert into public.courses (genre_id, room_id, starts_on, course_price) values ('test-genre', 'sala-1', '2026-12-01', -1)$$,
  '23514',
  null,
  'a course price cannot be negative'
);

select throws_ok(
  $$delete from public.genres where id = 'test-genre'$$,
  '23503',
  null,
  'a genre that a course uses cannot be deleted'
);

select throws_ok(
  $$insert into public.teacher_accounts (teacher_id, profile_id) values ('test-teacher', 'c0000000-0000-0000-0000-000000000001')$$,
  '23505',
  null,
  'a teacher has at most one linked account'
);

select throws_ok(
  $$insert into public.teacher_accounts (teacher_id, profile_id) values ('second-teacher', 'c0000000-0000-0000-0000-000000000002')$$,
  '23505',
  null,
  'an account is linked to at most one teacher'
);

select lives_ok(
  $$insert into public.course_cycles (course_id, starts_on, ends_on)
    values ('c1000000-0000-0000-0000-000000000001', '2027-01-01', '2027-01-31')$$,
  'the next calendar-month cycle starts the day after the previous one ends (S4)'
);

-- ============================================================
-- Group D: anon (the public site, no session) reads the catalog only
-- ============================================================
set local role anon;
set local request.jwt.claims to '{"role":"anon"}';

select is(
  (select name from public.genres where id = 'test-genre'),
  'Test Genre Renamed',
  'anon can read genres'
);

select is(
  (select name from public.teachers where id = 'test-teacher'),
  'Test Teacher',
  'anon can read teachers'
);

select is(
  (select count(*)::int from public.teacher_genres where teacher_id = 'test-teacher'),
  1,
  'anon can read which genres a teacher teaches'
);

select is(
  (select name from public.holidays where day = '2026-12-24'),
  'Nochebuena',
  'anon can read holidays'
);

select is(
  (select level from public.courses where id = 'c1000000-0000-0000-0000-000000000001'),
  'Básico',
  'anon can read courses'
);

select is(
  (select count(*)::int from public.cycle_slots where cycle_id = 'c1100000-0000-0000-0000-000000000001'),
  1,
  'anon can read cycle slots'
);

select is(
  (select count(*)::int from public.rooms),
  1,
  'anon can read rooms'
);

select is(
  (select count(*)::int from public.course_cycles where course_id = 'c1000000-0000-0000-0000-000000000001'),
  2,
  'anon can read cycle dates'
);

select throws_ok(
  $$select * from public.teacher_accounts$$,
  '42501',
  null,
  'anon cannot read which account a teacher is linked to'
);

select throws_ok(
  $$insert into public.genres (id, name) values ('anon-genre', 'Anon')$$,
  '42501',
  null,
  'anon cannot create a genre'
);

reset role;

-- Every teacher link, the seed's included, before a member tries to delete them.
select isnt(
  set_config('cb.links_before', (select count(*)::text from public.teacher_accounts), true), null,
  'the teacher links are counted before the member block');

-- ============================================================
-- Group E: a member (signed in, not admin) reads but never writes
-- ============================================================
set local role authenticated;
set local request.jwt.claims to '{"sub":"c0000000-0000-0000-0000-000000000002","role":"authenticated"}';

select throws_ok(
  $$insert into public.genres (id, name) values ('member-genre', 'Member')$$,
  '42501',
  null,
  'a member cannot create a genre'
);

update public.genres set name = 'Hijacked' where id = 'test-genre';
delete from public.holidays where day = '2026-12-24';

select is(
  (select name from public.genres where id = 'test-genre'),
  'Test Genre Renamed',
  'a member cannot rename a genre'
);

select is(
  (select count(*)::int from public.holidays where day = '2026-12-24'),
  1,
  'a member cannot delete a holiday'
);

select is(
  (select count(*)::int from public.course_cycles where course_id = 'c1000000-0000-0000-0000-000000000001'),
  2,
  'a member sees the course cycles'
);

select is(
  (select count(*)::int from public.teacher_accounts),
  1,
  'the linked teacher sees exactly their own teacher account link'
);

set local request.jwt.claims to '{"sub":"c0000000-0000-0000-0000-000000000003","role":"authenticated"}';
select is(
  (select count(*)::int from public.teacher_accounts),
  0,
  'a member who is not linked to a teacher sees no teacher account link'
);
set local request.jwt.claims to '{"sub":"c0000000-0000-0000-0000-000000000002","role":"authenticated"}';

select throws_ok(
  $$insert into public.teacher_accounts (teacher_id, profile_id) values ('second-teacher', 'c0000000-0000-0000-0000-000000000002')$$,
  '42501',
  null,
  'a member cannot link themselves to a teacher'
);

select throws_ok(
  $$insert into public.course_cycles (course_id, starts_on, ends_on)
    values ('c1000000-0000-0000-0000-000000000001', '2027-03-01', '2027-03-31')$$,
  '42501',
  null,
  'a member cannot create a course cycle'
);

select throws_ok(
  $$insert into public.teachers (id, name) values ('member-teacher', 'M')$$,
  '42501',
  null,
  'a member cannot create a teacher'
);

select throws_ok(
  $$insert into public.courses (genre_id, room_id, starts_on) values ('test-genre', 'sala-1', '2027-01-01')$$,
  '42501',
  null,
  'a member cannot create a course'
);

update public.courses set course_price = 0 where id = 'c1000000-0000-0000-0000-000000000001';

select is(
  (select course_price from public.courses where id = 'c1000000-0000-0000-0000-000000000001'),
  150.00::numeric,
  'a member cannot change a course price'
);

select throws_ok(
  $$insert into public.cycle_slots (cycle_id, weekday, starts_at, ends_at)
    values ('c1100000-0000-0000-0000-000000000001', 5, '10:00', '11:00')$$,
  '42501',
  null,
  'a member cannot add a cycle slot'
);

update public.cycle_slots set starts_at = '07:00' where cycle_id = 'c1100000-0000-0000-0000-000000000001';
delete from public.cycle_slots where cycle_id = 'c1100000-0000-0000-0000-000000000001';
update public.course_cycles set monthly_price = 0 where id = 'c1100000-0000-0000-0000-000000000001';
update public.course_cycles set ends_on = '2027-06-30';
delete from public.teacher_accounts;

reset role;

select results_eq(
  $$select weekday, starts_at from public.cycle_slots where cycle_id = 'c1100000-0000-0000-0000-000000000001'$$,
  $$values (0::smallint, '08:00'::time)$$,
  'a member cannot change or remove a cycle slot'
);

select is(
  (select monthly_price from public.course_cycles where id = 'c1100000-0000-0000-0000-000000000001'),
  40.00::numeric,
  'a member cannot change a cycle price'
);

select is(
  (select ends_on from public.course_cycles where course_id = 'c1000000-0000-0000-0000-000000000001' and starts_on = '2026-11-30'),
  '2026-12-31'::date,
  'a member cannot move a course cycle'
);

select is(
  (select count(*)::int from public.teacher_accounts),
  current_setting('cb.links_before')::int,
  'a member cannot remove a teacher account link'
);

-- ============================================================
-- Group F: deleting a linked account keeps the teacher (account lifecycle)
-- ============================================================
select is(
  private.delete_account('c0000000-0000-0000-0000-000000000002'),
  1,
  'the linked member account is deleted'
);

select ok(
  exists (select 1 from public.teachers where id = 'test-teacher'),
  'deleting a linked account keeps the teacher'
);

select is(
  (select count(*)::int from public.teacher_accounts where teacher_id = 'test-teacher'),
  0,
  'deleting a linked account removes its teacher link'
);

select * from finish();
rollback;
