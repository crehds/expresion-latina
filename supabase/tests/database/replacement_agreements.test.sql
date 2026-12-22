-- Agreements after a teacher replacement (20261225150000_replacement_agreements.sql;
-- odd/tasks/single-class-rental-changes S5): who may record one, each refusal,
-- one per plan, what it keeps from being deleted and what a member reads.
-- Course (March 2031, Mondays 19:00): 3, 10, 17, 24 and 31 March; the 10th is
-- given by another teacher. Plans: P1 the member's, full; P2 partial from the
-- 17th (without the 10th); P3 full but pending.
-- Fixtures are inserted as postgres; roles are switched with `set local role`.
-- The outer rollback undoes everything.
begin;

select plan(23);

insert into auth.users (
  id, instance_id, aud, role, email, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at
) values
  (
    'dc000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-000000000000',
    'authenticated', 'authenticated', 'rep-agree-admin@example.com', now(),
    '{"provider":"email","providers":["email"]}',
    '{"full_name":"Admin RepAgree","consent_version":"2026-01-01"}', now(), now()
  ),
  (
    'dc000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-000000000000',
    'authenticated', 'authenticated', 'rep-agree-member@example.com', now(),
    '{"provider":"email","providers":["email"]}',
    '{"full_name":"Member RepAgree","consent_version":"2026-01-01"}', now(), now()
  ),
  (
    'dc000000-0000-0000-0000-0000000000d1', '00000000-0000-0000-0000-000000000000',
    'authenticated', 'authenticated', 'rep-agree-teacher@example.com', now(),
    '{"provider":"email","providers":["email"]}',
    '{"full_name":"Teacher RepAgree","consent_version":"2026-01-01"}', now(), now()
  );
update public.profiles set is_admin = true where id = 'dc000000-0000-0000-0000-0000000000a1';
insert into public.people (id, first_name, last_name) values
  ('dc000000-0000-0000-0000-0000000000c2', 'Luis', 'Guest'),
  ('dc000000-0000-0000-0000-0000000000c3', 'Bea', 'Guest');

insert into public.rooms (id, name) values ('rep-agree-room', 'Rep Agree Room');
insert into public.genres (id, name) values ('rep-agree-genre', 'Rep Agree Genre');
insert into public.teachers (id, name) values
  ('rep-agree-titular', 'Titular'), ('rep-agree-other', 'Other');
insert into public.teacher_accounts (teacher_id, profile_id) values
  ('rep-agree-other', 'dc000000-0000-0000-0000-0000000000d1');
insert into public.courses (id, genre_id, teacher_id, room_id, starts_on) values
  ('dc100000-0000-0000-0000-000000000001', 'rep-agree-genre', 'rep-agree-titular', 'rep-agree-room', '2031-03-01');
insert into public.course_cycles (id, course_id, starts_on, ends_on) values
  ('dc110000-0000-0000-0000-000000000001', 'dc100000-0000-0000-0000-000000000001', '2031-03-01', '2031-03-31');
insert into public.cycle_slots (cycle_id, weekday, starts_at, ends_at) values
  ('dc110000-0000-0000-0000-000000000001', 1, '19:00', '20:30');
insert into public.subscriptions (id, person_id, origin, source, status, amount, decided_at) values
  ('dc200000-0000-0000-0000-000000000001',
   (select pe.id from public.people pe where pe.profile_id = 'dc000000-0000-0000-0000-0000000000b1'),
   'course', 'admin', 'confirmed', 100, now()),
  ('dc200000-0000-0000-0000-000000000002', 'dc000000-0000-0000-0000-0000000000c2', 'course', 'admin', 'confirmed', 60, now()),
  ('dc200000-0000-0000-0000-000000000003', 'dc000000-0000-0000-0000-0000000000c3', 'course', 'admin', 'pending', 100, null);
insert into public.subscription_plans (id, subscription_id, course_id, cycle_id, first_class, class_count) values
  ('dc300000-0000-0000-0000-000000000001', 'dc200000-0000-0000-0000-000000000001',
   'dc100000-0000-0000-0000-000000000001', 'dc110000-0000-0000-0000-000000000001', null, null),
  ('dc300000-0000-0000-0000-000000000002', 'dc200000-0000-0000-0000-000000000002',
   'dc100000-0000-0000-0000-000000000001', 'dc110000-0000-0000-0000-000000000001', '2031-03-17', 2),
  ('dc300000-0000-0000-0000-000000000003', 'dc200000-0000-0000-0000-000000000003',
   'dc100000-0000-0000-0000-000000000001', 'dc110000-0000-0000-0000-000000000001', null, null);
insert into public.class_replacements (id, course_id, date, starts_at, teacher_id) values
  ('dc400000-0000-0000-0000-000000000010', 'dc100000-0000-0000-0000-000000000001', '2031-03-10', '19:00', 'rep-agree-other');

-- ---- who may call ----
set local role anon;
select throws_ok(
  $$select public.admin_record_replacement_agreement('dc400000-0000-0000-0000-000000000010', 'dc300000-0000-0000-0000-000000000001', 'discount', p_amount => 20)$$,
  '42501', null, 'anon cannot record an agreement'
);
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"dc000000-0000-0000-0000-0000000000b1","role":"authenticated"}', true);
select throws_ok(
  $$select public.admin_record_replacement_agreement('dc400000-0000-0000-0000-000000000010', 'dc300000-0000-0000-0000-000000000001', 'discount', p_amount => 20)$$,
  '42501', null, 'a member cannot record an agreement'
);
select set_config('request.jwt.claims', '{"sub":"dc000000-0000-0000-0000-0000000000d1","role":"authenticated"}', true);
select throws_ok(
  $$select public.admin_record_replacement_agreement('dc400000-0000-0000-0000-000000000010', 'dc300000-0000-0000-0000-000000000001', 'discount', p_amount => 20)$$,
  '42501', null, 'the teacher who gives the class cannot record an agreement'
);

-- ---- refusals ----
select set_config('request.jwt.claims', '{"sub":"dc000000-0000-0000-0000-0000000000a1","role":"authenticated"}', true);
select throws_ok(
  $$select public.admin_record_replacement_agreement('dcffffff-0000-0000-0000-000000000000', 'dc300000-0000-0000-0000-000000000001', 'discount', p_amount => 20)$$,
  'P0002', null, 'a replacement that does not exist'
);
select throws_ok(
  $$select public.admin_record_replacement_agreement('dc400000-0000-0000-0000-000000000010', 'dcffffff-0000-0000-0000-000000000000', 'discount', p_amount => 20)$$,
  'P0002', null, 'a plan that does not exist'
);
select throws_ok(
  $$select public.admin_record_replacement_agreement('dc400000-0000-0000-0000-000000000010', 'dc300000-0000-0000-0000-000000000003', 'discount', p_amount => 20)$$,
  '22023', null, 'a pending subscription has no agreements'
);
select throws_ok(
  $$select public.admin_record_replacement_agreement('dc400000-0000-0000-0000-000000000010', 'dc300000-0000-0000-0000-000000000002', 'discount', p_amount => 20)$$,
  '22023', 'the plan does not have the replaced class', 'a plan without that class has no agreement for it'
);
select throws_ok(
  $$select public.admin_record_replacement_agreement('dc400000-0000-0000-0000-000000000010', 'dc300000-0000-0000-0000-000000000001', 'refund', p_amount => 20)$$,
  '22023', null, 'a refund needs its method and date'
);
select throws_ok(
  $$select public.admin_record_replacement_agreement('dc400000-0000-0000-0000-000000000010', 'dc300000-0000-0000-0000-000000000001', 'gift')$$,
  '22023', null, 'another kind of agreement'
);

-- ---- one per plan ----
select lives_ok(
  $$select public.admin_record_replacement_agreement('dc400000-0000-0000-0000-000000000010', 'dc300000-0000-0000-0000-000000000001', 'makeup',
    p_compensation => '{"course_id":"dc100000-0000-0000-0000-000000000001","cycle_id":"dc110000-0000-0000-0000-000000000001","first_class":"2031-03-24","class_count":1}',
    p_note => 'Prefers the titular')$$,
  'the admin records a make-up'
);
select is(
  (select count(*)::int from public.subscriptions s
   join public.cancellation_agreements a on a.compensation_id = s.id
   where a.replacement_id = 'dc400000-0000-0000-0000-000000000010' and s.origin = 'compensation' and s.amount = 0),
  1, 'the make-up is a subscription at S/ 0'
);
select is(
  (select n.note from public.cancellation_agreement_notes n
   join public.cancellation_agreements a on a.id = n.agreement_id
   where a.replacement_id = 'dc400000-0000-0000-0000-000000000010'),
  'Prefers the titular', 'the note is kept'
);
select lives_ok(
  $$select public.admin_record_replacement_agreement('dc400000-0000-0000-0000-000000000010', 'dc300000-0000-0000-0000-000000000001', 'refund',
    p_amount => 20, p_method => 'cash', p_refunded_on => '2031-03-11', p_note => 'Prefers the money')$$,
  'recording again changes it'
);
select results_eq(
  $$select a.kind, a.amount, a.cancellation_id is null and a.postponement_id is null and a.signup_id is null
    from public.cancellation_agreements a where a.replacement_id = 'dc400000-0000-0000-0000-000000000010'$$,
  $$values ('refund', 20::numeric, true)$$,
  'a plan has one agreement for the replacement, and it is of nothing else'
);
select is(
  (select count(*)::int from public.subscriptions s
   where s.origin = 'compensation'
     and s.person_id = (select pe.id from public.people pe where pe.profile_id = 'dc000000-0000-0000-0000-0000000000b1')),
  0, 'the make-up it replaced is gone'
);
reset role;
select ok(
  private.plan_has_class ('dc300000-0000-0000-0000-000000000001', '2031-03-10', '19:00'),
  'the plan keeps the replaced class: the attendance does not change'
);

-- ---- what an agreement keeps ----
set local role authenticated;
select throws_ok(
  $$delete from public.class_replacements where id = 'dc400000-0000-0000-0000-000000000010'$$,
  '23503', null, 'a replacement with agreements is not removed'
);
select throws_ok(
  $$insert into public.class_cancellations (course_id, date, starts_at)
    values ('dc100000-0000-0000-0000-000000000001', '2031-03-10', '19:00')$$,
  '23503', null, 'nor is its class cancelled'
);
select lives_ok(
  $$update public.class_replacements set teacher_id = 'rep-agree-titular' where id = 'dc400000-0000-0000-0000-000000000010'$$,
  'who gives the class can still change'
);

-- ---- what a member reads ----
select set_config('request.jwt.claims', '{"sub":"dc000000-0000-0000-0000-0000000000b1","role":"authenticated"}', true);
select is(
  (select count(*)::int from public.cancellation_agreements a where a.replacement_id is not null),
  1, 'a member reads the agreement of their own plan'
);
select is_empty(
  'select 1 from public.cancellation_agreement_notes', 'never its internal note'
);

-- ---- removing ----
select set_config('request.jwt.claims', '{"sub":"dc000000-0000-0000-0000-0000000000a1","role":"authenticated"}', true);
select lives_ok(
  $$select public.admin_remove_agreement((select a.id from public.cancellation_agreements a
    where a.replacement_id = 'dc400000-0000-0000-0000-000000000010'))$$,
  'the admin removes the agreement'
);
select lives_ok(
  $$delete from public.class_replacements where id = 'dc400000-0000-0000-0000-000000000010'$$,
  'and then the replacement'
);

select * from finish();
rollback;
