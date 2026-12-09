-- Attendance by course and make-ups (business model delivery 4, T2). Proves
-- supabase/migrations/20261208120000_course_attendance.sql: the absence and
-- make-up rules and their errcodes, who may call what, the roster and the
-- summaries, the RLS reads, the cascade on a subscription delete and the
-- retention changes.
--
-- Fixed dates only; nothing depends on today's date. Absences are marked on a
-- November 2026 cycle (over); the "class not ended" rule is proven through
-- private.class_ended with a fixed instant and through a January 2099 cycle.
--   Course A (teacher att-ta), Monday and Wednesday 19:00-20:30:
--     N  1-30 Nov 2026: 2 4 9 11 16 18 23 25 30 (18 Nov is cancelled)
--     D  1-31 Dec 2026: 2 7 14 16 21 23 28 30 (holidays 8, 9, 25)
--     F  1-31 Jan 2099
--   Course B (teacher att-tb), Tuesday 19:00-20:30, 1-30 Nov 2026: 3 10 17 24.
begin;

select plan(98);

insert into auth.users (
  id, instance_id, aud, role, email, email_confirmed_at, last_sign_in_at, raw_app_meta_data, raw_user_meta_data,
  created_at, updated_at
)
select v.id::uuid, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', v.email, v.at, v.at,
  '{"provider":"email","providers":["email"]}',
  ('{"full_name":"' || v.name || '","consent_version":"2026-01-01"}')::jsonb, v.at, v.at
from (
  values
    ('eeee0000-0000-0000-0000-0000000000a1', 'admin@att.test', 'Ada Admin', now()),
    ('eeee0000-0000-0000-0000-0000000000b1', 'mia@att.test', 'Mia Member', now()),
    ('eeee0000-0000-0000-0000-0000000000b2', 'noe@att.test', 'Noe Member', now()),
    ('eeee0000-0000-0000-0000-0000000000b5', 'tea@att.test', 'Tea Teacher', now()),
    ('eeee0000-0000-0000-0000-0000000000b6', 'teb@att.test', 'Teb Teacher', now()),
    ('eeee0000-0000-0000-0000-0000000000b7', 'dormant-teacher@att.test', 'Dormant Teacher', now() - interval '3 years'),
    ('eeee0000-0000-0000-0000-0000000000b8', 'dormant-plain@att.test', 'Dormant Plain', now() - interval '3 years')
) as v (id, email, name, at);

update public.profiles set full_name = '  ' where id = 'eeee0000-0000-0000-0000-0000000000b2';
update public.profiles set is_admin = true where id = 'eeee0000-0000-0000-0000-0000000000a1';

insert into public.people (id, first_name, last_name) values
  ('eeee0000-0000-0000-0000-0000000000c1', 'Gael', 'Guest'),
  ('eeee0000-0000-0000-0000-0000000000c2', 'Pia', 'Guest');

insert into public.teachers (id, name) values ('att-ta', 'Teacher A'), ('att-tb', 'Teacher B');
insert into public.teacher_accounts (teacher_id, profile_id) values
  ('att-ta', 'eeee0000-0000-0000-0000-0000000000b5'),
  ('att-tb', 'eeee0000-0000-0000-0000-0000000000b6');

insert into public.rooms (id, name) values ('sala-att', 'Sala Att');
insert into public.genres (id, name) values ('att-genre', 'Att Genre');
insert into public.holidays (day, name)
values ('2026-12-08', 'Inmaculada Concepción'), ('2026-12-09', 'Batalla de Ayacucho'), ('2026-12-25', 'Navidad')
on conflict (day) do nothing;

insert into public.courses (id, genre_id, teacher_id, room_id, starts_on) values
  ('eeee0000-0000-0000-0000-000000000101', 'att-genre', 'att-ta', 'sala-att', '2026-01-01'),
  ('eeee0000-0000-0000-0000-000000000102', 'att-genre', 'att-tb', 'sala-att', '2026-01-01');

insert into public.course_cycles (id, course_id, starts_on, ends_on, monthly_price) values
  ('eeee0000-0000-0000-0000-000000000201', 'eeee0000-0000-0000-0000-000000000101', '2026-11-01', '2026-11-30', 100),
  ('eeee0000-0000-0000-0000-000000000202', 'eeee0000-0000-0000-0000-000000000101', '2026-12-01', '2026-12-31', 100),
  ('eeee0000-0000-0000-0000-000000000203', 'eeee0000-0000-0000-0000-000000000101', '2099-01-01', '2099-01-31', 100),
  ('eeee0000-0000-0000-0000-000000000211', 'eeee0000-0000-0000-0000-000000000102', '2026-11-01', '2026-11-30', 100);
insert into public.cycle_slots (cycle_id, weekday, starts_at, ends_at)
select c.id::uuid, w.weekday, '19:00'::time, '20:30'::time
from (
  values ('eeee0000-0000-0000-0000-000000000201'), ('eeee0000-0000-0000-0000-000000000202'),
    ('eeee0000-0000-0000-0000-000000000203')
) as c (id)
cross join (values (1), (3)) as w (weekday)
union all
select 'eeee0000-0000-0000-0000-000000000211'::uuid, 2, '19:00'::time, '20:30'::time;

insert into public.class_cancellations (course_id, date, starts_at)
values ('eeee0000-0000-0000-0000-000000000101', '2026-11-18', '19:00');

-- Subscriptions (all confirmed but the pending one) and their plans:
--   MIA     Mia, partial on N from 9 Nov, 3 classes: 9 11 16
--   GAEL    Gael, full on N
--   ORPHAN  no person, full on N
--   PEND    Noe, pending, full on N
--   DEC     Gael, partial on D from 14 Dec, 2 classes: 14 16
--   FUT     Gael, full on F
--   OTHER   Noe, full on B's cycle
--   CANC    Noe, cancelled, full on N
insert into public.subscriptions (id, person_id, origin, source, status, amount, decided_at)
select v.id::uuid, (select pe.id from public.people pe where pe.id::text = v.person or pe.profile_id::text = v.person),
  'course', 'admin', v.status, 100, case when v.status = 'pending' then null else now() end
from (
  values
    ('eeee0000-0000-0000-0000-000000000301', 'eeee0000-0000-0000-0000-0000000000b1', 'confirmed'),
    ('eeee0000-0000-0000-0000-000000000302', 'eeee0000-0000-0000-0000-0000000000c1', 'confirmed'),
    ('eeee0000-0000-0000-0000-000000000303', null, 'confirmed'),
    ('eeee0000-0000-0000-0000-000000000304', 'eeee0000-0000-0000-0000-0000000000b2', 'pending'),
    ('eeee0000-0000-0000-0000-000000000305', 'eeee0000-0000-0000-0000-0000000000c1', 'confirmed'),
    ('eeee0000-0000-0000-0000-000000000306', 'eeee0000-0000-0000-0000-0000000000c1', 'confirmed'),
    ('eeee0000-0000-0000-0000-000000000307', 'eeee0000-0000-0000-0000-0000000000b2', 'confirmed'),
    ('eeee0000-0000-0000-0000-000000000308', 'eeee0000-0000-0000-0000-0000000000b2', 'cancelled')
) as v (id, person, status);

insert into public.subscription_plans (id, subscription_id, course_id, cycle_id, first_class, class_count) values
  ('eeee0000-0000-0000-0000-000000000401', 'eeee0000-0000-0000-0000-000000000301',
   'eeee0000-0000-0000-0000-000000000101', 'eeee0000-0000-0000-0000-000000000201', '2026-11-09', 3),
  ('eeee0000-0000-0000-0000-000000000402', 'eeee0000-0000-0000-0000-000000000302',
   'eeee0000-0000-0000-0000-000000000101', 'eeee0000-0000-0000-0000-000000000201', null, null),
  ('eeee0000-0000-0000-0000-000000000403', 'eeee0000-0000-0000-0000-000000000303',
   'eeee0000-0000-0000-0000-000000000101', 'eeee0000-0000-0000-0000-000000000201', null, null),
  ('eeee0000-0000-0000-0000-000000000404', 'eeee0000-0000-0000-0000-000000000304',
   'eeee0000-0000-0000-0000-000000000101', 'eeee0000-0000-0000-0000-000000000201', null, null),
  ('eeee0000-0000-0000-0000-000000000405', 'eeee0000-0000-0000-0000-000000000305',
   'eeee0000-0000-0000-0000-000000000101', 'eeee0000-0000-0000-0000-000000000202', '2026-12-14', 2),
  ('eeee0000-0000-0000-0000-000000000406', 'eeee0000-0000-0000-0000-000000000306',
   'eeee0000-0000-0000-0000-000000000101', 'eeee0000-0000-0000-0000-000000000203', null, null),
  ('eeee0000-0000-0000-0000-000000000407', 'eeee0000-0000-0000-0000-000000000307',
   'eeee0000-0000-0000-0000-000000000102', 'eeee0000-0000-0000-0000-000000000211', null, null),
  ('eeee0000-0000-0000-0000-000000000408', 'eeee0000-0000-0000-0000-000000000308',
   'eeee0000-0000-0000-0000-000000000101', 'eeee0000-0000-0000-0000-000000000201', null, null);

-- ------------------------------------------------------------
-- 1. The helpers and the privileges.
-- ------------------------------------------------------------
select is(private.class_ended ('2026-12-14', '20:30', '2026-12-15 01:29:59+00'), false,
  'a class has not ended one second before its end, in Lima time');
select is(private.class_ended ('2026-12-14', '20:30', '2026-12-15 01:30:00+00'), true,
  'a class has ended at its end, in Lima time (UTC-5)');
select is(private.class_ended ('2026-12-14', '20:30', '2026-12-14 20:30:00+00'), false,
  'the end is Lima time, not UTC');

select is(
  (select count(*)::int from unnest(array[
    'public.admin_mark_absence(uuid,date,time)', 'public.admin_clear_absence(uuid,date,time)',
    'public.admin_record_makeup(uuid,date,time,date,time)', 'public.class_roster(uuid,date,time)',
    'public.class_summaries(date,date)'
  ]::regprocedure[]) f where has_function_privilege('anon', f, 'execute')),
  0, 'anon cannot execute any of the five functions');
select is(
  (select count(*)::int from unnest(array[
    'public.admin_mark_absence(uuid,date,time)', 'public.admin_clear_absence(uuid,date,time)',
    'public.admin_record_makeup(uuid,date,time,date,time)', 'public.class_roster(uuid,date,time)',
    'public.class_summaries(date,date)'
  ]::regprocedure[]) f where has_function_privilege('authenticated', f, 'execute')),
  5, 'authenticated can execute all five');
select is(
  (select count(*)::int from pg_class c join pg_namespace n on n.oid = c.relnamespace
   where n.nspname = 'public' and c.relname in ('class_absences', 'makeups') and c.relrowsecurity),
  2, 'both tables have RLS on');
select is(
  (select count(*)::int from information_schema.role_table_grants
   where table_schema = 'public' and table_name in ('class_absences', 'makeups')
     and grantee in ('anon', 'authenticated', 'public') and privilege_type <> 'SELECT'),
  0, 'no client can insert, update or delete the tables');

select is(
  (select count(*)::int from unnest(array['public.class_absences', 'public.makeups']::regclass[]) t
   where has_table_privilege('anon', t, 'select')),
  0, 'anon cannot select from either table');

-- ------------------------------------------------------------
-- 2. Who may call what: a plain member, the other course's teacher, the
-- course's teacher.
-- ------------------------------------------------------------
set local role authenticated;
set local request.jwt.claims to '{"sub":"eeee0000-0000-0000-0000-0000000000b1","role":"authenticated"}';

select throws_ok(
  $$select public.admin_mark_absence('eeee0000-0000-0000-0000-000000000401', '2026-11-09', '19:00')$$,
  '42501', null, 'a member cannot mark an absence');
select throws_ok(
  $$select public.admin_clear_absence('eeee0000-0000-0000-0000-000000000401', '2026-11-09', '19:00')$$,
  '42501', null, 'a member cannot clear an absence');
select throws_ok(
  $$select public.admin_record_makeup('eeee0000-0000-0000-0000-000000000401', '2026-11-09', '19:00', '2026-11-02', '19:00')$$,
  '42501', null, 'a member cannot record a make-up');
select throws_ok(
  $$select public.admin_remove_makeup('eeee0000-0000-0000-0000-0000000009ff')$$,
  '42501', null, 'a member cannot remove a make-up');
select throws_ok(
  $$select * from public.class_roster('eeee0000-0000-0000-0000-000000000101', '2026-11-09', '19:00')$$,
  '42501', null, 'a member cannot read a roster');
select throws_ok(
  $$select * from public.class_summaries('2026-11-01', '2026-11-30')$$,
  '42501', null, 'a member cannot read the summaries');

set local request.jwt.claims to '{"sub":"eeee0000-0000-0000-0000-0000000000b6","role":"authenticated"}';
select throws_ok(
  $$select * from public.class_roster('eeee0000-0000-0000-0000-000000000101', '2026-11-09', '19:00')$$,
  '42501', null, 'the teacher of another course cannot read the roster');
select throws_ok(
  $$select public.admin_mark_absence('eeee0000-0000-0000-0000-000000000401', '2026-11-09', '19:00')$$,
  '42501', null, 'a teacher cannot mark an absence');
select is(
  (select count(*)::int from public.class_summaries('2026-11-01', '2026-11-30') where course_id =
     'eeee0000-0000-0000-0000-000000000101'),
  0, 'the other course''s teacher gets none of course A in the summaries');
select is(
  (select count(*)::int from public.teacher_accounts), 1, 'a teacher reads only their own teacher_accounts row');

set local request.jwt.claims to '{"sub":"eeee0000-0000-0000-0000-0000000000b1","role":"authenticated"}';
select is((select count(*)::int from public.teacher_accounts), 0, 'a member reads no teacher_accounts row');
reset role;

-- ------------------------------------------------------------
-- 3. admin_mark_absence.
-- ------------------------------------------------------------
set local role authenticated;
set local request.jwt.claims to '{"sub":"eeee0000-0000-0000-0000-0000000000a1","role":"authenticated"}';

select lives_ok(
  $$select public.admin_mark_absence('eeee0000-0000-0000-0000-000000000401', '2026-11-09', '19:00')$$,
  'the admin marks an absence of a class that ended');
select lives_ok(
  $$select public.admin_mark_absence('eeee0000-0000-0000-0000-000000000401', '2026-11-09', '19:00')$$,
  'marking it again is idempotent');
select is(
  (select count(*)::int from public.class_absences where plan_id = 'eeee0000-0000-0000-0000-000000000401'),
  1, 'one row after two marks');
select is(
  (select created_by from public.class_absences where plan_id = 'eeee0000-0000-0000-0000-000000000401'),
  'eeee0000-0000-0000-0000-0000000000a1'::uuid, 'created_by is the admin');
select lives_ok(
  $$select public.admin_mark_absence('eeee0000-0000-0000-0000-000000000401', '2026-11-11', '19:00'),
           public.admin_mark_absence('eeee0000-0000-0000-0000-000000000401', '2026-11-16', '19:00')$$,
  'the other two classes of the partial plan');
select throws_ok(
  $$select public.admin_mark_absence('eeee0000-0000-0000-0000-0000000009ff', '2026-11-09', '19:00')$$,
  'P0002', null, 'no plan: P0002');
select throws_ok(
  $$select public.admin_mark_absence('eeee0000-0000-0000-0000-000000000404', '2026-11-09', '19:00')$$,
  '23514', null, 'a pending subscription has no absences');
select throws_ok(
  $$select public.admin_mark_absence('eeee0000-0000-0000-0000-000000000408', '2026-11-09', '19:00')$$,
  '23514', null, 'a cancelled subscription has no absences');
select throws_ok(
  $$select public.admin_mark_absence('eeee0000-0000-0000-0000-000000000401', '2026-11-02', '19:00')$$,
  '22023', null, 'a class of the cycle before the partial plan''s first class is not a class of the plan');
select throws_ok(
  $$select public.admin_mark_absence('eeee0000-0000-0000-0000-000000000401', '2026-11-10', '19:00')$$,
  '22023', null, 'a day with no class');
select throws_ok(
  $$select public.admin_mark_absence('eeee0000-0000-0000-0000-000000000401', '2026-11-09', '20:00')$$,
  '22023', null, 'the date is a class but not at that start');
select throws_ok(
  $$select public.admin_mark_absence('eeee0000-0000-0000-0000-000000000402', '2026-11-18', '19:00')$$,
  '22023', null, 'a cancelled class has no absence');
select throws_ok(
  $$select public.admin_mark_absence('eeee0000-0000-0000-0000-000000000406', '2099-01-05', '19:00')$$,
  '23514', null, 'a class that has not ended cannot be marked absent');
select lives_ok(
  $$select public.admin_mark_absence('eeee0000-0000-0000-0000-000000000402', '2026-11-04', '19:00')$$,
  'a full plan''s class can be marked');

-- A plan whose cycle was deleted keeps no class.
reset role;
update public.subscription_plans set cycle_id = null where id = 'eeee0000-0000-0000-0000-000000000403';
set local role authenticated;
set local request.jwt.claims to '{"sub":"eeee0000-0000-0000-0000-0000000000a1","role":"authenticated"}';
select throws_ok(
  $$select public.admin_mark_absence('eeee0000-0000-0000-0000-000000000403', '2026-11-09', '19:00')$$,
  '22023', null, 'a plan with no cycle has no classes');
reset role;
update public.subscription_plans set cycle_id = 'eeee0000-0000-0000-0000-000000000201'
where id = 'eeee0000-0000-0000-0000-000000000403';

-- ------------------------------------------------------------
-- 4. admin_record_makeup. MIA has absences on 9, 11 and 16 Nov; DEC (Salsa
-- Mon/Wed, partial from 14 Dec) gets its absences straight in, since the time
-- rule belongs to admin_mark_absence.
-- ------------------------------------------------------------
insert into public.class_absences (plan_id, class_date, starts_at) values
  ('eeee0000-0000-0000-0000-000000000405', '2026-12-14', '19:00'),
  ('eeee0000-0000-0000-0000-000000000405', '2026-12-16', '19:00');

set local role authenticated;
set local request.jwt.claims to '{"sub":"eeee0000-0000-0000-0000-0000000000a1","role":"authenticated"}';

select throws_ok(
  $$select public.admin_record_makeup('eeee0000-0000-0000-0000-0000000009ff', '2026-11-09', '19:00', '2026-11-02', '19:00')$$,
  'P0002', null, 'make-up: no plan');
select throws_ok(
  $$select public.admin_record_makeup('eeee0000-0000-0000-0000-000000000404', '2026-11-09', '19:00', '2026-11-02', '19:00')$$,
  '23514', null, 'make-up: a pending subscription');
select throws_ok(
  $$select public.admin_record_makeup('eeee0000-0000-0000-0000-000000000402', '2026-11-04', '19:00', '2026-11-02', '19:00')$$,
  '23514', null, 'make-up: a full plan has none');
select throws_ok(
  $$select public.admin_record_makeup('eeee0000-0000-0000-0000-000000000401', '2026-11-04', '19:00', '2026-11-02', '19:00')$$,
  '22023', null, 'make-up: the missed class has no absence');
select throws_ok(
  $$select public.admin_record_makeup('eeee0000-0000-0000-0000-000000000401', '2026-11-09', '19:00', '2026-11-11', '19:00')$$,
  '22023', null, 'make-up: a class of the plan is not a make-up');
select throws_ok(
  $$select public.admin_record_makeup('eeee0000-0000-0000-0000-000000000401', '2026-11-09', '19:00', '2026-11-03', '19:00')$$,
  '22023', null, 'make-up: not a class of the cycle');
select throws_ok(
  $$select public.admin_record_makeup('eeee0000-0000-0000-0000-000000000401', '2026-11-09', '19:00', '2026-11-18', '19:00')$$,
  '22023', null, 'make-up: a cancelled class');
select throws_ok(
  $$select public.admin_record_makeup('eeee0000-0000-0000-0000-000000000401', '2026-11-09', '19:00', '2026-12-02', '19:00')$$,
  '22023', null, 'make-up: a class of another cycle');
select throws_ok(
  $$select public.admin_record_makeup('eeee0000-0000-0000-0000-000000000405', '2026-12-14', '19:00', '2026-12-09', '19:00')$$,
  '22023', null, 'make-up: a holiday');

select lives_ok(
  $$select public.admin_record_makeup('eeee0000-0000-0000-0000-000000000401', '2026-11-09', '19:00', '2026-11-02', '19:00')$$,
  'make-up: a class of the cycle the plan does not hold');
select is(
  (select created_by from public.makeups where plan_id = 'eeee0000-0000-0000-0000-000000000401'),
  'eeee0000-0000-0000-0000-0000000000a1'::uuid, 'the make-up records the admin');
select throws_ok(
  $$select public.admin_record_makeup('eeee0000-0000-0000-0000-000000000401', '2026-11-09', '19:00', '2026-11-04', '19:00')$$,
  '23505', null, 'make-up: the absence already has one');
select throws_ok(
  $$select public.admin_record_makeup('eeee0000-0000-0000-0000-000000000401', '2026-11-11', '19:00', '2026-11-02', '19:00')$$,
  '23505', null, 'make-up: the class is already this plan''s make-up');
select lives_ok(
  $$select public.admin_record_makeup('eeee0000-0000-0000-0000-000000000401', '2026-11-11', '19:00', '2026-11-04', '19:00')$$,
  'make-up: the second one');
select throws_ok(
  $$select public.admin_record_makeup('eeee0000-0000-0000-0000-000000000401', '2026-11-16', '19:00', '2026-11-23', '19:00')$$,
  '23514', null, 'make-up: at most 2 per plan');
select throws_ok(
  $$select public.admin_clear_absence('eeee0000-0000-0000-0000-000000000401', '2026-11-09', '19:00')$$,
  '23503', null, 'an absence with a make-up cannot be cleared');
select lives_ok(
  $$select public.admin_record_makeup('eeee0000-0000-0000-0000-000000000405', '2026-12-14', '19:00', '2026-12-21', '19:00')$$,
  'make-up: a future date is allowed (Salsa December, 2 14 ... 28 30)');
select is(
  (select pg_typeof(public.admin_record_makeup('eeee0000-0000-0000-0000-000000000405', '2026-12-16', '19:00',
     '2026-12-28', '19:00'))::text),
  'uuid', 'the make-up returns its id');

-- ------------------------------------------------------------
-- 5. admin_clear_absence.
-- ------------------------------------------------------------
select lives_ok(
  $$select public.admin_clear_absence('eeee0000-0000-0000-0000-000000000401', '2026-11-16', '19:00')$$,
  'an absence with no make-up is cleared');
select throws_ok(
  $$select public.admin_clear_absence('eeee0000-0000-0000-0000-000000000401', '2026-11-16', '19:00')$$,
  'P0002', null, 'clearing it again: no absence');
select is(
  (select count(*)::int from public.class_absences where plan_id = 'eeee0000-0000-0000-0000-000000000401'),
  2, 'two absences are left');

-- ------------------------------------------------------------
-- 6. The roster (9 Nov: Gael full, Mia absent, the orphan, no Noe pending;
-- 2 Nov: the make-up).
-- ------------------------------------------------------------
select is(
  (select plan_id from public.class_roster('eeee0000-0000-0000-0000-000000000101', '2026-11-09', '19:00')
   where display_name = 'Mia Member'),
  'eeee0000-0000-0000-0000-000000000401'::uuid, 'the admin''s roster carries the plan id');
select results_eq(
  $$select kind, display_name, plan_kind, plan_class_count, absent, missed_date, person_id is not null
    from public.class_roster('eeee0000-0000-0000-0000-000000000101', '2026-11-09', '19:00')$$,
  $$values
    ('enrolled'::text, 'Gael Guest'::text, 'full'::text, null::integer, false, null::date, true),
    ('enrolled', 'Mia Member', 'partial', 3, true, null, true),
    ('enrolled', null, 'full', null, false, null, false)$$,
  'the admin''s roster: names, plan kind, absent, and the person''s id');
select results_eq(
  $$select kind, display_name, plan_kind, plan_class_count, absent, missed_date, missed_starts_at
    from public.class_roster('eeee0000-0000-0000-0000-000000000101', '2026-11-02', '19:00')$$,
  $$values
    ('enrolled'::text, 'Gael Guest'::text, 'full'::text, null::integer, false, null::date, null::time),
    ('enrolled', null, 'full', null, false, null, null),
    ('makeup', 'Mia Member', 'partial', 3, false, '2026-11-09', '19:00')$$,
  'the roster lists a make-up with the class it recovers, after the enrolled');
select is(
  (select count(*)::int from public.class_roster('eeee0000-0000-0000-0000-000000000101', '2026-11-10', '19:00')),
  0, 'a day with no class has an empty roster');
select is(
  (select count(*)::int from public.class_roster('eeee0000-0000-0000-0000-000000000101', '2026-11-18', '19:00')),
  0, 'a cancelled class has an empty roster');

select is(
  (select display_name from public.class_roster('eeee0000-0000-0000-0000-000000000102', '2026-11-03', '19:00')),
  'noe@att.test', 'the admin sees the directory name: the email of an account with no profile name');

-- Taken as the admin: the teacher reads no make-up, so a lookup as the teacher would pass null.
select isnt(
  set_config('att.makeup_id', (select id::text from public.makeups limit 1), true), null,
  'the admin has a real make-up for the teacher to try');
set local request.jwt.claims to '{"sub":"eeee0000-0000-0000-0000-0000000000b5","role":"authenticated"}';
select results_eq(
  $$select kind, display_name, person_id
    from public.class_roster('eeee0000-0000-0000-0000-000000000101', '2026-11-09', '19:00')$$,
  $$values ('enrolled'::text, 'Gael Guest'::text, null::uuid), ('enrolled', 'Mia Member', null),
           ('enrolled', null, null)$$,
  'the course''s teacher sees the names and no person id');
select is(
  (select count(*)::int from public.class_roster('eeee0000-0000-0000-0000-000000000101', '2026-11-02', '19:00')
   where person_id is not null or plan_id is not null or plan_kind is not null or plan_class_count is not null),
  0, 'the teacher''s roster has no person id, plan id, plan kind or plan class count');
select is(
  (select count(*)::int from public.class_absences) + (select count(*)::int from public.makeups),
  0, 'a teacher reads no absence or make-up row');
select throws_ok(
  $$select public.admin_remove_makeup(current_setting('att.makeup_id')::uuid)$$,
  '42501', null, 'a teacher cannot remove a make-up');
set local request.jwt.claims to '{"sub":"eeee0000-0000-0000-0000-0000000000b6","role":"authenticated"}';
select results_eq(
  $$select display_name, person_id from public.class_roster('eeee0000-0000-0000-0000-000000000102', '2026-11-03', '19:00')$$,
  $$values (null::text, null::uuid)$$,
  'a teacher never gets a student''s email: no profile name gives null');
select is(
  (select count(*)::int from public.class_roster('eeee0000-0000-0000-0000-000000000102', '2026-11-03', '19:00')
   where display_name like '%@%'),
  0, 'no roster name a teacher reads is an email');
set local request.jwt.claims to '{"sub":"eeee0000-0000-0000-0000-0000000000b5","role":"authenticated"}';
select throws_ok(
  $$select public.admin_mark_absence('eeee0000-0000-0000-0000-000000000401', '2026-11-09', '19:00')$$,
  '42501', null, 'the course''s teacher still cannot mark an absence');

-- ------------------------------------------------------------
-- 7. The summaries.
-- ------------------------------------------------------------
select results_eq(
  $$select enrolled, absences, makeups from public.class_summaries('2026-11-01', '2026-11-30')
    where course_id = 'eeee0000-0000-0000-0000-000000000101' and class_date = '2026-11-09'$$,
  $$values (3, 1, 0)$$,
  'a teacher''s summary of 9 Nov: 3 enrolled, 1 absence, no make-up');
select results_eq(
  $$select enrolled, absences, makeups from public.class_summaries('2026-11-01', '2026-11-30')
    where course_id = 'eeee0000-0000-0000-0000-000000000101' and class_date = '2026-11-02'$$,
  $$values (2, 0, 1)$$,
  'a make-up counts in the class it happens');
select is(
  (select count(*)::int from public.class_summaries('2026-11-01', '2026-11-30')),
  8, 'the teacher gets their 8 classes of November (18 Nov cancelled, left out)');
select is(
  (select count(*)::int from public.class_summaries('2026-11-18', '2026-11-18')), 0,
  'a cancelled class is not in the summaries');

set local request.jwt.claims to '{"sub":"eeee0000-0000-0000-0000-0000000000a1","role":"authenticated"}';
select is(
  (select count(*)::int from public.class_summaries('2026-11-01', '2026-11-30')
   where course_id in ('eeee0000-0000-0000-0000-000000000101', 'eeee0000-0000-0000-0000-000000000102')),
  12, 'the admin gets every course: 8 of A and 4 of B');
select is(
  (select enrolled from public.class_summaries('2026-11-03', '2026-11-03')
   where course_id = 'eeee0000-0000-0000-0000-000000000102'),
  1, 'course B on 3 Nov has its one enrolled');
select lives_ok($$select * from public.class_summaries('2026-11-01', '2027-01-02')$$, 'a range of 62 days');
select throws_ok($$select * from public.class_summaries('2026-11-01', '2027-01-03')$$,
  '22023', null, 'a range of 63 days');
select throws_ok($$select * from public.class_summaries('2026-11-30', '2026-11-01')$$,
  '22023', null, 'a range that ends before it starts');

-- ------------------------------------------------------------
-- 8. RLS reads.
-- ------------------------------------------------------------
-- Only this file's plans: the local seed adds absences of its own.
select is((select count(*)::int from public.class_absences where plan_id::text like 'eeee0000-%'), 5,
  'the admin reads every absence');
set local request.jwt.claims to '{"sub":"eeee0000-0000-0000-0000-0000000000b1","role":"authenticated"}';
select results_eq(
  $$select class_date from public.class_absences order by class_date$$,
  $$values ('2026-11-09'::date), ('2026-11-11')$$,
  'a member sees their own absences');
select is((select count(*)::int from public.makeups), 2, 'a member sees their own make-ups');
set local request.jwt.claims to '{"sub":"eeee0000-0000-0000-0000-0000000000b2","role":"authenticated"}';
select is(
  (select count(*)::int from public.class_absences) + (select count(*)::int from public.makeups),
  0, 'another member sees none');
reset role;

-- ------------------------------------------------------------
-- 8b. admin_remove_makeup. MIA's make-ups: 9 Nov -> 2 Nov and 11 Nov -> 4 Nov.
-- 2 Nov then becomes a holiday: the make-up can still be removed.
-- ------------------------------------------------------------
insert into public.holidays (day, name) values ('2026-11-02', 'Att test holiday') on conflict (day) do nothing;
set local role authenticated;
set local request.jwt.claims to '{"sub":"eeee0000-0000-0000-0000-0000000000a1","role":"authenticated"}';
select throws_ok(
  $$select public.admin_remove_makeup('eeee0000-0000-0000-0000-0000000009ff')$$,
  'P0002', null, 'removing an unknown make-up: P0002');
select lives_ok(
  $$select public.admin_remove_makeup((select id from public.makeups
    where plan_id = 'eeee0000-0000-0000-0000-000000000401' and makeup_date = '2026-11-02'))$$,
  'the admin removes a make-up whose class became a holiday');
select is(
  (select count(*)::int from public.makeups where plan_id = 'eeee0000-0000-0000-0000-000000000401'),
  1, 'the plan has one make-up fewer');
select lives_ok(
  $$select public.admin_clear_absence('eeee0000-0000-0000-0000-000000000401', '2026-11-09', '19:00'),
           public.admin_mark_absence('eeee0000-0000-0000-0000-000000000401', '2026-11-09', '19:00')$$,
  'its absence can now be cleared (and marked again)');
select lives_ok(
  $$select public.admin_record_makeup('eeee0000-0000-0000-0000-000000000401', '2026-11-09', '19:00', '2026-11-23', '19:00')$$,
  'the removed make-up no longer counts toward the 2');
reset role;

-- ------------------------------------------------------------
-- 9. Retention.
-- ------------------------------------------------------------
-- Pia's subscriptions are old; her absence (June 2026) and then her make-up
-- (July 2026) are her latest activity.
insert into public.subscriptions (id, person_id, origin, source, status, amount, created_at, decided_at)
values ('eeee0000-0000-0000-0000-000000000501', 'eeee0000-0000-0000-0000-0000000000c2', 'course', 'admin',
  'confirmed', 100, '2020-01-01', '2020-01-01');
insert into public.subscription_plans (id, subscription_id, course_id, cycle_id, first_class, class_count)
values ('eeee0000-0000-0000-0000-000000000502', 'eeee0000-0000-0000-0000-000000000501',
  'eeee0000-0000-0000-0000-000000000101', 'eeee0000-0000-0000-0000-000000000201', '2026-11-09', 3);
select is(private.person_subscription_activity ('eeee0000-0000-0000-0000-0000000000c2'),
  '2020-01-01'::timestamptz, 'with no absence the activity is the subscription''s');
insert into public.class_absences (plan_id, class_date, starts_at, created_at)
values ('eeee0000-0000-0000-0000-000000000502', '2026-11-09', '19:00', '2026-06-01');
select is(private.person_subscription_activity ('eeee0000-0000-0000-0000-0000000000c2'),
  '2026-06-01'::timestamptz, 'an absence counts as activity');
insert into public.makeups (plan_id, missed_date, missed_starts_at, makeup_date, makeup_starts_at, created_at)
values ('eeee0000-0000-0000-0000-000000000502', '2026-11-09', '19:00', '2026-11-02', '19:00', '2026-07-01');
select is(private.person_subscription_activity ('eeee0000-0000-0000-0000-0000000000c2'),
  '2026-07-01'::timestamptz, 'a make-up counts as activity');

-- Two dormant accounts, as the account lifecycle fixtures; one is a teacher's.
insert into public.teachers (id, name) values ('att-td', 'Dormant Teacher');
insert into public.teacher_accounts (teacher_id, profile_id)
values ('att-td', 'eeee0000-0000-0000-0000-0000000000b7');
select private.purge_dormant_accounts ();
select is((select count(*)::int from auth.users where id = 'eeee0000-0000-0000-0000-0000000000b7'),
  1, 'a dormant account linked to a teacher is kept');
select is((select count(*)::int from auth.users where id = 'eeee0000-0000-0000-0000-0000000000b8'),
  0, 'a dormant account with no teacher link is deleted');
select is((select count(*)::int from auth.users where id = 'eeee0000-0000-0000-0000-0000000000b1'),
  1, 'an active account is kept');

-- Constraints and account deletion, as postgres.
select throws_ok(
  $$delete from public.class_absences
    where plan_id = 'eeee0000-0000-0000-0000-000000000401' and class_date = '2026-11-11'$$,
  '23503', null, 'a direct delete of an absence that has a make-up is refused');
select private.delete_account ('eeee0000-0000-0000-0000-0000000000b1');
select is(
  (select count(*)::int from public.class_absences where plan_id = 'eeee0000-0000-0000-0000-000000000401')
  + (select count(*)::int from public.makeups where plan_id = 'eeee0000-0000-0000-0000-000000000401'),
  4, 'deleting the student''s account leaves their absences and make-ups');
select private.delete_account ('eeee0000-0000-0000-0000-0000000000a1');
select is(
  (select count(*)::int from public.class_absences where created_by is not null)
  + (select count(*)::int from public.makeups where created_by is not null),
  0, 'deleting the admin''s account sets created_by to null');

-- ------------------------------------------------------------
-- 10. Deleting a subscription removes its absences and make-ups.
-- ------------------------------------------------------------
select lives_ok(
  $$delete from public.subscriptions where id = 'eeee0000-0000-0000-0000-000000000301'$$,
  'a subscription with an absence and a make-up is deleted');
select is(
  (select count(*)::int from public.class_absences where plan_id = 'eeee0000-0000-0000-0000-000000000401')
  + (select count(*)::int from public.makeups where plan_id = 'eeee0000-0000-0000-0000-000000000401'),
  0, 'and leaves no absence or make-up');

select * from finish();
rollback;
