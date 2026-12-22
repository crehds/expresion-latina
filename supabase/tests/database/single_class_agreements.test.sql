-- Agreements of a cancelled or postponed single class
-- (20261225130000_single_class_agreements.sql; odd/tasks/single-class-rental-changes
-- S1-S3, L4 L5): who records them, what is refused, the place that comes free,
-- what each reader sees, and the money, merges and purges that read them.
-- Fixtures sit in 2033 (sala-1). Roles are switched with `set local role`; the
-- outer rollback undoes all.
begin;

select plan(63);

-- ---- fixtures (as postgres) ----
insert into auth.users (
  id, instance_id, aud, role, email, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at
) values
  ('db000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
   'sa-admin@example.com', now(), '{"provider":"email","providers":["email"]}',
   '{"full_name":"Admin Agreements","consent_version":"2026-01-01"}', now(), now()),
  ('db000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
   'sa-member@example.com', now(), '{"provider":"email","providers":["email"]}',
   '{"full_name":"Member Agreements","consent_version":"2026-01-01"}', now(), now()),
  ('db000000-0000-0000-0000-0000000000b2', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
   'sa-teacher@example.com', now(), '{"provider":"email","providers":["email"]}',
   '{"full_name":"Teacher Agreements","consent_version":"2026-01-01"}', now(), now());
update public.profiles set is_admin = true where id = 'db000000-0000-0000-0000-0000000000a1';

insert into public.genres (id, name) values ('sa-genre', 'Agreements Genre');
insert into public.teachers (id, name) values ('sa-teacher', 'Agreements Teacher');
insert into public.teacher_accounts (teacher_id, profile_id) values
  ('sa-teacher', 'db000000-0000-0000-0000-0000000000b2');
insert into public.courses (id, genre_id, room_id, starts_on) values
  ('db400000-0000-0000-0000-000000000001', 'sa-genre', 'sala-1', '2033-10-01');
insert into public.course_cycles (id, course_id, starts_on, ends_on, monthly_price) values
  ('db410000-0000-0000-0000-000000000001', 'db400000-0000-0000-0000-000000000001', '2033-10-01', '2033-10-31', 100);
-- Mondays 19:00: 3, 10, 17, 24 and 31 October 2033.
insert into public.cycle_slots (cycle_id, weekday, starts_at, ends_at) values
  ('db410000-0000-0000-0000-000000000001', 1, '19:00', '20:30');

-- A: to cancel. B: to postpone, 2 places, both taken. C: nothing happens to it.
insert into public.single_classes (id, name, genre_id, teacher_id, day, starts_at, ends_at, price, places) values
  ('db100000-0000-0000-0000-00000000000a', 'Class A', 'sa-genre', 'sa-teacher', '2033-03-08', '10:00', '12:00', 35, 5),
  ('db100000-0000-0000-0000-00000000000b', 'Class B', 'sa-genre', 'sa-teacher', '2033-03-09', '10:00', '12:00', 35, 2),
  ('db100000-0000-0000-0000-00000000000c', 'Class C', 'sa-genre', 'sa-teacher', '2033-03-10', '10:00', '12:00', 35, 5);

-- The member's person comes with the account.
create temporary table made as
select (select p.id from public.people p where p.profile_id = 'db000000-0000-0000-0000-0000000000b1') as member;
grant select on made to authenticated;
insert into public.people (id, first_name, last_name, email) values
  ('db200000-0000-0000-0000-000000000001', 'Ana', 'Paid', 'ana@sa.test'),
  ('db200000-0000-0000-0000-000000000002', 'Beto', 'Pending', 'beto@sa.test'),
  ('db200000-0000-0000-0000-000000000003', 'Caro', 'Free', 'caro@sa.test'),
  ('db200000-0000-0000-0000-000000000004', 'Ana', 'Twin', 'twin@sa.test');
insert into public.subscriptions (id, person_id, origin, single_class_id, source, status, amount, decided_at, expires_at)
select x.id::uuid, coalesce(x.person::uuid, m.member), 'single', x.class::uuid, 'web', x.status, x.amount,
  case when x.status = 'confirmed' then now() end, (c.day + c.ends_at) at time zone 'America/Lima'
from (values
  ('db300000-0000-0000-0000-000000000001', 'db200000-0000-0000-0000-000000000001', 'db100000-0000-0000-0000-00000000000a', 'confirmed', 35),
  ('db300000-0000-0000-0000-000000000002', 'db200000-0000-0000-0000-000000000002', 'db100000-0000-0000-0000-00000000000a', 'pending', 35),
  ('db300000-0000-0000-0000-000000000003', 'db200000-0000-0000-0000-000000000003', 'db100000-0000-0000-0000-00000000000a', 'confirmed', 0),
  ('db300000-0000-0000-0000-000000000004', null, 'db100000-0000-0000-0000-00000000000a', 'confirmed', 35),
  ('db300000-0000-0000-0000-000000000005', 'db200000-0000-0000-0000-000000000001', 'db100000-0000-0000-0000-00000000000b', 'confirmed', 35),
  ('db300000-0000-0000-0000-000000000006', null, 'db100000-0000-0000-0000-00000000000b', 'confirmed', 35),
  ('db300000-0000-0000-0000-000000000007', 'db200000-0000-0000-0000-000000000001', 'db100000-0000-0000-0000-00000000000c', 'confirmed', 35)
) as x (id, person, class, status, amount)
cross join made m
join public.single_classes c on c.id = x.class::uuid;
insert into public.subscription_payments (subscription_id, amount, method, paid_on) values
  ('db300000-0000-0000-0000-000000000001', 20, 'cash', '2026-12-01'),
  ('db300000-0000-0000-0000-000000000001', 15, 'qr', '2026-12-02'),
  ('db300000-0000-0000-0000-000000000004', 35, 'cash', '2026-12-01'),
  ('db300000-0000-0000-0000-000000000005', 35, 'cash', '2026-12-01'),
  ('db300000-0000-0000-0000-000000000006', 35, 'cash', '2026-12-01');

-- ---- who records an agreement ----
set local role anon;
select throws_ok(
  $$select public.admin_record_single_class_agreement('db300000-0000-0000-0000-000000000001', 'discount', p_amount => 35)$$,
  '42501', null, 'a visitor cannot record an agreement'
);
reset role;
set local role authenticated;
set local request.jwt.claims to '{"sub":"db000000-0000-0000-0000-0000000000b1","role":"authenticated"}';
select throws_ok(
  $$select public.admin_record_single_class_agreement('db300000-0000-0000-0000-000000000004', 'discount', p_amount => 35)$$,
  '42501', null, 'a member cannot record an agreement, even their own'
);
set local request.jwt.claims to '{"sub":"db000000-0000-0000-0000-0000000000b2","role":"authenticated"}';
select throws_ok(
  $$select public.admin_record_single_class_agreement('db300000-0000-0000-0000-000000000001', 'discount', p_amount => 35)$$,
  '42501', null, 'the teacher of the class cannot record an agreement'
);
reset role;
select ok(
  not has_function_privilege('authenticated',
    'private.record_agreement(text, uuid, uuid, text, jsonb, numeric, text, date, text)', 'execute')
  and not has_function_privilege('anon',
    'private.record_agreement(text, uuid, uuid, text, jsonb, numeric, text, date, text)', 'execute'),
  'the shared body is not callable by a client'
);

-- ---- what is refused ----
set local role authenticated;
set local request.jwt.claims to '{"sub":"db000000-0000-0000-0000-0000000000a1","role":"authenticated"}';
select throws_ok(
  $$select public.admin_record_single_class_agreement('db300000-0000-0000-0000-000000000007', 'discount', p_amount => 35)$$,
  '22023', null, 'a class neither cancelled nor postponed has no agreements'
);
select public.admin_cancel_single_class('db100000-0000-0000-0000-00000000000a', 'teacher-health', 'Secret detail');
select throws_ok(
  $$select public.admin_record_single_class_agreement('dbffffff-0000-0000-0000-000000000000', 'discount', p_amount => 35)$$,
  'P0002', null, 'an unknown sign-up has no agreement'
);
select throws_ok(
  $$select public.admin_record_single_class_agreement('db300000-0000-0000-0000-000000000002', 'discount', p_amount => 35)$$,
  '22023', null, 'a sign-up that is not confirmed has no agreement'
);
select throws_ok(
  $$select public.admin_record_single_class_agreement('db300000-0000-0000-0000-000000000001', 'gift')$$,
  '22023', null, 'the kind is one of the four'
);
select throws_ok(
  $$select public.admin_record_single_class_agreement('db300000-0000-0000-0000-000000000001', 'refund', p_amount => 35)$$,
  '22023', null, 'a refund says how and when'
);
select throws_ok(
  $$select public.admin_record_single_class_agreement('db300000-0000-0000-0000-000000000001', 'discount', p_amount => 0)$$,
  '22023', null, 'an amount is more than zero'
);
select throws_ok(
  $$select public.admin_record_single_class_agreement('db300000-0000-0000-0000-000000000001', 'makeup',
    '{"cycle_id":"db410000-0000-0000-0000-000000000001","class_count":2,"first_class":"2033-10-03"}')$$,
  '22023', null, 'a make-up is one class'
);
select throws_ok(
  $$select public.admin_record_single_class_agreement('db300000-0000-0000-0000-000000000001', 'discount', p_amount => 35,
    p_note => repeat('x', 501))$$,
  '22023', null, 'a note has at most 500 characters'
);
reset role;
select is(
  (select count(*)::int from public.cancellation_agreements a where a.signup_id is not null
    and a.signup_id::text like 'db300000%'), 0, 'a refused agreement leaves nothing'
);

-- ---- what is owed ----
set local role authenticated;
select is(
  (select (l.owed, l.confirmed, l.pending)::text from public.admin_list_single_classes('upcoming') l
   where l.id = 'db100000-0000-0000-0000-00000000000a'),
  '(2,3,1)', 'a cancelled class owes an agreement to who paid: not to a pending one, nor to who had nothing to pay'
);
select is(
  (select l.owed from public.admin_list_single_classes('upcoming') l where l.id = 'db100000-0000-0000-0000-00000000000c'),
  0, 'a class that stands owes nothing'
);
select is(
  (select l.cancel_reason from public.admin_list_single_classes('upcoming') l where l.id = 'db100000-0000-0000-0000-00000000000a'),
  (select jsonb_build_object('party', r.party, 'label', r.label, 'detail', 'Secret detail')
   from public.class_change_reasons r where r.id = 'teacher-health'), 'the admin reads the reason of the cancellation'
);
select is(
  (select array_agg(g.paid order by g.subscription_id) from public.admin_single_class_signups('db100000-0000-0000-0000-00000000000a') g),
  array[35, 0, 0, 35]::numeric[], 'the admin reads what each one paid'
);

-- ---- the four kinds; one agreement per sign-up ----
select lives_ok(
  $$select public.admin_record_single_class_agreement('db300000-0000-0000-0000-000000000001', 'makeup',
    '{"cycle_id":"db410000-0000-0000-0000-000000000001","class_count":1,"first_class":"2033-10-03"}')$$,
  'a person goes to another class, at no cost'
);
reset role;
select is(
  (select (s.person_id, s.origin, s.status, s.amount, p.first_class, p.class_count)::text
   from public.cancellation_agreements a
   join public.subscriptions s on s.id = a.compensation_id
   join public.subscription_plans p on p.subscription_id = s.id
   where a.signup_id = 'db300000-0000-0000-0000-000000000001'),
  '(db200000-0000-0000-0000-000000000001,compensation,confirmed,0.00,2033-10-03,1)',
  'as a class of theirs that costs nothing'
);
set local role authenticated;
select lives_ok(
  $$select public.admin_record_single_class_agreement('db300000-0000-0000-0000-000000000001', 'compensation',
    '{"cycle_id":"db410000-0000-0000-0000-000000000001","class_count":2,"first_class":"2033-10-03"}')$$,
  'recording again: classes at no cost'
);
reset role;
select is(
  (select count(*)::int from public.subscriptions s
   where s.person_id = 'db200000-0000-0000-0000-000000000001' and s.origin = 'compensation'),
  1, 'the classes of the replaced agreement are gone'
);
set local role authenticated;
select lives_ok(
  $$select public.admin_record_single_class_agreement('db300000-0000-0000-0000-000000000001', 'refund',
    p_amount => 35, p_method => 'transfer', p_refunded_on => '2033-02-08', p_note => 'Secret note')$$,
  'recording again: a refund'
);
reset role;
select is(
  (select string_agg((a.kind, a.amount, a.method, a.refunded_on, a.plan_id, a.cancellation_id)::text, ' ')
   from public.cancellation_agreements a where a.signup_id = 'db300000-0000-0000-0000-000000000001'),
  '(refund,35.00,transfer,2033-02-08,,)', 'a sign-up has one agreement, the last one'
);
select throws_ok(
  $$insert into public.cancellation_agreements (signup_id, kind, amount) values
    ('db300000-0000-0000-0000-000000000001', 'discount', 10)$$,
  '23505', null, 'the table refuses a second one'
);
select throws_ok(
  $$insert into public.cancellation_agreements (kind, amount) values ('discount', 10)$$,
  '23514', null, 'and one that is for nothing'
);

-- ---- what the admin reads after it ----
set local role authenticated;
select is(
  (select (g.owed, g.confirmed, g.taken)::text from public.admin_get_single_class('db100000-0000-0000-0000-00000000000a') g),
  '(1,2,3)', 'the agreement takes one off what is owed and off the counts'
);
select is(
  (select count(*)::int from public.admin_single_class_signups('db100000-0000-0000-0000-00000000000a') g), 4,
  'the sign-up stays on the admin''s list'
);
select is(
  (select (a.kind, n.note)::text from public.cancellation_agreements a
   join public.cancellation_agreement_notes n on n.agreement_id = a.id
   where a.signup_id = 'db300000-0000-0000-0000-000000000001'),
  '(refund,"Secret note")', 'the admin reads the agreement with its note'
);
select is(
  (select (m.refunds, m.refund_total)::text from public.admin_panel_money('2033-02-01') m), '(1,35.00)',
  'the panel counts the refund in its month'
);
select throws_ok(
  $$select public.admin_restore_single_class('db100000-0000-0000-0000-00000000000a')$$,
  '23503', null, 'a cancelled class with agreements cannot be restored'
);

-- ---- what a member reads ----
select public.admin_record_single_class_agreement('db300000-0000-0000-0000-000000000004', 'refund',
  p_amount => 35, p_method => 'cash', p_refunded_on => '2033-02-09', p_note => 'Secret note');
set local request.jwt.claims to '{"sub":"db000000-0000-0000-0000-0000000000b1","role":"authenticated"}';
select is(
  (select to_jsonb(m) - 'expires_at' from public.my_single_class_signups() m
   where m.subscription_id = 'db300000-0000-0000-0000-000000000004'),
  '{"subscription_id":"db300000-0000-0000-0000-000000000004","single_class_id":"db100000-0000-0000-0000-00000000000a",
    "name":"Class A","day":"2033-03-08","starts_at":"10:00:00","ends_at":"12:00:00","teacher_name":"Agreements Teacher",
    "status":"confirmed","amount":35,"cancelled":true,"moved_from_day":null,"moved_from_starts_at":null,
    "moved_from_ends_at":null,"paid":35,"agreement_kind":"refund","agreement_amount":35,"agreement_method":"cash",
    "agreement_refunded_on":"2033-02-09"}'::jsonb,
  'a member reads that the class was cancelled and what was agreed; neither the reason nor the note'
);
select is(
  (select count(*)::int from public.cancellation_agreements) + (select count(*)::int from public.cancellation_agreement_notes),
  0, 'a member reads no agreement of a sign-up, nor any note, from the tables'
);
reset role;
set local role anon;
select throws_ok($$select count(*) from public.cancellation_agreements$$, '42501', null, 'a visitor reads no agreement');
select throws_ok($$select count(*) from public.cancellation_agreement_notes$$, '42501', null, 'nor any note');
select throws_ok($$select count(*) from public.class_change_reasons$$, '42501', null, 'nor the reasons');
reset role;

-- ---- the place that comes free, in a postponed class ----
set local role authenticated;
set local request.jwt.claims to '{"sub":"db000000-0000-0000-0000-0000000000a1","role":"authenticated"}';
select public.admin_postpone_single_class('db100000-0000-0000-0000-00000000000b', '2033-03-16', '16:00', '18:00',
  'academy-maintenance', 'Secret detail');
select is(
  (select (g.owed, g.confirmed, g.postponements)::text from public.admin_get_single_class('db100000-0000-0000-0000-00000000000b') g),
  (select (0, 2, jsonb_build_array(jsonb_build_object('day', '2033-03-09', 'starts_at', '10:00:00', 'ends_at', '12:00:00',
    'reason', jsonb_build_object('party', r.party, 'label', r.label, 'detail', 'Secret detail'))))::text
   from public.class_change_reasons r where r.id = 'academy-maintenance'),
  'a postponed class owes nothing, keeps its sign-ups and says where it was and why'
);
select is(
  public.request_single_class('db100000-0000-0000-0000-00000000000b', '2026-12-04'), 'full', 'the class is full'
);
select lives_ok(
  $$select public.admin_record_single_class_agreement('db300000-0000-0000-0000-000000000005', 'discount', p_amount => 35)$$,
  'who cannot go to the new date gets an agreement'
);
reset role;
set local role anon;
select is(
  (select o.places_left from public.single_class_offers o where o.id = 'db100000-0000-0000-0000-00000000000b'), 1,
  'their place is free for the web'
);
reset role;
set local role service_role;
select is(
  public.web_sign_up_single_class('db100000-0000-0000-0000-00000000000b', 'New', 'Guest', null, 'new@sa.test', false,
    '2026-12-04', '2026-12-04'),
  'ok', 'and somebody takes it'
);
reset role;
set local role authenticated;
set local request.jwt.claims to '{"sub":"db000000-0000-0000-0000-0000000000b2","role":"authenticated"}';
select is(
  (select string_agg(r.display_name, ', ' order by r.display_name)
   from public.single_class_roster('db100000-0000-0000-0000-00000000000b') r), 'Member Agreements, New Guest',
  'who does not go leaves the teacher''s roster; who took the place is on it'
);
set local request.jwt.claims to '{"sub":"db000000-0000-0000-0000-0000000000b1","role":"authenticated"}';
select is(
  (select (m.cancelled, m.day, m.moved_from_day, m.moved_from_starts_at, m.moved_from_ends_at, m.agreement_kind)::text
   from public.my_single_class_signups() m where m.subscription_id = 'db300000-0000-0000-0000-000000000006'),
  '(f,2033-03-16,2033-03-09,10:00:00,12:00:00,)', 'a member reads the new date and the one it left'
);

-- ---- the discount goes to their next course ----
set local request.jwt.claims to '{"sub":"db000000-0000-0000-0000-0000000000a1","role":"authenticated"}';
reset role;
insert into public.subscriptions (id, person_id, origin, source, status, amount, decided_at) values
  ('db300000-0000-0000-0000-0000000000c1', 'db200000-0000-0000-0000-000000000001', 'course', 'admin', 'confirmed', 100, now()),
  ('db300000-0000-0000-0000-0000000000c2', 'db200000-0000-0000-0000-000000000003', 'course', 'admin', 'confirmed', 100, now());
insert into public.subscription_plans (subscription_id, course_id, cycle_id) values
  ('db300000-0000-0000-0000-0000000000c1', 'db400000-0000-0000-0000-000000000001', 'db410000-0000-0000-0000-000000000001'),
  ('db300000-0000-0000-0000-0000000000c2', 'db400000-0000-0000-0000-000000000001', 'db410000-0000-0000-0000-000000000001');
create temporary table agreed as
select a.id from public.cancellation_agreements a where a.signup_id = 'db300000-0000-0000-0000-000000000005';
grant select on agreed to authenticated;
set local role authenticated;
select throws_ok(
  $$select public.admin_use_discount((select id from agreed), 'db300000-0000-0000-0000-0000000000c2')$$,
  '23514', null, 'the discount of a sign-up is not for another person'
);
select throws_ok(
  $$select public.admin_use_discount((select id from agreed), 'db300000-0000-0000-0000-000000000007')$$,
  '23503', null, 'nor for a subscription with no course'
);
select lives_ok(
  $$select public.admin_use_discount((select id from agreed), 'db300000-0000-0000-0000-0000000000c1')$$,
  'it is used in the person''s subscription to any course'
);
select throws_ok(
  $$select public.admin_use_discount((select id from agreed), 'db300000-0000-0000-0000-0000000000c1')$$,
  '23505', null, 'once'
);

-- ---- removing it ----
reset role;
insert into public.single_class_absences (subscription_id) values ('db300000-0000-0000-0000-000000000005');
set local role authenticated;
select lives_ok(
  $$select public.admin_cancel_single_class('db100000-0000-0000-0000-00000000000b', 'teacher-health')$$,
  'an absence of who no longer goes does not stop the class from being cancelled'
);
select is(
  (select g.owed from public.admin_get_single_class('db100000-0000-0000-0000-00000000000b') g), 1,
  'a postponed class that is then cancelled owes one to who paid and had none yet'
);
reset role;
-- now() stands still inside a transaction: the agreement goes back to before the cancellation.
update public.cancellation_agreements set created_at = now() - interval '1 hour' where id = (select id from agreed);
set local role authenticated;
select lives_ok(
  $$select public.admin_restore_single_class('db100000-0000-0000-0000-00000000000b')$$,
  'an agreement from before the cancellation does not stop the class from being restored'
);
select lives_ok(
  $$select public.admin_remove_agreement((select id from agreed))$$, 'the admin removes an agreement'
);
select is(
  (select (g.confirmed, g.pending)::text from public.admin_get_single_class('db100000-0000-0000-0000-00000000000b') g), '(2,1)',
  'and the person is back in the class, over its places when somebody took the free one'
);

-- ---- merging people and the purge ----
select lives_ok(
  $$select public.admin_merge_people('db200000-0000-0000-0000-000000000004', 'db200000-0000-0000-0000-000000000001')$$,
  'two people are merged'
);
reset role;
select is(
  (select (s.person_id, a.kind)::text from public.cancellation_agreements a
   join public.subscriptions s on s.id = a.signup_id where s.id = 'db300000-0000-0000-0000-000000000001'),
  '(db200000-0000-0000-0000-000000000004,refund)', 'the agreement goes with the sign-up to the person that stays'
);
insert into public.single_classes (id, name, genre_id, teacher_id, day, starts_at, ends_at, price, places, cancelled_at, cancel_reason_id)
values ('db100000-0000-0000-0000-00000000000d', 'Class Old', 'sa-genre', 'sa-teacher', '2020-01-07', '10:00', '12:00', 20, 5,
  '2020-01-06', 'teacher-health');
insert into public.people (id, first_name, last_name, email, created_at, updated_at) values
  ('db200000-0000-0000-0000-000000000009', 'Old', 'Guest', 'old@sa.test', '2020-01-01', '2020-01-01');
insert into public.subscriptions (id, person_id, origin, single_class_id, source, status, amount, created_at, decided_at, expires_at)
values ('db300000-0000-0000-0000-000000000009', 'db200000-0000-0000-0000-000000000009', 'single',
  'db100000-0000-0000-0000-00000000000d', 'web', 'confirmed', 20, '2020-01-01', '2020-01-01', '2020-01-07 17:00+00');
insert into public.cancellation_agreements (signup_id, kind, amount, method, refunded_on, created_at) values
  ('db300000-0000-0000-0000-000000000009', 'refund', 20, 'cash', '2020-01-08', '2020-01-08');
select lives_ok($$select private.purge_dormant_people ()$$, 'the purge runs with the agreement of a sign-up');
select is(
  (select (exists (select 1 from public.people p where p.id = 'db200000-0000-0000-0000-000000000009'), s.person_id, a.amount)::text
   from public.cancellation_agreements a join public.subscriptions s on s.id = a.signup_id
   where s.id = 'db300000-0000-0000-0000-000000000009'),
  '(f,,20.00)', 'the person is deleted; the refund stays, with nobody''s name'
);
select throws_ok(
  $$delete from public.subscriptions where id = 'db300000-0000-0000-0000-000000000001'$$,
  '23503', null, 'a sign-up with an agreement is not deleted'
);

-- ---- the code in production ----
select is(
  array[
    pg_get_function_identity_arguments('public.admin_record_agreement'::regproc),
    pg_get_function_identity_arguments('public.admin_record_postponement_agreement'::regproc),
    pg_get_function_identity_arguments('public.admin_remove_agreement'::regproc),
    pg_get_function_identity_arguments('public.admin_use_discount'::regproc)
  ],
  array[
    'p_cancellation_id uuid, p_plan_id uuid, p_kind text, p_compensation jsonb, p_amount numeric, p_method text, p_refunded_on date, p_note text',
    'p_postponement_id uuid, p_plan_id uuid, p_kind text, p_compensation jsonb, p_amount numeric, p_method text, p_refunded_on date, p_note text',
    'p_agreement_id uuid',
    'p_agreement_id uuid, p_subscription_id uuid'
  ], 'the functions the site calls keep their arguments'
);
select ok(
  pg_get_function_result('public.admin_list_single_classes'::regproc) like
    'TABLE(id uuid, name text, genre_name text, teacher_name text, day date, starts_at time without time zone, '
    'ends_at time without time zone, price numeric, places integer, taken integer, confirmed integer, pending integer, '
    'genre_id text, teacher_id text, attended integer, %'
  and pg_get_function_result('public.admin_get_single_class'::regproc)
    = pg_get_function_result('public.admin_list_single_classes'::regproc),
  'the list and the detail keep the columns the site reads, in their order'
);
select ok(
  pg_get_function_result('public.my_single_class_signups'::regproc) like
    'TABLE(subscription_id uuid, single_class_id uuid, name text, day date, starts_at time without time zone, '
    'ends_at time without time zone, teacher_name text, status text, amount numeric, expires_at timestamp with time zone, %',
  'my_single_class_signups keeps them too'
);
select ok(
  has_function_privilege('authenticated', 'public.admin_list_single_classes(text)', 'execute')
  and has_function_privilege('authenticated', 'public.admin_get_single_class(uuid)', 'execute')
  and has_function_privilege('authenticated', 'public.admin_single_class_signups(uuid)', 'execute')
  and has_function_privilege('authenticated', 'public.my_single_class_signups()', 'execute')
  and not has_function_privilege('anon', 'public.admin_list_single_classes(text)', 'execute')
  and not has_function_privilege('anon', 'public.admin_get_single_class(uuid)', 'execute')
  and not has_function_privilege('anon', 'public.admin_single_class_signups(uuid)', 'execute')
  and not has_function_privilege('anon', 'public.my_single_class_signups()', 'execute'),
  'the functions made again keep their grants'
);
set local role authenticated;
set local request.jwt.claims to '{"sub":"db000000-0000-0000-0000-0000000000b1","role":"authenticated"}';
select throws_ok($$select * from public.admin_list_single_classes('upcoming')$$, '42501', null,
  'a member does not read the admin''s list');
select throws_ok($$select * from public.admin_get_single_class('db100000-0000-0000-0000-00000000000a')$$, '42501', null,
  'nor the detail, with its reason');
select throws_ok($$select * from public.admin_single_class_signups('db100000-0000-0000-0000-00000000000a')$$, '42501', null,
  'nor who signed up');
reset role;

select * from finish();
rollback;
