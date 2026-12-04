-- Subscriptions (business model delivery 3, odd/tasks/business-model-d3-people
-- T3b: S4-S9, S11 and the payments side of S12). Proves
-- supabase/migrations/20261204120000_subscriptions.sql: packages, the classes
-- of a cycle and of a partial plan, the cycle the web offers, the admin's
-- subscription, the web request, the member's cancel, the admin's confirm and
-- reject, payments, who reads and who writes, the link and the deletion of a
-- person. The lock of cycles and courses is in course_cycles.test.sql.
--
-- Same conventions as people.test.sql: auth users inserted up front as
-- postgres; ids kept with set_config; no SAVEPOINT; the outer rollback undoes
-- everything. Every course here lives in its own room (sala-subs), so no
-- seeded rental can clash with it.
--
-- Fixed dates: the spec's examples, December 2026 and January 2027, with the
-- holidays of 8, 9 and 25 December. Salsa meets Monday and Wednesday, Bachata
-- Tuesday and Thursday, both at 19:00. The cycles the web requests are
-- relative to today in Lima, so those tests hold on any day:
--   X   one cycle, from today + 11 to today + 40 (not started), S/ 150;
--   V   one cycle from today - 10 to today + 10 (started) and the next one,
--       from today + 11 to today + 40, S/ 145;
--   NP  one cycle like X's, with no price.
-- X, V and NP meet every day (X at 23:00, V at 00:00, NP at 21:00).
begin;

select plan(145);

insert into auth.users (
  id, instance_id, aud, role, email, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at
) values
  ('dddd0000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
   'admin@subs.test', now(), '{"provider":"email","providers":["email"]}',
   '{"full_name":"Ada Admin","consent_version":"2026-01-01"}', now(), now()),
  ('dddd0000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
   'mia@subs.test', now(), '{"provider":"email","providers":["email"]}',
   '{"full_name":"Mia Member","consent_version":"2026-01-01"}', now(), now()),
  ('dddd0000-0000-0000-0000-0000000000b2', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
   'noe@subs.test', now(), '{"provider":"email","providers":["email"]}',
   '{"full_name":"Noe Member","consent_version":"2026-01-01"}', now(), now()),
  ('dddd0000-0000-0000-0000-0000000000b3', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
   'uri@subs.test', null, '{"provider":"email","providers":["email"]}',
   '{"full_name":"Uri Unconfirmed","consent_version":"2026-01-01"}', now(), now()),
  ('dddd0000-0000-0000-0000-0000000000b4', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
   'eva@subs.test', now(), '{"provider":"email","providers":["email"]}',
   '{"full_name":"Eva Expired","consent_version":"2026-01-01"}', now(), now());

update public.profiles set is_admin = true where id = 'dddd0000-0000-0000-0000-0000000000a1';

insert into public.people (id, first_name, last_name)
values ('dddd0000-0000-0000-0000-0000000000c1', 'Gael', 'Guest');

insert into public.rooms (id, name) values ('sala-subs', 'Sala Subs');
insert into public.genres (id, name) values ('subs-genre', 'Subs Genre');
insert into public.holidays (day, name)
values ('2026-12-08', 'Inmaculada Concepción'), ('2026-12-09', 'Batalla de Ayacucho'), ('2026-12-25', 'Navidad')
on conflict (day) do nothing;

insert into public.courses (id, genre_id, room_id, starts_on) values
  ('dddd0000-0000-0000-0000-000000000101', 'subs-genre', 'sala-subs', '2026-01-01'),
  ('dddd0000-0000-0000-0000-000000000102', 'subs-genre', 'sala-subs', '2026-01-01'),
  ('dddd0000-0000-0000-0000-000000000103', 'subs-genre', 'sala-subs', '2026-01-01'),
  ('dddd0000-0000-0000-0000-000000000104', 'subs-genre', 'sala-subs', '2026-01-01'),
  ('dddd0000-0000-0000-0000-000000000105', 'subs-genre', 'sala-subs', '2026-01-01'),
  ('dddd0000-0000-0000-0000-000000000106', 'subs-genre', 'sala-subs', '2026-01-01'),
  ('dddd0000-0000-0000-0000-000000000107', 'subs-genre', 'sala-subs', '2026-01-01'),
  ('dddd0000-0000-0000-0000-000000000108', 'subs-genre', 'sala-subs', '2026-01-01'),
  ('dddd0000-0000-0000-0000-000000000109', 'subs-genre', 'sala-subs', '2026-01-01'),
  ('dddd0000-0000-0000-0000-000000000110', 'subs-genre', 'sala-subs', '2026-01-01'),
  ('dddd0000-0000-0000-0000-000000000111', 'subs-genre', 'sala-subs', '2026-01-01');

-- LATE (110): one cycle from Monday 28 December 2026 to 31 January 2027, whose
-- first stretch (4 days) counts with January. XMAS (111): one from Friday 25
-- December, whose first stretch (7 days) stays December. Both meet Monday and
-- Wednesday at 19:00.
insert into public.course_cycles (id, course_id, starts_on, ends_on, monthly_price) values
  ('dddd0000-0000-0000-0000-000000000201', 'dddd0000-0000-0000-0000-000000000110', '2026-12-28', '2027-01-31', 170),
  ('dddd0000-0000-0000-0000-000000000211', 'dddd0000-0000-0000-0000-000000000111', '2026-12-25', '2027-01-31', 170);
insert into public.cycle_slots (cycle_id, weekday, starts_at, ends_at)
select c.id::uuid, w.weekday, '19:00'::time, '20:30'::time
from (values ('dddd0000-0000-0000-0000-000000000201'), ('dddd0000-0000-0000-0000-000000000211')) as c (id)
cross join (values (1), (3)) as w (weekday);
insert into public.packages (id, name, monthly_price) values
  ('dddd0000-0000-0000-0000-000000000301', 'Late + Bachata', 300),
  ('dddd0000-0000-0000-0000-000000000302', 'Xmas + Bachata', 300),
  ('dddd0000-0000-0000-0000-000000000303', 'Late + Xmas', 300);
insert into public.package_courses (package_id, course_id) values
  ('dddd0000-0000-0000-0000-000000000301', 'dddd0000-0000-0000-0000-000000000110'),
  ('dddd0000-0000-0000-0000-000000000301', 'dddd0000-0000-0000-0000-000000000102'),
  ('dddd0000-0000-0000-0000-000000000302', 'dddd0000-0000-0000-0000-000000000111'),
  ('dddd0000-0000-0000-0000-000000000302', 'dddd0000-0000-0000-0000-000000000102'),
  ('dddd0000-0000-0000-0000-000000000303', 'dddd0000-0000-0000-0000-000000000110'),
  ('dddd0000-0000-0000-0000-000000000303', 'dddd0000-0000-0000-0000-000000000111');

insert into public.course_cycles (id, course_id, starts_on, ends_on, monthly_price) values
  ('dddd0000-0000-0000-0000-000000000111', 'dddd0000-0000-0000-0000-000000000101', '2026-12-01', '2026-12-31', 160),
  ('dddd0000-0000-0000-0000-000000000112', 'dddd0000-0000-0000-0000-000000000101', '2027-01-01', '2027-01-31', 160),
  ('dddd0000-0000-0000-0000-000000000121', 'dddd0000-0000-0000-0000-000000000102', '2026-12-01', '2026-12-31', 180),
  ('dddd0000-0000-0000-0000-000000000122', 'dddd0000-0000-0000-0000-000000000102', '2027-01-01', '2027-01-31', 185),
  ('dddd0000-0000-0000-0000-000000000131', 'dddd0000-0000-0000-0000-000000000103', '2026-12-01', null, 100),
  ('dddd0000-0000-0000-0000-000000000141', 'dddd0000-0000-0000-0000-000000000104',
   private.lima_today () + 11, private.lima_today () + 40, 150),
  ('dddd0000-0000-0000-0000-000000000151', 'dddd0000-0000-0000-0000-000000000105',
   private.lima_today () - 10, private.lima_today () + 10, 140),
  ('dddd0000-0000-0000-0000-000000000152', 'dddd0000-0000-0000-0000-000000000105',
   private.lima_today () + 11, private.lima_today () + 40, 145),
  ('dddd0000-0000-0000-0000-000000000161', 'dddd0000-0000-0000-0000-000000000106',
   private.lima_today () + 11, private.lima_today () + 40, null),
  -- PAST: only a cycle that is over (its last class ended 20 days ago).
  ('dddd0000-0000-0000-0000-000000000171', 'dddd0000-0000-0000-0000-000000000107',
   private.lima_today () - 40, private.lima_today () - 20, 90),
  -- GONE and MOVED: an ended cycle each, the first to be deleted, the second
  -- to have its end moved into the future.
  ('dddd0000-0000-0000-0000-000000000181', 'dddd0000-0000-0000-0000-000000000108',
   private.lima_today () - 40, private.lima_today () - 20, 90),
  ('dddd0000-0000-0000-0000-000000000191', 'dddd0000-0000-0000-0000-000000000109',
   private.lima_today () - 40, private.lima_today () - 20, 90);

insert into public.cycle_slots (cycle_id, weekday, starts_at, ends_at)
select c.id::uuid, w.weekday, '19:00'::time, '20:30'::time
from (values ('dddd0000-0000-0000-0000-000000000111'), ('dddd0000-0000-0000-0000-000000000112')) as c (id)
cross join (values (1), (3)) as w (weekday)
union all
select c.id::uuid, w.weekday, '19:00'::time, '20:30'::time
from (values ('dddd0000-0000-0000-0000-000000000121'), ('dddd0000-0000-0000-0000-000000000122')) as c (id)
cross join (values (2), (4)) as w (weekday)
union all
select 'dddd0000-0000-0000-0000-000000000131'::uuid, 5, '19:00'::time, '20:30'::time
union all
select c.id::uuid, w.weekday, c.starts_at::time, c.ends_at::time
from (
  values
    ('dddd0000-0000-0000-0000-000000000141', '23:00', '23:30'),
    ('dddd0000-0000-0000-0000-000000000151', '00:00', '00:30'),
    ('dddd0000-0000-0000-0000-000000000152', '00:00', '00:30'),
    ('dddd0000-0000-0000-0000-000000000161', '21:00', '21:30'),
    ('dddd0000-0000-0000-0000-000000000171', '00:00', '00:30'),
    ('dddd0000-0000-0000-0000-000000000181', '00:00', '00:30'),
    ('dddd0000-0000-0000-0000-000000000191', '00:00', '00:30')
) as c (id, starts_at, ends_at)
cross join generate_series(0, 6) as w (weekday);

-- Eva's web request for PAST's cycle, still pending after the cycle ended:
-- "Vencida" (written as postgres, as if made before the cycle started).
insert into public.subscriptions (id, person_id, origin, source, status, amount, created_at)
select 'dddd0000-0000-0000-0000-0000000000e1', pe.id, 'course', 'web', 'pending', 90, now() - interval '50 days'
from public.people pe where pe.profile_id = 'dddd0000-0000-0000-0000-0000000000b4';
insert into public.subscription_plans (subscription_id, course_id, cycle_id)
values ('dddd0000-0000-0000-0000-0000000000e1', 'dddd0000-0000-0000-0000-000000000107',
        'dddd0000-0000-0000-0000-000000000171');
-- Two more of Eva's expired requests: on GONE's cycle (e2) and MOVED's (e3).
insert into public.subscriptions (id, person_id, origin, source, status, amount, created_at)
select v.id::uuid, pe.id, 'course', 'web', 'pending', 90, now() - interval '50 days'
from (values ('dddd0000-0000-0000-0000-0000000000e2'), ('dddd0000-0000-0000-0000-0000000000e3')) as v (id)
cross join public.people pe
where pe.profile_id = 'dddd0000-0000-0000-0000-0000000000b4';
insert into public.subscription_plans (subscription_id, course_id, cycle_id)
values
  ('dddd0000-0000-0000-0000-0000000000e2', 'dddd0000-0000-0000-0000-000000000108',
   'dddd0000-0000-0000-0000-000000000181'),
  ('dddd0000-0000-0000-0000-0000000000e3', 'dddd0000-0000-0000-0000-000000000109',
   'dddd0000-0000-0000-0000-000000000191');

do $$
begin
  perform set_config('t.mia', (select id::text from public.people where profile_id = 'dddd0000-0000-0000-0000-0000000000b1'), true);
  perform set_config('t.noe', (select id::text from public.people where profile_id = 'dddd0000-0000-0000-0000-0000000000b2'), true);
  -- The first class of X's cycle (it meets every day; none of those days is a
  -- holiday in the fixtures unless the seed has one there: then the next day).
  perform set_config('t.x_first', (
    select min(d)::date::text from generate_series(private.lima_today () + 11, private.lima_today () + 40, interval '1 day') d
    where not exists (select 1 from public.holidays h where h.day = d::date)), true);
end;
$$;

-- ------------------------------------------------------------
-- 1. The classes of a cycle and of a plan: computed, holidays left out.
-- ------------------------------------------------------------
select is(
  (select array_agg(class_date order by class_date, starts_at)
   from private.cycle_classes ('dddd0000-0000-0000-0000-000000000111')),
  array['2026-12-02', '2026-12-07', '2026-12-14', '2026-12-16', '2026-12-21', '2026-12-23', '2026-12-28',
        '2026-12-30']::date[],
  'Salsa in December 2026 has 8 classes: the holiday of the 9th is not a class'
);
select is(
  (select count(*)::int from private.cycle_classes ('dddd0000-0000-0000-0000-000000000121')),
  9,
  'Bachata in December 2026 has 9 classes'
);
select is(
  (select array_agg(class_date order by class_date)
   from private.plan_classes ('dddd0000-0000-0000-0000-000000000111', '2026-12-02', 4)),
  array['2026-12-02', '2026-12-07', '2026-12-14', '2026-12-16']::date[],
  'a partial of 4 from the 2nd is the 2nd, 7th, 14th and 16th'
);
select is(
  (select array_agg(class_date order by class_date)
   from private.plan_classes ('dddd0000-0000-0000-0000-000000000111', '2026-12-07', 3)),
  array['2026-12-07', '2026-12-14', '2026-12-16']::date[],
  'a partial skips the holiday: 3 classes from the 7th end on the 16th'
);
select is(
  (select count(*)::int from private.plan_classes ('dddd0000-0000-0000-0000-000000000111', null, null)),
  8,
  'a full plan has every class of its cycle'
);
select is(
  (select count(*)::int from private.cycle_classes ('dddd0000-0000-0000-0000-000000000131')),
  0,
  'an open cycle has no classes to sell'
);

-- ------------------------------------------------------------
-- 2. The cycle the web offers (Lima time).
-- ------------------------------------------------------------
select is(
  private.offered_cycle ('dddd0000-0000-0000-0000-000000000102', '2026-12-01 18:00:00-05'),
  'dddd0000-0000-0000-0000-000000000121'::uuid,
  'before its first class starts, the cycle in course is offered'
);
select is(
  private.offered_cycle ('dddd0000-0000-0000-0000-000000000102', '2026-12-01 20:00:00-05'),
  'dddd0000-0000-0000-0000-000000000122'::uuid,
  'Bachata started on 1 December at 19:00: at 20:00 the web offers January'
);
select is(
  private.offered_cycle ('dddd0000-0000-0000-0000-000000000102', '2026-12-01 19:00:00-05'),
  'dddd0000-0000-0000-0000-000000000122'::uuid,
  'a cycle has started once the start time of its first class is reached'
);
select is(
  private.offered_cycle ('dddd0000-0000-0000-0000-000000000103', '2026-11-01 00:00:00-05'),
  null::uuid,
  'an open cycle is never offered'
);

-- ------------------------------------------------------------
-- 3. Packages.
-- ------------------------------------------------------------
set local role authenticated;
set local request.jwt.claims to '{"sub":"dddd0000-0000-0000-0000-0000000000a1","role":"authenticated"}';

do $$
begin
  perform set_config('t.pack_sb', public.admin_save_package(
    null, '  Salsa + Bachata ', 300,
    array['dddd0000-0000-0000-0000-000000000101', 'dddd0000-0000-0000-0000-000000000102']::uuid[])::text, true);
  perform set_config('t.pack_xv', public.admin_save_package(
    null, 'X + V', 250,
    array['dddd0000-0000-0000-0000-000000000104', 'dddd0000-0000-0000-0000-000000000105']::uuid[])::text, true);
  -- PAST has only a cycle that is over: this package is never offered.
  perform set_config('t.pack_past', public.admin_save_package(
    null, 'X + Past', 200,
    array['dddd0000-0000-0000-0000-000000000104', 'dddd0000-0000-0000-0000-000000000107']::uuid[])::text, true);
  -- OPEN and NP have no subscriptions: only this package holds them.
  perform set_config('t.pack_on', public.admin_save_package(
    null, 'Open + NP', 120,
    array['dddd0000-0000-0000-0000-000000000103', 'dddd0000-0000-0000-0000-000000000106']::uuid[])::text, true);
end;
$$;

select results_eq(
  $$select name, monthly_price from public.packages where id = current_setting('t.pack_sb')::uuid$$,
  $$values ('Salsa + Bachata'::text, 300.00::numeric)$$,
  'the admin creates a package with a trimmed name and a monthly price'
);
select set_eq(
  $$select course_id from public.package_courses where package_id = current_setting('t.pack_sb')::uuid$$,
  array['dddd0000-0000-0000-0000-000000000101', 'dddd0000-0000-0000-0000-000000000102']::uuid[],
  'the package holds its courses'
);
select throws_ok(
  $$select public.admin_save_package(null, 'Solo', 100, array['dddd0000-0000-0000-0000-000000000101']::uuid[])$$,
  '22023', null,
  'a package needs two or more courses'
);
select throws_ok(
  $$select public.admin_save_package(null, 'Dos veces', 100,
      array['dddd0000-0000-0000-0000-000000000101', 'dddd0000-0000-0000-0000-000000000101']::uuid[])$$,
  '22023', null,
  'the same course twice is one course'
);
select throws_ok(
  $$select public.admin_save_package(null, 'Gratis', -1,
      array['dddd0000-0000-0000-0000-000000000101', 'dddd0000-0000-0000-0000-000000000102']::uuid[])$$,
  '22023', null,
  'a package has a monthly price of zero or more'
);
select throws_ok(
  $$select public.admin_save_package(null, '  ', 100,
      array['dddd0000-0000-0000-0000-000000000101', 'dddd0000-0000-0000-0000-000000000102']::uuid[])$$,
  '22023', null,
  'a package has a name'
);
select lives_ok(
  $$select public.admin_save_package(current_setting('t.pack_sb')::uuid, 'Salsa y Bachata', 320,
      array['dddd0000-0000-0000-0000-000000000101', 'dddd0000-0000-0000-0000-000000000102']::uuid[])$$,
  'the admin edits a package'
);
select is(
  (select name from public.packages where id = current_setting('t.pack_sb')::uuid),
  'Salsa y Bachata',
  'the edit is stored'
);
select throws_ok(
  $$select public.admin_save_package('00000000-0000-0000-0000-000000000000', 'Nada', 100,
      array['dddd0000-0000-0000-0000-000000000101', 'dddd0000-0000-0000-0000-000000000102']::uuid[])$$,
  'P0002', null,
  'an unknown package cannot be edited'
);

do $$
begin
  perform set_config('t.pack_tmp', public.admin_save_package(
    null, 'Temporal', 10,
    array['dddd0000-0000-0000-0000-000000000101', 'dddd0000-0000-0000-0000-000000000103']::uuid[])::text, true);
end;
$$;

select lives_ok(
  $$select public.admin_delete_package(current_setting('t.pack_tmp')::uuid)$$,
  'the admin deletes a package without subscriptions'
);
select is(
  (select count(*)::int from public.package_courses where package_id = current_setting('t.pack_tmp')::uuid),
  0,
  'its courses go with it'
);
select throws_ok(
  $$select public.admin_delete_package(current_setting('t.pack_tmp')::uuid)$$,
  'P0002', null,
  'an unknown package cannot be deleted'
);
select throws_ok(
  $$delete from public.courses where id = 'dddd0000-0000-0000-0000-000000000103'$$,
  '23503', 'the course is in 1 packages',
  'a course in a package cannot be deleted, with a reason the screen can say'
);

reset role;

-- ------------------------------------------------------------
-- 4. The admin's subscription: confirmed at once, with its plans and an
--    optional first payment.
-- ------------------------------------------------------------
set local role authenticated;
set local request.jwt.claims to '{"sub":"dddd0000-0000-0000-0000-0000000000a1","role":"authenticated"}';

do $$
begin
  perform set_config('t.gael_full', public.admin_create_subscription(
    'dddd0000-0000-0000-0000-0000000000c1', 'course', null,
    '[{"cycle_id":"dddd0000-0000-0000-0000-000000000111"}]',
    null, 100, 'cash', '2026-12-01')::text, true);
  perform set_config('t.gael_partial', public.admin_create_subscription(
    'dddd0000-0000-0000-0000-0000000000c1', 'course', null,
    '[{"cycle_id":"dddd0000-0000-0000-0000-000000000112","first_class":"2027-01-04","class_count":4}]',
    80)::text, true);
  perform set_config('t.gael_package', public.admin_create_subscription(
    'dddd0000-0000-0000-0000-0000000000c1', 'package', current_setting('t.pack_sb')::uuid,
    '[{"cycle_id":"dddd0000-0000-0000-0000-000000000111"},{"cycle_id":"dddd0000-0000-0000-0000-000000000121"}]')::text,
    true);
  perform set_config('t.gael_custom', public.admin_create_subscription(
    'dddd0000-0000-0000-0000-0000000000c1', 'custom', null,
    '[{"cycle_id":"dddd0000-0000-0000-0000-000000000112"},{"cycle_id":"dddd0000-0000-0000-0000-000000000122","first_class":"2027-01-05","class_count":2}]',
    210, 210, 'transfer', '2026-11-20')::text, true);
end;
$$;

select results_eq(
  $$select origin, package_id, source, status, amount, decided_by, decided_at = now()
    from public.subscriptions where id = current_setting('t.gael_full')::uuid$$,
  $$values ('course'::text, null::uuid, 'admin'::text, 'confirmed'::text, 160.00::numeric,
            'dddd0000-0000-0000-0000-0000000000a1'::uuid, true)$$,
  'a full plan of a course costs its cycle''s monthly price, confirmed by the admin now'
);
select results_eq(
  $$select cycle_id, course_id, first_class, class_count
    from public.subscription_plans where subscription_id = current_setting('t.gael_full')::uuid$$,
  $$values ('dddd0000-0000-0000-0000-000000000111'::uuid, 'dddd0000-0000-0000-0000-000000000101'::uuid,
            null::date, null::int)$$,
  'a full plan names its cycle and course and no first class'
);
select results_eq(
  $$select amount, method, paid_on, recorded_by from public.subscription_payments
    where subscription_id = current_setting('t.gael_full')::uuid$$,
  $$values (100.00::numeric, 'cash'::text, '2026-12-01'::date, 'dddd0000-0000-0000-0000-0000000000a1'::uuid)$$,
  'the first payment is recorded with its amount, method, date and who recorded it'
);
select results_eq(
  $$select s.amount, p.first_class, p.class_count from public.subscriptions s
    join public.subscription_plans p on p.subscription_id = s.id
    where s.id = current_setting('t.gael_partial')::uuid$$,
  $$values (80.00::numeric, '2027-01-04'::date, 4)$$,
  'a partial plan stores its first class, its number of classes and the amount the admin typed'
);
select is(
  (select amount from public.subscriptions where id = current_setting('t.gael_package')::uuid),
  320.00::numeric,
  'a package with every plan full costs the package''s monthly price'
);
select is(
  (select count(*)::int from public.subscription_plans where subscription_id = current_setting('t.gael_package')::uuid),
  2,
  'a package subscription has one plan per course'
);
select results_eq(
  $$select origin, amount, (select count(*)::int from public.subscription_plans p where p.subscription_id = s.id)
    from public.subscriptions s where s.id = current_setting('t.gael_custom')::uuid$$,
  $$values ('custom'::text, 210.00::numeric, 2)$$,
  'a "Paquete personalizado" holds its courses at the amount agreed'
);

select throws_ok(
  $$select public.admin_create_subscription('dddd0000-0000-0000-0000-0000000000c1', 'course', null,
      '[{"cycle_id":"dddd0000-0000-0000-0000-000000000111","first_class":"2026-12-02","class_count":4}]')$$,
  '22023', null,
  'a partial plan needs the amount the admin agreed'
);
select throws_ok(
  $$select public.admin_create_subscription('dddd0000-0000-0000-0000-0000000000c1', 'custom', null,
      '[{"cycle_id":"dddd0000-0000-0000-0000-000000000111"},{"cycle_id":"dddd0000-0000-0000-0000-000000000121"}]')$$,
  '22023', null,
  'a "Paquete personalizado" has no price: the amount is required'
);
select throws_ok(
  $$select public.admin_create_subscription('dddd0000-0000-0000-0000-0000000000c1', 'course', null,
      '[{"cycle_id":"dddd0000-0000-0000-0000-000000000111","first_class":"2026-12-09","class_count":2}]', 50)$$,
  '23514', null,
  'a partial cannot start on a holiday: it is not a class of the cycle'
);
select throws_ok(
  $$select public.admin_create_subscription('dddd0000-0000-0000-0000-0000000000c1', 'course', null,
      '[{"cycle_id":"dddd0000-0000-0000-0000-000000000111","first_class":"2026-12-28","class_count":3}]', 50)$$,
  '23514', null,
  'a partial cannot have more classes than the cycle has left'
);
select lives_ok(
  $$select public.admin_create_subscription('dddd0000-0000-0000-0000-0000000000c1', 'course', null,
      '[{"cycle_id":"dddd0000-0000-0000-0000-000000000111","first_class":"2026-12-28","class_count":2}]', 40)$$,
  'a partial may take every class left'
);
select throws_ok(
  $$select public.admin_create_subscription('dddd0000-0000-0000-0000-0000000000c1', 'course', null,
      '[{"cycle_id":"dddd0000-0000-0000-0000-000000000111","first_class":"2026-12-02","class_count":0}]', 50)$$,
  '23514', null,
  'a partial has at least one class'
);
select throws_ok(
  $$select public.admin_create_subscription('dddd0000-0000-0000-0000-0000000000c1', 'course', null,
      '[{"cycle_id":"dddd0000-0000-0000-0000-000000000111","first_class":"2026-12-02"}]', 50)$$,
  '22023', null,
  'a partial needs both its first class and its number of classes'
);
select throws_ok(
  $$select public.admin_create_subscription('dddd0000-0000-0000-0000-0000000000c1', 'course', null,
      '[{"cycle_id":"dddd0000-0000-0000-0000-000000000131"}]', 100)$$,
  '23514', null,
  'an open cycle cannot be sold'
);
select throws_ok(
  $$select public.admin_create_subscription('dddd0000-0000-0000-0000-0000000000c1', 'course', null,
      '[{"cycle_id":"00000000-0000-0000-0000-000000000000"}]', 100)$$,
  'P0002', null,
  'an unknown cycle is refused'
);
select throws_ok(
  $$select public.admin_create_subscription('00000000-0000-0000-0000-000000000000', 'course', null,
      '[{"cycle_id":"dddd0000-0000-0000-0000-000000000111"}]')$$,
  'P0002', null,
  'an unknown person is refused'
);
select throws_ok(
  $$select public.admin_create_subscription('dddd0000-0000-0000-0000-0000000000c1', 'course', null,
      '[{"cycle_id":"dddd0000-0000-0000-0000-000000000111"},{"cycle_id":"dddd0000-0000-0000-0000-000000000121"}]')$$,
  '22023', null,
  'a course subscription has one plan'
);
select throws_ok(
  $$select public.admin_create_subscription('dddd0000-0000-0000-0000-0000000000c1', 'package',
      current_setting('t.pack_sb')::uuid, '[{"cycle_id":"dddd0000-0000-0000-0000-000000000111"}]')$$,
  '22023', null,
  'a package subscription has a plan for each of the package''s courses'
);
select throws_ok(
  $$select public.admin_create_subscription('dddd0000-0000-0000-0000-0000000000c1', 'custom', null,
      '[{"cycle_id":"dddd0000-0000-0000-0000-000000000111"},{"cycle_id":"dddd0000-0000-0000-0000-000000000112"}]', 100)$$,
  '23505', null,
  'a subscription has one plan per course'
);
select throws_ok(
  $$select public.admin_create_subscription('dddd0000-0000-0000-0000-0000000000c1', 'compensation', null,
      '[{"cycle_id":"dddd0000-0000-0000-0000-000000000111"}]', 0)$$,
  '22023', null,
  'the origins of this delivery are a course, a package and a "Paquete personalizado"'
);
select throws_ok(
  $$select public.admin_create_subscription('dddd0000-0000-0000-0000-0000000000c1', 'course', null,
      '[{"cycle_id":"dddd0000-0000-0000-0000-000000000111"}]', null, 100, null, null)$$,
  '22023', null,
  'a payment needs its amount, method and date together'
);
select throws_ok(
  $$select public.admin_create_subscription('dddd0000-0000-0000-0000-0000000000c1', 'course', null,
      '[{"cycle_id":"dddd0000-0000-0000-0000-000000000111"}]', null, 100, 'bitcoin', '2026-12-01')$$,
  '22023', null,
  'a payment is in cash, by QR, by transfer or by card'
);
select throws_ok(
  $$select public.admin_create_subscription('dddd0000-0000-0000-0000-0000000000c1', 'course', null,
      '[{"cycle_id":"dddd0000-0000-0000-0000-000000000111"}]', null, 0, 'cash', '2026-12-01')$$,
  '22023', null,
  'a payment is more than zero'
);

reset role;

-- ------------------------------------------------------------
-- 5. The web request: the full cycle the web offers, pending.
-- ------------------------------------------------------------
set local role authenticated;
set local request.jwt.claims to '{"sub":"dddd0000-0000-0000-0000-0000000000b1","role":"authenticated"}';

do $$
begin
  perform set_config('t.mia_x', public.request_course_subscription('dddd0000-0000-0000-0000-000000000104')::text, true);
  perform set_config('t.mia_v', public.request_course_subscription('dddd0000-0000-0000-0000-000000000105')::text, true);
end;
$$;

select results_eq(
  $$select person_id, origin, source, status, amount, decided_at from public.subscriptions
    where id = current_setting('t.mia_x')::uuid$$,
  $$values (current_setting('t.mia')::uuid, 'course'::text, 'web'::text, 'pending'::text, 150.00::numeric, null::timestamptz)$$,
  'a member asks for a course: pending, from the web, at the cycle''s price'
);
select results_eq(
  $$select cycle_id, first_class, class_count from public.subscription_plans
    where subscription_id = current_setting('t.mia_x')::uuid$$,
  $$values ('dddd0000-0000-0000-0000-000000000141'::uuid, null::date, null::int)$$,
  'the request is the full cycle the web offers'
);
select results_eq(
  $$select p.cycle_id, s.amount from public.subscription_plans p join public.subscriptions s on s.id = p.subscription_id
    where s.id = current_setting('t.mia_v')::uuid$$,
  $$values ('dddd0000-0000-0000-0000-000000000152'::uuid, 145.00::numeric)$$,
  'a cycle in course that already started is not offered: the request gets the next one, at its price'
);
select throws_ok(
  $$select public.request_course_subscription('dddd0000-0000-0000-0000-000000000104')$$,
  '23505', null,
  'a second request for the same cycle is refused'
);
select throws_ok(
  $$select public.request_course_subscription('dddd0000-0000-0000-0000-000000000106')$$,
  '23514', null,
  'a cycle without a price cannot be requested'
);
select throws_ok(
  $$select public.request_course_subscription('dddd0000-0000-0000-0000-000000000103')$$,
  'P0002', null,
  'a course with nothing to offer cannot be requested'
);
select throws_ok(
  $$select public.admin_create_subscription('dddd0000-0000-0000-0000-0000000000c1', 'course', null,
      '[{"cycle_id":"dddd0000-0000-0000-0000-000000000111"}]')$$,
  '42501', null,
  'a member cannot create a subscription as the admin'
);

set local request.jwt.claims to '{"sub":"dddd0000-0000-0000-0000-0000000000a1","role":"authenticated"}';

select throws_ok(
  $$update public.course_cycles set monthly_price = 151 where id = 'dddd0000-0000-0000-0000-000000000141'$$,
  '23503', 'the cycle has 0 confirmed and 1 pending subscriptions',
  'a live pending request locks its cycle'
);

set local request.jwt.claims to '{"sub":"dddd0000-0000-0000-0000-0000000000b2","role":"authenticated"}';

do $$
begin
  perform set_config('t.noe_pack', public.request_package_subscription(current_setting('t.pack_xv')::uuid)::text, true);
end;
$$;

select results_eq(
  $$select origin, package_id, status, amount from public.subscriptions where id = current_setting('t.noe_pack')::uuid$$,
  $$values ('package'::text, current_setting('t.pack_xv')::uuid, 'pending'::text, 250.00::numeric)$$,
  'a member asks for a package: pending, at the package''s monthly price'
);
select set_eq(
  $$select cycle_id from public.subscription_plans where subscription_id = current_setting('t.noe_pack')::uuid$$,
  array['dddd0000-0000-0000-0000-000000000141', 'dddd0000-0000-0000-0000-000000000152']::uuid[],
  'a package request takes the month all its courses can be offered in, every plan full'
);
select throws_ok(
  $$select public.request_course_subscription('dddd0000-0000-0000-0000-000000000104')$$,
  '23505', null,
  'a request for a cycle the member''s package already holds is refused'
);
select throws_ok(
  $$select public.request_package_subscription('00000000-0000-0000-0000-000000000000')$$,
  'P0002', null,
  'an unknown package cannot be requested'
);
select throws_ok(
  $$select public.request_package_subscription(current_setting('t.pack_past')::uuid)$$,
  'P0002', null,
  'a package with a course whose cycles are all over is not offered'
);

-- The package's price changes after the request: the request keeps its own.
set local request.jwt.claims to '{"sub":"dddd0000-0000-0000-0000-0000000000a1","role":"authenticated"}';

select lives_ok(
  $$select public.admin_save_package(current_setting('t.pack_xv')::uuid, 'X + V', 270,
      array['dddd0000-0000-0000-0000-000000000104', 'dddd0000-0000-0000-0000-000000000105']::uuid[])$$,
  'the admin raises a package''s price after a request'
);
select is(
  (select amount from public.subscriptions where id = current_setting('t.noe_pack')::uuid),
  250.00::numeric,
  'the pending request keeps the price it was made at'
);

set local request.jwt.claims to '{"sub":"dddd0000-0000-0000-0000-0000000000b3","role":"authenticated"}';

select throws_ok(
  $$select public.request_course_subscription('dddd0000-0000-0000-0000-000000000104')$$,
  'P0002', null,
  'an account without a person cannot request'
);

set local request.jwt.claims to '{"role":"authenticated"}';

select throws_ok(
  $$select public.request_course_subscription('dddd0000-0000-0000-0000-000000000104')$$,
  '42501', null,
  'a caller without an account cannot request'
);

reset role;
set local role anon;

select throws_ok(
  $$select public.request_course_subscription('dddd0000-0000-0000-0000-000000000104')$$,
  '42501', null,
  'anon cannot request'
);

reset role;

select set_eq(
  $$select cycle_id from private.offered_package_cycles (current_setting('t.pack_sb')::uuid, '2026-11-20 12:00:00-05')$$,
  array['dddd0000-0000-0000-0000-000000000111', 'dddd0000-0000-0000-0000-000000000121']::uuid[],
  'Salsa and Bachata are offered in December before either started'
);
select set_eq(
  $$select cycle_id from private.offered_package_cycles (current_setting('t.pack_sb')::uuid, '2026-12-01 20:00:00-05')$$,
  array['dddd0000-0000-0000-0000-000000000112', 'dddd0000-0000-0000-0000-000000000122']::uuid[],
  'once Bachata''s December started, the package is offered in January, for both courses'
);

-- A cycle's month is the catalog's (monthRows.js): a first stretch shorter
-- than 7 days counts with the next month (owner: "Regla del catálogo").
select is(private.cycle_month ('2026-12-28', '2027-01-31'), '2027-01-01'::date, 'a cycle from 28 December to 31 January is January');
select is(private.cycle_month ('2026-12-01', '2026-12-31'), '2026-12-01'::date, 'a cycle from 1 to 31 December is December');
select is(private.cycle_month ('2026-12-25', '2027-01-31'), '2026-12-01'::date, 'a first stretch of 7 days stays in its own month');
select is(
  private.cycle_month ('2026-12-28', '2027-01-03'),
  '2026-12-01'::date,
  'when both stretches are short, the one with more days names the cycle'
);
select set_eq(
  $$select cycle_id from private.offered_package_cycles ('dddd0000-0000-0000-0000-000000000301', '2026-11-20 12:00:00-05')$$,
  array['dddd0000-0000-0000-0000-000000000201', 'dddd0000-0000-0000-0000-000000000122']::uuid[],
  'a course starting on 28 December goes with Bachata''s January: the package is offered for January'
);
select set_eq(
  $$select cycle_id from private.offered_package_cycles ('dddd0000-0000-0000-0000-000000000302', '2026-11-20 12:00:00-05')$$,
  array['dddd0000-0000-0000-0000-000000000211', 'dddd0000-0000-0000-0000-000000000121']::uuid[],
  'a course starting on 25 December (7 days of December) goes with Bachata''s December'
);
select is_empty(
  $$select * from private.offered_package_cycles ('dddd0000-0000-0000-0000-000000000303', '2026-11-20 12:00:00-05')$$,
  'a package whose courses'' cycles count in different months is not offered'
);

-- A request's expiry is stored when it is made (the T3c correction): the end
-- of the last class of its cycle in Lima time, the latest over a package's.
select is(
  (select expires_at from public.subscriptions where id = current_setting('t.mia_x')::uuid),
  (select max((c.class_date + c.ends_at) at time zone 'America/Lima')
   from private.cycle_classes ('dddd0000-0000-0000-0000-000000000141') c),
  'a request expires at the end of the last class of its cycle'
);
select is(
  (select expires_at from public.subscriptions where id = current_setting('t.noe_pack')::uuid),
  (select max((c.class_date + c.ends_at) at time zone 'America/Lima')
   from public.subscription_plans p
   cross join lateral private.cycle_classes (p.cycle_id) c
   where p.subscription_id = current_setting('t.noe_pack')::uuid),
  'a package request expires at the end of the last class over all its cycles'
);

-- ------------------------------------------------------------
-- 6. Who reads what.
-- ------------------------------------------------------------
set local role anon;

select ok((select count(*) from public.packages) >= 2, 'anon reads the packages');
select ok((select count(*) from public.package_courses) >= 4, 'anon reads the courses of the packages');
select throws_ok($$select count(*) from public.subscriptions$$, '42501', null, 'anon cannot read subscriptions');
select throws_ok($$select count(*) from public.subscription_plans$$, '42501', null, 'anon cannot read plans');
select throws_ok($$select count(*) from public.subscription_payments$$, '42501', null, 'anon cannot read payments');
select throws_ok(
  $$select public.admin_save_package(null, 'A', 1, array['dddd0000-0000-0000-0000-000000000101', 'dddd0000-0000-0000-0000-000000000102']::uuid[])$$,
  '42501', null,
  'anon cannot save a package'
);

reset role;

set local role authenticated;
set local request.jwt.claims to '{"sub":"dddd0000-0000-0000-0000-0000000000b1","role":"authenticated"}';

select set_eq(
  $$select id from public.subscriptions$$,
  array[current_setting('t.mia_x')::uuid, current_setting('t.mia_v')::uuid],
  'a member reads only their own subscriptions'
);
select is(
  (select count(*)::int from public.subscription_plans),
  2,
  'a member reads only the plans of their own subscriptions'
);
select is((select count(*)::int from public.subscription_payments), 0, 'a member reads no one else''s payments');
select throws_ok(
  $$insert into public.subscriptions (person_id, origin, source, status, amount)
    values (current_setting('t.mia')::uuid, 'course', 'web', 'confirmed', 0)$$,
  '42501', null,
  'a member cannot write a subscription directly'
);
select throws_ok(
  $$update public.subscriptions set status = 'confirmed'$$,
  '42501', null,
  'a member cannot confirm their own request'
);
select throws_ok(
  $$update public.subscription_plans set class_count = 1$$,
  '42501', null,
  'a member cannot change a plan'
);
select throws_ok(
  $$insert into public.subscription_payments (subscription_id, amount, method, paid_on)
    values (current_setting('t.mia_x')::uuid, 1, 'cash', '2026-12-01')$$,
  '42501', null,
  'a member cannot record a payment'
);
select throws_ok(
  $$insert into public.packages (name, monthly_price) values ('P', 1)$$,
  '42501', null,
  'a member cannot write a package directly'
);
select throws_ok(
  $$select public.admin_confirm_subscription(current_setting('t.mia_x')::uuid, 150, 'cash', '2026-12-01')$$,
  '42501', null,
  'a member cannot confirm through the admin''s function'
);
select throws_ok(
  $$select * from public.admin_list_subscriptions()$$,
  '42501', null,
  'a member cannot list every subscription'
);

reset role;

-- ------------------------------------------------------------
-- 7. The member cancels their own pending request; nothing else.
-- ------------------------------------------------------------
set local role authenticated;
set local request.jwt.claims to '{"sub":"dddd0000-0000-0000-0000-0000000000b1","role":"authenticated"}';

select lives_ok(
  $$select public.cancel_my_subscription(current_setting('t.mia_v')::uuid)$$,
  'a member cancels their own pending request'
);
select results_eq(
  $$select status, decided_by, decided_at = now() from public.subscriptions where id = current_setting('t.mia_v')::uuid$$,
  $$values ('cancelled'::text, 'dddd0000-0000-0000-0000-0000000000b1'::uuid, true)$$,
  'the request is cancelled, by the member, now'
);
select throws_ok(
  $$select public.cancel_my_subscription(current_setting('t.mia_v')::uuid)$$,
  '23514', null,
  'only a pending request can be cancelled'
);
select throws_ok(
  $$select public.cancel_my_subscription(current_setting('t.noe_pack')::uuid)$$,
  'P0002', null,
  'a member cannot cancel someone else''s request'
);
select lives_ok(
  $$select public.request_course_subscription('dddd0000-0000-0000-0000-000000000105')$$,
  'a cancelled request does not stop a new one for the same cycle'
);

reset role;

do $$
begin
  perform set_config('t.mia_v2', (
    select s.id::text from public.subscriptions s
    where s.person_id = current_setting('t.mia')::uuid and s.status = 'pending'
      and s.id <> current_setting('t.mia_x')::uuid), true);
end;
$$;

-- ------------------------------------------------------------
-- 8. The admin confirms (with a payment, maybe a new plan) or rejects.
-- ------------------------------------------------------------
set local role authenticated;
set local request.jwt.claims to '{"sub":"dddd0000-0000-0000-0000-0000000000a1","role":"authenticated"}';

-- An expired request ("Vencida": pending, its cycle over) is not pending any
-- more for anyone (S8).
select throws_ok(
  $$select public.admin_confirm_subscription('dddd0000-0000-0000-0000-0000000000e1', 90, 'cash', '2026-12-02')$$,
  '23514', 'the request expired: its cycle is over',
  'an expired request cannot be confirmed'
);
select throws_ok(
  $$select public.admin_reject_subscription('dddd0000-0000-0000-0000-0000000000e1', 'tarde')$$,
  '23514', 'the request expired: its cycle is over',
  'an expired request cannot be rejected'
);

set local request.jwt.claims to '{"sub":"dddd0000-0000-0000-0000-0000000000b4","role":"authenticated"}';

select throws_ok(
  $$select public.cancel_my_subscription('dddd0000-0000-0000-0000-0000000000e1')$$,
  '23514', 'the request expired: its cycle is over',
  'an expired request cannot be cancelled by its member'
);

reset role;

select results_eq(
  $$select status, decided_at from public.subscriptions where id = 'dddd0000-0000-0000-0000-0000000000e1'$$,
  $$values ('pending'::text, null::timestamptz)$$,
  'the expired request stays as it was: pending in the table, "Vencida" on the screen'
);

set local role authenticated;
set local request.jwt.claims to '{"sub":"dddd0000-0000-0000-0000-0000000000a1","role":"authenticated"}';

-- An expired request can never leave pending, so it does not lock its cycle;
-- a confirmed subscription on a cycle that has ended still does.
select lives_ok(
  $$update public.course_cycles set monthly_price = 91 where id = 'dddd0000-0000-0000-0000-000000000171'$$,
  'an expired request does not lock its cycle'
);

do $$
begin
  perform public.admin_create_subscription(
    'dddd0000-0000-0000-0000-0000000000c1', 'course', null, '[{"cycle_id":"dddd0000-0000-0000-0000-000000000171"}]', 90);
end;
$$;

select throws_ok(
  $$update public.course_cycles set monthly_price = 92 where id = 'dddd0000-0000-0000-0000-000000000171'$$,
  '23503', 'the cycle has 1 confirmed and 0 pending subscriptions',
  'a confirmed subscription still locks a cycle that has ended'
);

-- The expiry does not depend on the cycle any more: Eva's expired requests on
-- GONE (e2) and MOVED (e3) stay expired when their cycles are deleted or
-- moved (T3c correction).
select lives_ok(
  $$delete from public.course_cycles where id = 'dddd0000-0000-0000-0000-000000000181'$$,
  'a cycle whose only request expired can be deleted'
);
select throws_ok(
  $$select public.admin_confirm_subscription('dddd0000-0000-0000-0000-0000000000e2', 90, 'cash', '2026-12-01')$$,
  '23514', 'the request expired: its cycle is over',
  'once its cycle is deleted, the expired request still cannot be confirmed'
);
select throws_ok(
  $$select public.admin_reject_subscription('dddd0000-0000-0000-0000-0000000000e2')$$,
  '23514', 'the request expired: its cycle is over',
  'nor rejected'
);
select lives_ok(
  $$update public.course_cycles set ends_on = (now() at time zone 'America/Lima')::date + 30
    where id = 'dddd0000-0000-0000-0000-000000000191'$$,
  'the end of an ended cycle whose only request expired can be moved into the future'
);
select throws_ok(
  $$select public.admin_confirm_subscription('dddd0000-0000-0000-0000-0000000000e3', 90, 'cash', '2026-12-01')$$,
  '23514', 'the request expired: its cycle is over',
  'moving its cycle''s end into the future does not revive an expired request'
);

set local request.jwt.claims to '{"sub":"dddd0000-0000-0000-0000-0000000000b4","role":"authenticated"}';

select throws_ok(
  $$select public.cancel_my_subscription('dddd0000-0000-0000-0000-0000000000e2')$$,
  '23514', 'the request expired: its cycle is over',
  'nor cancelled by its member once its cycle is gone'
);

reset role;

select ok(
  (select private.subscription_expired ('dddd0000-0000-0000-0000-0000000000e2', now()) and p.cycle_id is null
   from public.subscription_plans p where p.subscription_id = 'dddd0000-0000-0000-0000-0000000000e2'),
  'the request keeps its plan, with no cycle, and stays expired'
);

set local role authenticated;
set local request.jwt.claims to '{"sub":"dddd0000-0000-0000-0000-0000000000a1","role":"authenticated"}';

select lives_ok(
  $$select public.admin_confirm_subscription(current_setting('t.mia_x')::uuid, 100, 'qr', '2026-12-02')$$,
  'the admin confirms a request with its first payment'
);
select results_eq(
  $$select s.status, s.amount, s.decided_by, p.amount, p.method, p.paid_on
    from public.subscriptions s join public.subscription_payments p on p.subscription_id = s.id
    where s.id = current_setting('t.mia_x')::uuid$$,
  $$values ('confirmed'::text, 150.00::numeric, 'dddd0000-0000-0000-0000-0000000000a1'::uuid, 100.00::numeric,
            'qr'::text, '2026-12-02'::date)$$,
  'the confirmed request keeps its amount and holds the payment'
);
select throws_ok(
  $$select public.admin_confirm_subscription(current_setting('t.mia_x')::uuid, 50, 'cash', '2026-12-02')$$,
  '23514', null,
  'only a pending request can be confirmed'
);
select throws_ok(
  $$select public.admin_confirm_subscription(current_setting('t.noe_pack')::uuid, null, null, null)$$,
  '22023', null,
  'confirming records a payment'
);
select throws_ok(
  $$select public.admin_confirm_subscription(current_setting('t.noe_pack')::uuid, 100, 'card', '2026-12-02', null,
      jsonb_build_array(jsonb_build_object('cycle_id', 'dddd0000-0000-0000-0000-000000000141',
        'first_class', current_setting('t.x_first'), 'class_count', 5)))$$,
  '22023', null,
  'a request adjusted to a partial plan needs the amount agreed'
);
select lives_ok(
  $$select public.admin_confirm_subscription(current_setting('t.noe_pack')::uuid, 100, 'card', '2026-12-02', 200,
      jsonb_build_array(jsonb_build_object('cycle_id', 'dddd0000-0000-0000-0000-000000000141',
        'first_class', current_setting('t.x_first'), 'class_count', 5)))$$,
  'the admin confirms a request and adjusts one of its plans to a partial'
);
select results_eq(
  $$select s.status, s.amount, p.first_class, p.class_count
    from public.subscriptions s join public.subscription_plans p on p.subscription_id = s.id
    where s.id = current_setting('t.noe_pack')::uuid and p.cycle_id = 'dddd0000-0000-0000-0000-000000000141'$$,
  $$values ('confirmed'::text, 200.00::numeric, current_setting('t.x_first')::date, 5)$$,
  'the plan becomes a partial and the amount is the one agreed'
);
select is(
  (select string_agg(coalesce(p.first_class::text || 'x' || p.class_count, 'full'), ',' order by p.course_id)
   from public.subscription_plans p where p.subscription_id = current_setting('t.noe_pack')::uuid),
  current_setting('t.x_first') || 'x5,full',
  'the plan not named in the confirm stays full'
);
select throws_ok(
  $$select public.admin_confirm_subscription(current_setting('t.mia_v2')::uuid, 100, 'cash', '2026-12-02', 100,
      '[{"cycle_id":"dddd0000-0000-0000-0000-000000000141","first_class":null,"class_count":null}]')$$,
  '22023', null,
  'a confirm can only adjust the request''s own plans'
);
select lives_ok(
  $$select public.admin_reject_subscription(current_setting('t.mia_v2')::uuid, E'  Sin cupo\t')$$,
  'the admin rejects a request with a reason'
);
select results_eq(
  $$select status, rejection_reason, decided_by from public.subscriptions where id = current_setting('t.mia_v2')::uuid$$,
  $$values ('rejected'::text, 'Sin cupo'::text, 'dddd0000-0000-0000-0000-0000000000a1'::uuid)$$,
  'the rejection keeps its trimmed reason and who decided'
);
select throws_ok(
  $$select public.admin_reject_subscription(current_setting('t.mia_v2')::uuid)$$,
  '23514', null,
  'only a pending request can be rejected'
);
select throws_ok(
  $$select public.admin_reject_subscription('00000000-0000-0000-0000-000000000000')$$,
  'P0002', null,
  'an unknown request cannot be rejected'
);
select lives_ok(
  $$select public.admin_record_payment(current_setting('t.mia_x')::uuid, 50, 'transfer', '2026-11-10')$$,
  'the admin records a second payment'
);
select throws_ok(
  $$select public.admin_record_payment(current_setting('t.mia_x')::uuid, 10, 'cash',
      (now() at time zone 'America/Lima')::date + 1)$$,
  '22023', null,
  'a payment cannot be dated after today in Lima'
);
select throws_ok(
  $$select public.admin_create_subscription('dddd0000-0000-0000-0000-0000000000c1', 'course', null,
      '[{"cycle_id":"dddd0000-0000-0000-0000-000000000111"}]', null, 10, 'cash',
      (now() at time zone 'America/Lima')::date + 1)$$,
  '22023', null,
  'nor the first payment of the admin''s subscription'
);
select is(
  (select sum(amount) from public.subscription_payments where subscription_id = current_setting('t.mia_x')::uuid),
  150.00::numeric,
  'several payments add up to the amount'
);
select throws_ok(
  $$select public.admin_record_payment(current_setting('t.mia_v2')::uuid, 50, 'cash', '2026-11-10')$$,
  '23514', null,
  'a payment needs a confirmed subscription'
);
select results_eq(
  $$select id, person_full_name, status, amount, paid_total from public.admin_list_subscriptions('confirmed', current_setting('t.mia')::uuid)$$,
  $$values (current_setting('t.mia_x')::uuid, 'Mia Member'::text, 'confirmed'::text, 150.00::numeric, 150.00::numeric)$$,
  'the admin lists subscriptions by state and person, with the name and what was paid'
);
select is(
  (select count(*)::int from public.admin_list_subscriptions('pending') where person_id in (current_setting('t.mia')::uuid, current_setting('t.noe')::uuid)),
  0,
  'nothing of Mia''s or Noe''s is pending any more'
);
select throws_ok(
  $$select public.admin_delete_package(current_setting('t.pack_sb')::uuid)$$,
  '23503', null,
  'a package with subscriptions cannot be deleted'
);

reset role;

set local role authenticated;
set local request.jwt.claims to '{"sub":"dddd0000-0000-0000-0000-0000000000b1","role":"authenticated"}';

select is(
  (select count(*)::int from public.subscription_payments),
  2,
  'a member reads the payments of their own subscriptions'
);

reset role;

-- ------------------------------------------------------------
-- 9. The link moves the subscriptions; deleting a person keeps them,
--    anonymized.
-- ------------------------------------------------------------
insert into public.people (id, first_name, last_name, email)
values ('dddd0000-0000-0000-0000-0000000000c2', 'Mia', 'Registrada', 'mia@subs.test');

set local role authenticated;
set local request.jwt.claims to '{"sub":"dddd0000-0000-0000-0000-0000000000a1","role":"authenticated"}';

select lives_ok(
  $$select public.admin_link_person('dddd0000-0000-0000-0000-0000000000c2', current_setting('t.mia')::uuid)$$,
  'the admin links a registered person to Mia''s account'
);

reset role;

select is(
  (select count(*)::int from public.subscriptions where person_id = 'dddd0000-0000-0000-0000-0000000000c2'),
  3,
  'the link moves the account''s subscriptions to the surviving person'
);
select is(
  (select count(*)::int from public.subscription_payments p join public.subscriptions s on s.id = p.subscription_id
   where s.person_id = 'dddd0000-0000-0000-0000-0000000000c2'),
  2,
  'their payments go with them'
);

set local role authenticated;
set local request.jwt.claims to '{"sub":"dddd0000-0000-0000-0000-0000000000a1","role":"authenticated"}';

select lives_ok(
  $$select public.admin_delete_person('dddd0000-0000-0000-0000-0000000000c1')$$,
  'the admin deletes a person with subscriptions and payments'
);

reset role;

select is(
  (select count(*)::int from public.subscriptions
   where id in (current_setting('t.gael_full')::uuid, current_setting('t.gael_custom')::uuid) and person_id is null),
  2,
  'the deleted person''s subscriptions stay, with no person'
);
select is(
  (select count(*)::int from public.subscription_payments
   where subscription_id in (current_setting('t.gael_full')::uuid, current_setting('t.gael_custom')::uuid)),
  2,
  'and so do their payments'
);

-- Mia deletes her account, and with it her person (c2, linked above): the
-- admin's reason for rejecting one of her requests was free text about her,
-- so it goes with her.
set local role authenticated;
set local request.jwt.claims to '{"sub":"dddd0000-0000-0000-0000-0000000000b1","role":"authenticated"}';

select lives_ok(
  $$select public.delete_my_account()$$,
  'a member whose request was rejected deletes their account'
);

reset role;

select results_eq(
  $$select person_id, status, rejection_reason from public.subscriptions where id = current_setting('t.mia_v2')::uuid$$,
  $$values (null::uuid, 'rejected'::text, null::text)$$,
  'deleting a person clears the rejection reason of their subscriptions'
);

set local role authenticated;
set local request.jwt.claims to '{"sub":"dddd0000-0000-0000-0000-0000000000b2","role":"authenticated"}';

select lives_ok($$select public.delete_my_account()$$, 'a member with a subscription deletes their account');

reset role;

select is(
  (select person_id from public.subscriptions where id = current_setting('t.noe_pack')::uuid),
  null::uuid,
  'the subscription of a deleted account stays, with no person'
);
select is(
  (select count(*)::int from public.subscription_payments where subscription_id = current_setting('t.noe_pack')::uuid),
  1,
  'and its payment stays'
);

-- The same when the auth user is deleted directly (a purge does that).
delete from auth.users where id = 'dddd0000-0000-0000-0000-0000000000b4';

select is(
  (select person_id from public.subscriptions where id = 'dddd0000-0000-0000-0000-0000000000e1'),
  null::uuid,
  'deleting the auth user directly leaves its subscription with no person'
);

set local role authenticated;
set local request.jwt.claims to '{"sub":"dddd0000-0000-0000-0000-0000000000a1","role":"authenticated"}';

select is(
  (select person_full_name from public.admin_list_subscriptions() where id = current_setting('t.noe_pack')::uuid),
  null::text,
  'the admin''s list shows no name for it'
);

reset role;

select * from finish();

rollback;
