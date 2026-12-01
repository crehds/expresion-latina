-- Space rentals (20261202120000_rentals.sql; odd/tasks/business-model-d2-rentals
-- S1 S2 S4 S5 S6 S7, A2 A6, contract L8): renters, room rates, rentals, rent
-- payments, cancelled class dates, rented courses, and the clash rule the
-- database enforces both ways.
-- Fixtures are inserted as postgres in two rooms of their own, far from the
-- seed's dates; roles are switched with `set local role`. No SAVEPOINT: the
-- outer rollback undoes everything.
begin;

select plan(102);

select ok(
  (select bool_and(relrowsecurity) from pg_class where oid in (
    'public.renters'::regclass, 'public.room_rates'::regclass, 'public.rentals'::regclass,
    'public.rent_payments'::regclass, 'public.class_cancellations'::regclass,
    'public.course_rent_terms'::regclass, 'public.class_cancellation_reasons'::regclass
  )),
  'RLS is enabled on every rentals table'
);

-- No advisory lock is held before the first write that the clash check guards.
create temp table __rentals_lock_before on commit drop as
select exists (select 1 from pg_locks where locktype = 'advisory' and pid = pg_backend_pid()) as held;

-- ---- fixtures ----
insert into auth.users (
  id, instance_id, aud, role, email, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at
) values
  (
    'd2000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-000000000000',
    'authenticated', 'authenticated', 'rent-admin@example.com', now(),
    '{"provider":"email","providers":["email"]}',
    '{"full_name":"Admin Rentals","consent_version":"2026-01-01"}', now(), now()
  ),
  (
    'd2000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-000000000000',
    'authenticated', 'authenticated', 'rent-member@example.com', now(),
    '{"provider":"email","providers":["email"]}',
    '{"full_name":"Member Rentals","consent_version":"2026-01-01"}', now(), now()
  );
update public.profiles set is_admin = true where id = 'd2000000-0000-0000-0000-0000000000a1';

insert into public.rooms (id, name) values ('rent-room', 'Rent Room'), ('rent-room-2', 'Rent Room 2');
insert into public.genres (id, name) values ('rent-genre', 'Rent Genre');

-- Course A: rent-room, March 2031, Mondays 19:00-20:30 (2031-03-03 is a Monday).
-- Course B: rent-room-2, May 2031, Wednesdays 10:00-12:00.
insert into public.courses (id, genre_id, room_id, starts_on) values
  ('d2100000-0000-0000-0000-0000000000a1', 'rent-genre', 'rent-room', '2031-03-01'),
  ('d2100000-0000-0000-0000-0000000000b1', 'rent-genre', 'rent-room-2', '2031-05-01');
insert into public.course_cycles (id, course_id, starts_on, ends_on) values
  ('d2110000-0000-0000-0000-0000000000a1', 'd2100000-0000-0000-0000-0000000000a1', '2031-03-01', '2031-03-31'),
  ('d2110000-0000-0000-0000-0000000000b1', 'd2100000-0000-0000-0000-0000000000b1', '2031-05-01', '2031-05-31');
insert into public.cycle_slots (cycle_id, weekday, starts_at, ends_at) values
  ('d2110000-0000-0000-0000-0000000000a1', 1, '19:00', '20:30'),
  ('d2110000-0000-0000-0000-0000000000b1', 3, '10:00', '12:00');

insert into public.renters (id, name, phone) values ('d2200000-0000-0000-0000-0000000000a1', 'Renter Uno', '999000111');

-- ---- renters ----
select throws_ok(
  $$insert into public.renters (name) values ('')$$,
  '23514',
  null,
  'a renter needs a name'
);

-- ---- rentals: opening hours and shape (S2) ----
select lives_ok(
  $$insert into public.rentals (id, room_id, renter_id, date, starts_at, ends_at, rent)
    values ('d2300000-0000-0000-0000-000000000001', 'rent-room', 'd2200000-0000-0000-0000-0000000000a1', '2031-03-04', '08:00', '10:00', 80)$$,
  'a rental can start at 08:00'
);

select ok(
  not (select held from __rentals_lock_before)
  and exists (select 1 from pg_locks where locktype = 'advisory' and pid = pg_backend_pid() and granted),
  'a checked write takes the clash lock and holds it until the transaction ends'
);

select lives_ok(
  $$insert into public.rentals (id, room_id, renter_id, date, starts_at, ends_at, rent)
    values ('d2300000-0000-0000-0000-000000000002', 'rent-room', 'd2200000-0000-0000-0000-0000000000a1', '2031-03-04', '21:00', '22:30', 60)$$,
  'a rental can end at 22:30'
);

select throws_ok(
  $$insert into public.rentals (room_id, renter_id, date, starts_at, ends_at, rent)
    values ('rent-room', 'd2200000-0000-0000-0000-0000000000a1', '2031-03-05', '07:30', '09:00', 60)$$,
  '23514',
  'new row for relation "rentals" violates check constraint "rentals_opening_hours"',
  'a rental cannot start before 08:00'
);

select throws_ok(
  $$insert into public.rentals (room_id, renter_id, date, starts_at, ends_at, rent)
    values ('rent-room', 'd2200000-0000-0000-0000-0000000000a1', '2031-03-05', '21:00', '23:00', 60)$$,
  '23514',
  'new row for relation "rentals" violates check constraint "rentals_opening_hours"',
  'a rental cannot end after 22:30'
);

select throws_ok(
  $$insert into public.rentals (room_id, renter_id, date, starts_at, ends_at, rent)
    values ('rent-room', 'd2200000-0000-0000-0000-0000000000a1', '2031-03-05', '12:00', '11:00', 60)$$,
  '23514',
  'new row for relation "rentals" violates check constraint "rentals_ordered"',
  'a rental must end after it starts'
);

select throws_ok(
  $$insert into public.rentals (room_id, renter_id, date, starts_at, ends_at, rent)
    values ('rent-room', 'd2200000-0000-0000-0000-0000000000a1', '2031-03-05', '11:00', '12:00', -1)$$,
  '23514',
  null,
  'a rent cannot be negative'
);

-- ---- rentals vs rentals (S6) ----
select throws_ok(
  $$insert into public.rentals (room_id, renter_id, date, starts_at, ends_at, rent)
    values ('rent-room', 'd2200000-0000-0000-0000-0000000000a1', '2031-03-04', '09:30', '11:00', 60)$$,
  '23P01',
  'conflicting key value violates exclusion constraint "rentals_no_overlap"',
  'a rental that overlaps another rental of the room is refused'
);

select lives_ok(
  $$insert into public.rentals (id, room_id, renter_id, date, starts_at, ends_at, rent)
    values ('d2300000-0000-0000-0000-000000000003', 'rent-room', 'd2200000-0000-0000-0000-0000000000a1', '2031-03-04', '10:00', '12:00', 80)$$,
  'a rental that starts when another ends is allowed'
);

select lives_ok(
  $$insert into public.rentals (id, room_id, renter_id, date, starts_at, ends_at, rent)
    values ('d2300000-0000-0000-0000-000000000004', 'rent-room-2', 'd2200000-0000-0000-0000-0000000000a1', '2031-03-04', '08:00', '10:00', 80)$$,
  'the same hours in another room are allowed'
);

select lives_ok(
  $$update public.rentals set starts_at = '10:30', rent = 70 where id = 'd2300000-0000-0000-0000-000000000003'$$,
  'editing a rental within its own hours does not clash with itself'
);

-- ---- rentals vs class occurrences (S6) ----
select throws_ok(
  $$insert into public.rentals (room_id, renter_id, date, starts_at, ends_at, rent)
    values ('rent-room', 'd2200000-0000-0000-0000-0000000000a1', '2031-03-03', '20:00', '21:00', 40)$$,
  '23P01',
  'room rent-room is taken on 2031-03-03: a rental from 20:00:00 to 21:00:00 overlaps a class',
  'a rental that overlaps a class of that date is refused'
);

select lives_ok(
  $$insert into public.rentals (id, room_id, renter_id, date, starts_at, ends_at, rent)
    values ('d2300000-0000-0000-0000-000000000005', 'rent-room', 'd2200000-0000-0000-0000-0000000000a1', '2031-03-03', '20:30', '22:00', 60)$$,
  'a rental that starts when the class ends is allowed'
);

select lives_ok(
  $$insert into public.rentals (id, room_id, renter_id, date, starts_at, ends_at, rent)
    values ('d2300000-0000-0000-0000-000000000006', 'rent-room', 'd2200000-0000-0000-0000-0000000000a1', '2031-04-07', '19:00', '20:30', 60)$$,
  'a rental on the class weekday outside every cycle is allowed'
);

select throws_ok(
  $$update public.rentals set starts_at = '20:00' where id = 'd2300000-0000-0000-0000-000000000005'$$,
  '23P01',
  'room rent-room is taken on 2031-03-03: a rental from 20:00:00 to 22:00:00 overlaps a class',
  'moving a rental onto a class is refused'
);

-- ---- class_cancellations (S7, A6) ----
select throws_ok(
  $$insert into public.class_cancellations (course_id, date, starts_at)
    values ('d2100000-0000-0000-0000-0000000000a1', '2031-03-10', '18:00')$$,
  '23514',
  'course d2100000-0000-0000-0000-0000000000a1 has no class on 2031-03-10 at 18:00:00',
  'a cancellation must name the start time of a slot'
);

select throws_ok(
  $$insert into public.class_cancellations (course_id, date, starts_at)
    values ('d2100000-0000-0000-0000-0000000000a1', '2031-03-04', '19:00')$$,
  '23514',
  'course d2100000-0000-0000-0000-0000000000a1 has no class on 2031-03-04 at 19:00:00',
  'a cancellation must fall on the weekday of a slot'
);

select throws_ok(
  $$insert into public.class_cancellations (course_id, date, starts_at)
    values ('d2100000-0000-0000-0000-0000000000a1', '2031-04-07', '19:00')$$,
  '23514',
  'course d2100000-0000-0000-0000-0000000000a1 has no class on 2031-04-07 at 19:00:00',
  'a cancellation must fall inside a cycle of the course'
);

select lives_ok(
  $$insert into public.class_cancellations (id, course_id, date, starts_at)
    values ('d2400000-0000-0000-0000-000000000001', 'd2100000-0000-0000-0000-0000000000a1', '2031-03-10', '19:00')$$,
  'a class occurrence can be cancelled'
);

select lives_ok(
  $$insert into public.class_cancellation_reasons (cancellation_id, reason)
    values ('d2400000-0000-0000-0000-000000000001', 'Teacher away')$$,
  'a cancellation can carry a reason'
);

select throws_ok(
  $$insert into public.class_cancellations (course_id, date, starts_at)
    values ('d2100000-0000-0000-0000-0000000000a1', '2031-03-10', '19:00')$$,
  '23505',
  null,
  'an occurrence is cancelled once'
);

select throws_ok(
  format(
    $$update public.class_cancellation_reasons set reason = %L
      where cancellation_id = 'd2400000-0000-0000-0000-000000000001'$$,
    repeat('x', 501)
  ),
  '23514',
  null,
  'a cancellation reason holds at most 500 characters'
);

select throws_ok(
  $$update public.class_cancellation_reasons set reason = ''
    where cancellation_id = 'd2400000-0000-0000-0000-000000000001'$$,
  '23514',
  null,
  'a cancellation reason is not empty'
);

select lives_ok(
  $$insert into public.rentals (id, room_id, renter_id, date, starts_at, ends_at, rent)
    values ('d2300000-0000-0000-0000-000000000007', 'rent-room', 'd2200000-0000-0000-0000-0000000000a1', '2031-03-10', '19:00', '20:30', 60)$$,
  'a cancelled class lets a rental into its hours'
);

select throws_ok(
  $$delete from public.class_cancellations where id = 'd2400000-0000-0000-0000-000000000001'$$,
  '23P01',
  'room rent-room is taken on 2031-03-10: a rental from 19:00:00 to 20:30:00 overlaps a class',
  'a cancelled date that a rental now occupies cannot be restored'
);

select throws_ok(
  $$update public.class_cancellations set date = '2031-03-17' where id = 'd2400000-0000-0000-0000-000000000001'$$,
  '23P01',
  'room rent-room is taken on 2031-03-10: a rental from 19:00:00 to 20:30:00 overlaps a class',
  'moving a cancellation away from a date that a rental occupies is refused'
);

insert into public.class_cancellations (id, course_id, date, starts_at)
values ('d2400000-0000-0000-0000-000000000002', 'd2100000-0000-0000-0000-0000000000a1', '2031-03-17', '19:00');
insert into public.class_cancellation_reasons (cancellation_id, reason)
values ('d2400000-0000-0000-0000-000000000002', 'Rain');

select lives_ok(
  $$delete from public.class_cancellations where id = 'd2400000-0000-0000-0000-000000000002'$$,
  'a cancelled date that no rental occupies can be restored'
);

select is(
  (select count(*)::int from public.class_cancellation_reasons where cancellation_id = 'd2400000-0000-0000-0000-000000000002'),
  0,
  'restoring a date deletes its reason'
);

-- ---- the reverse direction: class writes vs booked rentals (A2) ----
-- Tuesday 2031-03-04 holds rentals 08:00-10:00, 10:30-12:00 and 21:00-22:30.
select throws_ok(
  $$insert into public.cycle_slots (cycle_id, weekday, starts_at, ends_at)
    values ('d2110000-0000-0000-0000-0000000000a1', 2, '09:00', '10:30')$$,
  '23P01',
  'room rent-room is taken on 2031-03-04: a rental from 08:00:00 to 10:00:00 overlaps a class',
  'a slot that overlaps a booked rental is refused'
);

select lives_ok(
  $$insert into public.cycle_slots (id, cycle_id, weekday, starts_at, ends_at)
    values ('d2120000-0000-0000-0000-0000000000b2', 'd2110000-0000-0000-0000-0000000000a1', 2, '12:00', '13:00')$$,
  'a slot that starts when a rental ends is allowed'
);

select throws_ok(
  $$update public.cycle_slots set starts_at = '11:00' where id = 'd2120000-0000-0000-0000-0000000000b2'$$,
  '23P01',
  'room rent-room is taken on 2031-03-04: a rental from 10:30:00 to 12:00:00 overlaps a class',
  'moving a slot onto a booked rental is refused'
);

select throws_ok(
  $$update public.course_cycles set ends_on = '2031-04-30' where id = 'd2110000-0000-0000-0000-0000000000a1'$$,
  '23P01',
  'room rent-room is taken on 2031-04-07: a rental from 19:00:00 to 20:30:00 overlaps a class',
  'extending a cycle over a booked rental is refused'
);

select lives_ok(
  $$update public.course_cycles set ends_on = '2031-04-06' where id = 'd2110000-0000-0000-0000-0000000000a1'$$,
  'extending a cycle up to the day before a booked rental is allowed'
);

insert into public.rentals (id, room_id, renter_id, date, starts_at, ends_at, rent)
values ('d2300000-0000-0000-0000-000000000008', 'rent-room', 'd2200000-0000-0000-0000-0000000000a1', '2031-02-24', '19:00', '20:30', 60);

select throws_ok(
  $$update public.course_cycles set starts_on = '2031-02-01' where id = 'd2110000-0000-0000-0000-0000000000a1'$$,
  '23P01',
  'room rent-room is taken on 2031-02-24: a rental from 19:00:00 to 20:30:00 overlaps a class',
  'moving a cycle start back over a booked rental is refused'
);

insert into public.rentals (id, room_id, renter_id, date, starts_at, ends_at, rent)
values ('d2300000-0000-0000-0000-000000000009', 'rent-room', 'd2200000-0000-0000-0000-0000000000a1', '2031-05-07', '11:00', '12:00', 40);

select throws_ok(
  $$update public.courses set room_id = 'rent-room' where id = 'd2100000-0000-0000-0000-0000000000b1'$$,
  '23P01',
  'room rent-room is taken on 2031-05-07: a rental from 11:00:00 to 12:00:00 overlaps a class',
  'moving a course into a room where a rental overlaps its class is refused'
);

update public.rentals set starts_at = '12:00', ends_at = '13:00' where id = 'd2300000-0000-0000-0000-000000000009';

select lives_ok(
  $$update public.courses set room_id = 'rent-room' where id = 'd2100000-0000-0000-0000-0000000000b1'$$,
  'moving a course into a room where the rental only touches its class is allowed'
);

-- ---- rent_payments (S3, A5) ----
select lives_ok(
  $$insert into public.rent_payments (id, rental_id, amount, method, paid_on)
    values ('d2500000-0000-0000-0000-000000000001', 'd2300000-0000-0000-0000-000000000001', 50, 'qr', '2031-03-01')$$,
  'a payment can be recorded for a rental'
);

select lives_ok(
  $$insert into public.rent_payments (course_id, month, amount, method, paid_on)
    values ('d2100000-0000-0000-0000-0000000000a1', '2031-03-01', 300, 'cash', '2031-03-02')$$,
  'a payment can be recorded for one month of a course'
);

select throws_ok(
  $$insert into public.rent_payments (rental_id, course_id, month, amount, method, paid_on)
    values ('d2300000-0000-0000-0000-000000000001', 'd2100000-0000-0000-0000-0000000000a1', '2031-03-01', 10, 'cash', '2031-03-01')$$,
  '23514',
  'new row for relation "rent_payments" violates check constraint "rent_payments_one_target"',
  'a payment cannot name a rental and a course'
);

select throws_ok(
  $$insert into public.rent_payments (amount, method, paid_on) values (10, 'cash', '2031-03-01')$$,
  '23514',
  'new row for relation "rent_payments" violates check constraint "rent_payments_one_target"',
  'a payment must name a rental or a course'
);

select throws_ok(
  $$insert into public.rent_payments (course_id, amount, method, paid_on)
    values ('d2100000-0000-0000-0000-0000000000a1', 10, 'cash', '2031-03-01')$$,
  '23514',
  'new row for relation "rent_payments" violates check constraint "rent_payments_one_target"',
  'a course payment must name its month'
);

select throws_ok(
  $$insert into public.rent_payments (course_id, month, amount, method, paid_on)
    values ('d2100000-0000-0000-0000-0000000000a1', '2031-03-15', 10, 'cash', '2031-03-01')$$,
  '23514',
  'new row for relation "rent_payments" violates check constraint "rent_payments_month_start"',
  'a course payment month is the first day of the month'
);

select throws_ok(
  $$insert into public.rent_payments (rental_id, amount, method, paid_on)
    values ('d2300000-0000-0000-0000-000000000001', 10, 'paypal', '2031-03-01')$$,
  '23514',
  null,
  'a payment method is cash, qr, transfer or card'
);

select throws_ok(
  $$insert into public.rent_payments (rental_id, amount, method, paid_on)
    values ('d2300000-0000-0000-0000-000000000001', 0, 'cash', '2031-03-01')$$,
  '23514',
  null,
  'a payment amount is positive'
);

delete from public.rentals where id = 'd2300000-0000-0000-0000-000000000001';

select is(
  (select count(*)::int from public.rent_payments where id = 'd2500000-0000-0000-0000-000000000001'),
  0,
  'deleting a rental deletes its payments'
);

select throws_ok(
  $$delete from public.renters where id = 'd2200000-0000-0000-0000-0000000000a1'$$,
  '23503',
  null,
  'a renter with rentals cannot be deleted'
);

-- ---- room_rates (S1) ----
select lives_ok(
  $$insert into public.room_rates (room_id, starts_at, ends_at, hourly_price) values ('rent-room', '08:00', '18:00', 40)$$,
  'a room can have an hourly rate for a time range'
);

select lives_ok(
  $$insert into public.room_rates (room_id, starts_at, ends_at, hourly_price) values ('rent-room', '18:00', '22:30', 50)$$,
  'a second rate can start where the first ends'
);

select throws_ok(
  $$insert into public.room_rates (room_id, starts_at, ends_at, hourly_price) values ('rent-room', '17:00', '19:00', 45)$$,
  '23P01',
  'conflicting key value violates exclusion constraint "room_rates_no_overlap"',
  'two rates of one room cannot overlap'
);

select lives_ok(
  $$insert into public.room_rates (room_id, starts_at, ends_at, hourly_price) values ('rent-room-2', '08:00', '18:00', 30)$$,
  'another room can have its own rate for the same hours'
);

select throws_ok(
  $$insert into public.room_rates (room_id, starts_at, ends_at, hourly_price) values ('rent-room-2', '18:00', '20:00', -1)$$,
  '23514',
  null,
  'an hourly rate cannot be negative'
);

select throws_ok(
  $$insert into public.room_rates (room_id, starts_at, ends_at, hourly_price) values ('rent-room-2', '20:00', '19:00', 10)$$,
  '23514',
  null,
  'a rate range must end after it starts'
);

-- ---- rented courses (S4) ----
update public.courses set renter_id = 'd2200000-0000-0000-0000-0000000000a1'
where id = 'd2100000-0000-0000-0000-0000000000a1';

select results_eq(
  $$select is_rented from public.courses
    where id in ('d2100000-0000-0000-0000-0000000000a1', 'd2100000-0000-0000-0000-0000000000b1') order by id$$,
  $$values (true), (false)$$,
  'a course is rented exactly when it names a renter'
);

select lives_ok(
  $$insert into public.course_rent_terms (course_id, monthly_rent) values ('d2100000-0000-0000-0000-0000000000a1', 300)$$,
  'a rented course can carry an agreed monthly rent'
);

select throws_ok(
  $$insert into public.course_rent_terms (course_id, monthly_rent) values ('d2100000-0000-0000-0000-0000000000b1', -1)$$,
  '23514',
  null,
  'a monthly rent cannot be negative'
);

select throws_ok(
  $$insert into public.course_rent_terms (course_id, monthly_rent) values ('d2100000-0000-0000-0000-0000000000a1', 250)$$,
  '23505',
  null,
  'a course has one set of rent terms'
);

insert into public.courses (id, genre_id, room_id, starts_on)
values ('d2100000-0000-0000-0000-0000000000c1', 'rent-genre', 'rent-room-2', '2031-06-01');
insert into public.course_rent_terms (course_id, monthly_rent) values ('d2100000-0000-0000-0000-0000000000c1', 100);
delete from public.courses where id = 'd2100000-0000-0000-0000-0000000000c1';

select is(
  (select count(*)::int from public.course_rent_terms where course_id = 'd2100000-0000-0000-0000-0000000000c1'),
  0,
  'deleting a course deletes its rent terms'
);

-- ---- anon ----
set local role anon;
set local request.jwt.claims to '{"role":"anon"}';

select throws_ok($$select 1 from public.renters$$, '42501', null, 'anon cannot read renters');
select throws_ok($$select 1 from public.rentals$$, '42501', null, 'anon cannot read rentals');
select throws_ok($$select 1 from public.rent_payments$$, '42501', null, 'anon cannot read rent payments');
select throws_ok($$select 1 from public.course_rent_terms$$, '42501', null, 'anon cannot read course rent terms');
select throws_ok($$select 1 from public.class_cancellation_reasons$$, '42501', null, 'anon cannot read cancellation reasons');

select is(
  (select count(*)::int from public.room_rates where room_id = 'rent-room'),
  2,
  'anon reads the room rates'
);

select results_eq(
  $$select course_id, date, starts_at from public.class_cancellations
    where course_id = 'd2100000-0000-0000-0000-0000000000a1'$$,
  $$values ('d2100000-0000-0000-0000-0000000000a1'::uuid, '2031-03-10'::date, '19:00'::time)$$,
  'anon reads which class dates are cancelled'
);

select lives_ok($$select * from public.class_cancellations$$, 'anon reads every class_cancellations column');

select results_eq(
  $$select renter_id, is_rented from public.courses where id = 'd2100000-0000-0000-0000-0000000000a1'$$,
  $$values ('d2200000-0000-0000-0000-0000000000a1'::uuid, true)$$,
  'anon reads whether a course is rented, and the opaque renter id'
);

select lives_ok($$select * from public.courses$$, 'anon reads every courses column');

select ok(
  not (
    select bool_or(has_table_privilege('anon', t, 'INSERT, UPDATE, DELETE, TRUNCATE'))
    from unnest(array[
      'public.renters', 'public.room_rates', 'public.rentals', 'public.rent_payments',
      'public.class_cancellations', 'public.course_rent_terms', 'public.class_cancellation_reasons'
    ]) as t
  ),
  'anon holds no write privilege on any rentals table'
);

select throws_ok(
  $$insert into public.room_rates (room_id, starts_at, ends_at, hourly_price) values ('rent-room-2', '18:00', '20:00', 1)$$,
  '42501',
  null,
  'anon cannot write a rate'
);

select throws_ok(
  $$insert into public.class_cancellations (course_id, date, starts_at)
    values ('d2100000-0000-0000-0000-0000000000a1', '2031-03-24', '19:00')$$,
  '42501',
  null,
  'anon cannot cancel a class'
);

reset role;

-- ---- authenticated, not an admin ----
set local role authenticated;
set local request.jwt.claims to '{"sub":"d2000000-0000-0000-0000-0000000000b1","role":"authenticated"}';

select is(
  (select count(*)::int from public.renters)
    + (select count(*)::int from public.rentals)
    + (select count(*)::int from public.rent_payments)
    + (select count(*)::int from public.course_rent_terms)
    + (select count(*)::int from public.class_cancellation_reasons),
  0,
  'a member reads no renter, rental, rent payment, rent terms or cancellation reason'
);

select throws_ok(
  $$insert into public.renters (name) values ('Intruder')$$,
  '42501',
  null,
  'a member cannot add a renter'
);

select throws_ok(
  $$insert into public.room_rates (room_id, starts_at, ends_at, hourly_price) values ('rent-room-2', '18:00', '20:00', 1)$$,
  '42501',
  null,
  'a member cannot add a rate'
);

select throws_ok(
  $$insert into public.rentals (room_id, renter_id, date, starts_at, ends_at, rent)
    values ('rent-room', 'd2200000-0000-0000-0000-0000000000a1', '2031-03-06', '10:00', '11:00', 1)$$,
  '42501',
  null,
  'a member cannot add a rental'
);

select throws_ok(
  $$insert into public.rent_payments (rental_id, amount, method, paid_on)
    values ('d2300000-0000-0000-0000-000000000002', 1, 'cash', '2031-03-01')$$,
  '42501',
  null,
  'a member cannot add a rent payment'
);

select throws_ok(
  $$insert into public.class_cancellations (course_id, date, starts_at)
    values ('d2100000-0000-0000-0000-0000000000a1', '2031-03-24', '19:00')$$,
  '42501',
  null,
  'a member cannot cancel a class'
);

select throws_ok(
  $$insert into public.course_rent_terms (course_id, monthly_rent) values ('d2100000-0000-0000-0000-0000000000b1', 1)$$,
  '42501',
  null,
  'a member cannot add rent terms'
);

select throws_ok(
  $$insert into public.class_cancellation_reasons (cancellation_id, reason)
    values ('d2400000-0000-0000-0000-000000000001', 'Intruder')$$,
  '42501',
  null,
  'a member cannot add a cancellation reason'
);

update public.room_rates set hourly_price = 0;
update public.renters set name = 'Changed';
update public.rentals set rent = 0;
update public.rent_payments set amount = 1;
update public.courses set renter_id = null;
update public.course_rent_terms set monthly_rent = 0;
update public.class_cancellation_reasons set reason = 'Changed';
delete from public.class_cancellation_reasons;
delete from public.course_rent_terms;
delete from public.class_cancellations;
delete from public.rent_payments;
delete from public.rentals;
delete from public.renters;
delete from public.room_rates;

reset role;

select ok(
  (select count(*) from public.room_rates where room_id like 'rent-room%' and hourly_price > 0) = 3
  and (select name from public.renters where id = 'd2200000-0000-0000-0000-0000000000a1') = 'Renter Uno'
  and (select count(*) from public.rentals where room_id like 'rent-room%' and rent > 0) = 8
  and (select count(*) from public.rent_payments where course_id = 'd2100000-0000-0000-0000-0000000000a1') = 1
  and (select renter_id from public.courses where id = 'd2100000-0000-0000-0000-0000000000a1')
    = 'd2200000-0000-0000-0000-0000000000a1'
  and (select monthly_rent from public.course_rent_terms where course_id = 'd2100000-0000-0000-0000-0000000000a1') = 300
  and (select reason from public.class_cancellation_reasons
       where cancellation_id = 'd2400000-0000-0000-0000-000000000001') = 'Teacher away'
  and (select count(*) from public.class_cancellations where course_id = 'd2100000-0000-0000-0000-0000000000a1') = 1,
  'a member''s updates and deletes change nothing'
);

-- ---- admin ----
set local role authenticated;
set local request.jwt.claims to '{"sub":"d2000000-0000-0000-0000-0000000000a1","role":"authenticated"}';

select lives_ok(
  $$insert into public.renters (id, name, email, note)
    values ('d2200000-0000-0000-0000-0000000000a2', 'Renter Dos', 'dos@example.com', 'Weekend rehearsals')$$,
  'an admin adds a renter'
);

select lives_ok(
  $$insert into public.rentals (id, room_id, renter_id, date, starts_at, ends_at, rent)
    values ('d2300000-0000-0000-0000-000000000010', 'rent-room', 'd2200000-0000-0000-0000-0000000000a2', '2031-03-05', '14:00', '16:00', 80)$$,
  'an admin books a rental'
);

select throws_ok(
  $$insert into public.rentals (room_id, renter_id, date, starts_at, ends_at, rent)
    values ('rent-room', 'd2200000-0000-0000-0000-0000000000a2', '2031-03-03', '19:00', '20:00', 40)$$,
  '23P01',
  'room rent-room is taken on 2031-03-03: a rental from 19:00:00 to 20:00:00 overlaps a class',
  'an admin cannot book a rental over a class'
);

select lives_ok(
  $$update public.rentals set rent = 90, note = 'Agreed price' where id = 'd2300000-0000-0000-0000-000000000010'$$,
  'an admin edits a rental'
);

select lives_ok(
  $$insert into public.rent_payments (rental_id, amount, method, paid_on, note)
    values ('d2300000-0000-0000-0000-000000000010', 45, 'transfer', '2031-03-05', 'First half')$$,
  'an admin records a rent payment'
);

select lives_ok(
  $$insert into public.room_rates (room_id, starts_at, ends_at, hourly_price) values ('rent-room-2', '18:00', '22:30', 35)$$,
  'an admin adds a rate'
);

select lives_ok(
  $$update public.room_rates set hourly_price = 42 where room_id = 'rent-room' and starts_at = '08:00'$$,
  'an admin edits a rate'
);

select lives_ok(
  $$insert into public.class_cancellations (id, course_id, date, starts_at)
    values ('d2400000-0000-0000-0000-000000000003', 'd2100000-0000-0000-0000-0000000000a1', '2031-03-24', '19:00')$$,
  'an admin cancels a class date'
);

select lives_ok(
  $$insert into public.class_cancellation_reasons (cancellation_id, reason)
    values ('d2400000-0000-0000-0000-000000000003', 'Holiday trip')$$,
  'an admin gives a cancellation a reason'
);

select lives_ok(
  $$update public.class_cancellation_reasons set reason = 'Teacher on holiday'
    where cancellation_id = 'd2400000-0000-0000-0000-000000000003'$$,
  'an admin edits a cancellation reason'
);

select is(
  (select reason from public.class_cancellation_reasons where cancellation_id = 'd2400000-0000-0000-0000-000000000003'),
  'Teacher on holiday',
  'an admin reads a cancellation reason'
);

select lives_ok(
  $$delete from public.class_cancellation_reasons where cancellation_id = 'd2400000-0000-0000-0000-000000000001'$$,
  'an admin removes a cancellation reason'
);

select lives_ok(
  $$delete from public.class_cancellations where id = 'd2400000-0000-0000-0000-000000000003'$$,
  'an admin restores a free class date'
);

select lives_ok(
  $$update public.courses set renter_id = 'd2200000-0000-0000-0000-0000000000a2'
    where id = 'd2100000-0000-0000-0000-0000000000b1'$$,
  'an admin marks a course as rented'
);

select lives_ok(
  $$insert into public.course_rent_terms (course_id, monthly_rent) values ('d2100000-0000-0000-0000-0000000000b1', 250)$$,
  'an admin agrees a monthly rent'
);

select lives_ok(
  $$update public.course_rent_terms set monthly_rent = 260 where course_id = 'd2100000-0000-0000-0000-0000000000b1'$$,
  'an admin edits a monthly rent'
);

select lives_ok(
  $$delete from public.course_rent_terms where course_id = 'd2100000-0000-0000-0000-0000000000a1'$$,
  'an admin drops an agreed rent back to hours x rate'
);

select is(
  (select count(*)::int from public.renters where id::text like 'd22%')
    + (select count(*)::int from public.rentals where id::text like 'd23%')
    + (select count(*)::int from public.rent_payments
       where course_id = 'd2100000-0000-0000-0000-0000000000a1' or rental_id = 'd2300000-0000-0000-0000-000000000010')
    + (select count(*)::int from public.course_rent_terms where course_id::text like 'd21%'),
  2 + 9 + 2 + 1,
  'an admin reads renters, rentals, rent payments and rent terms'
);

select lives_ok(
  $$delete from public.rentals where id = 'd2300000-0000-0000-0000-000000000010'$$,
  'an admin deletes a rental'
);

reset role;

select results_eq(
  $$select c.renter_id, t.monthly_rent, c.is_rented
    from public.courses c join public.course_rent_terms t on t.course_id = c.id
    where c.id = 'd2100000-0000-0000-0000-0000000000b1'$$,
  $$values ('d2200000-0000-0000-0000-0000000000a2'::uuid, 260.00::numeric, true)$$,
  'the admin''s renter and agreed rent are stored for the course'
);

select is(
  (select count(*)::int from public.rent_payments where rental_id = 'd2300000-0000-0000-0000-000000000010'),
  0,
  'the admin''s deleted rental took its payments with it'
);

select * from finish();
rollback;
