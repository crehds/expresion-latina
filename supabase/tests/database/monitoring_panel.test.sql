-- The monitoring panel's reads (20261224120000_monitoring_panel.sql;
-- odd/tasks/monitoring-panel T2, S1-S2).
-- Fixtures are inserted as postgres in March 2019, a month nothing else uses;
-- the counts of what waits are compared with what there was before, because
-- they span the whole database. The outer rollback undoes everything.
begin;

select plan(13);

-- ---- what waits before the fixtures ----
insert into auth.users (
  id, instance_id, aud, role, email, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at
) values
  (
    'd9000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-000000000000',
    'authenticated', 'authenticated', 'panel-admin@example.com', now(),
    '{"provider":"email","providers":["email"]}',
    '{"full_name":"Admin Panel","consent_version":"2026-01-01"}', now(), now()
  ),
  (
    'd9000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-000000000000',
    'authenticated', 'authenticated', 'panel-member@example.com', now(),
    '{"provider":"email","providers":["email"]}',
    '{"full_name":"Member Panel","consent_version":"2026-01-01"}', now(), now()
  );
update public.profiles set is_admin = true where id = 'd9000000-0000-0000-0000-0000000000a1';

set local role authenticated;
set local request.jwt.claims to '{"sub":"d9000000-0000-0000-0000-0000000000a1","role":"authenticated"}';
create temp table before_pending as select * from public.admin_panel_pending ();
reset role;

-- ---- fixtures (as postgres) ----
-- Two guests share a phone; three students for the absences.
insert into public.people (id, first_name, last_name, phone) values
  ('d9100000-0000-0000-0000-000000000001', 'Aaa', 'Twin', '+51900000191'),
  ('d9100000-0000-0000-0000-000000000002', 'Aab', 'Twin', '+51900000191'),
  ('d9100000-0000-0000-0000-000000000003', 'Often', 'Away', null),
  ('d9100000-0000-0000-0000-000000000004', 'Twice', 'Away', null),
  ('d9100000-0000-0000-0000-000000000005', 'Two', 'Courses', null);

insert into public.rooms (id, name) values ('panel-room', 'Panel Room');
insert into public.genres (id, name) values ('panel-genre', 'Panel Genre');
insert into public.courses (id, genre_id, room_id, level, starts_on) values
  ('d9200000-0000-0000-0000-0000000000a1', 'panel-genre', 'panel-room', 'A', '2019-03-01'),
  ('d9200000-0000-0000-0000-0000000000b1', 'panel-genre', 'panel-room', 'B', '2019-03-01');
insert into public.course_cycles (id, course_id, starts_on, ends_on) values
  ('d9210000-0000-0000-0000-0000000000a1', 'd9200000-0000-0000-0000-0000000000a1', '2019-03-01', '2019-03-31'),
  ('d9210000-0000-0000-0000-0000000000b1', 'd9200000-0000-0000-0000-0000000000b1', '2019-03-01', '2019-03-31');
-- A: Mondays 4, 11, 18, 25. B: Tuesdays 5, 12, 19, 26.
insert into public.cycle_slots (cycle_id, weekday, starts_at, ends_at) values
  ('d9210000-0000-0000-0000-0000000000a1', 1, '19:00', '20:00'),
  ('d9210000-0000-0000-0000-0000000000b1', 2, '19:00', '20:00');

insert into public.subscriptions (id, person_id, origin, source, status, amount, decided_at, created_at, expires_at) values
  ('d9300000-0000-0000-0000-000000000001', 'd9100000-0000-0000-0000-000000000003', 'course', 'admin', 'confirmed', 100, now (), now (), null),
  ('d9300000-0000-0000-0000-000000000002', 'd9100000-0000-0000-0000-000000000004', 'course', 'admin', 'confirmed', 100, now (), now (), null),
  ('d9300000-0000-0000-0000-000000000003', 'd9100000-0000-0000-0000-000000000005', 'course', 'admin', 'confirmed', 100, now (), now (), null),
  -- pending since long ago, 2019-03-02 02:00 UTC = 1 March in Lima
  ('d9300000-0000-0000-0000-000000000004', null, 'course', 'web', 'pending', 100, null, '2019-03-02 02:00+00', '2099-01-01+00'),
  -- expired: not waiting any more
  ('d9300000-0000-0000-0000-000000000005', null, 'course', 'web', 'pending', 100, null, '2018-01-01+00', '2018-02-01+00');

insert into public.subscription_plans (id, subscription_id, course_id, cycle_id) values
  ('d9400000-0000-0000-0000-000000000001', 'd9300000-0000-0000-0000-000000000001', 'd9200000-0000-0000-0000-0000000000a1', 'd9210000-0000-0000-0000-0000000000a1'),
  ('d9400000-0000-0000-0000-000000000002', 'd9300000-0000-0000-0000-000000000002', 'd9200000-0000-0000-0000-0000000000a1', 'd9210000-0000-0000-0000-0000000000a1'),
  ('d9400000-0000-0000-0000-000000000003', 'd9300000-0000-0000-0000-000000000003', 'd9200000-0000-0000-0000-0000000000a1', 'd9210000-0000-0000-0000-0000000000a1'),
  ('d9400000-0000-0000-0000-000000000004', 'd9300000-0000-0000-0000-000000000003', 'd9200000-0000-0000-0000-0000000000b1', 'd9210000-0000-0000-0000-0000000000b1');
-- Often: 3 of 4. Twice: 2 of 4. Two Courses: 2 in A and 1 in B.
insert into public.class_absences (plan_id, class_date, starts_at) values
  ('d9400000-0000-0000-0000-000000000001', '2019-03-04', '19:00'),
  ('d9400000-0000-0000-0000-000000000001', '2019-03-11', '19:00'),
  ('d9400000-0000-0000-0000-000000000001', '2019-03-18', '19:00'),
  ('d9400000-0000-0000-0000-000000000002', '2019-03-04', '19:00'),
  ('d9400000-0000-0000-0000-000000000002', '2019-03-11', '19:00'),
  ('d9400000-0000-0000-0000-000000000003', '2019-03-04', '19:00'),
  ('d9400000-0000-0000-0000-000000000003', '2019-03-11', '19:00'),
  ('d9400000-0000-0000-0000-000000000004', '2019-03-05', '19:00');

-- Payments: two on the edges of March, one on each side.
insert into public.subscription_payments (subscription_id, amount, method, paid_on) values
  ('d9300000-0000-0000-0000-000000000001', 10, 'cash', '2019-02-28'),
  ('d9300000-0000-0000-0000-000000000001', 20, 'cash', '2019-03-01'),
  ('d9300000-0000-0000-0000-000000000002', 30.50, 'qr', '2019-03-31'),
  ('d9300000-0000-0000-0000-000000000002', 40, 'cash', '2019-04-01');

-- Agreements of one cancelled class of March (A, the 25th): a refund paid in
-- March but recorded in April, a discount recorded on 31 March in Lima
-- (already April in UTC) and a make-up recorded in April.
insert into public.class_cancellations (id, course_id, date, starts_at)
values ('d9500000-0000-0000-0000-000000000001', 'd9200000-0000-0000-0000-0000000000a1', '2019-03-25', '19:00');
insert into public.cancellation_agreements (cancellation_id, plan_id, kind, compensation_id, amount, method, refunded_on, created_at) values
  ('d9500000-0000-0000-0000-000000000001', 'd9400000-0000-0000-0000-000000000001', 'refund', null, 25, 'cash', '2019-03-27', '2019-04-02 12:00+00'),
  ('d9500000-0000-0000-0000-000000000001', 'd9400000-0000-0000-0000-000000000002', 'discount', null, 15, null, null, '2019-04-01 02:00+00'),
  ('d9500000-0000-0000-0000-000000000001', 'd9400000-0000-0000-0000-000000000003', 'makeup', 'd9300000-0000-0000-0000-000000000003', null, null, null, '2019-04-05 12:00+00');

-- ---- admin ----
set local role authenticated;
set local request.jwt.claims to '{"sub":"d9000000-0000-0000-0000-0000000000a1","role":"authenticated"}';

select is(
  (select p.enrollments - b.enrollments from public.admin_panel_pending () p, before_pending b),
  1, 'an expired request is not waiting'
);
select is(
  (select oldest_day from public.admin_panel_pending ()),
  '2019-03-01'::date, 'the oldest request is dated in Lima'
);
select is(
  (select p.duplicates - b.duplicates from public.admin_panel_pending () p, before_pending b),
  2, 'both guests who share a phone are flagged'
);
select isnt(
  (select duplicate_name from public.admin_panel_pending ()), null, 'one name of a flagged person is given'
);
select results_eq(
  $$select * from public.admin_panel_money ('2019-03-01')$$,
  $$values (2, 50.50::numeric, 1, 25.00::numeric, 0, 0, 1, 15.00::numeric)$$,
  'March: payments and refunds by their day, other agreements by the Lima day recorded'
);
select results_eq(
  $$select student_payments, refunds, makeups, discounts from public.admin_panel_money ('2019-04-01')$$,
  $$values (1, 0, 1, 0)$$,
  'April: the refund stays in March and the make-up counts when recorded'
);
select throws_ok(
  $$select * from public.admin_panel_money ('2019-03-02')$$, '22023', null, 'a month is its first day'
);
select results_eq(
  $$select full_name, absences, classes from public.admin_panel_absences ('2019-03-01', '2019-03-31')$$,
  $$values ('Often Away'::text, 3, 3), ('Two Courses', 2, 3), ('Two Courses', 1, 4)$$,
  '3 absences or more over the month; a cancelled class is nobody''s'
);
select throws_ok(
  $$select * from public.admin_panel_absences ('2019-01-01', '2019-03-31')$$,
  '22023', null, 'the range is at most 62 days'
);

-- ---- a member and a visitor ----
set local request.jwt.claims to '{"sub":"d9000000-0000-0000-0000-0000000000b1","role":"authenticated"}';
select throws_ok($$select * from public.admin_panel_pending ()$$, '42501', null, 'a member reads no pending work');
select throws_ok($$select * from public.admin_panel_money ('2019-03-01')$$, '42501', null, 'a member reads no money');
select throws_ok(
  $$select * from public.admin_panel_absences ('2019-03-01', '2019-03-31')$$,
  '42501', null, 'a member reads no absences'
);

set local role anon;
select throws_ok($$select * from public.admin_panel_pending ()$$, '42501', null, 'a visitor cannot call them');

select * from finish();
rollback;
