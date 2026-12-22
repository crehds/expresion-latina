-- The academy's single classes (20261209120000_single_classes.sql;
-- odd/tasks/business-model-d5-single-classes S7 S8 S9 S12, D2): the table, the
-- room clash both ways, the admin RPCs and the public view. The room is
-- sala-1; fixtures sit in March 2031, far from the seed. Roles are switched
-- with `set local role`; the outer rollback undoes everything.
begin;

select plan(52);

-- ---- fixtures (as postgres) ----
insert into auth.users (
  id, instance_id, aud, role, email, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at
) values
  (
    'd5000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-000000000000',
    'authenticated', 'authenticated', 'sc-admin@example.com', now(),
    '{"provider":"email","providers":["email"]}',
    '{"full_name":"Admin Single","consent_version":"2026-01-01"}', now(), now()
  ),
  (
    'd5000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-000000000000',
    'authenticated', 'authenticated', 'sc-member@example.com', now(),
    '{"provider":"email","providers":["email"]}',
    '{"full_name":"Member Single","consent_version":"2026-01-01"}', now(), now()
  );
update public.profiles set is_admin = true where id = 'd5000000-0000-0000-0000-0000000000a1';

insert into public.genres (id, name) values ('sc-genre', 'Salsa Test');
insert into public.teachers (id, name) values ('sc-teacher', 'Teacher Single');

-- Course: sala-1, March 2031, Mondays 19:00-20:30 (2031-03-03 is a Monday).
insert into public.courses (id, genre_id, room_id, level, starts_on) values
  ('d5100000-0000-0000-0000-0000000000a1', 'sc-genre', 'sala-1', 'Principiantes', '2031-03-01');
insert into public.course_cycles (id, course_id, starts_on, ends_on) values
  ('d5110000-0000-0000-0000-0000000000a1', 'd5100000-0000-0000-0000-0000000000a1', '2031-03-01', '2031-03-31');
insert into public.cycle_slots (cycle_id, weekday, starts_at, ends_at) values
  ('d5110000-0000-0000-0000-0000000000a1', 1, '19:00', '20:30');

insert into public.renters (id, name) values ('d5200000-0000-0000-0000-0000000000a1', 'Renter Single');
-- A one-off rental on Tuesday 2031-03-04 10:00-12:00.
insert into public.rentals (room_id, renter_id, date, starts_at, ends_at, rent)
values ('sala-1', 'd5200000-0000-0000-0000-0000000000a1', '2031-03-04', '10:00', '12:00', 80);
-- A repeating rental on Wednesdays 14:00-16:00 in March 2031.
insert into public.recurring_rentals (room_id, renter_id, weekdays, starts_at, ends_at, starts_on, ends_on)
values ('sala-1', 'd5200000-0000-0000-0000-0000000000a1', '{3}', '14:00', '16:00', '2031-03-01', '2031-03-31');

-- Two ended single classes (2020 and 2021), inserted directly as postgres.
insert into public.single_classes (id, name, genre_id, teacher_id, day, starts_at, ends_at, price, places)
values
  ('d5300000-0000-0000-0000-000000000001', 'Old 2020', 'sc-genre', 'sc-teacher', '2020-01-06', '10:00', '12:00', 20, 10),
  ('d5300000-0000-0000-0000-000000000002', 'Old 2021', 'sc-genre', 'sc-teacher', '2021-01-04', '10:00', '12:00', 20, 10);

select ok(
  (select relrowsecurity from pg_class where oid = 'public.single_classes'::regclass),
  'RLS is enabled on single_classes'
);

-- ---- not an admin ----
set local role authenticated;
set local request.jwt.claims to '{"sub":"d5000000-0000-0000-0000-0000000000b1","role":"authenticated"}';

select throws_ok(
  $$select public.admin_save_single_class(null, 'X', 'sc-genre', 'sc-teacher', '2031-03-10', '10:00', '12:00', 30, 10)$$,
  '42501', 'admin role required', 'a member cannot save a single class'
);
select throws_ok($$select * from public.admin_list_single_classes('upcoming')$$, '42501', 'admin role required',
  'a member cannot list single classes');
select throws_ok($$select * from public.admin_get_single_class('d5300000-0000-0000-0000-000000000001')$$,
  '42501', 'admin role required', 'a member cannot read a single class');
select throws_ok($$select * from public.admin_single_class_clashes('2031-03-10', '10:00', '12:00')$$,
  '42501', 'admin role required', 'a member cannot ask for clashes');
select throws_ok($$select * from public.single_classes$$, '42501', null, 'a member cannot read the table');

-- ---- anon ----
reset role;
set local role anon;
select throws_ok($$select * from public.single_classes$$, '42501', null, 'anon cannot read the table');
select throws_ok(
  $$select public.admin_save_single_class(null, 'X', 'sc-genre', 'sc-teacher', '2031-03-10', '10:00', '12:00', 30, 10)$$,
  '42501', null, 'anon cannot call the save RPC'
);

-- ---- admin ----
reset role;
set local role authenticated;
set local request.jwt.claims to '{"sub":"d5000000-0000-0000-0000-0000000000a1","role":"authenticated"}';

select throws_ok(
  $$insert into public.single_classes (name, genre_id, teacher_id, day, starts_at, ends_at, price, places)
    values ('Direct', 'sc-genre', 'sc-teacher', '2031-03-10', '10:00', '12:00', 30, 10)$$,
  '42501', null, 'even the admin cannot write the table directly'
);

create temp table made as
select public.admin_save_single_class(
  null, '  Taller de giros  ', 'sc-genre', 'sc-teacher', '2031-03-10', '10:00', '12:00', 35, 20
) as id;
grant select on made to public;

select is(
  (select (g.name, g.genre_name, g.teacher_name, g.day, g.starts_at, g.ends_at, g.price, g.places)::text
   from public.admin_get_single_class((select id from made)) g),
  '("Taller de giros","Salsa Test","Teacher Single",2031-03-10,10:00:00,12:00:00,35.00,20)',
  'a created class has a trimmed name and is read back with genre and teacher names'
);

select throws_ok(
  $$select public.admin_save_single_class(null, '   ', 'sc-genre', 'sc-teacher', '2031-03-11', '10:00', '12:00', 30, 10)$$,
  '22023', null, 'a single class needs a name'
);
select throws_ok(
  $$select public.admin_save_single_class(null, 'X', 'sc-genre', 'sc-teacher', '2031-03-11', '10:00', '12:00', 0, 10)$$,
  '22023', null, 'the price must be above zero'
);
select throws_ok(
  $$select public.admin_save_single_class(null, 'X', 'sc-genre', 'sc-teacher', '2031-03-11', '10:00', '12:00', 30, 0)$$,
  '22023', null, 'a class has at least one place'
);
select throws_ok(
  $$select public.admin_save_single_class(null, 'X', 'sc-genre', 'sc-teacher', '2031-03-11', '12:00', '10:00', 30, 10)$$,
  '22023', null, 'a class ends after it starts'
);
select throws_ok(
  $$select public.admin_save_single_class(null, 'X', 'sc-genre', 'sc-teacher', '2031-03-11', '07:00', '09:00', 30, 10)$$,
  '23514', null, 'a class stays inside the opening hours'
);
select throws_ok(
  $$select public.admin_save_single_class(null, 'X', 'nope', 'sc-teacher', '2031-03-11', '10:00', '12:00', 30, 10)$$,
  '22023', null, 'the genre must exist'
);
select throws_ok(
  $$select public.admin_save_single_class(null, 'X', 'sc-genre', 'nope', '2031-03-11', '10:00', '12:00', 30, 10)$$,
  '22023', null, 'the teacher must exist'
);

select lives_ok(
  $$select public.admin_save_single_class((select id from made), 'Taller de giros 2', 'sc-genre', 'sc-teacher',
    '2031-03-10', '10:00', '12:00', 40, 25)$$,
  'an upcoming class can be edited'
);
select is(
  (select (g.name, g.price, g.places)::text from public.admin_get_single_class((select id from made)) g),
  '("Taller de giros 2",40.00,25)', 'the edit is saved'
);
select throws_ok(
  $$select public.admin_save_single_class('d5300000-0000-0000-0000-000000000001', 'Edited', 'sc-genre', 'sc-teacher',
    '2031-03-11', '10:00', '12:00', 30, 10)$$,
  '23514', null, 'an ended class cannot be edited'
);
select throws_ok(
  $$select public.admin_save_single_class('d5300000-0000-0000-0000-00000000ffff', 'X', 'sc-genre', 'sc-teacher',
    '2031-03-11', '10:00', '12:00', 30, 10)$$,
  'P0002', null, 'editing a class that does not exist is refused'
);

select ok(
  exists (select 1 from public.admin_list_single_classes('upcoming') l where l.id = (select id from made))
  and not exists (select 1 from public.admin_list_single_classes('upcoming') l where l.name like 'Old %'),
  'upcoming lists the class that has not ended and no ended class'
);
select is(
  (select array_agg(l.name order by l.day desc) from public.admin_list_single_classes('past') l where l.name like 'Old %'),
  array['Old 2021', 'Old 2020'], 'past lists ended classes, newest first'
);
select ok(
  not exists (select 1 from public.admin_list_single_classes('past') l where l.id = (select id from made)),
  'past does not list an upcoming class'
);
select throws_ok($$select * from public.admin_get_single_class('d5300000-0000-0000-0000-00000000ffff')$$,
  'P0002', null, 'reading a class that does not exist is refused');
select throws_ok($$select * from public.admin_list_single_classes('all')$$, '22023', null, 'the view must be upcoming or past');

-- ---- room clash: a single class against the others ----
select throws_ok(
  $$select public.admin_save_single_class(null, 'X', 'sc-genre', 'sc-teacher', '2031-03-17', '20:00', '21:00', 30, 10)$$,
  '23P01', null, 'a single class may not overlap a course class'
);
select throws_ok(
  $$select public.admin_save_single_class(null, 'X', 'sc-genre', 'sc-teacher', '2031-03-04', '11:00', '13:00', 30, 10)$$,
  '23P01', null, 'a single class may not overlap a rental'
);
select throws_ok(
  $$select public.admin_save_single_class(null, 'X', 'sc-genre', 'sc-teacher', '2031-03-05', '15:00', '17:00', 30, 10)$$,
  '23P01', null, 'a single class may not overlap an occurrence of a repeating rental'
);
select throws_ok(
  $$select public.admin_save_single_class(null, 'X', 'sc-genre', 'sc-teacher', '2031-03-10', '11:00', '13:00', 30, 10)$$,
  '23P01', null, 'a single class may not overlap another single class'
);
select lives_ok(
  $$select public.admin_save_single_class(null, 'Next', 'sc-genre', 'sc-teacher', '2031-03-10', '12:00', '13:00', 30, 10)$$,
  'a class that starts when another ends is allowed'
);
select lives_ok(
  $$select public.admin_save_single_class(null, 'After class', 'sc-genre', 'sc-teacher', '2031-03-24', '20:30', '21:30', 30, 10)$$,
  'a class that starts when a course class ends is allowed'
);
select throws_ok(
  $$select public.admin_save_single_class((select id from made), 'Taller', 'sc-genre', 'sc-teacher',
    '2031-03-10', '11:30', '12:30', 40, 25)$$,
  '23P01', null, 'moving a class onto another is refused'
);

-- The clash list the create panel shows.
select is(
  (select array_agg(c.kind || '|' || c.label || '|' || c.starts_at || '|' || c.ends_at order by c.starts_at)
   from public.admin_single_class_clashes('2031-03-03', '18:00', '20:00') c),
  array['course|Salsa Test · Principiantes|19:00:00|20:30:00'],
  'the clash list names a course by genre and level'
);
select is(
  (select array_agg(c.kind || '|' || c.label order by c.starts_at)
   from public.admin_single_class_clashes('2031-03-04', '09:00', '11:00') c),
  array['rental|Alquiler'], 'the clash list names a rental neutrally'
);
select is(
  (select array_agg(c.kind || '|' || c.label order by c.starts_at)
   from public.admin_single_class_clashes('2031-03-05', '14:30', '15:00') c),
  array['rental|Alquiler'], 'the clash list includes an occurrence of a repeating rental'
);
select is(
  (select array_agg(c.kind || '|' || c.label order by c.starts_at)
   from public.admin_single_class_clashes('2031-03-10', '10:30', '11:00') c),
  array['single|Taller de giros 2'], 'the clash list names a single class'
);
select is(
  (select count(*) from public.admin_single_class_clashes('2031-03-10', '10:30', '11:00', (select id from made))),
  0::bigint, 'the clash list leaves out the class being edited'
);
select is(
  (select count(*) from public.admin_single_class_clashes('2031-03-12', '10:00', '12:00')),
  0::bigint, 'a free slot has no clash'
);

-- ---- the other direction, and the rules that must not change (as postgres) ----
reset role;

insert into public.holidays (day, name) values ('2031-03-17', 'Test holiday');
select throws_ok(
  $$insert into public.single_classes (name, genre_id, teacher_id, day, starts_at, ends_at, price, places)
    values ('On a holiday', 'sc-genre', 'sc-teacher', '2031-03-17', '19:00', '20:00', 30, 10)$$,
  '23P01', null, 'a holiday does not free the room'
);

insert into public.class_cancellations (course_id, date, starts_at)
values ('d5100000-0000-0000-0000-0000000000a1', '2031-03-24', '19:00');
select lives_ok(
  $$insert into public.single_classes (name, genre_id, teacher_id, day, starts_at, ends_at, price, places)
    values ('Cancelled slot', 'sc-genre', 'sc-teacher', '2031-03-24', '19:30', '20:00', 30, 10)$$,
  'a cancelled class date frees the room'
);

select throws_ok(
  $$insert into public.rentals (room_id, renter_id, date, starts_at, ends_at, rent)
    values ('sala-1', 'd5200000-0000-0000-0000-0000000000a1', '2031-03-10', '11:00', '12:30', 60)$$,
  '23P01', null, 'a rental may not overlap a single class'
);
select throws_ok(
  $$insert into public.recurring_rentals (room_id, renter_id, weekdays, starts_at, ends_at, starts_on, ends_on)
    values ('sala-1', 'd5200000-0000-0000-0000-0000000000a1', '{1}', '10:00', '11:00', '2031-03-01', '2031-03-31')$$,
  '23P01', null, 'a repeating rental may not overlap a single class'
);
select throws_ok(
  $$insert into public.cycle_slots (cycle_id, weekday, starts_at, ends_at)
    values ('d5110000-0000-0000-0000-0000000000a1', 1, '10:30', '11:30')$$,
  '23P01', null, 'a course slot may not overlap a single class'
);

-- Existing rules, unchanged.
select throws_ok(
  $$insert into public.rentals (room_id, renter_id, date, starts_at, ends_at, rent)
    values ('sala-1', 'd5200000-0000-0000-0000-0000000000a1', '2031-03-03', '19:30', '20:00', 60)$$,
  '23P01', null, 'a rental that overlaps a course class is still refused'
);
select throws_ok(
  $$insert into public.recurring_rentals (room_id, renter_id, weekdays, starts_at, ends_at, starts_on, ends_on)
    values ('sala-1', 'd5200000-0000-0000-0000-0000000000a1', '{3}', '15:00', '16:30', '2031-03-01', '2031-03-31')$$,
  '23P01', null, 'a repeating rental that overlaps another is still refused'
);
-- Fridays: course A gets a slot, then course B an overlapping one.
insert into public.cycle_slots (cycle_id, weekday, starts_at, ends_at)
values ('d5110000-0000-0000-0000-0000000000a1', 5, '08:00', '09:00');
insert into public.courses (id, genre_id, room_id, starts_on)
values ('d5100000-0000-0000-0000-0000000000b1', 'sc-genre', 'sala-1', '2031-03-01');
insert into public.course_cycles (id, course_id, starts_on, ends_on)
values ('d5110000-0000-0000-0000-0000000000b1', 'd5100000-0000-0000-0000-0000000000b1', '2031-03-01', '2031-03-31');
select lives_ok(
  $$insert into public.cycle_slots (cycle_id, weekday, starts_at, ends_at)
    values ('d5110000-0000-0000-0000-0000000000b1', 5, '08:30', '09:30')$$,
  'two course slots that overlap are still accepted'
);

-- A cancelled date of a repeating rental frees the room for a single class.
insert into public.recurring_rental_cancellations (recurring_rental_id, date, reason)
select id, '2031-03-05', 'Test' from public.recurring_rentals where weekdays = '{3}' and starts_on = '2031-03-01';
select lives_ok(
  $$insert into public.single_classes (name, genre_id, teacher_id, day, starts_at, ends_at, price, places)
    values ('On a cancelled date', 'sc-genre', 'sc-teacher', '2031-03-05', '15:00', '16:00', 30, 10)$$,
  'a cancelled date of a repeating rental frees the room'
);

-- ---- public view ----
set local role anon;
select ok(
  exists (select 1 from public.single_class_offers where id = (select id from made)),
  'anon reads a class that has not ended through the view'
);
select ok(
  not exists (select 1 from public.single_class_offers where name like 'Old %'),
  'an ended class is not in the view'
);
select is(
  (select (places, places_left)::text from public.single_class_offers where id = (select id from made)),
  '(25,25)', 'places left equal the places for now'
);
reset role;
select is(
  (select array_agg(column_name::text order by ordinal_position) from information_schema.columns
   where table_schema = 'public' and table_name = 'single_class_offers'),
  array['id', 'name', 'genre_id', 'teacher_id', 'day', 'starts_at', 'ends_at', 'price', 'places', 'places_left',
    'moved_from_day', 'moved_from_starts_at', 'moved_from_ends_at'],
  'the view exposes nothing about who created it or signed up'
);

select * from finish();
rollback;
