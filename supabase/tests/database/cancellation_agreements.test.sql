-- Cancellation agreements (20261219120000_cancellation_agreements.sql;
-- odd/tasks/cancellation-agreements T2, S3 S4 S6 D1-D4): a partial plan that
-- has room shifts past a cancelled class; every other affected plan gets an
-- agreement recorded by the admin (make-up, S/ 0 compensation, discount or
-- refund); who reads what.
-- Course A (March 2031, Mondays 19:00): classes 3, 10, 17, 24 and 31 March.
-- Course B (April 2031, Mondays 19:00, own room): 7, 14, 21 and 28 April.
-- Plans of course A: P1 partial from the 3rd, 3 classes (room 2); P2 partial
-- from the 17th, 3 classes (room 0); P3 full (the member's); P7 partial from
-- the 3rd, 4 classes (room 1); P5 partial but pending.
-- Fixtures are inserted as postgres; roles are switched with `set local
-- role`. The outer rollback undoes everything.
begin;

select plan(66);

-- ---- fixtures (as postgres) ----
insert into auth.users (
  id, instance_id, aud, role, email, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at
) values
  (
    'e8000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-000000000000',
    'authenticated', 'authenticated', 'agree-admin@example.com', now(),
    '{"provider":"email","providers":["email"]}',
    '{"full_name":"Admin Agreements","consent_version":"2026-01-01"}', now(), now()
  ),
  (
    'e8000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-000000000000',
    'authenticated', 'authenticated', 'agree-member@example.com', now(),
    '{"provider":"email","providers":["email"]}',
    '{"full_name":"Member Agreements","consent_version":"2026-01-01"}', now(), now()
  );
update public.profiles set is_admin = true where id = 'e8000000-0000-0000-0000-0000000000a1';

insert into public.people (id, first_name, last_name) values
  ('e8000000-0000-0000-0000-0000000000c1', 'Ana', 'Guest'),
  ('e8000000-0000-0000-0000-0000000000c2', 'Luis', 'Guest'),
  ('e8000000-0000-0000-0000-0000000000c3', 'Bea', 'Guest'),
  ('e8000000-0000-0000-0000-0000000000c4', 'Pia', 'Guest');

insert into public.rooms (id, name) values ('agree-room-a', 'Agree Room A'), ('agree-room-b', 'Agree Room B');
insert into public.genres (id, name) values ('agree-genre', 'Agree Genre');
insert into public.teachers (id, name) values ('agree-teacher', 'Agree Teacher');

insert into public.courses (id, genre_id, teacher_id, room_id, starts_on) values
  ('e8100000-0000-0000-0000-0000000000a1', 'agree-genre', 'agree-teacher', 'agree-room-a', '2031-03-01'),
  ('e8100000-0000-0000-0000-0000000000b1', 'agree-genre', 'agree-teacher', 'agree-room-b', '2031-04-01');
insert into public.course_cycles (id, course_id, starts_on, ends_on) values
  ('e8110000-0000-0000-0000-0000000000a1', 'e8100000-0000-0000-0000-0000000000a1', '2031-03-01', '2031-03-31'),
  ('e8110000-0000-0000-0000-0000000000b1', 'e8100000-0000-0000-0000-0000000000b1', '2031-04-01', '2031-04-30');
insert into public.cycle_slots (cycle_id, weekday, starts_at, ends_at) values
  ('e8110000-0000-0000-0000-0000000000a1', 1, '19:00', '20:30'),
  ('e8110000-0000-0000-0000-0000000000b1', 1, '19:00', '20:30');

insert into public.subscriptions (id, person_id, origin, source, status, amount, decided_at) values
  ('e8200000-0000-0000-0000-000000000001', 'e8000000-0000-0000-0000-0000000000c1', 'course', 'admin', 'confirmed', 100, now()),
  ('e8200000-0000-0000-0000-000000000002', 'e8000000-0000-0000-0000-0000000000c2', 'course', 'admin', 'confirmed', 100, now()),
  ('e8200000-0000-0000-0000-000000000003',
   (select pe.id from public.people pe where pe.profile_id = 'e8000000-0000-0000-0000-0000000000b1'),
   'course', 'admin', 'confirmed', 100, now()),
  ('e8200000-0000-0000-0000-000000000005', 'e8000000-0000-0000-0000-0000000000c4', 'course', 'admin', 'pending', 100, null),
  ('e8200000-0000-0000-0000-000000000007', 'e8000000-0000-0000-0000-0000000000c3', 'course', 'admin', 'confirmed', 100, now());
insert into public.subscription_plans (id, subscription_id, course_id, cycle_id, first_class, class_count) values
  ('e8300000-0000-0000-0000-000000000001', 'e8200000-0000-0000-0000-000000000001',
   'e8100000-0000-0000-0000-0000000000a1', 'e8110000-0000-0000-0000-0000000000a1', '2031-03-03', 3),
  ('e8300000-0000-0000-0000-000000000002', 'e8200000-0000-0000-0000-000000000002',
   'e8100000-0000-0000-0000-0000000000a1', 'e8110000-0000-0000-0000-0000000000a1', '2031-03-17', 3),
  ('e8300000-0000-0000-0000-000000000003', 'e8200000-0000-0000-0000-000000000003',
   'e8100000-0000-0000-0000-0000000000a1', 'e8110000-0000-0000-0000-0000000000a1', null, null),
  ('e8300000-0000-0000-0000-000000000005', 'e8200000-0000-0000-0000-000000000005',
   'e8100000-0000-0000-0000-0000000000a1', 'e8110000-0000-0000-0000-0000000000a1', '2031-03-03', 3),
  ('e8300000-0000-0000-0000-000000000007', 'e8200000-0000-0000-0000-000000000007',
   'e8100000-0000-0000-0000-0000000000a1', 'e8110000-0000-0000-0000-0000000000a1', '2031-03-03', 4);

select ok(
  (select relrowsecurity from pg_class where oid = 'public.cancellation_agreements'::regclass),
  'RLS is enabled on cancellation_agreements'
);
select ok(
  (select relrowsecurity from pg_class where oid = 'public.cancellation_agreement_notes'::regclass),
  'RLS is enabled on cancellation_agreement_notes'
);

-- ---- D1 with no cancellation: the classes are the ones the plan always had ----
select is(
  (select array_agg(c.class_date order by c.class_date) from private.plan_classes_of ('e8300000-0000-0000-0000-000000000001') c),
  array['2031-03-03', '2031-03-10', '2031-03-17']::date[],
  'a plan with no cancellations keeps its classes'
);
select ok(
  private.plan_has_class ('e8300000-0000-0000-0000-000000000001', '2031-03-10', '19:00'),
  'plan_has_class reads its class'
);
select ok(
  not private.plan_has_class ('e8300000-0000-0000-0000-000000000001', '2031-03-24', '19:00'),
  'plan_has_class refuses a class past the plan'
);

-- ---- D1: cancel the 10th and the 24th (as postgres) ----
insert into public.class_cancellations (id, course_id, date, starts_at) values
  ('e8400000-0000-0000-0000-000000000010', 'e8100000-0000-0000-0000-0000000000a1', '2031-03-10', '19:00'),
  ('e8400000-0000-0000-0000-000000000024', 'e8100000-0000-0000-0000-0000000000a1', '2031-03-24', '19:00'),
  ('e8400000-0000-0000-0000-0000000000b7', 'e8100000-0000-0000-0000-0000000000b1', '2031-04-07', '19:00');

select is(
  (select array_agg(c.class_date order by c.class_date) from private.plan_classes_of ('e8300000-0000-0000-0000-000000000001') c),
  array['2031-03-03', '2031-03-17', '2031-03-31']::date[],
  'a partial plan with room skips both cancelled classes'
);
select ok(
  not private.plan_has_class ('e8300000-0000-0000-0000-000000000001', '2031-03-10', '19:00')
  and private.plan_has_class ('e8300000-0000-0000-0000-000000000001', '2031-03-31', '19:00'),
  'plan_has_class follows the shift'
);
select is(
  (select array_agg(c.class_date order by c.class_date) from private.plan_classes_of ('e8300000-0000-0000-0000-000000000002') c),
  array['2031-03-17', '2031-03-24', '2031-03-31']::date[],
  'a plan with no room keeps the cancelled class'
);
select is(
  (select array_agg(c.class_date order by c.class_date) from private.plan_classes_of ('e8300000-0000-0000-0000-000000000007') c),
  array['2031-03-03', '2031-03-17', '2031-03-24', '2031-03-31']::date[],
  'with two cancellations and one room, the earlier date shifts'
);
select is(
  (select array_agg(c.class_date order by c.class_date) from private.plan_classes_of ('e8300000-0000-0000-0000-000000000003') c),
  array['2031-03-03', '2031-03-10', '2031-03-17', '2031-03-24', '2031-03-31']::date[],
  'a full plan never shifts'
);
delete from public.class_cancellations where id = 'e8400000-0000-0000-0000-000000000024';
select is(
  (select array_agg(c.class_date order by c.class_date) from private.plan_classes_of ('e8300000-0000-0000-0000-000000000001') c),
  array['2031-03-03', '2031-03-17', '2031-03-24']::date[],
  'restoring a cancelled class un-shifts the plan'
);
insert into public.class_cancellations (id, course_id, date, starts_at)
values ('e8400000-0000-0000-0000-000000000024', 'e8100000-0000-0000-0000-0000000000a1', '2031-03-24', '19:00');

-- a third cancellation: the room (2) is spent on the two earlier dates, so it stays
insert into public.class_cancellations (id, course_id, date, starts_at)
values ('e8400000-0000-0000-0000-000000000017', 'e8100000-0000-0000-0000-0000000000a1', '2031-03-17', '19:00');
select is(
  (select array_agg(c.class_date order by c.class_date) from private.plan_classes_of ('e8300000-0000-0000-0000-000000000001') c),
  array['2031-03-03', '2031-03-24', '2031-03-31']::date[],
  'when the room runs out, the third cancelled class stays in the plan'
);
delete from public.class_cancellations where id = 'e8400000-0000-0000-0000-000000000017';

-- ---- the RPCs, as a member ----
set local role authenticated;
set local request.jwt.claims to '{"sub":"e8000000-0000-0000-0000-0000000000b1","role":"authenticated"}';
select throws_ok(
  $$select public.admin_record_agreement('e8400000-0000-0000-0000-000000000010',
      'e8300000-0000-0000-0000-000000000001', 'discount', null, 20)$$,
  '42501', null, 'a member cannot record an agreement'
);
select throws_ok(
  $$select public.admin_remove_agreement(gen_random_uuid())$$,
  '42501', null, 'a member cannot remove an agreement'
);
select throws_ok(
  $$insert into public.subscriptions (person_id, origin, source, status, amount)
    select pe.id, 'compensation', 'admin', 'confirmed', 0 from public.people pe limit 1$$,
  '42501', null, 'a member cannot insert a compensation subscription directly'
);
select throws_ok(
  $$select private.plan_classes_of ('e8300000-0000-0000-0000-000000000001')$$,
  '42501', null, 'a member cannot execute private.plan_classes_of'
);

-- ---- the RPCs, as the admin ----
reset role;
set local role authenticated;
set local request.jwt.claims to '{"sub":"e8000000-0000-0000-0000-0000000000a1","role":"authenticated"}';

-- and the shift seen through admin_mark_absence (the public interface)
select is(
  (select count(*)::integer from public.class_roster ('e8100000-0000-0000-0000-0000000000a1', '2031-03-31', '19:00') r
   where r.plan_id = 'e8300000-0000-0000-0000-000000000001'),
  1, 'class_roster lists the shifted plan on the date it shifted into'
);
select throws_ok(
  $$select public.admin_mark_absence('e8300000-0000-0000-0000-000000000001', '2031-03-10', '19:00')$$,
  '22023', 'this is not a class of the plan', 'a shifted class is no longer a class of the plan'
);
select throws_ok(
  $$select public.admin_mark_absence('e8300000-0000-0000-0000-000000000002', '2031-03-24', '19:00')$$,
  '22023', 'the class was cancelled', 'a plan with no room still has the cancelled class'
);

select throws_ok(
  $$select public.admin_record_agreement(gen_random_uuid(),
      'e8300000-0000-0000-0000-000000000001', 'discount', null, 20)$$,
  'P0002', null, 'an unknown cancellation is refused'
);
select throws_ok(
  $$select public.admin_record_agreement('e8400000-0000-0000-0000-000000000010',
      gen_random_uuid(), 'discount', null, 20)$$,
  'P0002', null, 'an unknown plan is refused'
);
select throws_ok(
  $$select public.admin_record_agreement('e8400000-0000-0000-0000-000000000010',
      'e8300000-0000-0000-0000-000000000005', 'discount', null, 20)$$,
  '22023', null, 'the subscription must be confirmed'
);
select throws_ok(
  $$select public.admin_record_agreement('e8400000-0000-0000-0000-0000000000b7',
      'e8300000-0000-0000-0000-000000000001', 'discount', null, 20)$$,
  '22023', null, 'the plan must be of the course of the cancellation'
);
select throws_ok(
  $$select public.admin_record_agreement('e8400000-0000-0000-0000-000000000010',
      'e8300000-0000-0000-0000-000000000002', 'discount', null, 20)$$,
  '22023', null, 'a plan that starts after the cancelled class is not affected'
);
select throws_ok(
  $$select public.admin_record_agreement('e8400000-0000-0000-0000-000000000010',
      'e8300000-0000-0000-0000-000000000001', 'gift', null, 20)$$,
  '22023', null, 'an unknown kind is refused'
);
select throws_ok(
  $$select public.admin_record_agreement('e8400000-0000-0000-0000-000000000010',
      'e8300000-0000-0000-0000-000000000001', 'discount')$$,
  '22023', null, 'a discount needs its amount'
);
select throws_ok(
  $$select public.admin_record_agreement('e8400000-0000-0000-0000-000000000010',
      'e8300000-0000-0000-0000-000000000001', 'discount', null, 20, 'cash')$$,
  '22023', null, 'a discount takes no method'
);
select throws_ok(
  $$select public.admin_record_agreement('e8400000-0000-0000-0000-000000000010',
      'e8300000-0000-0000-0000-000000000001', 'refund', null, 20, 'cheque', '2031-03-12')$$,
  '22023', null, 'a refund needs a valid method'
);
select throws_ok(
  $$select public.admin_record_agreement('e8400000-0000-0000-0000-000000000010',
      'e8300000-0000-0000-0000-000000000001', 'refund', null, 20, 'cash')$$,
  '22023', null, 'a refund needs its date'
);
select throws_ok(
  $$select public.admin_record_agreement('e8400000-0000-0000-0000-000000000010',
      'e8300000-0000-0000-0000-000000000001', 'makeup', null, 20)$$,
  '22023', null, 'a make-up needs its plan and takes no amount'
);
select throws_ok(
  $$select public.admin_record_agreement('e8400000-0000-0000-0000-000000000010',
      'e8300000-0000-0000-0000-000000000007', 'makeup',
      '{"cycle_id":"e8110000-0000-0000-0000-0000000000b1","first_class":"2031-04-07","class_count":2}')$$,
  '22023', null, 'a make-up is exactly one class'
);
select throws_ok(
  $$select public.admin_record_agreement('e8400000-0000-0000-0000-000000000010',
      'e8300000-0000-0000-0000-000000000007', 'makeup',
      '{"cycle_id":"e8110000-0000-0000-0000-0000000000b1","first_class":"2031-04-08","class_count":1}')$$,
  '23514', null, 'a make-up must start on a class of the cycle'
);
select throws_ok(
  $$select public.admin_record_agreement('e8400000-0000-0000-0000-000000000010',
      'e8300000-0000-0000-0000-000000000007', 'makeup',
      '{"cycle_id":"e8110000-0000-0000-0000-0000000000b1"}')$$,
  '22023', null, 'a make-up is never a full plan'
);
select throws_ok(
  $$select public.admin_record_agreement('e8400000-0000-0000-0000-000000000010',
      'e8300000-0000-0000-0000-000000000001', 'discount', null, 20, null, null, repeat('x', 501))$$,
  '22023', null, 'a note has at most 500 characters'
);

-- discount: stored columns, trimmed note, and the agreement stops the shift
select set_config('t.ag1', public.admin_record_agreement('e8400000-0000-0000-0000-000000000010',
  'e8300000-0000-0000-0000-000000000001', 'discount', null, 20, null, null, '  Roto  ')::text, true);
select is(
  (select row(a.kind, a.amount, a.compensation_id, a.method, a.refunded_on)::text
   from public.cancellation_agreements a where a.id = current_setting('t.ag1')::uuid),
  row('discount', 20.00, null, null, null)::text,
  'a discount stores its amount and nothing else'
);
select is(
  (select n.note from public.cancellation_agreement_notes n where n.agreement_id = current_setting('t.ag1')::uuid),
  'Roto', 'the note is trimmed'
);
reset role;
select is(
  (select array_agg(c.class_date order by c.class_date) from private.plan_classes_of ('e8300000-0000-0000-0000-000000000001') c),
  array['2031-03-03', '2031-03-10', '2031-03-17']::date[],
  'an agreement for the pair stops the shift of that class'
);
set local role authenticated;
set local request.jwt.claims to '{"sub":"e8000000-0000-0000-0000-0000000000a1","role":"authenticated"}';

-- replace: a second record for the pair replaces the first and its note
select set_config('t.ag2', public.admin_record_agreement('e8400000-0000-0000-0000-000000000010',
  'e8300000-0000-0000-0000-000000000001', 'refund', null, 30, 'cash', '2031-03-12', '   ')::text, true);
select is(
  (select count(*)::integer from public.cancellation_agreements a
   where a.cancellation_id = 'e8400000-0000-0000-0000-000000000010' and a.plan_id = 'e8300000-0000-0000-0000-000000000001'),
  1, 'recording again for the pair replaces the old agreement'
);
select is(
  (select row(a.kind, a.amount, a.compensation_id, a.method, a.refunded_on)::text
   from public.cancellation_agreements a where a.id = current_setting('t.ag2')::uuid),
  row('refund', 30.00, null, 'cash', '2031-03-12')::text,
  'a refund stores its amount, method and date'
);
select is(
  (select count(*)::integer from public.cancellation_agreement_notes n),
  0, 'an empty note means no note (and the replaced agreement''s note is gone)'
);

-- make-up: a one-class S/ 0 subscription for the plan's person (a shifted plan may switch)
select set_config('t.ag3', public.admin_record_agreement('e8400000-0000-0000-0000-000000000010',
  'e8300000-0000-0000-0000-000000000007', 'makeup',
  '{"cycle_id":"e8110000-0000-0000-0000-0000000000b1","first_class":"2031-04-07","class_count":1}')::text, true);
select is(
  (select s.person_id::text || ' ' || s.origin || ' ' || s.amount || ' ' || s.status || ' ' || s.source
   from public.cancellation_agreements a join public.subscriptions s on s.id = a.compensation_id
   where a.id = current_setting('t.ag3')::uuid),
  'e8000000-0000-0000-0000-0000000000c3 compensation 0.00 confirmed admin',
  'a make-up is a confirmed S/ 0 compensation subscription of the plan''s person'
);
select is(
  (select row(a.kind, a.amount, a.method, a.refunded_on)::text from public.cancellation_agreements a
   where a.id = current_setting('t.ag3')::uuid),
  row('makeup', null, null, null)::text,
  'a make-up stores no money'
);
select is(
  (select row(p.course_id, p.first_class, p.class_count)::text
   from public.cancellation_agreements a join public.subscription_plans p on p.subscription_id = a.compensation_id
   where a.id = current_setting('t.ag3')::uuid),
  row('e8100000-0000-0000-0000-0000000000b1'::uuid, '2031-04-07'::date, 1)::text,
  'the make-up has its one class, of any course'
);

-- compensation: a full cycle for the member, with an internal note
select set_config('t.ag4', public.admin_record_agreement('e8400000-0000-0000-0000-000000000024',
  'e8300000-0000-0000-0000-000000000003', 'compensation',
  '{"cycle_id":"e8110000-0000-0000-0000-0000000000b1"}', null, null, null, 'internal')::text, true);
select is(
  (select row(a.kind, s.origin, s.amount, p.first_class, p.class_count)::text
   from public.cancellation_agreements a
   join public.subscriptions s on s.id = a.compensation_id
   join public.subscription_plans p on p.subscription_id = s.id
   where a.id = current_setting('t.ag4')::uuid),
  row('compensation', 'compensation', 0.00, null, null)::text,
  'a compensation is a full-cycle S/ 0 subscription'
);
select is(
  (select count(*)::integer from public.cancellation_agreement_notes n where n.note = 'internal'),
  1, 'the note of a compensation is stored'
);
reset role;
select is(
  (select array_agg(c.class_date order by c.class_date) from private.plan_classes_of ('e8300000-0000-0000-0000-000000000007') c),
  array['2031-03-03', '2031-03-10', '2031-03-17', '2031-03-31']::date[],
  'the agreed class stays in a plan that still has room for the other cancellation'
);
set local role authenticated;
set local request.jwt.claims to '{"sub":"e8000000-0000-0000-0000-0000000000a1","role":"authenticated"}';

-- replacing a compensation with a refund deletes the compensation subscription
select set_config('t.ag5', public.admin_record_agreement('e8400000-0000-0000-0000-000000000010',
  'e8300000-0000-0000-0000-000000000003', 'compensation',
  '{"cycle_id":"e8110000-0000-0000-0000-0000000000b1"}')::text, true);
select set_config('t.sub5', (select a.compensation_id::text from public.cancellation_agreements a
  where a.id = current_setting('t.ag5')::uuid), true);
select is(
  (select s.origin || ' ' || s.amount || ' ' || s.status || ' ' || s.source from public.subscriptions s
   where s.id = current_setting('t.sub5')::uuid),
  'compensation 0.00 confirmed admin', 'a compensation subscription is confirmed, S/ 0, origin compensation, by the admin'
);
select public.admin_record_agreement('e8400000-0000-0000-0000-000000000010',
  'e8300000-0000-0000-0000-000000000003', 'refund', null, 5, 'qr', '2031-03-12');
select is(
  (select count(*)::integer from public.subscriptions s where s.id = current_setting('t.sub5')::uuid),
  0, 'replacing a compensation with a refund deletes its subscription'
);
select public.admin_remove_agreement(a.id) from public.cancellation_agreements a
where a.cancellation_id = 'e8400000-0000-0000-0000-000000000010' and a.plan_id = 'e8300000-0000-0000-0000-000000000003';

-- remove: the agreement and its compensation subscription go; the class shifts again
select throws_ok(
  $$select public.admin_remove_agreement(gen_random_uuid())$$,
  'P0002', null, 'removing an unknown agreement is refused'
);
select lives_ok(
  format($$select public.admin_remove_agreement(%L)$$, current_setting('t.ag3')),
  'the admin removes an agreement'
);
select is(
  (select count(*)::integer from public.cancellation_agreements a where a.id = current_setting('t.ag3')::uuid)
  + (select count(*)::integer from public.subscriptions s
     where s.person_id = 'e8000000-0000-0000-0000-0000000000c3' and s.origin = 'compensation'),
  0, 'removing an agreement deletes its compensation subscription'
);
reset role;
select is(
  (select array_agg(c.class_date order by c.class_date) from private.plan_classes_of ('e8300000-0000-0000-0000-000000000007') c),
  array['2031-03-03', '2031-03-17', '2031-03-24', '2031-03-31']::date[],
  'removing an agreement shifts the plan again'
);
set local role authenticated;
set local request.jwt.claims to '{"sub":"e8000000-0000-0000-0000-0000000000a1","role":"authenticated"}';

-- the table accepts the new origin, and the admin's subscription still refuses it
select throws_ok(
  $$select public.admin_create_subscription('e8000000-0000-0000-0000-0000000000c3', 'compensation', null,
      '[{"cycle_id":"e8110000-0000-0000-0000-0000000000b1"}]', 0)$$,
  '22023', null, 'admin_create_subscription still refuses the compensation origin'
);

-- ---- a cancellation with an agreement cannot be restored ----
reset role;
select throws_ok(
  $$delete from public.class_cancellations where id = 'e8400000-0000-0000-0000-000000000010'$$,
  '23503', null, 'a cancelled class with agreements cannot be restored'
);

-- ---- reads ----
set local role anon;
set local request.jwt.claims to '{"role":"anon"}';
select throws_ok(
  $$select count(*) from public.cancellation_agreements$$, '42501', null, 'anon cannot read agreements'
);
select throws_ok(
  $$select count(*) from public.cancellation_agreement_notes$$, '42501', null, 'anon cannot read notes'
);
select throws_ok(
  $$select public.admin_remove_agreement(gen_random_uuid())$$, '42501', null, 'anon cannot execute the RPCs'
);

reset role;
set local role authenticated;
set local request.jwt.claims to '{"sub":"e8000000-0000-0000-0000-0000000000b1","role":"authenticated"}';
select is(
  (select array_agg(a.plan_id) from public.cancellation_agreements a),
  array['e8300000-0000-0000-0000-000000000003']::uuid[],
  'a member reads only the agreements of their own plans'
);
select is((select count(*)::integer from public.cancellation_agreement_notes), 0, 'a member never reads a note');
select throws_ok(
  $$insert into public.cancellation_agreements (cancellation_id, plan_id, kind, amount)
    values ('e8400000-0000-0000-0000-000000000024', 'e8300000-0000-0000-0000-000000000003', 'discount', 5)$$,
  '42501', null, 'a member cannot insert an agreement'
);
select throws_ok(
  $$update public.cancellation_agreements set amount = 1$$, '42501', null, 'a member cannot update an agreement'
);
select throws_ok(
  $$delete from public.cancellation_agreements$$, '42501', null, 'a member cannot delete an agreement'
);
select throws_ok(
  $$insert into public.cancellation_agreement_notes (agreement_id, note) values (gen_random_uuid(), 'x')$$,
  '42501', null, 'a member cannot write a note'
);

reset role;
set local role authenticated;
set local request.jwt.claims to '{"sub":"e8000000-0000-0000-0000-0000000000a1","role":"authenticated"}';
select is(
  (select count(*)::integer from public.cancellation_agreements where cancellation_id::text like 'e8400000-%'),
  2, 'the admin reads every agreement'
);
select is(
  (select count(*)::integer from public.cancellation_agreement_notes n
   join public.cancellation_agreements a on a.id = n.agreement_id where a.cancellation_id::text like 'e8400000-%'),
  1, 'the admin reads the notes'
);
select throws_ok(
  $$delete from public.cancellation_agreements$$, '42501', null, 'not even the admin writes the table directly'
);

reset role;
select * from finish();
rollback;
