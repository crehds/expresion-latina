-- Payments to teachers (20261222120000_teacher_payments.sql;
-- odd/tasks/teacher-payments T2, S3-S7): the admin records what was paid and
-- reads the classes each teacher taught.
-- Fixtures are inserted as postgres in rooms and teachers of their own; past
-- classes are in March 2026 and future ones in 2099; roles are switched with
-- `set local role`. The outer rollback undoes everything.
begin;

select plan(31);

-- ---- fixtures (as postgres) ----
insert into auth.users (
  id, instance_id, aud, role, email, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at
) values
  (
    'd7000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-000000000000',
    'authenticated', 'authenticated', 'tpay-admin@example.com', now(),
    '{"provider":"email","providers":["email"]}',
    '{"full_name":"Admin Pay","consent_version":"2026-01-01"}', now(), now()
  ),
  (
    'd7000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-000000000000',
    'authenticated', 'authenticated', 'tpay-member@example.com', now(),
    '{"provider":"email","providers":["email"]}',
    '{"full_name":"Member Pay","consent_version":"2026-01-01"}', now(), now()
  ),
  (
    'd7000000-0000-0000-0000-0000000000b2', '00000000-0000-0000-0000-000000000000',
    'authenticated', 'authenticated', 'tpay-teacher@example.com', now(),
    '{"provider":"email","providers":["email"]}',
    '{"full_name":"Teacher Pay","consent_version":"2026-01-01"}', now(), now()
  );
update public.profiles set is_admin = true where id = 'd7000000-0000-0000-0000-0000000000a1';

insert into public.rooms (id, name) values ('tpay-room', 'Tpay Room');
insert into public.genres (id, name) values ('tpay-genre', 'Tpay Genre');
insert into public.teachers (id, name) values
  ('tpay-titular', 'Tpay Titular'), ('tpay-other', 'Tpay Other'), ('tpay-paid', 'Tpay Paid');
insert into public.teacher_accounts (profile_id, teacher_id)
values ('d7000000-0000-0000-0000-0000000000b2', 'tpay-titular');

-- March 2026. A: Wednesdays 4, 11, 18, 25. B: Thursdays 5, 12, 19, 26.
-- C, with no teacher: Fridays 6, 13, 20, 27. D: twice on Monday the 2nd.
insert into public.courses (id, genre_id, teacher_id, room_id, level, starts_on) values
  ('d7100000-0000-0000-0000-0000000000a1', 'tpay-genre', 'tpay-titular', 'tpay-room', 'A', '2026-03-01'),
  ('d7100000-0000-0000-0000-0000000000b1', 'tpay-genre', 'tpay-titular', 'tpay-room', 'B', '2026-03-01'),
  ('d7100000-0000-0000-0000-0000000000c1', 'tpay-genre', null, 'tpay-room', 'C', '2026-03-01'),
  ('d7100000-0000-0000-0000-0000000000d1', 'tpay-genre', 'tpay-titular', 'tpay-room', 'D', '2026-03-02');
insert into public.course_cycles (id, course_id, starts_on, ends_on) values
  ('d7110000-0000-0000-0000-0000000000a1', 'd7100000-0000-0000-0000-0000000000a1', '2026-03-01', '2026-03-31'),
  ('d7110000-0000-0000-0000-0000000000b1', 'd7100000-0000-0000-0000-0000000000b1', '2026-03-01', '2026-03-31'),
  ('d7110000-0000-0000-0000-0000000000c1', 'd7100000-0000-0000-0000-0000000000c1', '2026-03-01', '2026-03-31'),
  ('d7110000-0000-0000-0000-0000000000d1', 'd7100000-0000-0000-0000-0000000000d1', '2026-03-02', '2026-03-02');
insert into public.cycle_slots (cycle_id, weekday, starts_at, ends_at) values
  ('d7110000-0000-0000-0000-0000000000a1', 3, '19:00', '20:30'),
  ('d7110000-0000-0000-0000-0000000000b1', 4, '10:00', '11:00'),
  ('d7110000-0000-0000-0000-0000000000c1', 5, '10:00', '11:00'),
  ('d7110000-0000-0000-0000-0000000000d1', 1, '10:00', '11:00'),
  ('d7110000-0000-0000-0000-0000000000d1', 1, '12:00', '13:00');

insert into public.class_replacements (id, course_id, date, starts_at, teacher_id) values
  ('d7200000-0000-0000-0000-000000000001', 'd7100000-0000-0000-0000-0000000000a1', '2026-03-11', '19:00', 'tpay-other'),
  ('d7200000-0000-0000-0000-000000000002', 'd7100000-0000-0000-0000-0000000000a1', '2026-03-18', '19:00', 'tpay-titular'),
  ('d7200000-0000-0000-0000-000000000003', 'd7100000-0000-0000-0000-0000000000c1', '2026-03-13', '10:00', 'tpay-other'),
  ('d7200000-0000-0000-0000-000000000004', 'd7100000-0000-0000-0000-0000000000a1', '2026-03-25', '19:00', 'tpay-other'),
  ('d7200000-0000-0000-0000-000000000005', 'd7100000-0000-0000-0000-0000000000b1', '2026-03-05', '10:00', 'tpay-other');
insert into public.class_replacement_notes (replacement_id, note)
values ('d7200000-0000-0000-0000-000000000001', 'Titular at a congress');
insert into public.class_cancellations (course_id, date, starts_at)
values ('d7100000-0000-0000-0000-0000000000a1', '2026-03-25', '19:00');
-- B: the 5th, given by a replacement, moves to April, the 12th to Saturday the
-- 14th, the 26th to a date still to come.
insert into public.class_postponements (course_id, date, starts_at, new_date, new_starts_at, new_ends_at) values
  ('d7100000-0000-0000-0000-0000000000b1', '2026-03-05', '10:00', '2026-04-04', '13:00', '14:00'),
  ('d7100000-0000-0000-0000-0000000000b1', '2026-03-12', '10:00', '2026-03-14', '13:00', '14:30'),
  ('d7100000-0000-0000-0000-0000000000b1', '2026-03-26', '10:00', '2099-01-03', '13:00', '14:30');
insert into public.holidays (day, name) values ('2026-03-19', 'Tpay Holiday')
on conflict (day) do nothing;

insert into public.single_classes (id, name, genre_id, teacher_id, room_id, day, starts_at, ends_at, price, places) values
  ('d7300000-0000-0000-0000-000000000001', 'Tpay Workshop', 'tpay-genre', 'tpay-other', 'tpay-room',
    '2026-03-07', '14:00', '16:00', 50, 10),
  ('d7300000-0000-0000-0000-000000000002', 'Tpay Future', 'tpay-genre', 'tpay-other', 'tpay-room',
    '2099-03-07', '14:00', '16:00', 50, 10);

select ok(
  (select relrowsecurity from pg_class where oid = 'public.teacher_payments'::regclass),
  'RLS is enabled on teacher_payments'
);

-- ---- admin ----
set local role authenticated;
set local request.jwt.claims to '{"sub":"d7000000-0000-0000-0000-0000000000a1","role":"authenticated"}';

select lives_ok(
  $$insert into public.teacher_payments (teacher_id, month, amount, method, paid_on, note)
    values ('tpay-paid', '2026-03-01', 500, 'qr', '2026-04-02', 'March')$$,
  'the admin records a payment'
);
select results_eq(
  $$select amount, method from public.teacher_payments where teacher_id = 'tpay-paid'$$,
  $$values (500.00::numeric(10, 2), 'qr'::text)$$,
  'the admin reads payments'
);
select throws_ok(
  $$insert into public.teacher_payments (teacher_id, month, amount, method, paid_on)
    values ('tpay-paid', '2026-03-01', 0, 'cash', '2026-04-02')$$,
  '23514', null, 'the amount is above zero'
);
select throws_ok(
  $$insert into public.teacher_payments (teacher_id, month, amount, method, paid_on)
    values ('tpay-paid', '2026-03-01', 1, 'cheque', '2026-04-02')$$,
  '23514', null, 'the method is cash, qr, transfer or card'
);
select throws_ok(
  $$insert into public.teacher_payments (teacher_id, month, amount, method, paid_on)
    values ('tpay-paid', '2026-03-02', 1, 'cash', '2026-04-02')$$,
  '23514', null, 'the month is its first day'
);
select throws_ok(
  format(
    $$insert into public.teacher_payments (teacher_id, month, amount, method, paid_on, note)
      values ('tpay-paid', '2026-03-01', 1, 'cash', '2026-04-02', %L)$$,
    repeat('x', 501)
  ),
  '23514', null, 'a note holds at most 500 characters'
);
select throws_ok(
  $$delete from public.teachers where id = 'tpay-paid'$$,
  '23503', null, 'a teacher with payments cannot be deleted'
);

select results_eq(
  $$select kind, teacher_id, titular_id, replacement_note, class_date, starts_at, ends_at, original_date
    from public.admin_taught_classes('2026-03-04', '2026-03-04')
    where course_id = 'd7100000-0000-0000-0000-0000000000a1'$$,
  $$values ('course', 'tpay-titular', null::text, null::text, '2026-03-04'::date, '19:00'::time, '20:30'::time, null::date)$$,
  'a plain class counts for the titular'
);
select results_eq(
  $$select teacher_id, titular_id, replacement_note from public.admin_taught_classes('2026-03-11', '2026-03-11')
    where course_id = 'd7100000-0000-0000-0000-0000000000a1'$$,
  $$values ('tpay-other', 'tpay-titular', 'Titular at a congress')$$,
  'a replaced class counts for the replacement, with the titular and the note'
);
select results_eq(
  $$select teacher_id, titular_id from public.admin_taught_classes('2026-03-18', '2026-03-18')
    where course_id = 'd7100000-0000-0000-0000-0000000000a1'$$,
  $$values ('tpay-titular', null::text)$$,
  'a replacement naming the titular is not a replacement'
);
select is_empty(
  $$select 1 from public.admin_taught_classes('2026-03-25', '2026-03-25')
    where course_id = 'd7100000-0000-0000-0000-0000000000a1'$$,
  'a cancelled class is absent, also when it had a replacement'
);
select results_eq(
  $$select class_date, original_date from public.admin_taught_classes('2026-03-01', '2026-03-31')
    where course_id = 'd7100000-0000-0000-0000-0000000000b1'$$,
  $$values ('2026-03-14'::date, '2026-03-12'::date)$$,
  'a class moved to another month is absent from its first month'
);
select results_eq(
  $$select class_date, original_date, teacher_id, titular_id
    from public.admin_taught_classes('2026-04-01', '2026-04-30')
    where course_id = 'd7100000-0000-0000-0000-0000000000b1'$$,
  $$values ('2026-04-04'::date, '2026-03-05'::date, 'tpay-other', 'tpay-titular')$$,
  'a class postponed and replaced counts once, on its new date, for the replacement'
);
select results_eq(
  $$select starts_at, ends_at from public.admin_taught_classes('2026-03-02', '2026-03-02')
    where course_id = 'd7100000-0000-0000-0000-0000000000d1' order by starts_at$$,
  $$values ('10:00'::time, '11:00'::time), ('12:00'::time, '13:00'::time)$$,
  'two classes of a course on one day are two classes'
);
select results_eq(
  $$select class_date, starts_at, ends_at, original_date from public.admin_taught_classes('2026-03-14', '2026-03-14')
    where course_id = 'd7100000-0000-0000-0000-0000000000b1'$$,
  $$values ('2026-03-14'::date, '13:00'::time, '14:30'::time, '2026-03-12'::date)$$,
  'a postponed class moved into the range appears on its new date'
);
select is_empty(
  $$select 1 from public.admin_taught_classes('2026-03-12', '2026-03-12')
    where course_id = 'd7100000-0000-0000-0000-0000000000b1'$$,
  'a postponed class moved out of the range is absent'
);
select is_empty(
  $$select 1 from public.admin_taught_classes('2099-01-03', '2099-01-03')
    where course_id = 'd7100000-0000-0000-0000-0000000000b1'$$,
  'a class not ended yet is absent'
);
select is_empty(
  $$select 1 from public.admin_taught_classes('2026-03-19', '2026-03-19')
    where course_id = 'd7100000-0000-0000-0000-0000000000b1'$$,
  'a class on a holiday is absent'
);
select results_eq(
  $$select kind, course_id, class_name, teacher_id, titular_id, class_date, starts_at, ends_at
    from public.admin_taught_classes('2026-03-01', '2026-03-31')
    where single_class_id in ('d7300000-0000-0000-0000-000000000001', 'd7300000-0000-0000-0000-000000000002')$$,
  $$values ('single', null::uuid, 'Tpay Workshop', 'tpay-other', null::text, '2026-03-07'::date, '14:00'::time, '16:00'::time)$$,
  'a single class appears with its name and hours'
);
select is_empty(
  $$select 1 from public.admin_taught_classes('2099-03-07', '2099-03-07')
    where single_class_id = 'd7300000-0000-0000-0000-000000000002'$$,
  'a future single class is absent'
);
select results_eq(
  $$select class_date, teacher_id, titular_id from public.admin_taught_classes('2026-03-01', '2026-03-31')
    where course_id = 'd7100000-0000-0000-0000-0000000000c1'$$,
  $$values ('2026-03-13'::date, 'tpay-other', null::text)$$,
  'a course with no teacher counts only for a replacement'
);
select throws_ok(
  $$select * from public.admin_taught_classes('2026-03-01', '2026-05-03')$$,
  '22023', null, 'the range is at most 62 days'
);

-- ---- member, teacher, anon ----
set local request.jwt.claims to '{"sub":"d7000000-0000-0000-0000-0000000000b1","role":"authenticated"}';
select is_empty($$select 1 from public.teacher_payments$$, 'a member reads no payments');
select throws_ok(
  $$insert into public.teacher_payments (teacher_id, month, amount, method, paid_on)
    values ('tpay-paid', '2026-03-01', 1, 'cash', '2026-04-02')$$,
  '42501', null, 'a member cannot record a payment'
);
select throws_ok(
  $$select * from public.admin_taught_classes('2026-03-01', '2026-03-31')$$,
  '42501', null, 'a member cannot read the taught classes'
);

set local request.jwt.claims to '{"sub":"d7000000-0000-0000-0000-0000000000b2","role":"authenticated"}';
-- A teacher changes and deletes nothing: the admin's count below proves it.
update public.teacher_payments set amount = 1;
delete from public.teacher_payments;
select is_empty($$select 1 from public.teacher_payments$$, 'a teacher reads no payments');
select throws_ok(
  $$select * from public.admin_taught_classes('2026-03-01', '2026-03-31')$$,
  '42501', null, 'a teacher cannot read the taught classes'
);

reset role;
set local role anon;
set local request.jwt.claims to '{"role":"anon"}';
select throws_ok(
  $$select 1 from public.teacher_payments$$,
  '42501', null, 'anon cannot read or write payments'
);
select throws_ok(
  $$select * from public.admin_taught_classes('2026-03-01', '2026-03-31')$$,
  '42501', null, 'anon cannot call the function'
);

reset role;
select results_eq(
  $$select amount from public.teacher_payments where teacher_id = 'tpay-paid'$$,
  $$values (500.00::numeric(10, 2))$$,
  'only the admin changes payments'
);

select * from finish();
rollback;
