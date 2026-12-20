-- Cancellation discounts (20261219130000; odd/tasks/cancellation-agreements T5, D5):
-- admin_use_discount marks an open discount as used by the person's next
-- subscription to the same course. Fixtures as postgres; roles via `set local role`.
begin;

select plan(16);

insert into auth.users (
  id, instance_id, aud, role, email, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at
) values
  ('e9000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'disc-admin@example.com', now(),
   '{"provider":"email","providers":["email"]}',
   '{"full_name":"Admin Discounts","consent_version":"2026-01-01"}', now(), now()),
  ('e9000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'disc-member@example.com', now(),
   '{"provider":"email","providers":["email"]}',
   '{"full_name":"Member Discounts","consent_version":"2026-01-01"}', now(), now());
update public.profiles set is_admin = true where id = 'e9000000-0000-0000-0000-0000000000a1';

insert into public.people (id, first_name, last_name) values
  ('e9000000-0000-0000-0000-0000000000c1', 'Ana', 'Disc'),
  ('e9000000-0000-0000-0000-0000000000c2', 'Luis', 'Disc');
insert into public.rooms (id, name) values ('disc-room-a', 'Disc Room A'), ('disc-room-b', 'Disc Room B');
insert into public.genres (id, name) values ('disc-genre', 'Disc Genre');
insert into public.teachers (id, name) values ('disc-teacher', 'Disc Teacher');
insert into public.courses (id, genre_id, teacher_id, room_id, starts_on) values
  ('e9100000-0000-0000-0000-0000000000a1', 'disc-genre', 'disc-teacher', 'disc-room-a', '2031-03-01'),
  ('e9100000-0000-0000-0000-0000000000b1', 'disc-genre', 'disc-teacher', 'disc-room-b', '2031-03-01');
insert into public.course_cycles (id, course_id, starts_on, ends_on) values
  ('e9110000-0000-0000-0000-0000000000a1', 'e9100000-0000-0000-0000-0000000000a1', '2031-03-01', '2031-03-31'),
  ('e9110000-0000-0000-0000-0000000000a2', 'e9100000-0000-0000-0000-0000000000a1', '2031-04-01', '2031-04-30'),
  ('e9110000-0000-0000-0000-0000000000b1', 'e9100000-0000-0000-0000-0000000000b1', '2031-04-01', '2031-04-30');
insert into public.cycle_slots (cycle_id, weekday, starts_at, ends_at) values
  ('e9110000-0000-0000-0000-0000000000a1', 1, '19:00', '20:30'),
  ('e9110000-0000-0000-0000-0000000000a2', 1, '19:00', '20:30'),
  ('e9110000-0000-0000-0000-0000000000b1', 1, '19:00', '20:30');

-- 1: Ana's March plan; 2: Ana's April plan (same course); 3: Luis, April, same course;
-- 4: Ana, April, other course; 5: Ana's refund plan.
insert into public.subscriptions (id, person_id, origin, source, status, amount, decided_at) values
  ('e9200000-0000-0000-0000-000000000001', 'e9000000-0000-0000-0000-0000000000c1', 'course', 'admin', 'confirmed', 100, now()),
  ('e9200000-0000-0000-0000-000000000002', 'e9000000-0000-0000-0000-0000000000c1', 'course', 'admin', 'confirmed', 80, now()),
  ('e9200000-0000-0000-0000-000000000003', 'e9000000-0000-0000-0000-0000000000c2', 'course', 'admin', 'confirmed', 100, now()),
  ('e9200000-0000-0000-0000-000000000004', 'e9000000-0000-0000-0000-0000000000c1', 'course', 'admin', 'confirmed', 100, now()),
  ('e9200000-0000-0000-0000-000000000005', 'e9000000-0000-0000-0000-0000000000c1', 'course', 'admin', 'confirmed', 100, now());
-- 6: a rejected subscription of Ana; 7: a subscription whose person was deleted (person_id null).
insert into public.subscriptions (id, person_id, origin, source, status, amount, decided_at) values
  ('e9200000-0000-0000-0000-000000000006', 'e9000000-0000-0000-0000-0000000000c1', 'course', 'web', 'rejected', 80, now()),
  ('e9200000-0000-0000-0000-000000000007', null, 'course', 'admin', 'confirmed', 80, now());
insert into public.subscription_plans (id, subscription_id, course_id, cycle_id, first_class, class_count) values
  ('e9300000-0000-0000-0000-000000000001', 'e9200000-0000-0000-0000-000000000001',
   'e9100000-0000-0000-0000-0000000000a1', 'e9110000-0000-0000-0000-0000000000a1', null, null),
  ('e9300000-0000-0000-0000-000000000002', 'e9200000-0000-0000-0000-000000000002',
   'e9100000-0000-0000-0000-0000000000a1', 'e9110000-0000-0000-0000-0000000000a2', null, null),
  ('e9300000-0000-0000-0000-000000000003', 'e9200000-0000-0000-0000-000000000003',
   'e9100000-0000-0000-0000-0000000000a1', 'e9110000-0000-0000-0000-0000000000a2', null, null),
  ('e9300000-0000-0000-0000-000000000004', 'e9200000-0000-0000-0000-000000000004',
   'e9100000-0000-0000-0000-0000000000b1', 'e9110000-0000-0000-0000-0000000000b1', null, null),
  ('e9300000-0000-0000-0000-000000000005', 'e9200000-0000-0000-0000-000000000005',
   'e9100000-0000-0000-0000-0000000000a1', 'e9110000-0000-0000-0000-0000000000a1', null, null);
insert into public.subscription_plans (id, subscription_id, course_id, cycle_id, first_class, class_count) values
  ('e9300000-0000-0000-0000-000000000006', 'e9200000-0000-0000-0000-000000000006',
   'e9100000-0000-0000-0000-0000000000a1', 'e9110000-0000-0000-0000-0000000000a2', null, null),
  ('e9300000-0000-0000-0000-000000000007', 'e9200000-0000-0000-0000-000000000007',
   'e9100000-0000-0000-0000-0000000000a1', 'e9110000-0000-0000-0000-0000000000a2', null, null);
insert into public.class_cancellations (id, course_id, date, starts_at) values
  ('e9400000-0000-0000-0000-000000000010', 'e9100000-0000-0000-0000-0000000000a1', '2031-03-10', '19:00'),
  ('e9400000-0000-0000-0000-000000000017', 'e9100000-0000-0000-0000-0000000000a1', '2031-03-17', '19:00');
-- agreements are written as postgres here; the recording RPC has its own tests
insert into public.cancellation_agreements (id, cancellation_id, plan_id, kind, amount) values
  ('e9500000-0000-0000-0000-000000000001', 'e9400000-0000-0000-0000-000000000010',
   'e9300000-0000-0000-0000-000000000001', 'discount', 20);
insert into public.cancellation_agreements (id, cancellation_id, plan_id, kind, amount, method, refunded_on) values
  ('e9500000-0000-0000-0000-000000000002', 'e9400000-0000-0000-0000-000000000010',
   'e9300000-0000-0000-0000-000000000005', 'refund', 20, 'cash', '2031-03-12');

-- ---- refused callers ----
set local role anon;
select throws_ok(
  $$select public.admin_use_discount('e9500000-0000-0000-0000-000000000001', 'e9200000-0000-0000-0000-000000000002')$$,
  '42501', null, 'anon cannot use a discount'
);
reset role;
set local role authenticated;
set local request.jwt.claims to '{"sub":"e9000000-0000-0000-0000-0000000000b1","role":"authenticated"}';
select throws_ok(
  $$select public.admin_use_discount('e9500000-0000-0000-0000-000000000001', 'e9200000-0000-0000-0000-000000000002')$$,
  '42501', null, 'a member cannot use a discount'
);

-- ---- the admin ----
reset role;
set local role authenticated;
set local request.jwt.claims to '{"sub":"e9000000-0000-0000-0000-0000000000a1","role":"authenticated"}';
select throws_ok(
  $$select public.admin_use_discount(gen_random_uuid(), 'e9200000-0000-0000-0000-000000000002')$$,
  'P0002', null, 'an unknown agreement is refused'
);
select throws_ok(
  $$select public.admin_use_discount('e9500000-0000-0000-0000-000000000001', gen_random_uuid())$$,
  'P0002', null, 'an unknown subscription is refused'
);
select throws_ok(
  $$select public.admin_use_discount('e9500000-0000-0000-0000-000000000002', 'e9200000-0000-0000-0000-000000000002')$$,
  '22023', null, 'a refund is not a discount'
);
select throws_ok(
  $$select public.admin_use_discount('e9500000-0000-0000-0000-000000000001', 'e9200000-0000-0000-0000-000000000003')$$,
  '23514', null, 'a subscription of another person is refused'
);
select throws_ok(
  $$select public.admin_use_discount('e9500000-0000-0000-0000-000000000001', 'e9200000-0000-0000-0000-000000000004')$$,
  '23503', null, 'a subscription with no plan of the course is refused'
);
select throws_ok(
  $$select public.admin_use_discount('e9500000-0000-0000-0000-000000000001', 'e9200000-0000-0000-0000-000000000007')$$,
  '23514', null, 'a subscription with no person is refused'
);
select throws_ok(
  $$select public.admin_use_discount('e9500000-0000-0000-0000-000000000001', 'e9200000-0000-0000-0000-000000000006')$$,
  '22023', null, 'a rejected subscription is refused (only a confirmed one takes a discount)'
);
select throws_ok(
  $$select public.admin_use_discount('e9500000-0000-0000-0000-000000000001', 'e9200000-0000-0000-0000-000000000001')$$,
  '22023', null, 'the subscription the discount came from is refused'
);
select is(
  (select discount_used_by from public.cancellation_agreements where id = 'e9500000-0000-0000-0000-000000000001'),
  null, 'the refused calls left the discount open'
);
select lives_ok(
  $$select public.admin_use_discount('e9500000-0000-0000-0000-000000000001', 'e9200000-0000-0000-0000-000000000002')$$,
  'the admin uses a discount on the next subscription of the same person and course'
);
select is(
  (select discount_used_by from public.cancellation_agreements where id = 'e9500000-0000-0000-0000-000000000001'),
  'e9200000-0000-0000-0000-000000000002'::uuid, 'the discount points to the subscription'
);
select throws_ok(
  $$select public.admin_use_discount('e9500000-0000-0000-0000-000000000001', 'e9200000-0000-0000-0000-000000000002')$$,
  '23505', null, 'a used discount cannot be used again'
);
select is(
  (select count(*)::int from public.cancellation_agreements where discount_used_by is not null),
  1, 'only that discount changed'
);
select is(
  (select amount from public.subscriptions where id = 'e9200000-0000-0000-0000-000000000002'),
  80::numeric, 'the subscription itself is untouched'
);

select * from finish();
rollback;
