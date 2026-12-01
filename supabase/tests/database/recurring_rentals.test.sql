-- Rentals that repeat (20261202120000_rentals.sql; odd/tasks/business-model-d2-rentals
-- S8-S11, S2, S6, contract L33): one-off rental cancellation and public text,
-- recurring_rentals and their cancelled dates, the clash rule over classes,
-- rentals and repeating rentals (cases a-d, each way round: the write that
-- arrives second is the one refused), payments of a repeating rental, and the
-- public view rental_blocks.
-- Fixtures are inserted as postgres in rooms of their own (2032 dates, 2032-03-01
-- is a Monday); the view fixtures use the reset day because the view looks at
-- yesterday to eight days ahead. Roles are switched with `set local role`.
begin;

select plan(113);

insert into auth.users (
  id, instance_id, aud, role, email, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at
) values
  (
    'd4000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-000000000000',
    'authenticated', 'authenticated', 'rr-admin@example.com', now(),
    '{"provider":"email","providers":["email"]}',
    '{"full_name":"Admin Repeating","consent_version":"2026-01-01"}', now(), now()
  ),
  (
    'd4000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-000000000000',
    'authenticated', 'authenticated', 'rr-member@example.com', now(),
    '{"provider":"email","providers":["email"]}',
    '{"full_name":"Member Repeating","consent_version":"2026-01-01"}', now(), now()
  );
update public.profiles set is_admin = true where id = 'd4000000-0000-0000-0000-0000000000a1';

insert into public.rooms (id, name) values
  ('rr-room', 'RR Room'), ('rr-room-2', 'RR Room 2'), ('rb-room', 'RB Room');
insert into public.genres (id, name) values ('rr-genre', 'RR Genre');
insert into public.renters (id, name) values ('d4200000-0000-0000-0000-0000000000a1', 'Repeating Renter');

-- Course A (rr-room): March 2032, Mondays 19:00-20:30. Course B (rr-room-2): March
-- 2032, Tuesdays 18:30-19:30.
insert into public.courses (id, genre_id, room_id, starts_on) values
  ('d4100000-0000-0000-0000-0000000000a1', 'rr-genre', 'rr-room', '2032-03-01'),
  ('d4100000-0000-0000-0000-0000000000b1', 'rr-genre', 'rr-room-2', '2032-03-01');
insert into public.course_cycles (id, course_id, starts_on, ends_on) values
  ('d4110000-0000-0000-0000-0000000000a1', 'd4100000-0000-0000-0000-0000000000a1', '2032-03-01', '2032-03-31'),
  ('d4110000-0000-0000-0000-0000000000b1', 'd4100000-0000-0000-0000-0000000000b1', '2032-03-01', '2032-03-31');
insert into public.cycle_slots (id, cycle_id, weekday, starts_at, ends_at) values
  ('d4120000-0000-0000-0000-0000000000a1', 'd4110000-0000-0000-0000-0000000000a1', 1, '19:00', '20:30'),
  ('d4120000-0000-0000-0000-0000000000b1', 'd4110000-0000-0000-0000-0000000000b1', 2, '18:30', '19:30');

-- rr-room: R1 Wednesdays 10:00-12:00 (open end), R3 Tuesdays 18:00-19:00 (open end).
-- rr-room-2: R16 Wednesdays 10:00-12:00 (open end).
insert into public.recurring_rentals (id, room_id, renter_id, weekdays, starts_at, ends_at, starts_on) values
  ('d4300000-0000-0000-0000-000000000001', 'rr-room', 'd4200000-0000-0000-0000-0000000000a1', '{3}', '10:00', '12:00', '2032-03-01'),
  ('d4300000-0000-0000-0000-000000000003', 'rr-room', 'd4200000-0000-0000-0000-0000000000a1', '{2}', '18:00', '19:00', '2032-03-01'),
  ('d4300000-0000-0000-0000-000000000016', 'rr-room-2', 'd4200000-0000-0000-0000-0000000000a1', '{3}', '10:00', '12:00', '2032-03-01');

-- ---- the view's fixtures, relative to the reset day (checked below as anon) ----
-- RB1 'Rango' 08:00-09:00 every day from today+2 to today+4 minus today+3;
-- RB2 09:00-10:00 every day from 5 days ago, cancelled from tomorrow;
-- RB3 'Siempre' 12:00-13:00 every day, no end; RB4 cancelled before it starts.
insert into public.recurring_rentals (
  id, room_id, renter_id, weekdays, starts_at, ends_at, starts_on, ends_on, cancelled_from, public_title
) values
  ('d4300000-0000-0000-0000-0000000000b1', 'rb-room', 'd4200000-0000-0000-0000-0000000000a1', '{0,1,2,3,4,5,6}',
   '08:00', '09:00', private.lima_today() + 2, private.lima_today() + 4, null, 'Rango'),
  ('d4300000-0000-0000-0000-0000000000b2', 'rb-room', 'd4200000-0000-0000-0000-0000000000a1', '{0,1,2,3,4,5,6}',
   '09:00', '10:00', private.lima_today() - 5, null, private.lima_today() + 1, null),
  ('d4300000-0000-0000-0000-0000000000b3', 'rb-room', 'd4200000-0000-0000-0000-0000000000a1', '{0,1,2,3,4,5,6}',
   '12:00', '13:00', private.lima_today() - 30, null, null, 'Siempre'),
  ('d4300000-0000-0000-0000-0000000000b4', 'rb-room', 'd4200000-0000-0000-0000-0000000000a1', '{0,1,2,3,4,5,6}',
   '14:00', '15:00', private.lima_today() + 1, null, private.lima_today() + 1, 'Nada');
insert into public.recurring_rental_cancellations (recurring_rental_id, date, reason)
values ('d4300000-0000-0000-0000-0000000000b1', private.lima_today() + 3, 'Sin uso');
insert into public.rentals (room_id, renter_id, date, starts_at, ends_at, rent, public_title, cancelled_at, cancel_reason) values
  ('rb-room', 'd4200000-0000-0000-0000-0000000000a1', private.lima_today() + 1, '10:00', '11:00', 0, 'Uno', null, null),
  ('rb-room', 'd4200000-0000-0000-0000-0000000000a1', private.lima_today() + 1, '11:00', '12:00', 0, 'Cancelado', now(), 'Motivo'),
  ('rb-room', 'd4200000-0000-0000-0000-0000000000a1', private.lima_today() + 9, '16:00', '17:00', 0, 'Fuera', null, null),
  ('rb-room', 'd4200000-0000-0000-0000-0000000000a1', private.lima_today() - 2, '16:00', '17:00', 0, 'Antes', null, null);

create temp table __today on commit drop as select private.lima_today() as today;
grant select on pg_temp.__today to anon, authenticated;

set local role authenticated;
set local request.jwt.claims to '{"sub":"d4000000-0000-0000-0000-0000000000a1","role":"authenticated"}';

-- ---- a rental's public text and cancellation (S9, S10) ----
select lives_ok(
  $$insert into public.rentals (id, room_id, renter_id, date, starts_at, ends_at, rent, public_title)
    values ('d4400000-0000-0000-0000-000000000001', 'rr-room', 'd4200000-0000-0000-0000-0000000000a1', '2032-03-02', '08:00', '10:00', 80, 'Ensayo abierto')$$,
  'a rental can carry a public text'
);
select throws_ok(
  $$insert into public.rentals (room_id, renter_id, date, starts_at, ends_at, rent, public_title)
    values ('rr-room', 'd4200000-0000-0000-0000-0000000000a1', '2032-03-03', '08:00', '09:00', 0, '')$$,
  '23514', null, 'a public text is not empty'
);
select throws_ok(
  format($$insert into public.rentals (room_id, renter_id, date, starts_at, ends_at, rent, public_title)
    values ('rr-room', 'd4200000-0000-0000-0000-0000000000a1', '2032-03-03', '08:00', '09:00', 0, %L)$$, repeat('x', 81)),
  '23514', null, 'a public text holds at most 80 characters'
);
select throws_ok(
  $$insert into public.rentals (room_id, renter_id, date, starts_at, ends_at, rent, cancel_reason)
    values ('rr-room', 'd4200000-0000-0000-0000-0000000000a1', '2032-03-03', '08:00', '09:00', 0, 'Why')$$,
  '23514', null, 'a cancel reason needs the cancellation date'
);
select throws_ok(
  $$insert into public.rentals (room_id, renter_id, date, starts_at, ends_at, rent, cancelled_at, cancel_reason)
    values ('rr-room', 'd4200000-0000-0000-0000-0000000000a1', '2032-03-03', '08:00', '09:00', 0, now(), '')$$,
  '23514', null, 'a cancel reason is not empty'
);
select throws_ok(
  $$insert into public.rentals (room_id, renter_id, date, starts_at, ends_at, rent)
    values ('rr-room', 'd4200000-0000-0000-0000-0000000000a1', '2032-03-02', '09:00', '11:00', 0)$$,
  '23P01', 'conflicting key value violates exclusion constraint "rentals_no_overlap"',
  'an active rental still refuses an overlapping rental'
);
select lives_ok(
  $$update public.rentals set cancelled_at = now(), cancel_reason = 'Incumplió las reglas'
    where id = 'd4400000-0000-0000-0000-000000000001'$$,
  'a rental can be cancelled with a reason'
);
select lives_ok(
  $$insert into public.rentals (id, room_id, renter_id, date, starts_at, ends_at, rent)
    values ('d4400000-0000-0000-0000-000000000002', 'rr-room', 'd4200000-0000-0000-0000-0000000000a1', '2032-03-02', '09:00', '11:00', 0)$$,
  'a cancelled rental frees its hours for another rental'
);
select throws_ok(
  $$update public.rentals set cancelled_at = null, cancel_reason = null where id = 'd4400000-0000-0000-0000-000000000001'$$,
  '23P01', 'conflicting key value violates exclusion constraint "rentals_no_overlap"',
  'restoring a cancelled rental into hours another rental took is refused'
);
select lives_ok(
  $$insert into public.rentals (room_id, renter_id, date, starts_at, ends_at, rent, cancelled_at)
    values ('rr-room', 'd4200000-0000-0000-0000-0000000000a1', '2032-03-02', '09:30', '10:30', 0, now())$$,
  'a rental can be written already cancelled over occupied hours'
);

-- ---- recurring_rentals: shape (S11) ----
select throws_ok(
  $$insert into public.recurring_rentals (room_id, renter_id, weekdays, starts_at, ends_at, starts_on)
    values ('rr-room-2', 'd4200000-0000-0000-0000-0000000000a1', '{}', '08:00', '09:00', '2032-03-01')$$,
  '23514', null, 'a repeating rental needs at least one weekday'
);
select throws_ok(
  $$insert into public.recurring_rentals (room_id, renter_id, weekdays, starts_at, ends_at, starts_on)
    values ('rr-room-2', 'd4200000-0000-0000-0000-0000000000a1', '{7}', '08:00', '09:00', '2032-03-01')$$,
  '23514', null, 'a weekday is 0 to 6'
);
select throws_ok(
  $$insert into public.recurring_rentals (room_id, renter_id, weekdays, starts_at, ends_at, starts_on)
    values ('rr-room-2', 'd4200000-0000-0000-0000-0000000000a1', '{NULL}', '08:00', '09:00', '2032-03-01')$$,
  '23514', null, 'a weekday cannot be null'
);
select throws_ok(
  $$insert into public.recurring_rentals (room_id, renter_id, weekdays, starts_at, ends_at, starts_on)
    values ('rr-room-2', 'd4200000-0000-0000-0000-0000000000a1', '{0,1,2,3,4,5,6,0}', '08:00', '09:00', '2032-03-01')$$,
  '23514', null, 'a repeating rental has at most seven weekdays'
);
select throws_ok(
  $$insert into public.recurring_rentals (room_id, renter_id, weekdays, starts_at, ends_at, starts_on)
    values ('rr-room-2', 'd4200000-0000-0000-0000-0000000000a1', '{0}', '07:30', '09:00', '2032-03-01')$$,
  '23514', null, 'a repeating rental cannot start before 08:00'
);
select throws_ok(
  $$insert into public.recurring_rentals (room_id, renter_id, weekdays, starts_at, ends_at, starts_on)
    values ('rr-room-2', 'd4200000-0000-0000-0000-0000000000a1', '{0}', '21:00', '23:00', '2032-03-01')$$,
  '23514', null, 'a repeating rental cannot end after 22:30'
);
select throws_ok(
  $$insert into public.recurring_rentals (room_id, renter_id, weekdays, starts_at, ends_at, starts_on)
    values ('rr-room-2', 'd4200000-0000-0000-0000-0000000000a1', '{0}', '10:00', '09:00', '2032-03-01')$$,
  '23514', null, 'a repeating rental must end after it starts'
);
select throws_ok(
  $$insert into public.recurring_rentals (room_id, renter_id, weekdays, starts_at, ends_at, starts_on, ends_on)
    values ('rr-room-2', 'd4200000-0000-0000-0000-0000000000a1', '{0}', '08:00', '09:00', '2032-03-10', '2032-03-09')$$,
  '23514', null, 'the end date is not before the start date'
);
select throws_ok(
  $$insert into public.recurring_rentals (room_id, renter_id, weekdays, starts_at, ends_at, starts_on, monthly_rent)
    values ('rr-room-2', 'd4200000-0000-0000-0000-0000000000a1', '{0}', '08:00', '09:00', '2032-03-01', -1)$$,
  '23514', null, 'an agreed monthly rent cannot be negative'
);
select throws_ok(
  $$insert into public.recurring_rentals (room_id, renter_id, weekdays, starts_at, ends_at, starts_on, public_title)
    values ('rr-room-2', 'd4200000-0000-0000-0000-0000000000a1', '{0}', '08:00', '09:00', '2032-03-01', '')$$,
  '23514', null, 'a repeating rental''s public text is not empty'
);
select throws_ok(
  $$insert into public.recurring_rentals (room_id, renter_id, weekdays, starts_at, ends_at, starts_on, note)
    values ('rr-room-2', 'd4200000-0000-0000-0000-0000000000a1', '{0}', '08:00', '09:00', '2032-03-01', '')$$,
  '23514', null, 'a repeating rental''s note is not empty'
);
select throws_ok(
  $$insert into public.recurring_rentals (room_id, renter_id, weekdays, starts_at, ends_at, starts_on, cancel_reason)
    values ('rr-room-2', 'd4200000-0000-0000-0000-0000000000a1', '{0}', '08:00', '09:00', '2032-03-01', 'Why')$$,
  '23514', null, 'a repeating rental''s cancel reason needs its cancellation date'
);

-- last_on is generated: the earlier of the end date and the day before the cancellation.
insert into public.recurring_rentals (id, room_id, renter_id, weekdays, starts_at, ends_at, starts_on, ends_on, cancelled_from, cancel_reason) values
  ('d4300000-0000-0000-0000-0000000000c1', 'rr-room-2', 'd4200000-0000-0000-0000-0000000000a1', '{0}', '08:00', '09:00', '2032-03-01', null, null, null),
  ('d4300000-0000-0000-0000-0000000000c2', 'rr-room-2', 'd4200000-0000-0000-0000-0000000000a1', '{0}', '09:00', '10:00', '2032-03-01', '2032-05-01', null, null),
  ('d4300000-0000-0000-0000-0000000000c3', 'rr-room-2', 'd4200000-0000-0000-0000-0000000000a1', '{0}', '10:00', '11:00', '2032-03-01', null, '2032-04-10', 'Why'),
  ('d4300000-0000-0000-0000-0000000000c4', 'rr-room-2', 'd4200000-0000-0000-0000-0000000000a1', '{0}', '11:00', '12:00', '2032-03-01', '2032-05-01', '2032-04-10', null),
  ('d4300000-0000-0000-0000-0000000000c5', 'rr-room-2', 'd4200000-0000-0000-0000-0000000000a1', '{0}', '12:00', '13:00', '2032-03-01', '2032-04-01', '2032-04-10', null);
select results_eq(
  $$select last_on from public.recurring_rentals where id::text like 'd4300000-0000-0000-0000-0000000000c%' order by id$$,
  $$values (null::date), ('2032-05-01'::date), ('2032-04-09'::date), ('2032-04-09'::date), ('2032-04-01'::date)$$,
  'last_on is the earlier of the end date and the day before the cancellation'
);
select throws_ok(
  $$update public.recurring_rentals set last_on = '2032-01-01' where id = 'd4300000-0000-0000-0000-0000000000c1'$$,
  '428C9', null, 'last_on cannot be written'
);

-- ---- recurring_rental_cancellations ----
select lives_ok(
  $$insert into public.recurring_rental_cancellations (id, recurring_rental_id, date, reason)
    values ('d4500000-0000-0000-0000-000000000001', 'd4300000-0000-0000-0000-000000000001', '2032-03-24', 'Feriado del alquilante')$$,
  'one date of a repeating rental can be cancelled with a reason'
);
select throws_ok(
  $$insert into public.recurring_rental_cancellations (recurring_rental_id, date)
    values ('d4300000-0000-0000-0000-000000000001', '2032-03-24')$$,
  '23505', null, 'a date is cancelled once'
);
select throws_ok(
  $$insert into public.recurring_rental_cancellations (recurring_rental_id, date, reason)
    values ('d4300000-0000-0000-0000-000000000001', '2032-03-31', '')$$,
  '23514', null, 'a date''s reason is not empty'
);
select lives_ok(
  $$insert into public.recurring_rental_cancellations (id, recurring_rental_id, date)
    values ('d4500000-0000-0000-0000-000000000002', 'd4300000-0000-0000-0000-000000000001', '2032-04-14')$$,
  'a date can be cancelled without a reason'
);
select lives_ok(
  $$delete from public.recurring_rental_cancellations where id = 'd4500000-0000-0000-0000-000000000002'$$,
  'a cancelled date nothing occupies can be restored'
);

-- ---- case (b): a rental against a repeating rental, both ways ----
select throws_ok(
  $$insert into public.rentals (room_id, renter_id, date, starts_at, ends_at, rent)
    values ('rr-room', 'd4200000-0000-0000-0000-0000000000a1', '2032-03-10', '11:00', '12:30', 0)$$,
  '23P01', 'room rr-room is taken on 2032-03-10: a rental from 11:00:00 to 12:30:00 overlaps a repeating rental',
  'a rental over an occurrence of a repeating rental is refused'
);
select lives_ok(
  $$insert into public.rentals (room_id, renter_id, date, starts_at, ends_at, rent)
    values ('rr-room', 'd4200000-0000-0000-0000-0000000000a1', '2032-03-10', '12:00', '13:00', 0)$$,
  'a rental that starts when the repeating rental ends is allowed'
);
select lives_ok(
  $$insert into public.rentals (room_id, renter_id, date, starts_at, ends_at, rent)
    values ('rr-room', 'd4200000-0000-0000-0000-0000000000a1', '2032-03-10', '09:00', '10:00', 0)$$,
  'a rental that ends when the repeating rental starts is allowed'
);
select lives_ok(
  $$insert into public.rentals (room_id, renter_id, date, starts_at, ends_at, rent)
    values ('rr-room', 'd4200000-0000-0000-0000-0000000000a1', '2032-03-11', '10:00', '12:00', 0)$$,
  'a rental at the same hours on another weekday is allowed'
);
select lives_ok(
  $$insert into public.rentals (room_id, renter_id, date, starts_at, ends_at, rent)
    values ('rr-room', 'd4200000-0000-0000-0000-0000000000a1', '2032-02-25', '10:00', '12:00', 0)$$,
  'a rental before the repeating rental starts is allowed'
);
select lives_ok(
  $$insert into public.rentals (id, room_id, renter_id, date, starts_at, ends_at, rent)
    values ('d4400000-0000-0000-0000-000000000010', 'rr-room', 'd4200000-0000-0000-0000-0000000000a1', '2032-03-24', '10:00', '12:00', 0)$$,
  'a cancelled date of a repeating rental lets a one-off rental into its hours'
);
select throws_ok(
  $$delete from public.recurring_rental_cancellations where id = 'd4500000-0000-0000-0000-000000000001'$$,
  '23P01', 'room rr-room is taken on 2032-03-24: a rental from 10:00:00 to 12:00:00 overlaps a repeating rental',
  'a cancelled date that a rental now occupies cannot be restored'
);
select throws_ok(
  $$update public.recurring_rental_cancellations set date = '2032-03-31' where id = 'd4500000-0000-0000-0000-000000000001'$$,
  '23P01', 'room rr-room is taken on 2032-03-24: a rental from 10:00:00 to 12:00:00 overlaps a repeating rental',
  'moving a cancelled date away from a date a rental occupies is refused'
);
-- Restoring a rental whose hours a repeating rental now holds.
select lives_ok(
  $$insert into public.rentals (id, room_id, renter_id, date, starts_at, ends_at, rent, cancelled_at)
    values ('d4400000-0000-0000-0000-000000000011', 'rr-room', 'd4200000-0000-0000-0000-0000000000a1', '2032-03-17', '10:00', '12:00', 0, now())$$,
  'a cancelled rental can sit over a repeating rental''s hours'
);
select throws_ok(
  $$update public.rentals set cancelled_at = null where id = 'd4400000-0000-0000-0000-000000000011'$$,
  '23P01', 'room rr-room is taken on 2032-03-17: a rental from 10:00:00 to 12:00:00 overlaps a repeating rental',
  'restoring a rental over a repeating rental is refused'
);
select throws_ok(
  $$update public.recurring_rentals set weekdays = '{3,4}' where id = 'd4300000-0000-0000-0000-000000000001'$$,
  '23P01', 'room rr-room is taken on 2032-03-11: a rental from 10:00:00 to 12:00:00 overlaps a repeating rental',
  'adding a weekday over a booked rental is refused'
);
select throws_ok(
  $$update public.recurring_rentals set starts_at = '09:00' where id = 'd4300000-0000-0000-0000-000000000001'$$,
  '23P01', 'room rr-room is taken on 2032-03-10: a rental from 09:00:00 to 10:00:00 overlaps a repeating rental',
  'widening the hours over a booked rental is refused'
);
-- A repeating rental written after the rental it would overlap.
insert into public.rentals (room_id, renter_id, date, starts_at, ends_at, rent)
values ('rr-room', 'd4200000-0000-0000-0000-0000000000a1', '2032-04-07', '14:00', '15:00', 0);
select throws_ok(
  $$insert into public.recurring_rentals (room_id, renter_id, weekdays, starts_at, ends_at, starts_on)
    values ('rr-room', 'd4200000-0000-0000-0000-0000000000a1', '{3}', '14:30', '16:00', '2032-03-01')$$,
  '23P01', 'room rr-room is taken on 2032-04-07: a rental from 14:00:00 to 15:00:00 overlaps a repeating rental',
  'a repeating rental over a booked rental is refused'
);
select lives_ok(
  $$insert into public.recurring_rentals (id, room_id, renter_id, weekdays, starts_at, ends_at, starts_on, ends_on)
    values ('d4300000-0000-0000-0000-000000000014', 'rr-room', 'd4200000-0000-0000-0000-0000000000a1', '{3}', '14:00', '16:00', '2032-03-01', '2032-03-31')$$,
  'a repeating rental that ends before the booked rental is allowed'
);
select lives_ok(
  $$insert into public.recurring_rentals (room_id, renter_id, weekdays, starts_at, ends_at, starts_on)
    values ('rr-room', 'd4200000-0000-0000-0000-0000000000a1', '{3}', '15:00', '16:00', '2032-04-14')$$,
  'a repeating rental that starts after the booked rental is allowed'
);
select lives_ok(
  $$insert into public.recurring_rentals (room_id, renter_id, weekdays, starts_at, ends_at, starts_on)
    values ('rr-room', 'd4200000-0000-0000-0000-0000000000a1', '{4}', '14:00', '15:00', '2032-03-01')$$,
  'a repeating rental on another weekday is allowed'
);
select throws_ok(
  $$update public.recurring_rentals set ends_on = '2032-04-07' where id = 'd4300000-0000-0000-0000-000000000014'$$,
  '23P01', 'room rr-room is taken on 2032-04-07: a rental from 14:00:00 to 15:00:00 overlaps a repeating rental',
  'extending the end date over a booked rental is refused'
);
select lives_ok(
  $$update public.recurring_rentals set ends_on = '2032-04-06' where id = 'd4300000-0000-0000-0000-000000000014'$$,
  'extending the end date up to the day before a booked rental is allowed'
);
insert into public.recurring_rentals (id, room_id, renter_id, weekdays, starts_at, ends_at, starts_on, cancelled_from)
values ('d4300000-0000-0000-0000-000000000015', 'rr-room', 'd4200000-0000-0000-0000-0000000000a1', '{3}', '17:00', '18:00', '2032-03-01', '2032-04-07');
insert into public.rentals (room_id, renter_id, date, starts_at, ends_at, rent)
values ('rr-room', 'd4200000-0000-0000-0000-0000000000a1', '2032-04-07', '17:00', '18:00', 0);
select throws_ok(
  $$update public.recurring_rentals set cancelled_from = null where id = 'd4300000-0000-0000-0000-000000000015'$$,
  '23P01', 'room rr-room is taken on 2032-04-07: a rental from 17:00:00 to 18:00:00 overlaps a repeating rental',
  'restoring a cancelled repeating rental over a booked rental is refused'
);
select throws_ok(
  $$update public.recurring_rentals set cancelled_from = '2032-04-14' where id = 'd4300000-0000-0000-0000-000000000015'$$,
  '23P01', 'room rr-room is taken on 2032-04-07: a rental from 17:00:00 to 18:00:00 overlaps a repeating rental',
  'moving the cancellation date later over a booked rental is refused'
);

-- ---- case (c): a repeating rental against a class, both ways ----
select throws_ok(
  $$insert into public.recurring_rentals (room_id, renter_id, weekdays, starts_at, ends_at, starts_on)
    values ('rr-room', 'd4200000-0000-0000-0000-0000000000a1', '{1}', '20:00', '21:00', '2032-03-01')$$,
  '23P01', 'room rr-room is taken on weekday 1: a repeating rental from 20:00:00 to 21:00:00 overlaps a class',
  'a repeating rental over a class is refused'
);
select lives_ok(
  $$insert into public.recurring_rentals (room_id, renter_id, weekdays, starts_at, ends_at, starts_on, ends_on)
    values ('rr-room', 'd4200000-0000-0000-0000-0000000000a1', '{1}', '20:30', '21:30', '2032-03-01', '2032-03-31')$$,
  'a repeating rental that starts when the class ends is allowed'
);
select lives_ok(
  $$insert into public.recurring_rentals (id, room_id, renter_id, weekdays, starts_at, ends_at, starts_on)
    values ('d4300000-0000-0000-0000-000000000005', 'rr-room', 'd4200000-0000-0000-0000-0000000000a1', '{1}', '20:00', '21:00', '2032-04-05')$$,
  'a repeating rental that starts after the cycle ends is allowed'
);
select lives_ok(
  $$insert into public.recurring_rentals (room_id, renter_id, weekdays, starts_at, ends_at, starts_on, ends_on)
    values ('rr-room', 'd4200000-0000-0000-0000-0000000000a1', '{1}', '20:00', '21:00', '2032-03-02', '2032-03-06')$$,
  'a repeating rental with no Monday inside the cycle is allowed'
);
insert into public.class_cancellations (course_id, date, starts_at)
values ('d4100000-0000-0000-0000-0000000000a1', '2032-03-08', '19:00');
select throws_ok(
  $$insert into public.recurring_rentals (room_id, renter_id, weekdays, starts_at, ends_at, starts_on, ends_on)
    values ('rr-room', 'd4200000-0000-0000-0000-0000000000a1', '{1}', '19:00', '20:00', '2032-03-08', '2032-03-08')$$,
  '23P01', 'room rr-room is taken on weekday 1: a repeating rental from 19:00:00 to 20:00:00 overlaps a class',
  'a cancelled class date does not make room for a repeating rental'
);
select throws_ok(
  $$insert into public.cycle_slots (cycle_id, weekday, starts_at, ends_at)
    values ('d4110000-0000-0000-0000-0000000000a1', 2, '18:30', '19:30')$$,
  '23P01', 'room rr-room is taken on weekday 2: a repeating rental from 18:00:00 to 19:00:00 overlaps a class',
  'a class slot over a repeating rental is refused'
);
select lives_ok(
  $$insert into public.cycle_slots (id, cycle_id, weekday, starts_at, ends_at)
    values ('d4120000-0000-0000-0000-0000000000a2', 'd4110000-0000-0000-0000-0000000000a1', 2, '19:00', '20:00')$$,
  'a class slot that starts when a repeating rental ends is allowed'
);
select throws_ok(
  $$update public.cycle_slots set starts_at = '18:30' where id = 'd4120000-0000-0000-0000-0000000000a2'$$,
  '23P01', 'room rr-room is taken on weekday 2: a repeating rental from 18:00:00 to 19:00:00 overlaps a class',
  'moving a class slot onto a repeating rental is refused'
);
select throws_ok(
  $$update public.course_cycles set ends_on = '2032-04-10' where id = 'd4110000-0000-0000-0000-0000000000a1'$$,
  '23P01', 'room rr-room is taken on weekday 1: a repeating rental from 20:00:00 to 21:00:00 overlaps a class',
  'extending a cycle over a repeating rental is refused'
);
select lives_ok(
  $$update public.course_cycles set ends_on = '2032-04-04' where id = 'd4110000-0000-0000-0000-0000000000a1'$$,
  'extending a cycle up to the day before a repeating rental is allowed'
);
select throws_ok(
  $$update public.courses set room_id = 'rr-room' where id = 'd4100000-0000-0000-0000-0000000000b1'$$,
  '23P01', 'room rr-room is taken on weekday 2: a repeating rental from 18:00:00 to 19:00:00 overlaps a class',
  'moving a course into a room where a repeating rental overlaps its class is refused'
);

-- ---- case (d): two repeating rentals ----
select throws_ok(
  $$insert into public.recurring_rentals (room_id, renter_id, weekdays, starts_at, ends_at, starts_on)
    values ('rr-room-2', 'd4200000-0000-0000-0000-0000000000a1', '{3}', '11:00', '13:00', '2032-03-01')$$,
  '23P01', 'room rr-room-2 is taken on weekday 3: two repeating rentals overlap',
  'a repeating rental over another repeating rental is refused'
);
select throws_ok(
  $$insert into public.recurring_rentals (room_id, renter_id, weekdays, starts_at, ends_at, starts_on)
    values ('rr-room-2', 'd4200000-0000-0000-0000-0000000000a1', '{2,3}', '11:00', '13:00', '2032-03-01')$$,
  '23P01', 'room rr-room-2 is taken on weekday 3: two repeating rentals overlap',
  'sharing one weekday of several is enough to clash'
);
select lives_ok(
  $$insert into public.recurring_rentals (room_id, renter_id, weekdays, starts_at, ends_at, starts_on)
    values ('rr-room-2', 'd4200000-0000-0000-0000-0000000000a1', '{2,4}', '12:30', '13:30', '2032-03-01')$$,
  'two repeating rentals with no weekday in common are allowed'
);
select lives_ok(
  $$insert into public.recurring_rentals (id, room_id, renter_id, weekdays, starts_at, ends_at, starts_on)
    values ('d4300000-0000-0000-0000-000000000017', 'rr-room-2', 'd4200000-0000-0000-0000-0000000000a1', '{3}', '12:00', '13:00', '2032-03-01')$$,
  'a repeating rental that starts when another ends is allowed'
);
select lives_ok(
  $$insert into public.recurring_rentals (room_id, renter_id, weekdays, starts_at, ends_at, starts_on)
    values ('rr-room-2', 'd4200000-0000-0000-0000-0000000000a1', '{3}', '08:00', '10:00', '2032-03-01')$$,
  'a repeating rental that ends when another starts is allowed'
);
insert into public.recurring_rental_cancellations (recurring_rental_id, date, reason)
values ('d4300000-0000-0000-0000-000000000016', '2032-03-17', 'Cancelada una fecha');
select throws_ok(
  $$insert into public.recurring_rentals (room_id, renter_id, weekdays, starts_at, ends_at, starts_on, ends_on)
    values ('rr-room-2', 'd4200000-0000-0000-0000-0000000000a1', '{3}', '10:30', '11:30', '2032-03-17', '2032-03-17')$$,
  '23P01', 'room rr-room-2 is taken on weekday 3: two repeating rentals overlap',
  'a cancelled date does not make room for another repeating rental'
);
select throws_ok(
  $$update public.recurring_rentals set starts_at = '11:00' where id = 'd4300000-0000-0000-0000-000000000017'$$,
  '23P01', 'room rr-room-2 is taken on weekday 3: two repeating rentals overlap',
  'moving the hours of a repeating rental onto another is refused'
);
insert into public.recurring_rentals (id, room_id, renter_id, weekdays, starts_at, ends_at, starts_on) values
  ('d4300000-0000-0000-0000-000000000020', 'rr-room', 'd4200000-0000-0000-0000-0000000000a1', '{6}', '09:00', '10:00', '2032-03-01'),
  ('d4300000-0000-0000-0000-000000000021', 'rr-room-2', 'd4200000-0000-0000-0000-0000000000a1', '{6}', '09:30', '10:30', '2032-03-01');
select throws_ok(
  $$update public.recurring_rentals set room_id = 'rr-room' where id = 'd4300000-0000-0000-0000-000000000021'$$,
  '23P01', 'room rr-room is taken on weekday 6: two repeating rentals overlap',
  'moving a repeating rental to a room where another overlaps is refused'
);
insert into public.recurring_rentals (id, room_id, renter_id, weekdays, starts_at, ends_at, starts_on, cancelled_from)
values ('d4300000-0000-0000-0000-000000000009', 'rr-room-2', 'd4200000-0000-0000-0000-0000000000a1', '{4}', '10:00', '12:00', '2032-03-01', '2032-04-01');
select lives_ok(
  $$insert into public.recurring_rentals (room_id, renter_id, weekdays, starts_at, ends_at, starts_on)
    values ('rr-room-2', 'd4200000-0000-0000-0000-0000000000a1', '{4}', '10:00', '12:00', '2032-04-01')$$,
  'a repeating rental can take the hours a cancelled one gave up'
);
select throws_ok(
  $$update public.recurring_rentals set cancelled_from = null where id = 'd4300000-0000-0000-0000-000000000009'$$,
  '23P01', 'room rr-room-2 is taken on weekday 4: two repeating rentals overlap',
  'restoring a cancelled repeating rental over another is refused'
);
select throws_ok(
  $$update public.recurring_rentals set cancelled_from = '2032-04-08' where id = 'd4300000-0000-0000-0000-000000000009'$$,
  '23P01', 'room rr-room-2 is taken on weekday 4: two repeating rentals overlap',
  'moving a cancellation date later over another repeating rental is refused'
);
insert into public.recurring_rentals (id, room_id, renter_id, weekdays, starts_at, ends_at, starts_on, ends_on)
values ('d4300000-0000-0000-0000-000000000011', 'rr-room-2', 'd4200000-0000-0000-0000-0000000000a1', '{5}', '10:00', '12:00', '2032-03-01', '2032-03-26');
select lives_ok(
  $$insert into public.recurring_rentals (room_id, renter_id, weekdays, starts_at, ends_at, starts_on)
    values ('rr-room-2', 'd4200000-0000-0000-0000-0000000000a1', '{5}', '10:00', '12:00', '2032-04-02')$$,
  'a repeating rental can start the day after another one''s last date'
);
select throws_ok(
  $$update public.recurring_rentals set ends_on = '2032-04-02' where id = 'd4300000-0000-0000-0000-000000000011'$$,
  '23P01', 'room rr-room-2 is taken on weekday 5: two repeating rentals overlap',
  'extending the end date over another repeating rental is refused'
);
select lives_ok(
  $$insert into public.recurring_rentals (id, room_id, renter_id, weekdays, starts_at, ends_at, starts_on, cancelled_from)
    values ('d4300000-0000-0000-0000-000000000013', 'rr-room-2', 'd4200000-0000-0000-0000-0000000000a1', '{3}', '10:00', '12:00', '2032-06-01', '2032-06-01')$$,
  'a repeating rental cancelled before it starts has no date and clashes with nothing'
);
select throws_ok(
  $$update public.recurring_rentals set cancelled_from = null where id = 'd4300000-0000-0000-0000-000000000013'$$,
  '23P01', 'room rr-room-2 is taken on weekday 3: two repeating rentals overlap',
  'restoring it brings its dates back and clashes'
);

-- Several weekdays: changing the weekdays onto another rental's day, and restoring.
select throws_ok(
  $$update public.recurring_rentals set weekdays = '{2,3}' where room_id = 'rr-room-2' and weekdays = '{2,4}'$$,
  '23P01', 'room rr-room-2 is taken on weekday 3: two repeating rentals overlap',
  'adding a weekday to a repeating rental over another one is refused'
);
select lives_ok(
  $$insert into public.recurring_rentals (id, room_id, renter_id, weekdays, starts_at, ends_at, starts_on, cancelled_from)
    values ('d4300000-0000-0000-0000-000000000030', 'rr-room-2', 'd4200000-0000-0000-0000-0000000000a1', '{1,3,5}', '21:00', '22:00', '2032-03-01', '2032-03-02')$$,
  'a repeating rental on several weekdays can be cancelled from a date'
);
select lives_ok(
  $$insert into public.recurring_rentals (room_id, renter_id, weekdays, starts_at, ends_at, starts_on)
    values ('rr-room-2', 'd4200000-0000-0000-0000-0000000000a1', '{1}', '21:00', '22:00', '2032-03-08')$$,
  'a repeating rental can take one weekday of a cancelled several-weekday rental'
);
select throws_ok(
  $$update public.recurring_rentals set cancelled_from = null where id = 'd4300000-0000-0000-0000-000000000030'$$,
  '23P01', 'room rr-room-2 is taken on weekday 1: two repeating rentals overlap',
  'restoring a several-weekday repeating rental over another is refused'
);

-- ---- rent_payments of a repeating rental (A5) ----
select lives_ok(
  $$insert into public.rent_payments (id, recurring_rental_id, month, amount, method, paid_on)
    values ('d4600000-0000-0000-0000-000000000001', 'd4300000-0000-0000-0000-000000000001', '2032-03-01', 160, 'cash', '2032-03-02')$$,
  'a payment can be recorded for one month of a repeating rental'
);
select throws_ok(
  $$insert into public.rent_payments (rental_id, recurring_rental_id, month, amount, method, paid_on)
    values ('d4400000-0000-0000-0000-000000000002', 'd4300000-0000-0000-0000-000000000001', '2032-03-01', 10, 'cash', '2032-03-01')$$,
  '23514', 'new row for relation "rent_payments" violates check constraint "rent_payments_one_target"',
  'a payment cannot name a rental and a repeating rental'
);
select throws_ok(
  $$insert into public.rent_payments (recurring_rental_id, amount, method, paid_on)
    values ('d4300000-0000-0000-0000-000000000001', 10, 'cash', '2032-03-01')$$,
  '23514', 'new row for relation "rent_payments" violates check constraint "rent_payments_one_target"',
  'a repeating rental''s payment must name its month'
);
select throws_ok(
  $$insert into public.rent_payments (recurring_rental_id, month, amount, method, paid_on)
    values ('d4300000-0000-0000-0000-000000000001', '2032-03-15', 10, 'cash', '2032-03-01')$$,
  '23514', 'new row for relation "rent_payments" violates check constraint "rent_payments_month_start"',
  'the payment month is the first day of the month'
);
select throws_ok(
  $$insert into public.rent_payments (rental_id, month, amount, method, paid_on)
    values ('d4400000-0000-0000-0000-000000000002', '2032-03-01', 10, 'cash', '2032-03-01')$$,
  '23514', 'new row for relation "rent_payments" violates check constraint "rent_payments_one_target"',
  'a one-off rental''s payment names no month'
);
select throws_ok(
  $$insert into public.rent_payments (amount, method, paid_on) values (10, 'cash', '2032-03-01')$$,
  '23514', 'new row for relation "rent_payments" violates check constraint "rent_payments_one_target"',
  'a payment must name a rental or a repeating rental'
);
select throws_ok(
  $$insert into public.rent_payments (recurring_rental_id, month, amount, method, paid_on)
    values ('d4300000-0000-0000-0000-0000000000ff', '2032-03-01', 10, 'cash', '2032-03-01')$$,
  '23503', null, 'a payment must name an existing repeating rental'
);
insert into public.recurring_rentals (id, room_id, renter_id, weekdays, starts_at, ends_at, starts_on)
values ('d4300000-0000-0000-0000-0000000000d1', 'rr-room-2', 'd4200000-0000-0000-0000-0000000000a1', '{0}', '20:00', '21:00', '2032-03-01');
insert into public.rent_payments (recurring_rental_id, month, amount, method, paid_on)
values ('d4300000-0000-0000-0000-0000000000d1', '2032-03-01', 10, 'qr', '2032-03-01');
insert into public.recurring_rental_cancellations (recurring_rental_id, date)
values ('d4300000-0000-0000-0000-0000000000d1', '2032-03-07');
select throws_ok(
  $$delete from public.recurring_rentals where id = 'd4300000-0000-0000-0000-0000000000d1'$$,
  '23503', null, 'a repeating rental with payments cannot be deleted'
);
select is(
  (select count(*)::int from public.recurring_rentals where id = 'd4300000-0000-0000-0000-0000000000d1')
    + (select count(*)::int from public.rent_payments where recurring_rental_id = 'd4300000-0000-0000-0000-0000000000d1')
    + (select count(*)::int from public.recurring_rental_cancellations
       where recurring_rental_id = 'd4300000-0000-0000-0000-0000000000d1'),
  3,
  'the refused delete keeps the repeating rental, its payment and its cancelled date'
);
delete from public.rent_payments where recurring_rental_id = 'd4300000-0000-0000-0000-0000000000d1';
delete from public.recurring_rentals where id = 'd4300000-0000-0000-0000-0000000000d1';
select is(
  (select count(*)::int from public.recurring_rentals where id = 'd4300000-0000-0000-0000-0000000000d1')
    + (select count(*)::int from public.recurring_rental_cancellations
       where recurring_rental_id = 'd4300000-0000-0000-0000-0000000000d1'),
  0,
  'a repeating rental without payments is deleted with its cancelled dates'
);
select throws_ok(
  $$delete from public.renters where id = 'd4200000-0000-0000-0000-0000000000a1'$$,
  '23503', null, 'a renter with a repeating rental cannot be deleted'
);
select is(
  (select count(*)::int from public.recurring_rentals where id::text like 'd4300000-%')
    + (select count(*)::int from public.recurring_rental_cancellations where recurring_rental_id::text like 'd4300000-%')
    + (select count(*)::int from public.rent_payments where recurring_rental_id::text like 'd4300000-%'),
  22 + 3 + 1,
  'an admin reads repeating rentals, their cancelled dates and payments'
);

reset role;

-- ---- the public view (S9): five columns, never a cancelled rental or date, only the window ----
select is(
  (select string_agg(attname::text, ',' order by attnum) from pg_attribute
   where attrelid = 'public.rental_blocks'::regclass and attnum > 0 and not attisdropped),
  'room_id,date,starts_at,ends_at,title',
  'rental_blocks exposes exactly room_id, date, starts_at, ends_at and title'
);

set local role anon;
set local request.jwt.claims to '{"role":"anon"}';

select throws_ok($$select 1 from public.rentals$$, '42501', null, 'anon cannot read rentals');
select throws_ok($$select 1 from public.recurring_rentals$$, '42501', null, 'anon cannot read repeating rentals');
select throws_ok(
  $$select 1 from public.recurring_rental_cancellations$$, '42501', null, 'anon cannot read cancelled dates of repeating rentals'
);
select throws_ok($$select 1 from public.rent_payments$$, '42501', null, 'anon cannot read rent payments');
select lives_ok($$select * from public.rental_blocks$$, 'anon reads rental_blocks');
select throws_ok(
  $$select renter_id from public.rental_blocks$$, '42703', null, 'rental_blocks has no renter column'
);
select results_eq(
  $$select date from public.rental_blocks where room_id = 'rb-room' and starts_at = '08:00' order by date$$,
  $$select x from pg_temp.__today t, lateral (values (t.today + 2), (t.today + 4)) v (x) order by x$$,
  'a repeating rental shows only inside its dates, without its cancelled date'
);
select results_eq(
  $$select date from public.rental_blocks where room_id = 'rb-room' and starts_at = '09:00' order by date$$,
  $$select x from pg_temp.__today t, lateral (values (t.today - 1), (t.today)) v (x) order by x$$,
  'a repeating rental cancelled from tomorrow shows no later date and none before the window'
);
select is(
  (select count(*)::int from public.rental_blocks where room_id = 'rb-room' and starts_at = '12:00' and title = 'Siempre'),
  10,
  'an open-ended repeating rental shows yesterday to eight days ahead and no more'
);
select is(
  (select count(*)::int from public.rental_blocks where room_id = 'rb-room' and starts_at = '14:00'),
  0,
  'a repeating rental cancelled before it starts shows nothing'
);
select results_eq(
  $$select title, starts_at from public.rental_blocks where room_id = 'rb-room' and starts_at in ('10:00', '11:00', '16:00')$$,
  $$values ('Uno'::text, '10:00'::time)$$,
  'a rental shows when active and inside the window; a cancelled one or one outside shows nothing'
);
select ok(
  (select bool_and(title is null) from public.rental_blocks where room_id = 'rb-room' and starts_at = '09:00'),
  'a block without an agreed text has a null title'
);
select is(
  (select count(*)::int from public.rental_blocks where room_id = 'rb-room'),
  2 + 2 + 10 + 1,
  'the view holds exactly the expected blocks for the room'
);
select ok(
  not (
    select bool_or(has_table_privilege('anon', t, 'INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER'))
    from unnest(array[
      'public.rental_blocks', 'public.rentals', 'public.recurring_rentals',
      'public.recurring_rental_cancellations', 'public.rent_payments'
    ]) as t
  ),
  'anon holds no write privilege on any rental table or the view'
);
select ok(
  not has_table_privilege('anon', 'public.rentals', 'SELECT')
  and not has_table_privilege('anon', 'public.recurring_rentals', 'SELECT')
  and not has_table_privilege('anon', 'public.recurring_rental_cancellations', 'SELECT'),
  'anon holds no read privilege on the tables behind the view'
);

reset role;

-- ---- authenticated, not an admin ----
set local role authenticated;
set local request.jwt.claims to '{"sub":"d4000000-0000-0000-0000-0000000000b1","role":"authenticated"}';

select is(
  (select count(*)::int from public.rentals)
    + (select count(*)::int from public.recurring_rentals)
    + (select count(*)::int from public.recurring_rental_cancellations)
    + (select count(*)::int from public.rent_payments),
  0,
  'a member reads no rental, repeating rental, cancelled date or payment'
);
select is(
  (select count(*)::int from public.rental_blocks where room_id = 'rb-room'),
  15,
  'a member reads the same rental blocks as anon'
);
select throws_ok(
  $$insert into public.recurring_rentals (room_id, renter_id, weekdays, starts_at, ends_at, starts_on)
    values ('rr-room-2', 'd4200000-0000-0000-0000-0000000000a1', '{0}', '16:00', '17:00', '2032-03-01')$$,
  '42501', null, 'a member cannot add a repeating rental'
);
select throws_ok(
  $$insert into public.recurring_rental_cancellations (recurring_rental_id, date)
    values ('d4300000-0000-0000-0000-000000000001', '2032-03-31')$$,
  '42501', null, 'a member cannot cancel a date of a repeating rental'
);
select throws_ok(
  $$insert into public.rent_payments (recurring_rental_id, month, amount, method, paid_on)
    values ('d4300000-0000-0000-0000-000000000001', '2032-03-01', 1, 'cash', '2032-03-01')$$,
  '42501', null, 'a member cannot add a payment'
);
update public.recurring_rentals set monthly_rent = 1, public_title = 'Changed';
update public.rentals set public_title = 'Changed', cancelled_at = now();
delete from public.recurring_rental_cancellations;
delete from public.recurring_rentals;
delete from public.rentals;

reset role;

select ok(
  (select count(*) from public.recurring_rentals where id::text like 'd4300000-%' and public_title is distinct from 'Changed'
     and monthly_rent is null) = 22
  and (select count(*) from public.recurring_rental_cancellations where recurring_rental_id = 'd4300000-0000-0000-0000-000000000001') = 1
  and (select count(*) from public.rentals where room_id = 'rb-room' and public_title = 'Uno' and cancelled_at is null) = 1,
  'a member''s updates and deletes change nothing'
);

select * from finish();
rollback;
