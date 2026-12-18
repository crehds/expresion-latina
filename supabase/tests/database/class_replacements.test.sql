-- Teacher replacements (20261218130000_class_replacements.sql;
-- odd/tasks/teacher-replacements S3 S4): one class of a course given by another
-- teacher. Anyone reads the replacement (the schedule shows it); only the admin
-- writes it and reads or writes its internal note. A replacement names a real
-- occurrence, never a cancelled one, and cancelling the class drops it.
-- Fixtures are inserted as postgres in a room and on dates of their own; roles
-- are switched with `set local role`. The outer rollback undoes everything.
begin;

select plan(25);

-- ---- fixtures (as postgres) ----
insert into auth.users (
  id, instance_id, aud, role, email, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at
) values
  (
    'e6000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-000000000000',
    'authenticated', 'authenticated', 'replace-admin@example.com', now(),
    '{"provider":"email","providers":["email"]}',
    '{"full_name":"Admin Replacements","consent_version":"2026-01-01"}', now(), now()
  ),
  (
    'e6000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-000000000000',
    'authenticated', 'authenticated', 'replace-member@example.com', now(),
    '{"provider":"email","providers":["email"]}',
    '{"full_name":"Member Replacements","consent_version":"2026-01-01"}', now(), now()
  );
update public.profiles set is_admin = true where id = 'e6000000-0000-0000-0000-0000000000a1';

insert into public.rooms (id, name) values ('replace-room', 'Replace Room');
insert into public.genres (id, name) values ('replace-genre', 'Replace Genre');
insert into public.teachers (id, name) values
  ('replace-titular', 'Titular Teacher'), ('replace-other', 'Other Teacher');

-- One course, March 2031, Mondays 19:00-20:30 (2031-03-03 is a Monday).
insert into public.courses (id, genre_id, teacher_id, room_id, starts_on) values
  ('e6100000-0000-0000-0000-0000000000a1', 'replace-genre', 'replace-titular', 'replace-room', '2031-03-01');
insert into public.course_cycles (id, course_id, starts_on, ends_on) values
  ('e6110000-0000-0000-0000-0000000000a1', 'e6100000-0000-0000-0000-0000000000a1', '2031-03-01', '2031-03-31');
insert into public.cycle_slots (cycle_id, weekday, starts_at, ends_at) values
  ('e6110000-0000-0000-0000-0000000000a1', 1, '19:00', '20:30');

select ok(
  (select relrowsecurity from pg_class where oid = 'public.class_replacements'::regclass),
  'RLS is enabled on class_replacements'
);
select ok(
  (select relrowsecurity from pg_class where oid = 'public.class_replacement_notes'::regclass),
  'RLS is enabled on class_replacement_notes'
);

-- ---- the table's own rules (as postgres) ----
select throws_ok(
  $$insert into public.class_replacements (course_id, date, starts_at, teacher_id)
    values ('e6100000-0000-0000-0000-0000000000a1', '2031-03-10', '18:00', 'replace-other')$$,
  '23514',
  'course e6100000-0000-0000-0000-0000000000a1 has no class on 2031-03-10 at 18:00:00',
  'a replacement must name the start time of a slot'
);

select throws_ok(
  $$insert into public.class_replacements (course_id, date, starts_at, teacher_id)
    values ('e6100000-0000-0000-0000-0000000000a1', '2031-04-07', '19:00', 'replace-other')$$,
  '23514',
  'course e6100000-0000-0000-0000-0000000000a1 has no class on 2031-04-07 at 19:00:00',
  'a replacement must fall inside a cycle of the course'
);

select lives_ok(
  $$insert into public.class_replacements (id, course_id, date, starts_at, teacher_id)
    values ('e6200000-0000-0000-0000-000000000001', 'e6100000-0000-0000-0000-0000000000a1', '2031-03-10', '19:00', 'replace-other')$$,
  'a class occurrence can be given by another teacher'
);

select throws_ok(
  $$insert into public.class_replacements (course_id, date, starts_at, teacher_id)
    values ('e6100000-0000-0000-0000-0000000000a1', '2031-03-10', '19:00', 'replace-titular')$$,
  '23505',
  null,
  'an occurrence has one replacement'
);

select throws_ok(
  format(
    $$insert into public.class_replacement_notes (replacement_id, note)
      values ('e6200000-0000-0000-0000-000000000001', %L)$$,
    repeat('x', 501)
  ),
  '23514',
  null,
  'an internal note holds at most 500 characters'
);

select lives_ok(
  $$insert into public.class_replacement_notes (replacement_id, note)
    values ('e6200000-0000-0000-0000-000000000001', 'Titular at a congress')$$,
  'a replacement can carry an internal note'
);

select throws_ok(
  $$delete from public.teachers where id = 'replace-other'$$,
  '23503',
  null,
  'a teacher who replaced a class cannot be deleted while the record exists'
);

-- A cancelled class cannot be replaced; cancelling a replaced class drops it.
insert into public.class_cancellations (course_id, date, starts_at)
values ('e6100000-0000-0000-0000-0000000000a1', '2031-03-17', '19:00');

select throws_ok(
  $$insert into public.class_replacements (course_id, date, starts_at, teacher_id)
    values ('e6100000-0000-0000-0000-0000000000a1', '2031-03-17', '19:00', 'replace-other')$$,
  '23514',
  'course e6100000-0000-0000-0000-0000000000a1 is cancelled on 2031-03-17 at 19:00:00',
  'a cancelled class cannot be replaced'
);

select throws_ok(
  $$update public.class_replacements set date = '2031-03-17'
    where id = 'e6200000-0000-0000-0000-000000000001'$$,
  '23514',
  'course e6100000-0000-0000-0000-0000000000a1 is cancelled on 2031-03-17 at 19:00:00',
  'a replacement cannot be moved onto a cancelled class'
);

insert into public.class_replacements (id, course_id, date, starts_at, teacher_id)
values ('e6200000-0000-0000-0000-000000000002', 'e6100000-0000-0000-0000-0000000000a1', '2031-03-24', '19:00', 'replace-other');
insert into public.class_replacement_notes (replacement_id, note)
values ('e6200000-0000-0000-0000-000000000002', 'Dropped with the class');
insert into public.class_cancellations (course_id, date, starts_at)
values ('e6100000-0000-0000-0000-0000000000a1', '2031-03-24', '19:00');

select is(
  (select count(*)::int from public.class_replacements where id = 'e6200000-0000-0000-0000-000000000002'),
  0,
  'cancelling a replaced class drops its replacement'
);
select is(
  (select count(*)::int from public.class_replacement_notes where replacement_id = 'e6200000-0000-0000-0000-000000000002'),
  0,
  'and its internal note'
);
select is(
  (select count(*)::int from public.class_replacements where id = 'e6200000-0000-0000-0000-000000000001'),
  1,
  'cancelling another class leaves a replacement alone'
);

-- ---- anon: reads the replacement, never the note, writes nothing ----
set local role anon;
set local request.jwt.claims to '{"role":"anon"}';

select is(
  (select teacher_id from public.class_replacements where id = 'e6200000-0000-0000-0000-000000000001'),
  'replace-other',
  'anon reads who gives a replaced class'
);
select throws_ok(
  $$select note from public.class_replacement_notes$$,
  '42501',
  null,
  'anon cannot read the internal notes'
);
select throws_ok(
  $$insert into public.class_replacements (course_id, date, starts_at, teacher_id)
    values ('e6100000-0000-0000-0000-0000000000a1', '2031-03-03', '19:00', 'replace-other')$$,
  '42501',
  null,
  'anon cannot record a replacement'
);

-- ---- a member: reads the replacement, not the note, writes nothing ----
reset role;
set local role authenticated;
set local request.jwt.claims to '{"sub":"e6000000-0000-0000-0000-0000000000b1","role":"authenticated"}';

select is(
  (select count(*)::int from public.class_replacement_notes),
  0,
  'a member reads no internal note'
);
select throws_ok(
  $$insert into public.class_replacements (course_id, date, starts_at, teacher_id)
    values ('e6100000-0000-0000-0000-0000000000a1', '2031-03-03', '19:00', 'replace-other')$$,
  '42501',
  null,
  'a member cannot record a replacement'
);
select is_empty(
  $$delete from public.class_replacements where id = 'e6200000-0000-0000-0000-000000000001' returning id$$,
  'a member cannot remove a replacement'
);

-- ---- the admin: records, changes and removes ----
reset role;
set local role authenticated;
set local request.jwt.claims to '{"sub":"e6000000-0000-0000-0000-0000000000a1","role":"authenticated"}';

select is(
  (select note from public.class_replacement_notes where replacement_id = 'e6200000-0000-0000-0000-000000000001'),
  'Titular at a congress',
  'the admin reads the internal note'
);
select lives_ok(
  $$insert into public.class_replacements (id, course_id, date, starts_at, teacher_id)
    values ('e6200000-0000-0000-0000-000000000003', 'e6100000-0000-0000-0000-0000000000a1', '2031-03-03', '19:00', 'replace-other')$$,
  'the admin records a replacement'
);
select results_eq(
  $$update public.class_replacements set teacher_id = 'replace-titular'
    where id = 'e6200000-0000-0000-0000-000000000003' returning teacher_id$$,
  $$values ('replace-titular'::text)$$,
  'the admin changes who gives the class'
);
select results_eq(
  $$delete from public.class_replacements where id = 'e6200000-0000-0000-0000-000000000001' returning id$$,
  $$values ('e6200000-0000-0000-0000-000000000001'::uuid)$$,
  'the admin removes a replacement'
);

reset role;
select is(
  (select count(*)::int from public.class_replacement_notes where replacement_id = 'e6200000-0000-0000-0000-000000000001'),
  0,
  'removing a replacement removes its note'
);

select * from finish();
rollback;
