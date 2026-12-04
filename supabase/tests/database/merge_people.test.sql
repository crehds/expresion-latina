-- Merging two people (20261209140000_merge_people.sql; odd/tasks/
-- business-model-d5-single-classes S11, D7): the account side always
-- survives, sign-ups move with their payments, absences and make-ups, missing
-- data carries over to a kept guest only, and a merge that would break a unique
-- rule is refused with nothing moved. Fixtures sit in 2032-2033; roles are
-- switched with `set local role`; the outer rollback undoes everything.
begin;

select plan(42);

-- ---- fixtures (as postgres) ----
insert into auth.users (
  id, instance_id, aud, role, email, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at
) values
  ('d7000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
   'mp-admin@example.com', now(), '{"provider":"email","providers":["email"]}',
   '{"full_name":"Admin Merge","consent_version":"2026-01-01"}', now(), now()),
  ('d7000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
   'mp-one@example.com', now(), '{"provider":"email","providers":["email"]}',
   '{"full_name":"Account One","consent_version":"2026-01-01"}', now(), now()),
  ('d7000000-0000-0000-0000-0000000000b2', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
   'mp-two@example.com', now(), '{"provider":"email","providers":["email"]}',
   '{"full_name":"Account Two","consent_version":"2026-01-01"}', now(), now()),
  ('d7000000-0000-0000-0000-0000000000b3', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
   'mp-three@example.com', now(), '{"provider":"email","providers":["email"]}',
   '{"full_name":"Account Three","consent_version":"2026-01-01"}', now(), now()),
  -- Accounts a guest with the same confirmed email is linked to.
  ('d7000000-0000-0000-0000-0000000000b4', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
   'mp-four@example.com', now(), '{"provider":"email","providers":["email"]}',
   '{"full_name":"Account Four","consent_version":"2026-01-01"}', now(), now()),
  ('d7000000-0000-0000-0000-0000000000b5', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
   'mp-five@example.com', now(), '{"provider":"email","providers":["email"]}',
   '{"full_name":"Account Five","consent_version":"2026-01-01"}', now(), now());
update public.profiles set is_admin = true where id = 'd7000000-0000-0000-0000-0000000000a1';

insert into public.genres (id, name) values ('mp-genre', 'Merge Genre');
insert into public.teachers (id, name) values ('mp-teacher', 'Merge Teacher');
insert into public.rooms (id, name) values ('mp-room', 'Merge Room');
insert into public.courses (id, genre_id, room_id, starts_on) values
  ('d7100000-0000-0000-0000-000000000001', 'mp-genre', 'mp-room', '2032-01-01');
insert into public.course_cycles (id, course_id, starts_on, ends_on, monthly_price) values
  ('d7110000-0000-0000-0000-000000000001', 'd7100000-0000-0000-0000-000000000001', '2032-04-01', '2032-04-30', 100);
insert into public.single_classes (id, name, genre_id, teacher_id, day, starts_at, ends_at, price, places) values
  ('d7200000-0000-0000-0000-000000000001', 'Merge Class 1', 'mp-genre', 'mp-teacher', '2033-03-10', '10:00', '12:00', 30, 10),
  ('d7200000-0000-0000-0000-000000000002', 'Merge Class 2', 'mp-genre', 'mp-teacher', '2033-03-11', '10:00', '12:00', 30, 10);

-- Guests. K1 keeps, D1 drops (same phone: a possible duplicate until merged).
insert into public.people (id, first_name, last_name, phone, email, dni, marketing_granted_at, marketing_granted_by,
  marketing_withdrawn_at) values
  ('d7300000-0000-0000-0000-000000000001', 'Kora', 'Keep', '+51911000001', null, null, null, null, null),
  ('d7300000-0000-0000-0000-000000000002', 'Dani', 'Drop', '+51911000001', 'dani@mp.test', '70000001',
   '2026-11-01 10:00+00', 'admin', null),
  -- Marketing cases: a withdrawn grant does not carry; the kept guest's own grant stays.
  ('d7300000-0000-0000-0000-000000000003', 'Mara', 'Keep', '+51911000003', null, null, null, null, null),
  ('d7300000-0000-0000-0000-000000000004', 'Wita', 'Withdrawn', '+51911000004', null, null,
   '2026-11-01 10:00+00', 'self', '2026-11-02 10:00+00'),
  ('d7300000-0000-0000-0000-000000000005', 'Own', 'Grant', '+51911000005', null, null,
   '2026-10-01 10:00+00', 'self', null),
  ('d7300000-0000-0000-0000-000000000006', 'Other', 'Grant', '+51911000006', null, null,
   '2026-11-01 10:00+00', 'admin', null),
  -- A later withdrawal on the dropped record, a guest survivor and an account survivor, and an earlier one.
  ('d7300000-0000-0000-0000-00000000000d', 'Gk', 'Keep', '+51911000013', null, null, '2026-10-01 10:00+00', 'self', null),
  ('d7300000-0000-0000-0000-00000000000e', 'Gd', 'Drop', '+51911000014', null, null,
   '2026-09-01 10:00+00', 'self', '2026-11-05 10:00+00'),
  ('d7300000-0000-0000-0000-00000000000f', 'Ad', 'Drop', '+51911000015', null, null,
   '2026-09-01 10:00+00', 'self', '2026-11-05 10:00+00'),
  ('d7300000-0000-0000-0000-000000000010', 'Ek', 'Keep', '+51911000016', null, null, '2026-12-01 10:00+00', 'self', null),
  ('d7300000-0000-0000-0000-000000000011', 'Ed', 'Drop', '+51911000017', null, null,
   '2026-09-01 10:00+00', 'self', '2026-11-05 10:00+00'),
  -- An expired pending sign-up on one side, a confirmed one on the other.
  ('d7300000-0000-0000-0000-000000000012', 'Xk', 'Keep', '+51911000018', null, null, null, null, null),
  ('d7300000-0000-0000-0000-000000000013', 'Xd', 'Drop', '+51911000019', null, null, null, null, null),
  -- Guest into an account, and an account kept over a guest.
  ('d7300000-0000-0000-0000-000000000007', 'Gus', 'Guest', '+51911000007', 'gus@mp.test', '70000007',
   '2026-11-01 10:00+00', 'admin', null),
  ('d7300000-0000-0000-0000-000000000008', 'Gigi', 'Guest', '+51911000008', 'gigi@mp.test', '70000008', null, null, null),
  -- Unique rules.
  ('d7300000-0000-0000-0000-000000000009', 'Uno', 'Keep', '+51911000009', null, null, null, null, null),
  ('d7300000-0000-0000-0000-00000000000a', 'Uno', 'Drop', '+51911000010', null, null, null, null, null),
  ('d7300000-0000-0000-0000-00000000000b', 'Cy', 'Keep', '+51911000011', null, null, null, null, null),
  ('d7300000-0000-0000-0000-00000000000c', 'Cy', 'Drop', '+51911000012', null, null, null, null, null);

-- D1's records: a pending single sign-up, a confirmed one (absent), and a confirmed course
-- subscription with a payment, a plan, an absence and its make-up.
insert into public.subscriptions (id, person_id, origin, single_class_id, source, status, amount, expires_at,
  terms_version, accepted_at, decided_at) values
  ('d7400000-0000-0000-0000-000000000001', 'd7300000-0000-0000-0000-000000000002', 'single',
   'd7200000-0000-0000-0000-000000000001', 'web', 'pending', 30, '2033-03-10 17:00+00', '2026-12-04', now(), null),
  ('d7400000-0000-0000-0000-000000000004', 'd7300000-0000-0000-0000-000000000002', 'single',
   'd7200000-0000-0000-0000-000000000002', 'web', 'confirmed', 30, '2033-03-11 17:00+00', '2026-12-04', now(), now());
insert into public.single_class_absences (subscription_id) values ('d7400000-0000-0000-0000-000000000004');
insert into public.subscriptions (id, person_id, origin, source, status, amount, decided_at) values
  ('d7400000-0000-0000-0000-000000000002', 'd7300000-0000-0000-0000-000000000002', 'course', 'admin', 'confirmed', 100, now());
insert into public.subscription_plans (id, subscription_id, course_id, cycle_id) values
  ('d7500000-0000-0000-0000-000000000001', 'd7400000-0000-0000-0000-000000000002',
   'd7100000-0000-0000-0000-000000000001', 'd7110000-0000-0000-0000-000000000001');
insert into public.subscription_payments (id, subscription_id, amount, method, paid_on) values
  ('d7600000-0000-0000-0000-000000000001', 'd7400000-0000-0000-0000-000000000002', 100, 'cash', '2026-12-01');
insert into public.class_absences (plan_id, class_date, starts_at) values
  ('d7500000-0000-0000-0000-000000000001', '2032-04-05', '19:00');
insert into public.makeups (plan_id, missed_date, missed_starts_at, makeup_date, makeup_starts_at) values
  ('d7500000-0000-0000-0000-000000000001', '2032-04-05', '19:00', '2032-04-12', '19:00');

-- Gus's sign-up to class 2 (to see it follow into the account).
insert into public.subscriptions (id, person_id, origin, single_class_id, source, status, amount, expires_at,
  terms_version, accepted_at) values
  ('d7400000-0000-0000-0000-000000000003', 'd7300000-0000-0000-0000-000000000007', 'single',
   'd7200000-0000-0000-0000-000000000002', 'web', 'pending', 30, '2033-03-11 17:00+00', '2026-12-04', now());

insert into public.subscriptions (id, person_id, origin, single_class_id, source, status, amount, expires_at,
  terms_version, accepted_at, decided_at) values
  ('d7400000-0000-0000-0000-000000000031', 'd7300000-0000-0000-0000-000000000012', 'single',
   'd7200000-0000-0000-0000-000000000002', 'web', 'pending', 30, '2020-01-01 00:00+00', '2026-12-04', now(), null),
  ('d7400000-0000-0000-0000-000000000032', 'd7300000-0000-0000-0000-000000000013', 'single',
   'd7200000-0000-0000-0000-000000000002', 'web', 'confirmed', 30, '2033-03-11 17:00+00', '2026-12-04', now(), now());

-- Unique rules: both live on class 1 (Uno) and both on the same cycle (Cy).
insert into public.subscriptions (id, person_id, origin, single_class_id, source, status, amount, expires_at,
  terms_version, accepted_at) values
  ('d7400000-0000-0000-0000-000000000011', 'd7300000-0000-0000-0000-000000000009', 'single',
   'd7200000-0000-0000-0000-000000000001', 'web', 'pending', 30, '2033-03-10 17:00+00', '2026-12-04', now()),
  ('d7400000-0000-0000-0000-000000000012', 'd7300000-0000-0000-0000-00000000000a', 'single',
   'd7200000-0000-0000-0000-000000000001', 'web', 'pending', 30, '2033-03-10 17:00+00', '2026-12-04', now());
insert into public.subscriptions (id, person_id, origin, source, status, amount) values
  ('d7400000-0000-0000-0000-000000000021', 'd7300000-0000-0000-0000-00000000000b', 'course', 'admin', 'pending', 100),
  ('d7400000-0000-0000-0000-000000000022', 'd7300000-0000-0000-0000-00000000000c', 'course', 'admin', 'pending', 100);
insert into public.subscription_plans (subscription_id, course_id, cycle_id) values
  ('d7400000-0000-0000-0000-000000000021', 'd7100000-0000-0000-0000-000000000001', 'd7110000-0000-0000-0000-000000000001'),
  ('d7400000-0000-0000-0000-000000000022', 'd7100000-0000-0000-0000-000000000001', 'd7110000-0000-0000-0000-000000000001');

create function pg_temp.acct(hex text) returns uuid language sql as $$
  select id from public.people where profile_id = ('d7000000-0000-0000-0000-0000000000' || hex)::uuid;
$$;
grant execute on function pg_temp.acct (text) to public;

-- ---- a member cannot merge ----
set local role authenticated;
set local request.jwt.claims to '{"sub":"d7000000-0000-0000-0000-0000000000b1","role":"authenticated"}';
select throws_ok(
  $$select public.admin_merge_people('d7300000-0000-0000-0000-000000000001', 'd7300000-0000-0000-0000-000000000002')$$,
  '42501', null, 'a member cannot merge people');
reset role;
set local role anon;
select throws_ok(
  $$select public.admin_merge_people('d7300000-0000-0000-0000-000000000001', 'd7300000-0000-0000-0000-000000000002')$$,
  '42501', null, 'anon cannot merge people');
reset role;

-- ---- the admin ----
set local role authenticated;
set local request.jwt.claims to '{"sub":"d7000000-0000-0000-0000-0000000000a1","role":"authenticated"}';

select throws_ok(
  $$select public.admin_merge_people('d7300000-0000-0000-0000-000000000001', 'd7300000-0000-0000-0000-000000000001')$$,
  '22023', null, 'a person cannot be merged with themselves');
select throws_ok(
  $$select public.admin_merge_people('d7300000-0000-0000-0000-000000000001', 'd7300000-0000-0000-0000-0000000000ff')$$,
  'P0002', null, 'the dropped person must exist');
select throws_ok(
  $$select public.admin_merge_people('d7300000-0000-0000-0000-0000000000ff', 'd7300000-0000-0000-0000-000000000001')$$,
  'P0002', null, 'the kept person must exist');
select is(
  (select possible_duplicate from public.admin_get_person('d7300000-0000-0000-0000-000000000001')), true,
  'before the merge the kept guest is a possible duplicate');

-- Two accounts are refused, nothing changes.
select throws_ok(
  format($$select public.admin_merge_people(%L, %L)$$, pg_temp.acct('b1'), pg_temp.acct('b2')),
  '23514', null, 'two people with accounts are not merged');
select is((select count(*)::int from public.people where profile_id is not null
  and profile_id in ('d7000000-0000-0000-0000-0000000000b1', 'd7000000-0000-0000-0000-0000000000b2')), 2,
  'and both stay');

-- ---- guest into guest ----
select is(
  public.admin_merge_people('d7300000-0000-0000-0000-000000000001', 'd7300000-0000-0000-0000-000000000002'),
  'd7300000-0000-0000-0000-000000000001'::uuid, 'the merge returns the surviving person');
reset role;
select is((select count(*)::int from public.people where id = 'd7300000-0000-0000-0000-000000000002'), 0,
  'the dropped person is deleted');
select is(
  (select (email, phone, dni, marketing_granted_by, marketing_granted_at)::text from public.people
   where id = 'd7300000-0000-0000-0000-000000000001'),
  '(dani@mp.test,+51911000001,70000001,admin,"2026-11-01 10:00:00+00")',
  'a kept guest takes the missing email and DNI and the marketing grant, and keeps its phone');
select is(
  (select array_agg(s.status order by s.id) from public.subscriptions s
   where s.person_id = 'd7300000-0000-0000-0000-000000000001'),
  array['pending', 'confirmed', 'confirmed'],
  'every sign-up moved to the kept person, the pending single-class one too');
select is(
  (select (s.status, s.amount, (select sum(x.amount) from public.subscription_payments x where x.subscription_id = s.id))::text
   from public.subscriptions s where s.id = 'd7400000-0000-0000-0000-000000000002'),
  '(confirmed,100.00,100.00)', 'a sign-up keeps its state and its payment');
select is(
  (select count(*)::int from public.class_absences a join public.subscription_plans p on p.id = a.plan_id
   join public.subscriptions s on s.id = p.subscription_id where s.person_id = 'd7300000-0000-0000-0000-000000000001'),
  1, 'an absence follows its subscription');
select is(
  (select count(*)::int from public.makeups m join public.subscription_plans p on p.id = m.plan_id
   join public.subscriptions s on s.id = p.subscription_id where s.person_id = 'd7300000-0000-0000-0000-000000000001'),
  1, 'a make-up follows its subscription');
select is(
  (select count(*)::int from public.single_class_absences where subscription_id = 'd7400000-0000-0000-0000-000000000004'),
  1, 'a single-class absence follows its sign-up');
set local role authenticated;
set local request.jwt.claims to '{"sub":"d7000000-0000-0000-0000-0000000000a1","role":"authenticated"}';
select is(
  (select possible_duplicate from public.admin_get_person('d7300000-0000-0000-0000-000000000001')), false,
  'after the merge nobody else matches the kept guest');

-- ---- marketing ----
select public.admin_merge_people('d7300000-0000-0000-0000-000000000003', 'd7300000-0000-0000-0000-000000000004');
select public.admin_merge_people('d7300000-0000-0000-0000-000000000005', 'd7300000-0000-0000-0000-000000000006');
reset role;
select is(
  (select marketing_granted_at from public.people where id = 'd7300000-0000-0000-0000-000000000003'), null,
  'a withdrawn grant does not carry over');
select is(
  (select (marketing_granted_by, marketing_granted_at)::text from public.people
   where id = 'd7300000-0000-0000-0000-000000000005'),
  '(self,"2026-10-01 10:00:00+00")', 'the kept guest''s own grant stays');

-- Latest marketing decision wins: a later withdrawal on the dropped record
-- withdraws the survivor, whether it is a guest or an account.
update public.people set marketing_granted_at = '2026-10-01 10:00+00', marketing_granted_by = 'self',
  marketing_withdrawn_at = null where id = pg_temp.acct('b3');
set local role authenticated;
set local request.jwt.claims to '{"sub":"d7000000-0000-0000-0000-0000000000a1","role":"authenticated"}';
select public.admin_merge_people('d7300000-0000-0000-0000-00000000000d', 'd7300000-0000-0000-0000-00000000000e');
select public.admin_merge_people(pg_temp.acct('b3'), 'd7300000-0000-0000-0000-00000000000f');
select public.admin_merge_people('d7300000-0000-0000-0000-000000000010', 'd7300000-0000-0000-0000-000000000011');
reset role;
select is(
  (select (marketing_granted_at, marketing_withdrawn_at)::text from public.people
   where id = 'd7300000-0000-0000-0000-00000000000d'),
  '("2026-10-01 10:00:00+00","2026-11-05 10:00:00+00")', 'a later withdrawal on the dropped record withdraws a guest survivor');
select is(
  (select (marketing_granted_at, marketing_withdrawn_at)::text from public.people where id = pg_temp.acct('b3')),
  '("2026-10-01 10:00:00+00","2026-11-05 10:00:00+00")', 'and an account survivor');
select is(
  (select marketing_withdrawn_at from public.people where id = 'd7300000-0000-0000-0000-000000000010'), null,
  'an older withdrawal does not undo a later grant');

-- ---- an account survives ----
update public.people set phone = '+51933000002' where id = pg_temp.acct('b2');
set local role authenticated;
set local request.jwt.claims to '{"sub":"d7000000-0000-0000-0000-0000000000a1","role":"authenticated"}';
select is(
  public.admin_merge_people('d7300000-0000-0000-0000-000000000007', pg_temp.acct('b1')), pg_temp.acct('b1'),
  'a guest kept over an account is swapped: the account survives');
select is(
  public.admin_merge_people(pg_temp.acct('b2'), 'd7300000-0000-0000-0000-000000000008'), pg_temp.acct('b2'),
  'an account kept over a guest survives');
reset role;
select is((select count(*)::int from public.people where id in
  ('d7300000-0000-0000-0000-000000000007', 'd7300000-0000-0000-0000-000000000008')), 0, 'both guests are deleted');
select is(
  (select (profile_id is not null, email, phone, dni, marketing_granted_at, first_name)::text from public.people
   where id = pg_temp.acct('b1')),
  '(t,,+51911000007,70000007,,)',
  'a swapped account person takes the guest''s missing phone and DNI, never its email or marketing');
select is(
  (select (profile_id is not null, email, phone, dni, marketing_granted_at, first_name)::text from public.people
   where id = pg_temp.acct('b2')),
  '(t,,+51933000002,70000008,,)',
  'a kept account person keeps its own phone and takes the missing DNI');
select is(
  (select s.person_id from public.subscriptions s where s.id = 'd7400000-0000-0000-0000-000000000003'), pg_temp.acct('b1'),
  'the guest''s sign-up moved to the account''s person');

-- ---- unique rules: refused, nothing moved ----
set local role authenticated;
set local request.jwt.claims to '{"sub":"d7000000-0000-0000-0000-0000000000a1","role":"authenticated"}';
select throws_ok(
  $$select public.admin_merge_people('d7300000-0000-0000-0000-000000000009', 'd7300000-0000-0000-0000-00000000000a')$$,
  '23505', null, 'two live sign-ups to one single class are not merged');
select throws_ok(
  $$select public.admin_merge_people('d7300000-0000-0000-0000-00000000000b', 'd7300000-0000-0000-0000-00000000000c')$$,
  '23505', null, 'two live subscriptions on one cycle are not merged');
reset role;
select is(
  (select array_agg(s.person_id order by s.id) from public.subscriptions s
   where s.id in ('d7400000-0000-0000-0000-000000000011', 'd7400000-0000-0000-0000-000000000012',
     'd7400000-0000-0000-0000-000000000021', 'd7400000-0000-0000-0000-000000000022')),
  array['d7300000-0000-0000-0000-000000000009', 'd7300000-0000-0000-0000-00000000000a',
    'd7300000-0000-0000-0000-00000000000b', 'd7300000-0000-0000-0000-00000000000c']::uuid[],
  'a refused merge moves nothing');
select is((select count(*)::int from public.people where id in
  ('d7300000-0000-0000-0000-00000000000a', 'd7300000-0000-0000-0000-00000000000c')), 2,
  'and deletes nobody');

set local role authenticated;
set local request.jwt.claims to '{"sub":"d7000000-0000-0000-0000-0000000000a1","role":"authenticated"}';
select throws_ok(
  $$select public.admin_merge_people('d7300000-0000-0000-0000-000000000012', 'd7300000-0000-0000-0000-000000000013')$$,
  '23505', 'both people have a sign-up still pending or confirmed for the same single class: reject one first',
  'an expired pending sign-up still blocks the merge (the unique index covers it)');
reset role;

-- After the admin rejects one of the two, the merge goes through.
update public.subscriptions set status = 'rejected', decided_at = now()
where id in ('d7400000-0000-0000-0000-000000000012', 'd7400000-0000-0000-0000-000000000022');
set local role authenticated;
set local request.jwt.claims to '{"sub":"d7000000-0000-0000-0000-0000000000a1","role":"authenticated"}';
select lives_ok(
  $$select public.admin_merge_people('d7300000-0000-0000-0000-000000000009', 'd7300000-0000-0000-0000-00000000000a')$$,
  'a rejected sign-up does not block the merge of single-class sign-ups');
select lives_ok(
  $$select public.admin_merge_people('d7300000-0000-0000-0000-00000000000b', 'd7300000-0000-0000-0000-00000000000c')$$,
  'a rejected subscription does not block the merge on a cycle');
reset role;
select is(
  (select count(*)::int from public.subscriptions where person_id in
    ('d7300000-0000-0000-0000-000000000009', 'd7300000-0000-0000-0000-00000000000b')), 4,
  'the rejected ones moved too: nothing is cancelled or deleted');
select is(
  (select count(*)::int from public.subscriptions where id in ('d7400000-0000-0000-0000-000000000012',
    'd7400000-0000-0000-0000-000000000022') and status = 'rejected'), 2,
  'and kept their state');

-- ---- linking a guest to an account meets the same one-live-sign-up rules ----
reset role;
insert into public.people (id, first_name, last_name, email) values
  ('d7300000-0000-0000-0000-000000000020', 'Lina', 'Link', 'mp-four@example.com'),
  ('d7300000-0000-0000-0000-000000000021', 'Cyra', 'Link', 'mp-five@example.com');
insert into public.subscriptions (id, person_id, origin, single_class_id, source, status, amount, expires_at,
  terms_version, accepted_at) values
  ('d7400000-0000-0000-0000-000000000041', 'd7300000-0000-0000-0000-000000000020', 'single',
   'd7200000-0000-0000-0000-000000000001', 'web', 'pending', 30, '2033-03-10 17:00+00', '2026-12-04', now()),
  ('d7400000-0000-0000-0000-000000000042', pg_temp.acct('b4'), 'single',
   'd7200000-0000-0000-0000-000000000001', 'web', 'pending', 30, '2033-03-10 17:00+00', '2026-12-04', now());
insert into public.subscriptions (id, person_id, origin, source, status, amount) values
  ('d7400000-0000-0000-0000-000000000043', 'd7300000-0000-0000-0000-000000000021', 'course', 'admin', 'pending', 100),
  ('d7400000-0000-0000-0000-000000000044', pg_temp.acct('b5'), 'course', 'admin', 'pending', 100);
insert into public.subscription_plans (subscription_id, course_id, cycle_id) values
  ('d7400000-0000-0000-0000-000000000043', 'd7100000-0000-0000-0000-000000000001', 'd7110000-0000-0000-0000-000000000001'),
  ('d7400000-0000-0000-0000-000000000044', 'd7100000-0000-0000-0000-000000000001', 'd7110000-0000-0000-0000-000000000001');
set local role authenticated;
set local request.jwt.claims to '{"sub":"d7000000-0000-0000-0000-0000000000a1","role":"authenticated"}';
select throws_ok(
  format('select public.admin_link_person(%L, %L)', 'd7300000-0000-0000-0000-000000000020', pg_temp.acct('b4')),
  '23P01', 'both people have a sign-up still pending or confirmed for the same single class: reject one first',
  'a link refuses two live sign-ups to one single class, and says so');
select throws_ok(
  format('select public.admin_link_person(%L, %L)', 'd7300000-0000-0000-0000-000000000021', pg_temp.acct('b5')),
  '23P01', 'both people have a live subscription on the same cycle: reject one first',
  'a link refuses two live subscriptions on one cycle');
reset role;
select is(
  (select count(*)::int from public.subscriptions s where
    (s.id = 'd7400000-0000-0000-0000-000000000041' and s.person_id = 'd7300000-0000-0000-0000-000000000020')
    or (s.id = 'd7400000-0000-0000-0000-000000000042' and s.person_id = pg_temp.acct('b4'))
    or (s.id = 'd7400000-0000-0000-0000-000000000043' and s.person_id = 'd7300000-0000-0000-0000-000000000021')
    or (s.id = 'd7400000-0000-0000-0000-000000000044' and s.person_id = pg_temp.acct('b5'))), 4,
  'and nothing moved: each sign-up keeps its owner');
-- Once the admin rejects one of the two, the link goes through and moves the account's records.
update public.subscriptions set status = 'rejected', decided_at = now(), rejection_reason = 'duplicate'
where id = 'd7400000-0000-0000-0000-000000000042';
set local role authenticated;
set local request.jwt.claims to '{"sub":"d7000000-0000-0000-0000-0000000000a1","role":"authenticated"}';
select lives_ok(
  format('select public.admin_link_person(%L, %L)', 'd7300000-0000-0000-0000-000000000020', pg_temp.acct('b4')),
  'after one sign-up is rejected, the link goes through');
reset role;
select is(
  (select count(*)::int from public.subscriptions
   where id in ('d7400000-0000-0000-0000-000000000041', 'd7400000-0000-0000-0000-000000000042')
     and person_id = 'd7300000-0000-0000-0000-000000000020'), 2,
  'and the account''s rejected sign-up moved to the linked person');

select * from finish();
rollback;
