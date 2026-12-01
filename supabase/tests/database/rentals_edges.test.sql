-- Space rentals, edge cases the main suite leaves out (20261202120000_rentals.sql;
-- odd/tasks/business-model-d2-rentals S2 S6 S7, A2, contract L8): the closing
-- minute, holidays and the course's own end do not free the room, and every
-- way a class can move onto a rental (weekday, cycle, course) is refused.
-- Fixtures in two rooms of their own, March 2034 (2034-03-06 is a Monday).
begin;

select plan(13);

insert into auth.users (
  id, instance_id, aud, role, email, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at
) values (
  'd3000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-000000000000',
  'authenticated', 'authenticated', 'edge-admin@example.com', now(),
  '{"provider":"email","providers":["email"]}',
  '{"full_name":"Admin Edges","consent_version":"2026-01-01"}', now(), now()
);
update public.profiles set is_admin = true where id = 'd3000000-0000-0000-0000-0000000000a1';

insert into public.rooms (id, name) values ('edge-room', 'Edge Room'), ('edge-room-2', 'Edge Room 2');
insert into public.genres (id, name) values ('edge-genre', 'Edge Genre');
-- A: edge-room, the course itself ends 2034-03-02 but its cycle covers March; Mondays 19:00-20:30.
-- B: edge-room-2, March, Mondays 10:00-12:00. C: edge-room, no cycle.
insert into public.courses (id, genre_id, room_id, starts_on, ends_on) values
  ('d3100000-0000-0000-0000-0000000000a1', 'edge-genre', 'edge-room', '2034-03-01', '2034-03-02'),
  ('d3100000-0000-0000-0000-0000000000b1', 'edge-genre', 'edge-room-2', '2034-03-01', null),
  ('d3100000-0000-0000-0000-0000000000c1', 'edge-genre', 'edge-room', '2034-03-01', null);
insert into public.course_cycles (id, course_id, starts_on, ends_on) values
  ('d3110000-0000-0000-0000-0000000000a1', 'd3100000-0000-0000-0000-0000000000a1', '2034-03-01', '2034-03-31'),
  ('d3110000-0000-0000-0000-0000000000b1', 'd3100000-0000-0000-0000-0000000000b1', '2034-03-01', '2034-03-31');
insert into public.cycle_slots (id, cycle_id, weekday, starts_at, ends_at) values
  ('d3120000-0000-0000-0000-0000000000a1', 'd3110000-0000-0000-0000-0000000000a1', 1, '19:00', '20:30'),
  ('d3120000-0000-0000-0000-0000000000a2', 'd3110000-0000-0000-0000-0000000000a1', 2, '10:00', '12:00'),
  ('d3120000-0000-0000-0000-0000000000b1', 'd3110000-0000-0000-0000-0000000000b1', 1, '10:00', '12:00');
insert into public.renters (id, name) values ('d3200000-0000-0000-0000-0000000000a1', 'Edge Renter');
insert into public.holidays (day, name) values ('2034-03-13', 'Edge holiday') on conflict do nothing;
-- The rental every move below lands on: edge-room, Monday 2034-03-06, 10:00-12:00.
insert into public.rentals (room_id, renter_id, date, starts_at, ends_at, rent)
values ('edge-room', 'd3200000-0000-0000-0000-0000000000a1', '2034-03-06', '10:00', '12:00', 0);
insert into public.class_cancellations (id, course_id, date, starts_at)
values ('d3300000-0000-0000-0000-0000000000a1', 'd3100000-0000-0000-0000-0000000000a1', '2034-03-27', '19:00');

set local role authenticated;
set local request.jwt.claims to '{"sub":"d3000000-0000-0000-0000-0000000000a1","role":"authenticated"}';

select throws_ok(
  $$insert into public.rentals (room_id, renter_id, date, starts_at, ends_at, rent)
    values ('edge-room-2', 'd3200000-0000-0000-0000-0000000000a1', '2034-03-07', '22:00', '22:31', 0)$$,
  '23514', null, 'a rental may not end after 22:30 (S2)'
);
select throws_ok(
  $$insert into public.rentals (room_id, renter_id, date, starts_at, ends_at, rent)
    values ('edge-room-2', 'd3200000-0000-0000-0000-0000000000a1', '2034-03-07', '22:00', '24:00', 0)$$,
  '23514', null, 'a rental may not end at 24:00 (S2)'
);
select throws_ok(
  $$insert into public.rentals (room_id, renter_id, date, starts_at, ends_at, rent)
    values ('edge-room', 'd3200000-0000-0000-0000-0000000000a1', '2034-03-13', '19:00', '20:00', 0)$$,
  '23P01', null, 'a holiday does not free the room (L8)'
);
select throws_ok(
  $$insert into public.rentals (room_id, renter_id, date, starts_at, ends_at, rent)
    values ('edge-room', 'd3200000-0000-0000-0000-0000000000a1', '2034-03-20', '19:00', '20:00', 0)$$,
  '23P01', null, 'the course''s own end does not bound its cycle''s classes (L8)'
);
select throws_ok(
  $$update public.cycle_slots set weekday = 1 where id = 'd3120000-0000-0000-0000-0000000000a2'$$,
  '23P01', null, 'moving a slot to the rental''s weekday is refused (A2)'
);
select throws_ok(
  $$update public.cycle_slots set cycle_id = 'd3110000-0000-0000-0000-0000000000a1'
    where id = 'd3120000-0000-0000-0000-0000000000b1'$$,
  '23P01', null, 'moving a slot to a cycle in the rental''s room is refused (A2)'
);
select throws_ok(
  $$update public.course_cycles set course_id = 'd3100000-0000-0000-0000-0000000000c1'
    where id = 'd3110000-0000-0000-0000-0000000000b1'$$,
  '23P01', null, 'moving a cycle to a course in the rental''s room is refused (A2)'
);
select throws_ok(
  $$update public.class_cancellations set starts_at = '18:00' where id = 'd3300000-0000-0000-0000-0000000000a1'$$,
  '23514', null, 'a cancellation cannot be moved to a time with no class (S7)'
);
select lives_ok(
  $$update public.courses set room_id = room_id, note = 'edited'
    where id in ('d3100000-0000-0000-0000-0000000000a1', 'd3100000-0000-0000-0000-0000000000c1')$$,
  'saving a course without moving it still works next to a rental (admin editing)'
);

select lives_ok(
  $$insert into public.rentals (room_id, renter_id, date, starts_at, ends_at, rent)
    values ('edge-room', 'd3200000-0000-0000-0000-0000000000a1', '2034-04-03', '19:00', '20:00', 0)$$,
  'a rental on the class weekday after the cycle ends is allowed'
);
select throws_ok(
  $$update public.course_cycles set ends_on = null where id = 'd3110000-0000-0000-0000-0000000000a1'$$,
  '23P01', null, 'making a cycle open-ended over a booked rental is refused (A2)'
);

-- A cancelled rental occupies nothing, a class included (S10, clash case (a)).
select lives_ok(
  $$insert into public.rentals (room_id, renter_id, date, starts_at, ends_at, rent, cancelled_at)
    values ('edge-room', 'd3200000-0000-0000-0000-0000000000a1', '2034-03-06', '19:00', '20:00', 0, now())$$,
  'a cancelled rental may sit over class hours (S10)'
);
select throws_ok(
  $$update public.rentals set cancelled_at = null
    where room_id = 'edge-room' and date = '2034-03-06' and cancelled_at is not null$$,
  '23P01', null, 'restoring a cancelled rental over a class is refused (S10)'
);

select * from finish();
rollback;
