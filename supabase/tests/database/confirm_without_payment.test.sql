-- Confirming without a payment (20261220130000; odd/tasks/agreements-followups S3):
-- only when the agreed amount is 0. Fixtures as postgres; roles via `set local role`.
begin;

select plan(12);

insert into auth.users (
  id, instance_id, aud, role, email, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at
) values
  ('ea000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'nopay-admin@example.com', now(),
   '{"provider":"email","providers":["email"]}',
   '{"full_name":"Admin NoPay","consent_version":"2026-01-01"}', now(), now()),
  ('ea000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'nopay-member@example.com', now(),
   '{"provider":"email","providers":["email"]}',
   '{"full_name":"Member NoPay","consent_version":"2026-01-01"}', now(), now());
update public.profiles set is_admin = true where id = 'ea000000-0000-0000-0000-0000000000a1';

insert into public.people (id, first_name, last_name) values
  ('ea000000-0000-0000-0000-0000000000c1', 'Ana', 'NoPay');
insert into public.rooms (id, name) values ('nopay-room', 'NoPay Room');
insert into public.genres (id, name) values ('nopay-genre', 'NoPay Genre');
insert into public.teachers (id, name) values ('nopay-teacher', 'NoPay Teacher');
insert into public.courses (id, genre_id, teacher_id, room_id, starts_on) values
  ('ea100000-0000-0000-0000-0000000000a1', 'nopay-genre', 'nopay-teacher', 'nopay-room', '2031-03-01');
insert into public.course_cycles (id, course_id, starts_on, ends_on) values
  ('ea110000-0000-0000-0000-0000000000a1', 'ea100000-0000-0000-0000-0000000000a1', '2031-03-01', '2031-03-31');
insert into public.cycle_slots (cycle_id, weekday, starts_at, ends_at) values
  ('ea110000-0000-0000-0000-0000000000a1', 1, '19:00', '20:30');

-- 1: free (amount 0, no payment); 2: priced, no payment; 3: priced, with a payment;
-- 4: free with a payment; 5: member/anon target.
insert into public.subscriptions (id, person_id, origin, source, status, amount) values
  ('ea200000-0000-0000-0000-000000000001', 'ea000000-0000-0000-0000-0000000000c1', 'course', 'web', 'pending', 100),
  ('ea200000-0000-0000-0000-000000000002', 'ea000000-0000-0000-0000-0000000000c1', 'course', 'web', 'pending', 100),
  ('ea200000-0000-0000-0000-000000000003', 'ea000000-0000-0000-0000-0000000000c1', 'course', 'web', 'pending', 100),
  ('ea200000-0000-0000-0000-000000000004', 'ea000000-0000-0000-0000-0000000000c1', 'course', 'web', 'pending', 100),
  ('ea200000-0000-0000-0000-000000000005', 'ea000000-0000-0000-0000-0000000000c1', 'course', 'web', 'pending', 100);
insert into public.subscription_plans (id, subscription_id, course_id, cycle_id, first_class, class_count)
select ('ea300000-0000-0000-0000-00000000000' || n)::uuid, ('ea200000-0000-0000-0000-00000000000' || n)::uuid,
  'ea100000-0000-0000-0000-0000000000a1', 'ea110000-0000-0000-0000-0000000000a1', null, null
from generate_series(1, 5) n;

set local role anon;
select throws_ok(
  $$select public.admin_confirm_subscription('ea200000-0000-0000-0000-000000000005', null, null, null, 0)$$,
  '42501', null, 'anon cannot confirm');
reset role;
set local role authenticated;
set local request.jwt.claims to '{"sub":"ea000000-0000-0000-0000-0000000000b1","role":"authenticated"}';
select throws_ok(
  $$select public.admin_confirm_subscription('ea200000-0000-0000-0000-000000000005', null, null, null, 0)$$,
  '42501', null, 'a member cannot confirm');

reset role;
set local role authenticated;
set local request.jwt.claims to '{"sub":"ea000000-0000-0000-0000-0000000000a1","role":"authenticated"}';
select throws_ok(
  $$select public.admin_confirm_subscription('ea200000-0000-0000-0000-000000000005', null, 'cash', null, 0)$$,
  '22023', null, 'an amount of 0 with only part of a payment is refused');

select lives_ok(
  $$select public.admin_confirm_subscription('ea200000-0000-0000-0000-000000000001', null, null, null, 0)$$,
  'an amount of 0 confirms without a payment');
select is(
  (select status || ':' || amount::text from public.subscriptions where id = 'ea200000-0000-0000-0000-000000000001'),
  'confirmed:0.00', 'it is confirmed with amount 0');
select is(
  (select count(*)::int from public.subscription_payments where subscription_id = 'ea200000-0000-0000-0000-000000000001'),
  0, 'and no payment was recorded');

select throws_ok(
  $$select public.admin_confirm_subscription('ea200000-0000-0000-0000-000000000002', null, null, null, 50)$$,
  '22023', null, 'an amount over 0 without a payment is refused as before');
select is(
  (select status from public.subscriptions where id = 'ea200000-0000-0000-0000-000000000002'),
  'pending', 'and the request stays pending');
select throws_ok(
  $$select public.admin_confirm_subscription('ea200000-0000-0000-0000-000000000002', null, null, null)$$,
  '22023', null, 'the amount as requested (100) without a payment is refused too');

select lives_ok(
  $$select public.admin_confirm_subscription('ea200000-0000-0000-0000-000000000003', 100, 'cash', current_date - 1)$$,
  'a normal confirm with a payment works');
select is(
  (select count(*)::int from public.subscription_payments where subscription_id = 'ea200000-0000-0000-0000-000000000003'),
  1, 'and records the payment');
select throws_ok(
  $$select public.admin_confirm_subscription('ea200000-0000-0000-0000-000000000004', 0, 'cash', '2031-03-01', 0)$$,
  '22023', null, 'an amount of 0 with a payment of 0 keeps today''s refusal');

select * from finish();
rollback;
