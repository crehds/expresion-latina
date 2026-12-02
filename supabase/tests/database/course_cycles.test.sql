-- Course cycles (20261201120000_course_cycles.sql): a cycle may be open, its
-- slots live on the cycle, and the two prices stay readable.
-- Fixtures are inserted as postgres; roles are switched with `set local role`.
begin;

select plan(38);

-- Without RLS the slot and cycle policies stop applying, and no other test notices.
select ok(
  (select relrowsecurity from pg_class where oid = 'public.cycle_slots'::regclass)
    and (select relrowsecurity from pg_class where oid = 'public.course_cycles'::regclass),
  'RLS is enabled on cycle_slots and course_cycles'
);

insert into auth.users (
  id, instance_id, aud, role, email, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at
) values (
  'c0000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-000000000000',
  'authenticated', 'authenticated', 'cyc-admin@example.com', now(),
  '{"provider":"email","providers":["email"]}',
  '{"full_name":"Admin Cycles","consent_version":"2026-01-01"}', now(), now()
);
update public.profiles set is_admin = true where id = 'c0000000-0000-0000-0000-0000000000a1';

insert into public.genres (id, name) values ('cyc-genre', 'Cyc Genre');
insert into public.courses (id, genre_id, room_id, starts_on, course_price)
values ('c1000000-0000-0000-0000-0000000000a1', 'cyc-genre', 'sala-1', '2026-12-01', 300);

-- ---- constraints (as postgres) ----
select lives_ok(
  $$insert into public.course_cycles (id, course_id, starts_on, ends_on, monthly_price)
    values ('c1100000-0000-0000-0000-0000000000a1', 'c1000000-0000-0000-0000-0000000000a1', '2026-12-01', null, 120)$$,
  'a cycle can be open (no end date)'
);

select throws_ok(
  $$insert into public.course_cycles (course_id, starts_on, ends_on)
    values ('c1000000-0000-0000-0000-0000000000a1', '2030-01-01', '2030-01-31')$$,
  '23P01',
  null,
  'an open cycle rejects any later cycle of the same course'
);

select throws_ok(
  $$insert into public.course_cycles (course_id, starts_on, ends_on)
    values ('c1000000-0000-0000-0000-0000000000a1', '2026-11-01', null)$$,
  '23P01',
  null,
  'an open cycle rejects an earlier open cycle that would overlap it'
);

select lives_ok(
  $$insert into public.course_cycles (course_id, starts_on, ends_on)
    values ('c1000000-0000-0000-0000-0000000000a1', '2026-10-01', '2026-11-30')$$,
  'a cycle that ends before the open cycle starts is allowed'
);

select throws_ok(
  $$insert into public.course_cycles (course_id, starts_on, ends_on)
    values ('c1000000-0000-0000-0000-0000000000a1', '2026-08-31', '2026-08-01')$$,
  '23514',
  null,
  'a closed cycle must end on or after it starts'
);

select throws_ok(
  $$insert into public.course_cycles (course_id, starts_on, monthly_price)
    values ('c1000000-0000-0000-0000-0000000000a1', '2026-01-01', -1)$$,
  '23514',
  null,
  'a monthly price cannot be negative'
);

select throws_ok(
  $$insert into public.cycle_slots (cycle_id, weekday, starts_at, ends_at)
    values ('c1100000-0000-0000-0000-0000000000a1', 2, '20:00', '19:00')$$,
  '23514',
  null,
  'a cycle slot must end after it starts'
);

select lives_ok(
  $$insert into public.cycle_slots (cycle_id, weekday, starts_at, ends_at)
    values ('c1100000-0000-0000-0000-0000000000a1', 2, '19:00', '20:30')$$,
  'a cycle slot can be added'
);

select throws_ok(
  $$insert into public.cycle_slots (cycle_id, weekday, starts_at, ends_at)
    values ('c1100000-0000-0000-0000-0000000000a1', 2, '19:00', '21:00')$$,
  '23505',
  null,
  'a cycle cannot have the same weekday and start time twice'
);

select ok(
  to_regclass('public.course_slots') is null
  and not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'courses' and column_name = 'monthly_price'
  ),
  'course_slots and courses.monthly_price are gone'
);

-- ---- anon: dates, slots and prices ----
set local role anon;
set local request.jwt.claims to '{"role":"anon"}';

select is(
  (select count(*)::int from public.course_cycles where course_id = 'c1000000-0000-0000-0000-0000000000a1'),
  2,
  'anon reads the cycle dates'
);

select is(
  (select count(*)::int from public.cycle_slots where cycle_id = 'c1100000-0000-0000-0000-0000000000a1'),
  1,
  'anon reads the cycle slots'
);

select is(
  (select monthly_price from public.course_cycles where id = 'c1100000-0000-0000-0000-0000000000a1'),
  120.00::numeric,
  'anon reads the cycle monthly price'
);

select is(
  (select course_price from public.courses where id = 'c1000000-0000-0000-0000-0000000000a1'),
  300.00::numeric,
  'anon reads the course price'
);

reset role;

-- ---- admin: full DML, prices readable ----
set local role authenticated;
set local request.jwt.claims to '{"sub":"c0000000-0000-0000-0000-0000000000a1","role":"authenticated"}';

select is(
  (select monthly_price from public.course_cycles where id = 'c1100000-0000-0000-0000-0000000000a1'),
  120.00::numeric,
  'an admin reads the cycle monthly price'
);

update public.course_cycles set ends_on = '2026-12-31', monthly_price = 130
where id = 'c1100000-0000-0000-0000-0000000000a1';
update public.courses set course_price = 350 where id = 'c1000000-0000-0000-0000-0000000000a1';
insert into public.cycle_slots (cycle_id, weekday, starts_at, ends_at)
values ('c1100000-0000-0000-0000-0000000000a1', 4, '19:00', '20:30');
delete from public.cycle_slots
where cycle_id = 'c1100000-0000-0000-0000-0000000000a1' and weekday = 2;

reset role;

select results_eq(
  $$select ends_on, monthly_price from public.course_cycles where id = 'c1100000-0000-0000-0000-0000000000a1'$$,
  $$values ('2026-12-31'::date, 130.00::numeric)$$,
  'an admin can close a cycle and change its price'
);

select is(
  (select course_price from public.courses where id = 'c1000000-0000-0000-0000-0000000000a1'),
  350.00::numeric,
  'an admin can change the course price'
);

select results_eq(
  $$select weekday from public.cycle_slots where cycle_id = 'c1100000-0000-0000-0000-0000000000a1'$$,
  $$values (4::smallint)$$,
  'an admin can add one cycle slot and delete another'
);

-- ---- the lock (20261204120000_subscriptions.sql, S9) ----
-- A confirmed subscription on the cycle, written as postgres.
insert into public.people (id, first_name, last_name)
values ('c0000000-0000-0000-0000-0000000000c1', 'Lock', 'Person');
insert into public.subscriptions (id, person_id, origin, source, status, amount, decided_at)
values ('c2000000-0000-0000-0000-0000000000a1', 'c0000000-0000-0000-0000-0000000000c1', 'course', 'admin',
        'confirmed', 130, now());
insert into public.subscription_plans (subscription_id, course_id, cycle_id)
values ('c2000000-0000-0000-0000-0000000000a1', 'c1000000-0000-0000-0000-0000000000a1',
        'c1100000-0000-0000-0000-0000000000a1');
-- A slot on the course's other, unsold cycle (October and November), on a
-- Sunday morning, which no seeded rental uses.
insert into public.cycle_slots (cycle_id, weekday, starts_at, ends_at)
select cc.id, 0, '08:00', '09:00'
from public.course_cycles cc
where cc.course_id = 'c1000000-0000-0000-0000-0000000000a1' and cc.starts_on = '2026-10-01';

set local role authenticated;

select throws_ok(
  $$update public.course_cycles set monthly_price = 140 where id = 'c1100000-0000-0000-0000-0000000000a1'$$,
  '23503', 'the cycle has 1 confirmed and 0 pending subscriptions',
  'a cycle with a confirmed subscription keeps its price'
);
select throws_ok(
  $$update public.course_cycles set ends_on = '2026-12-30' where id = 'c1100000-0000-0000-0000-0000000000a1'$$,
  '23503', null,
  'a cycle with a confirmed subscription keeps its dates'
);
select throws_ok(
  $$delete from public.course_cycles where id = 'c1100000-0000-0000-0000-0000000000a1'$$,
  '23503', null,
  'a cycle with a confirmed subscription cannot be deleted'
);
select throws_ok(
  $$insert into public.cycle_slots (cycle_id, weekday, starts_at, ends_at)
    values ('c1100000-0000-0000-0000-0000000000a1', 1, '08:00', '09:00')$$,
  '23503', null,
  'a cycle with a confirmed subscription gets no new slot'
);
select throws_ok(
  $$delete from public.cycle_slots where cycle_id = 'c1100000-0000-0000-0000-0000000000a1'$$,
  '23503', null,
  'a cycle with a confirmed subscription keeps its slots'
);
select throws_ok(
  $$delete from public.courses where id = 'c1000000-0000-0000-0000-0000000000a1'$$,
  '23503', 'the course has 1 subscriptions',
  'a course with subscriptions cannot be deleted'
);
select lives_ok(
  $$update public.course_cycles set monthly_price = monthly_price where id = 'c1100000-0000-0000-0000-0000000000a1'$$,
  'an update that changes nothing is allowed on a sold cycle'
);
select throws_ok(
  $$update public.course_cycles set ends_on = null where id = 'c1100000-0000-0000-0000-0000000000a1'$$,
  '23503', null,
  'a sold cycle cannot be opened (its end removed)'
);
select throws_ok(
  $$update public.cycle_slots set cycle_id = 'c1100000-0000-0000-0000-0000000000a1', weekday = 5
    where weekday = 0 and cycle_id = (
      select cc.id from public.course_cycles cc
      where cc.course_id = 'c1000000-0000-0000-0000-0000000000a1' and cc.starts_on = '2026-10-01')$$,
  '23503', null,
  'a slot of an unsold cycle cannot be moved into a sold one'
);

-- The person goes (as postgres: no client deletes people directly); the
-- subscription stays with no person and still locks its cycle.
reset role;
delete from public.people where id = 'c0000000-0000-0000-0000-0000000000c1';
set local role authenticated;

select throws_ok(
  $$update public.course_cycles set monthly_price = 1 where id = 'c1100000-0000-0000-0000-0000000000a1'$$,
  '23503', 'the cycle has 1 confirmed and 0 pending subscriptions',
  'the subscription of a deleted person still locks its cycle'
);

reset role;
update public.subscriptions set status = 'pending', decided_at = null, expires_at = now() + interval '30 days'
where id = 'c2000000-0000-0000-0000-0000000000a1';
set local role authenticated;

select throws_ok(
  $$update public.course_cycles set monthly_price = 140 where id = 'c1100000-0000-0000-0000-0000000000a1'$$,
  '23503', 'the cycle has 0 confirmed and 1 pending subscriptions',
  'a pending request locks the cycle too'
);

reset role;
update public.subscriptions set status = 'cancelled', decided_at = now() where id = 'c2000000-0000-0000-0000-0000000000a1';
set local role authenticated;

select lives_ok(
  $$update public.course_cycles set monthly_price = 140 where id = 'c1100000-0000-0000-0000-0000000000a1'$$,
  'a cancelled subscription does not lock its cycle'
);
select lives_ok(
  $$delete from public.cycle_slots where cycle_id = 'c1100000-0000-0000-0000-0000000000a1'$$,
  'nor its slots'
);
select lives_ok(
  $$delete from public.course_cycles where id = 'c1100000-0000-0000-0000-0000000000a1'$$,
  'a cycle whose subscriptions are all cancelled or rejected can be deleted'
);

reset role;

select results_eq(
  $$select course_id, cycle_id from public.subscription_plans where subscription_id = 'c2000000-0000-0000-0000-0000000000a1'$$,
  $$values ('c1000000-0000-0000-0000-0000000000a1'::uuid, null::uuid)$$,
  'the plan of a deleted cycle keeps its course and loses the cycle'
);

set local role authenticated;

select throws_ok(
  $$delete from public.courses where id = 'c1000000-0000-0000-0000-0000000000a1'$$,
  '23503', null,
  'a course keeps even a cancelled subscription: it cannot be deleted'
);

reset role;

-- What one session can pin of the lock against concurrent sales: every path
-- that writes a plan locks its cycle rows for share before reading them, and a
-- slot write locks its cycle row, so a catalog edit and a sale wait for each
-- other (seen with two sessions in the T3b correction).
select ok(
  coalesce(
    position('for share' in lower(pg_get_functiondef(to_regprocedure('private.lock_cycles_for_sale(uuid[])')))) > 0
    and position('lock_cycles_for_sale' in pg_get_functiondef(to_regprocedure('private.check_plan(uuid,date,integer)'))) > 0
    and position('lock_cycles_for_sale' in pg_get_functiondef(to_regprocedure('public.request_course_subscription(uuid)'))) > 0
    and position('lock_cycles_for_sale' in pg_get_functiondef(to_regprocedure('public.request_package_subscription(uuid)'))) > 0,
    false
  ),
  'every sale locks its cycles for share before it writes a plan'
);
select ok(
  coalesce(
    position('for no key update' in lower(pg_get_functiondef(to_regprocedure('private.lock_sold_cycle_slots()')))) > 0,
    false
  ),
  'a slot write locks its cycle row before it checks the cycle'
);
-- A write with several plans locks all their cycles at once, in id order (as
-- the slot trigger does), before it checks any plan: never one by one in the
-- order of the JSON, which could deadlock (40P01) against a slot write.
select ok(
  coalesce(
    position('lock_cycles_for_sale' in pg_get_functiondef(to_regprocedure('private.insert_plans(uuid,jsonb)')))
      between 1 and position('check_plan' in pg_get_functiondef(to_regprocedure('private.insert_plans(uuid,jsonb)'))) - 1
    and position('lock_cycles_for_sale' in pg_get_functiondef(to_regprocedure('public.admin_confirm_subscription(uuid,numeric,text,date,numeric,jsonb)')))
      between 1 and position('check_plan' in pg_get_functiondef(to_regprocedure('public.admin_confirm_subscription(uuid,numeric,text,date,numeric,jsonb)'))) - 1
    and position('order by cc.id' in pg_get_functiondef(to_regprocedure('private.lock_cycles_for_sale(uuid[])'))) > 0,
    false
  ),
  'a write with several plans locks all their cycles, sorted by id, before checking any'
);

select * from finish();
rollback;
