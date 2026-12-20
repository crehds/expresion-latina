-- Class postponements (20261221120000_class_postponements.sql;
-- odd/tasks/class-postponements T2, S2-S8, D1-D7): one class of a course moved
-- to another date and hours; the room; the mark "Por la postergación"; the
-- agreements of a postponement; where a moved class shows; who reads what.
-- Course P (March 2026, Wednesdays 19:00-20:30, its own room): 4, 11, 18 and
-- 25 March, all ended. The 11th moves to Saturday the 14th 13:00-14:30 (ended);
-- the 18th moves to 3 January 2099 (not ended). Plans of P: PA the member's,
-- partial from the 4th, 4 classes; PB another member's, full; PC a guest's,
-- full; PD pending; PE the member's second subscription, full.
-- Course F (March 2031, Mondays 19:00-20:30, same room), plan PF a guest's.
-- Course S (May 2031, Wednesdays 19:00-20:30, sala-1, for the clash list).
-- Fixtures are inserted as postgres; roles are switched with `set local
-- role`. The outer rollback undoes everything.
begin;

select plan(87);

-- ---- fixtures (as postgres) ----
insert into auth.users (
  id, instance_id, aud, role, email, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at
) values
  (
    'f1000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-000000000000',
    'authenticated', 'authenticated', 'post-admin@example.com', now(),
    '{"provider":"email","providers":["email"]}',
    '{"full_name":"Admin Postpone","consent_version":"2026-01-01"}', now(), now()
  ),
  (
    'f1000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-000000000000',
    'authenticated', 'authenticated', 'post-member@example.com', now(),
    '{"provider":"email","providers":["email"]}',
    '{"full_name":"Member Postpone","consent_version":"2026-01-01"}', now(), now()
  ),
  (
    'f1000000-0000-0000-0000-0000000000b2', '00000000-0000-0000-0000-000000000000',
    'authenticated', 'authenticated', 'post-other@example.com', now(),
    '{"provider":"email","providers":["email"]}',
    '{"full_name":"Other Postpone","consent_version":"2026-01-01"}', now(), now()
  );
update public.profiles set is_admin = true where id = 'f1000000-0000-0000-0000-0000000000a1';

insert into public.people (id, first_name, last_name) values
  ('f1000000-0000-0000-0000-0000000000c1', 'Luis', 'Guest'),
  ('f1000000-0000-0000-0000-0000000000c2', 'Pia', 'Guest');

insert into public.rooms (id, name) values ('post-room', 'Post Room');
insert into public.genres (id, name) values ('post-genre', 'Post Genre');
insert into public.teachers (id, name) values ('post-teacher', 'Post Teacher');
insert into public.renters (id, name) values ('f1600000-0000-0000-0000-000000000001', 'Post Renter');

insert into public.courses (id, genre_id, teacher_id, room_id, level, starts_on) values
  ('f1100000-0000-0000-0000-0000000000a1', 'post-genre', 'post-teacher', 'post-room', null, '2026-03-01'),
  ('f1100000-0000-0000-0000-0000000000b1', 'post-genre', 'post-teacher', 'post-room', null, '2031-03-01'),
  ('f1100000-0000-0000-0000-0000000000c1', 'post-genre', 'post-teacher', 'sala-1', 'Postergable', '2031-05-01');
insert into public.course_cycles (id, course_id, starts_on, ends_on) values
  ('f1110000-0000-0000-0000-0000000000a1', 'f1100000-0000-0000-0000-0000000000a1', '2026-03-01', '2026-03-31'),
  ('f1110000-0000-0000-0000-0000000000b1', 'f1100000-0000-0000-0000-0000000000b1', '2031-03-01', '2031-03-31'),
  ('f1110000-0000-0000-0000-0000000000c1', 'f1100000-0000-0000-0000-0000000000c1', '2031-05-01', '2031-05-31');
insert into public.cycle_slots (cycle_id, weekday, starts_at, ends_at) values
  ('f1110000-0000-0000-0000-0000000000a1', 3, '19:00', '20:30'),
  ('f1110000-0000-0000-0000-0000000000b1', 1, '19:00', '20:30'),
  ('f1110000-0000-0000-0000-0000000000c1', 3, '19:00', '20:30');

insert into public.subscriptions (id, person_id, origin, source, status, amount, decided_at) values
  ('f1200000-0000-0000-0000-000000000001',
   (select pe.id from public.people pe where pe.profile_id = 'f1000000-0000-0000-0000-0000000000b1'),
   'course', 'admin', 'confirmed', 100, now()),
  ('f1200000-0000-0000-0000-000000000002',
   (select pe.id from public.people pe where pe.profile_id = 'f1000000-0000-0000-0000-0000000000b2'),
   'course', 'admin', 'confirmed', 100, now()),
  ('f1200000-0000-0000-0000-000000000003', 'f1000000-0000-0000-0000-0000000000c1', 'course', 'admin', 'confirmed', 100, now()),
  ('f1200000-0000-0000-0000-000000000004', 'f1000000-0000-0000-0000-0000000000c2', 'course', 'admin', 'pending', 100, null),
  ('f1200000-0000-0000-0000-000000000005', 'f1000000-0000-0000-0000-0000000000c1', 'course', 'admin', 'confirmed', 100, now()),
  ('f1200000-0000-0000-0000-000000000006',
   (select pe.id from public.people pe where pe.profile_id = 'f1000000-0000-0000-0000-0000000000b1'),
   'course', 'admin', 'confirmed', 100, now());
insert into public.subscription_plans (id, subscription_id, course_id, cycle_id, first_class, class_count) values
  ('f1300000-0000-0000-0000-000000000001', 'f1200000-0000-0000-0000-000000000001',
   'f1100000-0000-0000-0000-0000000000a1', 'f1110000-0000-0000-0000-0000000000a1', '2026-03-04', 4),
  ('f1300000-0000-0000-0000-000000000002', 'f1200000-0000-0000-0000-000000000002',
   'f1100000-0000-0000-0000-0000000000a1', 'f1110000-0000-0000-0000-0000000000a1', null, null),
  ('f1300000-0000-0000-0000-000000000003', 'f1200000-0000-0000-0000-000000000003',
   'f1100000-0000-0000-0000-0000000000a1', 'f1110000-0000-0000-0000-0000000000a1', null, null),
  ('f1300000-0000-0000-0000-000000000004', 'f1200000-0000-0000-0000-000000000004',
   'f1100000-0000-0000-0000-0000000000a1', 'f1110000-0000-0000-0000-0000000000a1', null, null),
  ('f1300000-0000-0000-0000-000000000005', 'f1200000-0000-0000-0000-000000000005',
   'f1100000-0000-0000-0000-0000000000b1', 'f1110000-0000-0000-0000-0000000000b1', null, null),
  ('f1300000-0000-0000-0000-000000000006', 'f1200000-0000-0000-0000-000000000006',
   'f1100000-0000-0000-0000-0000000000a1', 'f1110000-0000-0000-0000-0000000000a1', null, null);

select ok(
  (select relrowsecurity from pg_class where oid = 'public.class_postponements'::regclass),
  'RLS is enabled on class_postponements'
);
select ok(
  (select relrowsecurity from pg_class where oid = 'public.class_postponement_reasons'::regclass),
  'RLS is enabled on class_postponement_reasons'
);
select ok(
  (select relrowsecurity from pg_class where oid = 'public.postponement_misses'::regclass),
  'RLS is enabled on postponement_misses'
);

-- ---- D1: the table's own rules (as postgres) ----
select throws_ok(
  $$insert into public.class_postponements (course_id, date, starts_at, new_date, new_starts_at, new_ends_at)
    values ('f1100000-0000-0000-0000-0000000000b1', '2031-03-10', '18:00', '2031-03-15', '13:00', '14:30')$$,
  '23514',
  'course f1100000-0000-0000-0000-0000000000b1 has no class on 2031-03-10 at 18:00:00',
  'a postponement must name a class of the course'
);
select throws_ok(
  $$insert into public.class_postponements (course_id, date, starts_at, new_date, new_starts_at, new_ends_at)
    values ('f1100000-0000-0000-0000-0000000000b1', '2031-03-10', '19:00', '2031-03-15', '14:30', '13:00')$$,
  '23514',
  null,
  'a moved class ends after it starts'
);
select throws_ok(
  $$insert into public.class_postponements (course_id, date, starts_at, new_date, new_starts_at, new_ends_at)
    values ('f1100000-0000-0000-0000-0000000000b1', '2031-03-31', '19:00', '2031-03-31', '19:00', '21:00')$$,
  '23514',
  'new row for relation "class_postponements" violates check constraint "class_postponements_moves"',
  'a postponement moves the class: not the same date and start'
);
select lives_ok(
  $$insert into public.class_postponements (id, course_id, date, starts_at, new_date, new_starts_at, new_ends_at)
    values ('f1400000-0000-0000-0000-0000000000f1', 'f1100000-0000-0000-0000-0000000000b1', '2031-03-10', '19:00',
      '2031-03-15', '13:00', '14:30')$$,
  'a class moves to another date and hours'
);
select throws_ok(
  $$insert into public.class_postponements (course_id, date, starts_at, new_date, new_starts_at, new_ends_at)
    values ('f1100000-0000-0000-0000-0000000000b1', '2031-03-10', '19:00', '2031-03-16', '13:00', '14:30')$$,
  '23505',
  null,
  'a class has one postponement'
);
select throws_ok(
  format(
    $$insert into public.class_postponement_reasons (postponement_id, reason)
      values ('f1400000-0000-0000-0000-0000000000f1', %L)$$,
    repeat('x', 501)
  ),
  '23514',
  null,
  'a reason holds at most 500 characters'
);
select lives_ok(
  $$insert into public.class_postponement_reasons (postponement_id, reason)
    values ('f1400000-0000-0000-0000-0000000000f1', 'Ensayo de la compañía')$$,
  'a postponement can carry a reason (S5)'
);

-- D4: a cancelled class is not postponed; cancelling a postponed class drops it.
insert into public.class_cancellations (course_id, date, starts_at)
values ('f1100000-0000-0000-0000-0000000000b1', '2031-03-17', '19:00');
select throws_ok(
  $$insert into public.class_postponements (course_id, date, starts_at, new_date, new_starts_at, new_ends_at)
    values ('f1100000-0000-0000-0000-0000000000b1', '2031-03-17', '19:00', '2031-03-22', '13:00', '14:30')$$,
  '23514',
  'course f1100000-0000-0000-0000-0000000000b1 is cancelled on 2031-03-17 at 19:00:00',
  'a cancelled class cannot be postponed'
);

insert into public.class_postponements (id, course_id, date, starts_at, new_date, new_starts_at, new_ends_at)
values ('f1400000-0000-0000-0000-0000000000f3', 'f1100000-0000-0000-0000-0000000000b1', '2031-03-24', '19:00',
  '2031-03-22', '13:00', '14:30');
insert into public.class_postponement_reasons (postponement_id, reason)
values ('f1400000-0000-0000-0000-0000000000f3', 'Dropped with the class');
insert into public.class_cancellations (course_id, date, starts_at)
values ('f1100000-0000-0000-0000-0000000000b1', '2031-03-24', '19:00');
select is(
  (select count(*)::int from public.class_postponements where id = 'f1400000-0000-0000-0000-0000000000f3'),
  0,
  'cancelling a postponed class drops its postponement'
);
select is(
  (select count(*)::int from public.class_postponement_reasons where postponement_id = 'f1400000-0000-0000-0000-0000000000f3'),
  0,
  'and its reason'
);

-- ---- D3: the room (as postgres) ----
select throws_ok(
  $$insert into public.rentals (room_id, renter_id, date, starts_at, ends_at, rent)
    values ('post-room', 'f1600000-0000-0000-0000-000000000001', '2031-03-15', '13:30', '14:00', 10)$$,
  '23P01',
  'room post-room is taken on 2031-03-15: a rental from 13:30:00 to 14:00:00 overlaps a class',
  'a rental at the new date and hours is refused'
);
select lives_ok(
  $$insert into public.rentals (room_id, renter_id, date, starts_at, ends_at, rent)
    values ('post-room', 'f1600000-0000-0000-0000-000000000001', '2031-03-10', '19:00', '20:00', 10)$$,
  'the original slot of a moved class takes a rental'
);
select throws_ok(
  $$delete from public.class_postponements where id = 'f1400000-0000-0000-0000-0000000000f1'$$,
  '23P01',
  'room post-room is taken on 2031-03-10: a rental from 19:00:00 to 20:00:00 overlaps a class',
  'undoing a postponement whose slot was taken is refused'
);
select throws_ok(
  $$insert into public.single_classes (name, genre_id, teacher_id, room_id, day, starts_at, ends_at, price, places)
    values ('Post single', 'post-genre', 'post-teacher', 'post-room', '2031-03-15', '14:00', '15:00', 10, 5)$$,
  '23P01',
  'room post-room is taken on 2031-03-15: a single class from 14:00:00 to 15:00:00 overlaps a class',
  'a single class at the new date and hours is refused'
);
select throws_ok(
  $$insert into public.recurring_rentals (room_id, renter_id, weekdays, starts_at, ends_at, starts_on, ends_on)
    values ('post-room', 'f1600000-0000-0000-0000-000000000001', array[6]::smallint[], '13:00', '14:00',
      '2031-03-15', '2031-03-15')$$,
  '23P01',
  'room post-room is taken on 2031-03-15: a moved class from 13:00:00 to 14:30:00 overlaps a repeating rental',
  'a repeating rental on the new date and hours is refused'
);

insert into public.rentals (room_id, renter_id, date, starts_at, ends_at, rent)
values ('post-room', 'f1600000-0000-0000-0000-000000000001', '2031-03-29', '10:00', '12:00', 10);
select throws_ok(
  $$update public.class_postponements set new_date = '2031-03-29', new_starts_at = '11:00', new_ends_at = '12:30'
    where id = 'f1400000-0000-0000-0000-0000000000f1'$$,
  '23P01',
  'room post-room is taken on 2031-03-29: a rental from 10:00:00 to 12:00:00 overlaps a class',
  'postponing again onto a rental is refused'
);
select throws_ok(
  $$insert into public.class_postponements (course_id, date, starts_at, new_date, new_starts_at, new_ends_at)
    values ('f1100000-0000-0000-0000-0000000000b1', '2031-03-31', '19:00', '2031-03-29', '10:30', '11:30')$$,
  '23P01',
  'room post-room is taken on 2031-03-29: a rental from 10:00:00 to 12:00:00 overlaps a class',
  'postponing onto a rental is refused'
);
select results_eq(
  $$update public.class_postponements set new_date = '2031-03-29', new_starts_at = '13:00', new_ends_at = '14:30'
    where id = 'f1400000-0000-0000-0000-0000000000f1' returning new_date, new_starts_at$$,
  $$values ('2031-03-29'::date, '13:00'::time)$$,
  'a moved class is postponed again directly (S6)'
);
select lives_ok(
  $$insert into public.rentals (room_id, renter_id, date, starts_at, ends_at, rent)
    values ('post-room', 'f1600000-0000-0000-0000-000000000001', '2031-03-15', '13:30', '14:00', 10)$$,
  'postponing again frees the slot it left'
);

-- ---- D3: what clashes, for the panel (sala-1) ----
insert into public.class_postponements (id, course_id, date, starts_at, new_date, new_starts_at, new_ends_at)
values ('f1400000-0000-0000-0000-0000000000c1', 'f1100000-0000-0000-0000-0000000000c1', '2031-05-07', '19:00',
  '2031-05-10', '13:00', '14:30');

set local role authenticated;
set local request.jwt.claims to '{"sub":"f1000000-0000-0000-0000-0000000000a1","role":"authenticated"}';

select results_eq(
  $$select kind, label, starts_at, ends_at from public.admin_single_class_clashes('2031-05-10', '13:00', '14:00')
    where label like 'Post Genre%'$$,
  $$values ('course'::text, 'Post Genre · Postergable'::text, '13:00'::time, '14:30'::time)$$,
  'a moved class clashes at its new date, labelled as a course class'
);
select is_empty(
  $$select 1 from public.admin_single_class_clashes('2031-05-07', '19:00', '20:00') where label like 'Post Genre%'$$,
  'a moved class no longer clashes at its original date'
);
select is_empty(
  $$select 1 from public.admin_single_class_clashes('2031-05-10', '13:00', '14:00', 'f1400000-0000-0000-0000-0000000000c1')
    where label like 'Post Genre%'$$,
  'p_exclude skips the postponement being moved again'
);

-- ---- D5: the mark "Por la postergación" ----
reset role;
insert into public.class_postponements (id, course_id, date, starts_at, new_date, new_starts_at, new_ends_at) values
  ('f1400000-0000-0000-0000-000000000011', 'f1100000-0000-0000-0000-0000000000a1', '2026-03-11', '19:00',
   '2026-03-14', '13:00', '14:30'),
  ('f1400000-0000-0000-0000-000000000018', 'f1100000-0000-0000-0000-0000000000a1', '2026-03-18', '19:00',
   '2099-01-03', '13:00', '14:30');
insert into public.class_postponement_reasons (postponement_id, reason)
values ('f1400000-0000-0000-0000-000000000011', 'Ensayo de la compañía');

set local role authenticated;
set local request.jwt.claims to '{"sub":"f1000000-0000-0000-0000-0000000000a1","role":"authenticated"}';

select lives_ok(
  $$select public.admin_mark_postponement_miss('f1300000-0000-0000-0000-000000000001', '2026-03-11', '19:00')$$,
  'the admin marks a plan "Por la postergación" once the moved class ended'
);
select lives_ok(
  $$select public.admin_mark_postponement_miss('f1300000-0000-0000-0000-000000000001', '2026-03-11', '19:00')$$,
  'marking it again is harmless'
);
select results_eq(
  $$select postponement_id, created_by from public.postponement_misses
    where plan_id = 'f1300000-0000-0000-0000-000000000001'$$,
  $$values ('f1400000-0000-0000-0000-000000000011'::uuid, 'f1000000-0000-0000-0000-0000000000a1'::uuid)$$,
  'the plan has one mark, for the postponement, by the admin'
);
select throws_ok(
  $$select public.admin_mark_postponement_miss('f1300000-0000-0000-0000-000000000001', '2026-03-04', '19:00')$$,
  '22023', 'the class was not postponed',
  'a class that was not postponed takes no mark'
);
select throws_ok(
  $$select public.admin_mark_postponement_miss('f1300000-0000-0000-0000-000000000001', '2026-04-01', '19:00')$$,
  '22023', 'this is not a class of the plan',
  'a mark is for a class of the plan'
);
select throws_ok(
  $$select public.admin_mark_postponement_miss('f1300000-0000-0000-0000-000000000003', '2026-03-18', '19:00')$$,
  '23514', 'the class has not ended',
  'a class moved to the future takes no mark yet (D7), though its original date is past'
);
select throws_ok(
  $$select public.admin_mark_postponement_miss('f1300000-0000-0000-0000-000000000004', '2026-03-11', '19:00')$$,
  '23514', 'only a confirmed subscription has marks',
  'a pending plan takes no mark'
);
select throws_ok(
  $$select public.admin_mark_postponement_miss('f1300000-0000-0000-0000-0000000000ff', '2026-03-11', '19:00')$$,
  'P0002', 'no plan has this id',
  'an unknown plan takes no mark'
);

-- An absence and a mark exclude each other; an absence waits for the moved class too.
select lives_ok(
  $$select public.admin_mark_absence('f1300000-0000-0000-0000-000000000002', '2026-03-11', '19:00')$$,
  'a moved class that ended takes an absence'
);
select throws_ok(
  $$select public.admin_mark_postponement_miss('f1300000-0000-0000-0000-000000000002', '2026-03-11', '19:00')$$,
  '23514', 'the plan has an absence for this class',
  'a plan with an absence for the class takes no mark'
);
select throws_ok(
  $$select public.admin_mark_absence('f1300000-0000-0000-0000-000000000001', '2026-03-11', '19:00')$$,
  '23514', 'the class is marked as missed for the postponement',
  'a plan with a mark for the class takes no absence'
);
select throws_ok(
  $$select public.admin_mark_absence('f1300000-0000-0000-0000-000000000003', '2026-03-18', '19:00')$$,
  '23514', 'the class has not ended',
  'an absence waits for the moved class (D7)'
);
select lives_ok(
  $$select public.admin_mark_absence('f1300000-0000-0000-0000-000000000003', '2026-03-04', '19:00')$$,
  'a class that was not postponed still takes an absence'
);
select throws_ok(
  $$select public.admin_clear_postponement_miss('f1300000-0000-0000-0000-000000000003', '2026-03-11', '19:00')$$,
  'P0002', 'no mark for this class',
  'clearing a mark that does not exist is refused'
);
select public.admin_mark_postponement_miss('f1300000-0000-0000-0000-000000000003', '2026-03-11', '19:00');

-- D4: once the class has marks, the postponement stays as it is.
select throws_ok(
  $$update public.class_postponements set new_starts_at = '15:00', new_ends_at = '16:30'
    where id = 'f1400000-0000-0000-0000-000000000011'$$,
  '23503', 'the postponed class has marks: clear them first',
  'a postponed class with marks cannot be postponed again'
);
select throws_ok(
  $$delete from public.class_postponements where id = 'f1400000-0000-0000-0000-000000000011'$$,
  '23503', 'the postponed class has marks: clear them first',
  'a postponed class with marks cannot be undone'
);
select throws_ok(
  $$insert into public.class_cancellations (course_id, date, starts_at)
    values ('f1100000-0000-0000-0000-0000000000a1', '2026-03-11', '19:00')$$,
  '23503', 'the postponed class has marks: clear them first',
  'a postponed class with marks cannot be cancelled'
);

-- An absence alone also keeps the postponement (inserted directly: the class is in 2031).
reset role;
insert into public.class_postponements (id, course_id, date, starts_at, new_date, new_starts_at, new_ends_at)
values ('f1400000-0000-0000-0000-0000000000f4', 'f1100000-0000-0000-0000-0000000000b1', '2031-03-31', '19:00',
  '2031-04-05', '13:00', '14:30');
insert into public.class_absences (plan_id, class_date, starts_at)
values ('f1300000-0000-0000-0000-000000000005', '2031-03-31', '19:00');
select throws_ok(
  $$update public.class_postponements set new_starts_at = '15:00', new_ends_at = '16:30'
    where id = 'f1400000-0000-0000-0000-0000000000f4'$$,
  '23503', 'the postponed class has marks: clear them first',
  'a postponed class with only an absence cannot be postponed again'
);
select throws_ok(
  $$delete from public.class_postponements where id = 'f1400000-0000-0000-0000-0000000000f4'$$,
  '23503', 'the postponed class has marks: clear them first',
  'a postponed class with only an absence cannot be undone'
);
select throws_ok(
  $$insert into public.class_cancellations (course_id, date, starts_at)
    values ('f1100000-0000-0000-0000-0000000000b1', '2031-03-31', '19:00')$$,
  '23503', 'the postponed class has marks: clear them first',
  'a postponed class with only an absence cannot be cancelled'
);
set local role authenticated;
set local request.jwt.claims to '{"sub":"f1000000-0000-0000-0000-0000000000a1","role":"authenticated"}';

-- ---- D7: where a moved class shows ----
select results_eq(
  $$select class_date, starts_at, ends_at, new_date, new_starts_at, new_ends_at
    from public.class_summaries('2026-03-14', '2026-03-14') where course_id = 'f1100000-0000-0000-0000-0000000000a1'$$,
  $$values ('2026-03-11'::date, '19:00'::time, '20:30'::time, '2026-03-14'::date, '13:00'::time, '14:30'::time)$$,
  'class_summaries lists a moved class at its new date, keyed by the original class'
);
select is_empty(
  $$select 1 from public.class_summaries('2026-03-11', '2026-03-11') where course_id = 'f1100000-0000-0000-0000-0000000000a1'$$,
  'class_summaries no longer lists a moved class at its original date'
);
select results_eq(
  $$select class_date, new_date from public.class_summaries('2099-01-01', '2099-01-31')
    where course_id = 'f1100000-0000-0000-0000-0000000000a1'$$,
  $$values ('2026-03-18'::date, '2099-01-03'::date)$$,
  'class_summaries lists a class moved into the range from outside its cycle'
);
select results_eq(
  $$select class_date, enrolled, absences, new_date from public.class_summaries('2026-03-04', '2026-03-04')
    where course_id = 'f1100000-0000-0000-0000-0000000000a1'$$,
  $$values ('2026-03-04'::date, 4, 1, null::date)$$,
  'a class that did not move keeps its summary, with no new date'
);
select results_eq(
  $$select plan_id, absent, postponement_miss
    from public.class_roster('f1100000-0000-0000-0000-0000000000a1', '2026-03-11', '19:00')
    order by plan_id$$,
  $$values
    ('f1300000-0000-0000-0000-000000000001'::uuid, false, true),
    ('f1300000-0000-0000-0000-000000000002'::uuid, true, false),
    ('f1300000-0000-0000-0000-000000000003'::uuid, false, true),
    ('f1300000-0000-0000-0000-000000000006'::uuid, false, false)$$,
  'class_roster tells each enrolled plan''s absence and mark'
);

reset role;
select ok(
  not private.class_ended ('f1100000-0000-0000-0000-0000000000a1', '2026-03-18', '19:00', '20:30', now())
  and private.class_ended ('f1100000-0000-0000-0000-0000000000a1', '2026-03-04', '19:00', '20:30', now()),
  'a moved class ends at its new date; another class at its own'
);

-- ---- D6: agreements of a postponement ----
insert into public.class_cancellations (id, course_id, date, starts_at)
values ('f1500000-0000-0000-0000-000000000025', 'f1100000-0000-0000-0000-0000000000a1', '2026-03-25', '19:00');
set local role authenticated;
set local request.jwt.claims to '{"sub":"f1000000-0000-0000-0000-0000000000a1","role":"authenticated"}';

select throws_ok(
  $$select public.admin_record_postponement_agreement('f1400000-0000-0000-0000-000000000011',
    'f1300000-0000-0000-0000-000000000002', 'discount', null, 30)$$,
  '22023', 'the plan is not affected by this postponement',
  'a plan without the mark gets no agreement'
);
select throws_ok(
  $$select public.admin_record_postponement_agreement('f1400000-0000-0000-0000-0000000000ff',
    'f1300000-0000-0000-0000-000000000001', 'discount', null, 30)$$,
  'P0002', 'no postponement has this id',
  'an unknown postponement gets no agreement'
);
select throws_ok(
  $$select public.admin_record_agreement('f1400000-0000-0000-0000-000000000011',
    'f1300000-0000-0000-0000-000000000001', 'discount', null, 30)$$,
  'P0002', 'no cancellation has this id',
  'a postponement''s id is not a cancellation''s'
);
select throws_ok(
  $$select public.admin_record_postponement_agreement('f1400000-0000-0000-0000-000000000011',
    'f1300000-0000-0000-0000-000000000005', 'discount', null, 30)$$,
  '22023', 'the plan is not of the postponed class''s course',
  'a plan of another course gets no agreement'
);
select lives_ok(
  $$select set_config('t.ag', public.admin_record_postponement_agreement('f1400000-0000-0000-0000-000000000011',
    'f1300000-0000-0000-0000-000000000001', 'discount', null, 30, null, null, 'Lo hablamos por WhatsApp')::text, true)$$,
  'the admin records a discount for a plan with the mark'
);
select results_eq(
  $$select a.cancellation_id, a.postponement_id, a.kind, a.amount, n.note
    from public.cancellation_agreements a
    left join public.cancellation_agreement_notes n on n.agreement_id = a.id
    where a.id = current_setting('t.ag')::uuid$$,
  $$values (null::uuid, 'f1400000-0000-0000-0000-000000000011'::uuid, 'discount'::text, 30.00::numeric,
    'Lo hablamos por WhatsApp'::text)$$,
  'the agreement names the postponement, not a cancellation'
);
select lives_ok(
  $$select public.admin_use_discount(current_setting('t.ag')::uuid, 'f1200000-0000-0000-0000-000000000006')$$,
  'a postponement''s discount is used like a cancellation''s'
);
select is(
  (select discount_used_by from public.cancellation_agreements where id = current_setting('t.ag')::uuid),
  'f1200000-0000-0000-0000-000000000006'::uuid,
  'the discount is marked as used'
);
select lives_ok(
  $$select set_config('t.ag', public.admin_record_postponement_agreement('f1400000-0000-0000-0000-000000000011',
    'f1300000-0000-0000-0000-000000000001', 'makeup',
    '{"cycle_id":"f1110000-0000-0000-0000-0000000000b1","first_class":"2031-03-03","class_count":1}')::text, true)$$,
  'recording again replaces the agreement'
);
select results_eq(
  $$select a.kind, s.origin, s.amount from public.cancellation_agreements a
    join public.subscriptions s on s.id = a.compensation_id
    where a.postponement_id = 'f1400000-0000-0000-0000-000000000011'
      and a.plan_id = 'f1300000-0000-0000-0000-000000000001'$$,
  $$values ('makeup'::text, 'compensation'::text, 0::numeric)$$,
  'one agreement for the pair: a make-up through an S/ 0 compensation'
);
select is(
  (select count(*)::int from public.makeups where plan_id = 'f1300000-0000-0000-0000-000000000001'),
  0,
  'a postponement''s make-up is not one of the plan''s 2 make-ups (S3)'
);
select throws_ok(
  $$select public.admin_clear_postponement_miss('f1300000-0000-0000-0000-000000000001', '2026-03-11', '19:00')$$,
  '23503', 'the mark has an agreement',
  'a mark with an agreement cannot be cleared'
);
select lives_ok(
  $$select public.admin_record_agreement('f1500000-0000-0000-0000-000000000025',
    'f1300000-0000-0000-0000-000000000003', 'discount', null, 20)$$,
  'a cancellation still gets its agreements'
);
select results_eq(
  $$select cancellation_id, postponement_id from public.cancellation_agreements
    where plan_id = 'f1300000-0000-0000-0000-000000000003'$$,
  $$values ('f1500000-0000-0000-0000-000000000025'::uuid, null::uuid)$$,
  'and they name the cancellation'
);
select lives_ok(
  $$select public.admin_record_agreement('f1500000-0000-0000-0000-000000000025',
    'f1300000-0000-0000-0000-000000000001', 'discount', null, 15)$$,
  'a plan with a postponement''s agreement also gets a cancellation''s'
);
select results_eq(
  $$select cancellation_id, postponement_id from public.cancellation_agreements
    where plan_id = 'f1300000-0000-0000-0000-000000000001' order by cancellation_id nulls last$$,
  $$values ('f1500000-0000-0000-0000-000000000025'::uuid, null::uuid),
    (null::uuid, 'f1400000-0000-0000-0000-000000000011'::uuid)$$,
  'and both agreements of the plan stay'
);

-- The table's own rules (as postgres).
reset role;
select throws_ok(
  $$insert into public.cancellation_agreements (postponement_id, plan_id, kind, amount)
    values ('f1400000-0000-0000-0000-000000000011', 'f1300000-0000-0000-0000-000000000001', 'discount', 10)$$,
  '23505', null,
  'a plan has one agreement per postponement'
);
select throws_ok(
  $$insert into public.cancellation_agreements (plan_id, kind, amount)
    values ('f1300000-0000-0000-0000-000000000002', 'discount', 10)$$,
  '23514', null,
  'an agreement names a cancellation or a postponement'
);
select throws_ok(
  $$insert into public.cancellation_agreements (cancellation_id, postponement_id, plan_id, kind, amount)
    values ('f1500000-0000-0000-0000-000000000025', 'f1400000-0000-0000-0000-000000000011',
      'f1300000-0000-0000-0000-000000000003', 'discount', 10)$$,
  '23514', null,
  'an agreement names only one of them'
);
select throws_ok(
  $$insert into public.cancellation_agreements (postponement_id, plan_id, kind, amount)
    values ('f1400000-0000-0000-0000-000000000011', 'f1300000-0000-0000-0000-000000000002', 'discount', 10)$$,
  '23503', null,
  'a postponement''s agreement needs the plan''s mark'
);

-- ---- who reads and writes what ----
set local role authenticated;
set local request.jwt.claims to '{"sub":"f1000000-0000-0000-0000-0000000000b1","role":"authenticated"}';

select results_eq(
  $$select plan_id from public.postponement_misses$$,
  $$values ('f1300000-0000-0000-0000-000000000001'::uuid)$$,
  'a member reads the marks of their own plans only'
);
select is(
  (select count(*)::int from public.class_postponement_reasons),
  0,
  'a member reads no reason'
);
select throws_ok(
  $$select public.admin_mark_postponement_miss('f1300000-0000-0000-0000-000000000006', '2026-03-11', '19:00')$$,
  '42501', 'admin role required',
  'a member cannot mark'
);
select throws_ok(
  $$insert into public.postponement_misses (postponement_id, plan_id)
    values ('f1400000-0000-0000-0000-000000000011', 'f1300000-0000-0000-0000-000000000006')$$,
  '42501', null,
  'a member cannot write a mark'
);
select throws_ok(
  $$insert into public.class_postponements (course_id, date, starts_at, new_date, new_starts_at, new_ends_at)
    values ('f1100000-0000-0000-0000-0000000000b1', '2031-03-03', '19:00', '2031-03-08', '13:00', '14:30')$$,
  '42501', null,
  'a member cannot postpone a class'
);

reset role;
set local role authenticated;
set local request.jwt.claims to '{"sub":"f1000000-0000-0000-0000-0000000000b2","role":"authenticated"}';
select is_empty(
  $$select 1 from public.postponement_misses$$,
  'another member reads none of those marks'
);

reset role;
set local role anon;
set local request.jwt.claims to '{"role":"anon"}';

select results_eq(
  $$select new_date, new_starts_at, new_ends_at from public.class_postponements
    where id = 'f1400000-0000-0000-0000-0000000000f1'$$,
  $$values ('2031-03-29'::date, '13:00'::time, '14:30'::time)$$,
  'anon reads where a class moved'
);
select throws_ok(
  $$select reason from public.class_postponement_reasons$$,
  '42501', null,
  'anon cannot read the reasons'
);
select throws_ok(
  $$select plan_id from public.postponement_misses$$,
  '42501', null,
  'anon cannot read the marks'
);

-- ---- the admin removes, clears and undoes ----
reset role;
set local role authenticated;
set local request.jwt.claims to '{"sub":"f1000000-0000-0000-0000-0000000000a1","role":"authenticated"}';

select lives_ok(
  $$select public.admin_remove_agreement(current_setting('t.ag')::uuid)$$,
  'the admin removes a postponement''s agreement'
);
select is(
  (select count(*)::int from public.subscriptions s
    where s.origin = 'compensation' and s.person_id = (
      select pe.id from public.people pe where pe.profile_id = 'f1000000-0000-0000-0000-0000000000b1')),
  0,
  'and its compensation subscription'
);
select lives_ok(
  $$select public.admin_clear_postponement_miss('f1300000-0000-0000-0000-000000000001', '2026-03-11', '19:00')$$,
  'the admin clears a mark with no agreement'
);
select is(
  (select count(*)::int from public.postponement_misses where plan_id = 'f1300000-0000-0000-0000-000000000001'),
  0,
  'the mark is gone'
);
select is(
  (select reason from public.class_postponement_reasons where postponement_id = 'f1400000-0000-0000-0000-000000000011'),
  'Ensayo de la compañía',
  'the admin reads the reason'
);
select lives_ok(
  $$insert into public.class_postponements (id, course_id, date, starts_at, new_date, new_starts_at, new_ends_at)
    values ('f1400000-0000-0000-0000-0000000000f0', 'f1100000-0000-0000-0000-0000000000b1', '2031-03-03', '19:00',
      '2031-03-08', '13:00', '14:30')$$,
  'the admin postpones a class'
);
select results_eq(
  $$delete from public.class_postponements where id = 'f1400000-0000-0000-0000-0000000000f0' returning id$$,
  $$values ('f1400000-0000-0000-0000-0000000000f0'::uuid)$$,
  'the admin undoes a postponement without marks'
);

select * from finish();
rollback;
