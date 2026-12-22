-- Changes of an academy's single class (20261225120000_single_class_changes.sql;
-- odd/tasks/single-class-rental-changes S1-S3 S6, L5): cancel, restore and
-- postpone; what the room, the public views, the sign-ups, the teacher and the
-- code in production see after each.
-- Fixtures sit in 2033 (sala-1), or in 2020 (ended classes), far from the seed.
-- 7 March 2033 is a Monday. Roles are switched with `set local role`; the outer
-- rollback undoes all.
begin;

select plan(78);

-- ---- fixtures (as postgres) ----
insert into auth.users (
  id, instance_id, aud, role, email, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at
) values
  ('da000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
   'sc-admin@example.com', now(), '{"provider":"email","providers":["email"]}',
   '{"full_name":"Admin Changes","consent_version":"2026-01-01"}', now(), now()),
  ('da000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
   'sc-member@example.com', now(), '{"provider":"email","providers":["email"]}',
   '{"full_name":"Member Changes","consent_version":"2026-01-01"}', now(), now()),
  ('da000000-0000-0000-0000-0000000000b2', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
   'sc-teacher@example.com', now(), '{"provider":"email","providers":["email"]}',
   '{"full_name":"Teacher Changes","consent_version":"2026-01-01"}', now(), now());
update public.profiles set is_admin = true where id = 'da000000-0000-0000-0000-0000000000a1';

insert into public.genres (id, name) values ('sc-genre', 'Changes Genre');
insert into public.teachers (id, name) values ('sc-teacher', 'Changes Teacher');
insert into public.teacher_accounts (teacher_id, profile_id) values
  ('sc-teacher', 'da000000-0000-0000-0000-0000000000b2');

-- A: upcoming, with sign-ups. B: upcoming, to postpone. M: upcoming, with an
-- absence written directly. E: ended in 2020, never given. T: ended in 2020 and
-- moved there from another date.
insert into public.single_classes (id, name, genre_id, teacher_id, day, starts_at, ends_at, price, places) values
  ('da100000-0000-0000-0000-00000000000a', 'Class A', 'sc-genre', 'sc-teacher', '2033-03-08', '10:00', '12:00', 35, 3),
  ('da100000-0000-0000-0000-00000000000b', 'Class B', 'sc-genre', 'sc-teacher', '2033-03-09', '10:00', '12:00', 35, 3),
  ('da100000-0000-0000-0000-00000000000c', 'Class M', 'sc-genre', 'sc-teacher', '2033-03-10', '10:00', '12:00', 35, 3),
  ('da100000-0000-0000-0000-00000000000e', 'Class E', 'sc-genre', 'sc-teacher', '2020-01-07', '10:00', '12:00', 25, 3),
  ('da100000-0000-0000-0000-00000000000f', 'Class T', 'sc-genre', 'sc-teacher', '2020-01-09', '10:00', '12:00', 25, 3);
insert into public.single_class_postponements (single_class_id, old_day, old_starts_at, old_ends_at, reason_id) values
  ('da100000-0000-0000-0000-00000000000f', '2020-01-06', '18:00', '20:00', 'teacher-health');

insert into public.people (id, first_name, last_name, email) values
  ('da200000-0000-0000-0000-000000000001', 'Ana', 'Paid', 'ana@sc.test'),
  ('da200000-0000-0000-0000-000000000002', 'Beto', 'Pending', 'beto@sc.test'),
  ('da200000-0000-0000-0000-000000000003', 'Caro', 'Marked', 'caro@sc.test'),
  ('da200000-0000-0000-0000-000000000004', 'Dina', 'Late', 'dina@sc.test');
insert into public.subscriptions (id, person_id, origin, single_class_id, source, status, amount, decided_at, expires_at)
select x.id::uuid, x.person::uuid, 'single', x.class::uuid, 'web', x.status, 35,
  case when x.status = 'confirmed' then now() end, (c.day + c.ends_at) at time zone 'America/Lima'
from (values
  ('da300000-0000-0000-0000-000000000001', 'da200000-0000-0000-0000-000000000001', 'da100000-0000-0000-0000-00000000000a', 'confirmed'),
  ('da300000-0000-0000-0000-000000000002', 'da200000-0000-0000-0000-000000000002', 'da100000-0000-0000-0000-00000000000a', 'pending'),
  ('da300000-0000-0000-0000-000000000003', 'da200000-0000-0000-0000-000000000001', 'da100000-0000-0000-0000-00000000000b', 'confirmed'),
  ('da300000-0000-0000-0000-000000000004', 'da200000-0000-0000-0000-000000000002', 'da100000-0000-0000-0000-00000000000b', 'pending'),
  ('da300000-0000-0000-0000-000000000005', 'da200000-0000-0000-0000-000000000003', 'da100000-0000-0000-0000-00000000000c', 'confirmed'),
  ('da300000-0000-0000-0000-000000000006', 'da200000-0000-0000-0000-000000000004', 'da100000-0000-0000-0000-00000000000e', 'pending'),
  ('da300000-0000-0000-0000-000000000007', 'da200000-0000-0000-0000-000000000001', 'da100000-0000-0000-0000-00000000000e', 'confirmed')
) as x (id, person, class, status)
join public.single_classes c on c.id = x.class::uuid;
insert into public.subscription_payments (subscription_id, amount, method, paid_on) values
  ('da300000-0000-0000-0000-000000000001', 35, 'cash', '2026-12-01');
insert into public.single_class_absences (subscription_id) values ('da300000-0000-0000-0000-000000000005');

-- ---- who may do what ----
select ok(
  (select relrowsecurity from pg_class where oid = 'public.single_class_postponements'::regclass)
  and not has_table_privilege('anon', 'public.single_class_postponements', 'select')
  and not has_table_privilege('authenticated', 'public.single_class_postponements', 'select, insert, update, delete')
  and not has_table_privilege('authenticated', 'public.single_classes', 'select, insert, update, delete'),
  'no client reads or writes the moves nor the classes directly'
);
set local role anon;
select throws_ok(
  $$select public.admin_cancel_single_class('da100000-0000-0000-0000-00000000000a', 'teacher-health')$$,
  '42501', null, 'a visitor cannot cancel a class'
);
select throws_ok(
  $$select public.admin_restore_single_class('da100000-0000-0000-0000-00000000000a')$$,
  '42501', null, 'a visitor cannot restore a class'
);
select throws_ok(
  $$select public.admin_postpone_single_class('da100000-0000-0000-0000-00000000000a', '2033-03-15', '10:00', '12:00',
    'teacher-health')$$,
  '42501', null, 'a visitor cannot postpone a class'
);
reset role;
set local role authenticated;
set local request.jwt.claims to '{"sub":"da000000-0000-0000-0000-0000000000b1","role":"authenticated"}';
select throws_ok(
  $$select public.admin_cancel_single_class('da100000-0000-0000-0000-00000000000a', 'teacher-health')$$,
  '42501', null, 'a member cannot cancel a class'
);
select throws_ok(
  $$select public.admin_restore_single_class('da100000-0000-0000-0000-00000000000a')$$,
  '42501', null, 'a member cannot restore a class'
);
select throws_ok(
  $$select public.admin_postpone_single_class('da100000-0000-0000-0000-00000000000a', '2033-03-15', '10:00', '12:00',
    'teacher-health')$$,
  '42501', null, 'a member cannot postpone a class'
);
set local request.jwt.claims to '{"sub":"da000000-0000-0000-0000-0000000000b2","role":"authenticated"}';
select throws_ok(
  $$select public.admin_cancel_single_class('da100000-0000-0000-0000-00000000000a', 'teacher-health')$$,
  '42501', null, 'its teacher cannot cancel a class'
);
select throws_ok(
  $$select public.admin_restore_single_class('da100000-0000-0000-0000-00000000000a')$$,
  '42501', null, 'its teacher cannot restore a class'
);
select throws_ok(
  $$select public.admin_postpone_single_class('da100000-0000-0000-0000-00000000000a', '2033-03-15', '10:00', '12:00',
    'teacher-health')$$,
  '42501', null, 'its teacher cannot postpone a class'
);

-- ---- cancel: what it refuses ----
set local request.jwt.claims to '{"sub":"da000000-0000-0000-0000-0000000000a1","role":"authenticated"}';
select throws_ok(
  $$select public.admin_cancel_single_class('da100000-0000-0000-0000-00000000000a', null)$$,
  '22023', null, 'cancelling needs a reason'
);
select throws_ok(
  $$select public.admin_cancel_single_class('da100000-0000-0000-0000-00000000000a', 'no-such-reason')$$,
  '22023', null, 'the reason is one of the list'
);
select throws_ok(
  $$select public.admin_cancel_single_class('da100000-0000-0000-0000-00000000000a', 'other', '   ')$$,
  '22023', null, 'another reason needs its detail'
);
select throws_ok(
  $$select public.admin_cancel_single_class('da100000-0000-0000-0000-00000000000a', 'teacher-health', repeat('x', 501))$$,
  '22023', null, 'a detail has at most 500 characters'
);
select throws_ok(
  $$select public.admin_cancel_single_class('da1fffff-0000-0000-0000-000000000000', 'teacher-health')$$,
  'P0002', null, 'an unknown class cannot be cancelled'
);
select throws_ok(
  $$select public.admin_cancel_single_class('da100000-0000-0000-0000-00000000000c', 'teacher-health')$$,
  '23503', null, 'a class with absences marked was given: it cannot be cancelled'
);
select throws_ok(
  $$select public.admin_restore_single_class('da100000-0000-0000-0000-00000000000a')$$,
  '23514', null, 'a class that is not cancelled cannot be restored'
);
select throws_ok(
  $$select public.admin_restore_single_class('da1fffff-0000-0000-0000-000000000000')$$,
  'P0002', null, 'an unknown class cannot be restored'
);

-- ---- cancel: what it does ----
select lives_ok(
  $$select public.admin_cancel_single_class('da100000-0000-0000-0000-00000000000a', 'teacher-health', '  Se lesionó la rodilla ')$$,
  'the admin cancels a class with its reason'
);
reset role;
select is(
  (select (c.cancelled_at is not null, c.cancel_reason_id, c.cancel_detail)::text from public.single_classes c
   where c.id = 'da100000-0000-0000-0000-00000000000a'),
  '(t,teacher-health,"Se lesionó la rodilla")', 'the class keeps when, why and the trimmed detail'
);
select is(
  (select string_agg(s.status || ' ' || s.amount || ' ' || (s.expires_at at time zone 'America/Lima'), ', ' order by s.id)
   from public.subscriptions s where s.single_class_id = 'da100000-0000-0000-0000-00000000000a'),
  'confirmed 35.00 2033-03-08 12:00:00, pending 35.00 2033-03-08 12:00:00', 'its sign-ups stay as they were'
);
select is(
  (select sum(p.amount) from public.subscription_payments p where p.subscription_id = 'da300000-0000-0000-0000-000000000001'),
  35.00, 'its payments stay as they were'
);
set local role authenticated;
select throws_ok(
  $$select public.admin_cancel_single_class('da100000-0000-0000-0000-00000000000a', 'teacher-health')$$,
  '23514', null, 'a cancelled class is not cancelled again'
);
select throws_ok(
  $$select public.admin_postpone_single_class('da100000-0000-0000-0000-00000000000a', '2033-03-15', '10:00', '12:00',
    'teacher-health')$$,
  '23514', null, 'a cancelled class cannot be postponed'
);
select throws_ok(
  $$select public.admin_save_single_class('da100000-0000-0000-0000-00000000000a', 'Class A', 'sc-genre', 'sc-teacher',
    '2033-03-08', '10:00', '12:00', 35, 3)$$,
  '23514', null, 'a cancelled class cannot be edited'
);
select is(
  public.request_single_class('da100000-0000-0000-0000-00000000000a', '2026-12-04'), 'not_found',
  'a signed-in person cannot sign up to a cancelled class'
);
reset role;
set local role service_role;
select is(
  public.web_sign_up_single_class('da100000-0000-0000-0000-00000000000a', 'New', 'Guest', null, 'new@sc.test', false,
    '2026-12-04', '2026-12-04'),
  'not_found', 'a visitor cannot sign up to a cancelled class'
);
reset role;

-- ---- cancel: what a visitor sees ----
set local role anon;
select is(
  (select count(*)::int from public.single_class_offers where id = 'da100000-0000-0000-0000-00000000000a'), 0,
  'a cancelled class is no longer on offer'
);
select is(
  (select to_jsonb(c) from public.cancelled_single_classes c where c.id = 'da100000-0000-0000-0000-00000000000a'),
  '{"id":"da100000-0000-0000-0000-00000000000a","name":"Class A","day":"2033-03-08","starts_at":"10:00:00","ends_at":"12:00:00"}'::jsonb,
  'a visitor reads which class was cancelled and nothing else: no reason, no sign-ups'
);
select is(
  (select count(*)::int from public.cancelled_single_classes c where c.id = 'da100000-0000-0000-0000-00000000000b'), 0,
  'a class that is not cancelled is not listed as cancelled'
);
reset role;

-- ---- the class that nobody could open: cancelled after its hour ----
set local role authenticated;
select is(
  (select count(*)::int from public.admin_taught_classes('2020-01-01', '2020-01-31') t
   where t.single_class_id = 'da100000-0000-0000-0000-00000000000e'), 1,
  'an ended class counts as taught'
);
select lives_ok(
  $$select public.admin_cancel_single_class('da100000-0000-0000-0000-00000000000e', 'academy-not-opened')$$,
  'a class is cancelled after its hour'
);
select is(
  (select count(*)::int from public.admin_taught_classes('2020-01-01', '2020-01-31') t
   where t.single_class_id = 'da100000-0000-0000-0000-00000000000e'), 0,
  'a cancelled class is not taught'
);
select throws_ok(
  $$select public.admin_mark_single_class_absence('da300000-0000-0000-0000-000000000007')$$,
  '23514', null, 'a cancelled class takes no absences'
);
select is(
  (select count(*)::int from public.my_single_classes('2020-01-01', '2020-01-31') t
   where t.id = 'da100000-0000-0000-0000-00000000000e'), 0,
  'a cancelled class leaves the teacher''s classes'
);
select is(
  (select count(*)::int from public.my_single_classes('2020-01-01', '2020-01-31') t
   where t.id = 'da100000-0000-0000-0000-00000000000f'), 1,
  'the others stay'
);
reset role;
select is(
  (select count(*)::int from public.cancelled_single_classes c where c.id = 'da100000-0000-0000-0000-00000000000e'), 0,
  'the page of a cancelled class ends with the class'
);

-- ---- the room: one branch of private.check_room_clashes at a time ----
-- Five cancelled classes; each slot is then taken by something else, and the
-- class can no longer come back. single_classes.test.sql and
-- class_postponements.test.sql prove that a class that stands still clashes.
insert into public.courses (id, genre_id, teacher_id, room_id, starts_on) values
  ('da400000-0000-0000-0000-000000000001', 'sc-genre', 'sc-teacher', 'sala-1', '2033-05-01'),
  ('da400000-0000-0000-0000-000000000002', 'sc-genre', 'sc-teacher', 'sala-1', '2033-06-01');
insert into public.course_cycles (id, course_id, starts_on, ends_on) values
  ('da410000-0000-0000-0000-000000000002', 'da400000-0000-0000-0000-000000000002', '2033-06-01', '2033-06-30');
-- course 2: Wednesdays 19:00; 1 June 2033 is a Wednesday.
insert into public.cycle_slots (cycle_id, weekday, starts_at, ends_at) values
  ('da410000-0000-0000-0000-000000000002', 3, '19:00', '20:30');
insert into public.renters (id, name) values ('da500000-0000-0000-0000-000000000001', 'Changes Renter');
insert into public.single_classes (id, name, genre_id, teacher_id, day, starts_at, ends_at, price, places) values
  ('da110000-0000-0000-0000-000000000001', 'Room e', 'sc-genre', 'sc-teacher', '2033-05-02', '10:00', '12:00', 20, 5),
  ('da110000-0000-0000-0000-000000000002', 'Room e2', 'sc-genre', 'sc-teacher', '2033-06-02', '10:00', '12:00', 20, 5),
  ('da110000-0000-0000-0000-000000000003', 'Room f', 'sc-genre', 'sc-teacher', '2033-07-02', '10:00', '12:00', 20, 5),
  ('da110000-0000-0000-0000-000000000004', 'Room g', 'sc-genre', 'sc-teacher', '2033-08-02', '10:00', '12:00', 20, 5),
  ('da110000-0000-0000-0000-000000000005', 'Room h', 'sc-genre', 'sc-teacher', '2033-09-02', '10:00', '12:00', 20, 5);
set local role authenticated;
select is(
  (select string_agg(c.label, ', ') from public.admin_single_class_clashes('2033-09-02', '11:00', '13:00') c), 'Room h',
  'the panels are told about a class that stands'
);
select public.admin_cancel_single_class(c.id, 'academy-maintenance')
from (select ('da110000-0000-0000-0000-00000000000' || n)::uuid as id from generate_series(1, 5) n) c;
select is(
  (select count(*)::int from public.admin_single_class_clashes('2033-09-02', '11:00', '13:00')), 0,
  'the panels are not told about a cancelled one'
);
reset role;
-- 2 May 2033 is a Monday; 2 August 2033 is a Tuesday.
insert into public.course_cycles (id, course_id, starts_on, ends_on) values
  ('da410000-0000-0000-0000-000000000001', 'da400000-0000-0000-0000-000000000001', '2033-05-01', '2033-05-31');
select lives_ok(
  $$insert into public.cycle_slots (cycle_id, weekday, starts_at, ends_at)
    values ('da410000-0000-0000-0000-000000000001', 1, '10:00', '11:30')$$,
  '(e) a course takes the hours of a cancelled class'
);
select lives_ok(
  $$insert into public.class_postponements (course_id, date, starts_at, new_date, new_starts_at, new_ends_at)
    values ('da400000-0000-0000-0000-000000000002', '2033-06-01', '19:00', '2033-06-02', '10:00', '11:30')$$,
  '(e'') a class of a course moves to the hours of a cancelled class'
);
select lives_ok(
  $$insert into public.rentals (renter_id, room_id, date, starts_at, ends_at, rent)
    values ('da500000-0000-0000-0000-000000000001', 'sala-1', '2033-07-02', '10:00', '11:00', 50)$$,
  '(f) a rental takes the hours of a cancelled class'
);
select lives_ok(
  $$insert into public.recurring_rentals (renter_id, room_id, weekdays, starts_at, ends_at, starts_on)
    values ('da500000-0000-0000-0000-000000000001', 'sala-1', array[2]::smallint[], '10:00', '11:00', '2033-08-01')$$,
  '(g) a repeating rental takes the hours of a cancelled class'
);
select lives_ok(
  $$insert into public.single_classes (id, name, genre_id, teacher_id, day, starts_at, ends_at, price, places) values
    ('da110000-0000-0000-0000-000000000006', 'Room h2', 'sc-genre', 'sc-teacher', '2033-09-02', '11:00', '13:00', 20, 5)$$,
  '(h) another single class takes the hours of a cancelled one'
);
set local role authenticated;
select throws_ok(
  $$select public.admin_restore_single_class('da110000-0000-0000-0000-000000000001')$$,
  '23P01', null, '(e) it cannot be restored over a course'
);
select throws_ok(
  $$select public.admin_restore_single_class('da110000-0000-0000-0000-000000000002')$$,
  '23P01', null, '(e'') it cannot be restored over a moved class'
);
select throws_ok(
  $$select public.admin_restore_single_class('da110000-0000-0000-0000-000000000003')$$,
  '23P01', null, '(f) it cannot be restored over a rental'
);
select throws_ok(
  $$select public.admin_restore_single_class('da110000-0000-0000-0000-000000000004')$$,
  '23P01', null, '(g) it cannot be restored over a repeating rental'
);
select throws_ok(
  $$select public.admin_restore_single_class('da110000-0000-0000-0000-000000000005')$$,
  '23P01', null, '(h) it cannot be restored over another single class'
);

-- ---- restore ----
select lives_ok(
  $$select public.admin_restore_single_class('da100000-0000-0000-0000-00000000000a')$$,
  'a class whose room is free is restored'
);
reset role;
select is(
  (select (c.cancelled_at, c.cancel_reason_id, c.cancel_detail)::text from public.single_classes c
   where c.id = 'da100000-0000-0000-0000-00000000000a'),
  '(,,)', 'and keeps nothing of the cancellation'
);
set local role anon;
select is(
  (select o.places_left from public.single_class_offers o where o.id = 'da100000-0000-0000-0000-00000000000a'), 1,
  'it is on offer again, with its sign-ups holding their places'
);
reset role;

-- ---- postpone: what it refuses ----
set local role authenticated;
select throws_ok(
  $$select public.admin_postpone_single_class('da100000-0000-0000-0000-00000000000b', null, '10:00', '12:00', 'teacher-health')$$,
  '22023', null, 'postponing needs the new date'
);
select throws_ok(
  $$select public.admin_postpone_single_class('da100000-0000-0000-0000-00000000000b', '2033-03-16', '12:00', '12:00', 'teacher-health')$$,
  '22023', null, 'the new end goes after the new start'
);
select throws_ok(
  $$select public.admin_postpone_single_class('da100000-0000-0000-0000-00000000000b', '2020-03-16', '10:00', '12:00', 'teacher-health')$$,
  '22023', null, 'the new date is not in the past'
);
select throws_ok(
  $$select public.admin_postpone_single_class('da100000-0000-0000-0000-00000000000b', '2033-03-09', '10:00', '12:00', 'teacher-health')$$,
  '22023', null, 'the new date and hours are other ones'
);
select throws_ok(
  $$select public.admin_postpone_single_class('da100000-0000-0000-0000-00000000000b', '2033-03-16', '07:00', '09:00', 'teacher-health')$$,
  '23514', null, 'the new hours are inside opening hours'
);
select throws_ok(
  $$select public.admin_postpone_single_class('da100000-0000-0000-0000-00000000000b', '2033-03-16', '10:00', '12:00', 'other')$$,
  '22023', null, 'postponing needs a complete reason'
);
select throws_ok(
  $$select public.admin_postpone_single_class('da1fffff-0000-0000-0000-000000000000', '2033-03-16', '10:00', '12:00', 'teacher-health')$$,
  'P0002', null, 'an unknown class cannot be postponed'
);
select throws_ok(
  $$select public.admin_postpone_single_class('da100000-0000-0000-0000-00000000000c', '2033-03-16', '10:00', '12:00', 'teacher-health')$$,
  '23503', null, 'a class with absences marked was given: it cannot be postponed'
);
select throws_ok(
  $$select public.admin_postpone_single_class('da100000-0000-0000-0000-00000000000b', '2033-03-08', '11:00', '13:00', 'teacher-health')$$,
  '23P01', null, 'a class does not move over another one'
);

-- ---- postpone: what it does ----
select lives_ok(
  $$select public.admin_postpone_single_class('da100000-0000-0000-0000-00000000000b', '2033-03-16', '16:00', '18:00',
    'academy-maintenance', 'Pintura')$$,
  'the admin postpones a class'
);
reset role;
select is(
  (select (c.day, c.starts_at, c.ends_at)::text from public.single_classes c where c.id = 'da100000-0000-0000-0000-00000000000b'),
  '(2033-03-16,16:00:00,18:00:00)', 'the class is at its new date and hours'
);
select is(
  (select (x.old_day, x.old_starts_at, x.old_ends_at, x.reason_id, x.detail, x.created_by)::text
   from public.single_class_postponements x where x.single_class_id = 'da100000-0000-0000-0000-00000000000b'),
  '(2033-03-09,10:00:00,12:00:00,academy-maintenance,Pintura,da000000-0000-0000-0000-0000000000a1)',
  'the date it left stays, with its reason and who moved it'
);
select is(
  (select string_agg(s.status || ' ' || (s.expires_at at time zone 'America/Lima'), ', ' order by s.id)
   from public.subscriptions s where s.single_class_id = 'da100000-0000-0000-0000-00000000000b'),
  'confirmed 2033-03-16 18:00:00, pending 2033-03-16 18:00:00',
  'its sign-ups go with it: a pending one now expires at the new end'
);
set local role authenticated;
select lives_ok(
  $$select public.admin_save_single_class(null, 'Class N', 'sc-genre', 'sc-teacher', '2033-03-09', '10:00', '12:00', 20, 5)$$,
  'the old hours are free'
);
reset role;
set local role anon;
select is(
  (select (o.day, o.places_left, o.moved_from_day, o.moved_from_starts_at, o.moved_from_ends_at)::text
   from public.single_class_offers o where o.id = 'da100000-0000-0000-0000-00000000000b'),
  '(2033-03-16,1,2033-03-09,10:00:00,12:00:00)', 'a visitor reads the new date and the one it left'
);
reset role;
set local role authenticated;
select public.admin_postpone_single_class('da100000-0000-0000-0000-00000000000b', '2033-03-17', '10:00', '12:00', 'other', 'Otra vez');
reset role;
select is(
  (select (o.day, o.moved_from_day)::text from public.single_class_offers o where o.id = 'da100000-0000-0000-0000-00000000000b'),
  '(2033-03-17,2033-03-09)', 'moved twice, a visitor still reads the date people signed up for'
);
set local role authenticated;
select public.admin_postpone_single_class('da100000-0000-0000-0000-00000000000a', '2033-03-18', '10:00', '12:00', 'teacher-health');
select public.admin_postpone_single_class('da100000-0000-0000-0000-00000000000a', '2033-03-08', '10:00', '12:00', 'teacher-health');
reset role;
select is(
  (select o.moved_from_day from public.single_class_offers o where o.id = 'da100000-0000-0000-0000-00000000000a'), null,
  'a class moved back to its date is not announced as moved'
);

-- ---- a class nobody could open, moved after its hour ----
set local role authenticated;
select public.admin_restore_single_class('da100000-0000-0000-0000-00000000000e');
select public.admin_postpone_single_class('da100000-0000-0000-0000-00000000000e', '2033-03-22', '10:00', '12:00', 'academy-not-opened');
select is(
  (select (g.confirmed, g.pending)::text from public.admin_get_single_class('da100000-0000-0000-0000-00000000000e') g), '(1,1)',
  'a sign-up that expired with the class is pending again: its class is still to come'
);
select is(
  (select t.original_date from public.admin_taught_classes('2020-01-01', '2020-01-31') t
   where t.single_class_id = 'da100000-0000-0000-0000-00000000000f'), '2020-01-06'::date,
  'a moved class says its first date in the teacher''s month'
);
reset role;

-- ---- the code in production ----
select is(
  (select array_agg(a.attname::text order by a.attnum) from pg_attribute a
   where a.attrelid = 'public.single_class_offers'::regclass and a.attnum between 1 and 10),
  array['id', 'name', 'genre_id', 'teacher_id', 'day', 'starts_at', 'ends_at', 'price', 'places', 'places_left'],
  'single_class_offers keeps the columns the site reads, in their order'
);
select is(
  (select array_agg(a.attname::text order by a.attnum) from pg_attribute a
   where a.attrelid = 'public.single_class_offers'::regclass and a.attnum > 10),
  array['moved_from_day', 'moved_from_starts_at', 'moved_from_ends_at'],
  'and only gains where the class was'
);
set local role anon;
select is(
  (select (o.id, o.name, o.genre_id, o.teacher_id, o.day, o.starts_at, o.ends_at, o.price, o.places, o.places_left)::text
   from public.single_class_offers o where o.id = 'da100000-0000-0000-0000-00000000000a'),
  '(da100000-0000-0000-0000-00000000000a,"Class A",sc-genre,sc-teacher,2033-03-08,10:00:00,12:00:00,35.00,3,1)',
  'the site''s own read of an offer works as before'
);
reset role;
select is(
  pg_get_function_result('public.admin_taught_classes(date, date)'::regprocedure),
  'TABLE(kind text, course_id uuid, single_class_id uuid, class_name text, teacher_id text, titular_id text, '
  'replacement_note text, class_date date, starts_at time without time zone, ends_at time without time zone, '
  'original_date date, replacement_reason_party text, replacement_reason_label text)',
  'admin_taught_classes keeps its columns'
);
set local role authenticated;
select lives_ok(
  $$select public.admin_save_single_class(p_id => 'da100000-0000-0000-0000-00000000000a', p_name => 'Class A',
    p_genre_id => 'sc-genre', p_teacher_id => 'sc-teacher', p_day => '2033-03-21', p_starts_at => '10:00',
    p_ends_at => '12:00', p_price => 35, p_places => 3)$$,
  'the site''s edit of a class with sign-ups still changes its date'
);
reset role;
select is(
  (select count(*)::int from public.single_class_postponements x
   where x.single_class_id = 'da100000-0000-0000-0000-00000000000a'), 2, 'an edit is not a postponement'
);
select throws_ok(
  $$update public.single_classes set cancelled_at = now() where id = 'da100000-0000-0000-0000-00000000000a'$$,
  '23514', null, 'the table refuses a cancellation with no reason'
);

select * from finish();
rollback;
