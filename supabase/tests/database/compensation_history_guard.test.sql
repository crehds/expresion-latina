-- Compensation history guard (20261220120000_compensation_history_guard.sql;
-- odd/tasks/agreements-followups T1, S2): removing or replacing an agreement
-- refuses (23503) when its compensation subscription has absences, make-ups
-- or an agreement of its own; a plan with agreements cannot be deleted.
-- Course G (March 2031, Mondays 19:00): cancelled on 10 and 24 March. Plan PG
-- is a full plan of the member; each case records a compensation for the 10th.
begin;

select plan(19);

insert into auth.users (
  id, instance_id, aud, role, email, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at
) values (
  'e9000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-000000000000',
  'authenticated', 'authenticated', 'guard-admin@example.com', now(),
  '{"provider":"email","providers":["email"]}',
  '{"full_name":"Admin Guard","consent_version":"2026-01-01"}', now(), now()
);
update public.profiles set is_admin = true where id = 'e9000000-0000-0000-0000-0000000000a1';
insert into public.people (id, first_name, last_name) values
  ('e9000000-0000-0000-0000-0000000000c1', 'Gus', 'Guest');
insert into public.rooms (id, name) values ('guard-room', 'Guard Room');
insert into public.genres (id, name) values ('guard-genre', 'Guard Genre');
insert into public.teachers (id, name) values ('guard-teacher', 'Guard Teacher');
insert into public.courses (id, genre_id, teacher_id, room_id, starts_on) values
  ('e9100000-0000-0000-0000-0000000000a1', 'guard-genre', 'guard-teacher', 'guard-room', '2031-03-01');
insert into public.course_cycles (id, course_id, starts_on, ends_on) values
  ('e9110000-0000-0000-0000-0000000000a1', 'e9100000-0000-0000-0000-0000000000a1', '2031-03-01', '2031-03-31');
insert into public.cycle_slots (cycle_id, weekday, starts_at, ends_at) values
  ('e9110000-0000-0000-0000-0000000000a1', 1, '19:00', '20:30');
insert into public.subscriptions (id, person_id, origin, source, status, amount, decided_at) values
  ('e9200000-0000-0000-0000-000000000001', 'e9000000-0000-0000-0000-0000000000c1', 'course', 'admin', 'confirmed', 100, now());
insert into public.subscription_plans (id, subscription_id, course_id, cycle_id, first_class, class_count) values
  ('e9300000-0000-0000-0000-000000000001', 'e9200000-0000-0000-0000-000000000001',
   'e9100000-0000-0000-0000-0000000000a1', 'e9110000-0000-0000-0000-0000000000a1', null, null);
insert into public.class_cancellations (id, course_id, date, starts_at) values
  ('e9400000-0000-0000-0000-000000000010', 'e9100000-0000-0000-0000-0000000000a1', '2031-03-10', '19:00'),
  ('e9400000-0000-0000-0000-000000000024', 'e9100000-0000-0000-0000-0000000000a1', '2031-03-24', '19:00');

set local role authenticated;
set local request.jwt.claims to '{"sub":"e9000000-0000-0000-0000-0000000000a1","role":"authenticated"}';

-- ---- remove: each kind of history refuses, nothing is deleted ----
-- case 1: an absence
select set_config('t.ag', public.admin_record_agreement('e9400000-0000-0000-0000-000000000010',
  'e9300000-0000-0000-0000-000000000001', 'compensation',
  '{"cycle_id":"e9110000-0000-0000-0000-0000000000a1","first_class":"2031-03-03","class_count":4}')::text, true);
select set_config('t.comp', (select a.compensation_id::text from public.cancellation_agreements a
  where a.id = current_setting('t.ag')::uuid), true);
reset role;
insert into public.class_absences (id, plan_id, class_date, starts_at)
select 'e9500000-0000-0000-0000-000000000001', p.id, '2031-03-03', '19:00'
from public.subscription_plans p where p.subscription_id = current_setting('t.comp')::uuid;
set local role authenticated;
set local request.jwt.claims to '{"sub":"e9000000-0000-0000-0000-0000000000a1","role":"authenticated"}';
select throws_ok(
  $$select public.admin_remove_agreement(current_setting('t.ag')::uuid)$$,
  '23503', 'the compensation has absences, make-ups or agreements: remove them first',
  'remove is refused when the compensation has an absence'
);
select ok(
  exists (select 1 from public.cancellation_agreements a where a.id = current_setting('t.ag')::uuid)
  and exists (select 1 from public.subscriptions s where s.id = current_setting('t.comp')::uuid),
  'the agreement and its compensation stay after the refusal (absence)'
);
select throws_ok(
  $$select public.admin_record_agreement('e9400000-0000-0000-0000-000000000010',
      'e9300000-0000-0000-0000-000000000001', 'refund', null, 30, 'cash', '2031-03-12')$$,
  '23503', 'the compensation has absences, make-ups or agreements: remove them first',
  'replace is refused when the compensation has an absence'
);
select ok(
  exists (select 1 from public.cancellation_agreements a where a.id = current_setting('t.ag')::uuid and a.kind = 'compensation')
  and exists (select 1 from public.subscriptions s where s.id = current_setting('t.comp')::uuid),
  'the agreement and its compensation stay after the refused replace (absence)'
);

-- case 2: a make-up (its absence goes with it)
reset role;
insert into public.makeups (plan_id, missed_date, missed_starts_at, makeup_date, makeup_starts_at)
select p.id, '2031-03-03', '19:00', '2031-03-17', '19:00'
from public.subscription_plans p where p.subscription_id = current_setting('t.comp')::uuid;
set local role authenticated;
set local request.jwt.claims to '{"sub":"e9000000-0000-0000-0000-0000000000a1","role":"authenticated"}';
select throws_ok(
  $$select public.admin_remove_agreement(current_setting('t.ag')::uuid)$$,
  '23503', null, 'remove is refused when the compensation has a make-up'
);
select throws_ok(
  $$select public.admin_record_agreement('e9400000-0000-0000-0000-000000000010',
      'e9300000-0000-0000-0000-000000000001', 'refund', null, 30, 'cash', '2031-03-12')$$,
  '23503', null, 'replace is refused when the compensation has a make-up'
);
select ok(
  exists (select 1 from public.cancellation_agreements a where a.id = current_setting('t.ag')::uuid)
  and exists (select 1 from public.subscriptions s where s.id = current_setting('t.comp')::uuid),
  'the agreement and its compensation stay after the refusals (make-up)'
);
-- a make-up alone (no absence left) cannot exist; clear the history
reset role;
delete from public.makeups where plan_id in (select p.id from public.subscription_plans p where p.subscription_id = current_setting('t.comp')::uuid);
delete from public.class_absences where id = 'e9500000-0000-0000-0000-000000000001';

-- case 3: an agreement of its own (the 24th, on the compensation's plan)
set local role authenticated;
set local request.jwt.claims to '{"sub":"e9000000-0000-0000-0000-0000000000a1","role":"authenticated"}';
select set_config('t.nested', public.admin_record_agreement('e9400000-0000-0000-0000-000000000024',
  (select p.id from public.subscription_plans p where p.subscription_id = current_setting('t.comp')::uuid),
  'refund', null, 10, 'cash', '2031-03-26')::text, true);
select throws_ok(
  $$select public.admin_remove_agreement(current_setting('t.ag')::uuid)$$,
  '23503', null, 'remove is refused when the compensation has an agreement of its own'
);
select throws_ok(
  $$select public.admin_record_agreement('e9400000-0000-0000-0000-000000000010',
      'e9300000-0000-0000-0000-000000000001', 'refund', null, 30, 'cash', '2031-03-12')$$,
  '23503', null, 'replace is refused when the compensation has an agreement of its own'
);
select ok(
  exists (select 1 from public.cancellation_agreements a where a.id = current_setting('t.ag')::uuid)
  and exists (select 1 from public.cancellation_agreements a where a.id = current_setting('t.nested')::uuid)
  and exists (select 1 from public.subscriptions s where s.id = current_setting('t.comp')::uuid),
  'both agreements and the compensation stay after the refusals (nested)'
);

-- ---- deleting a subscription or a plan with agreements fails ----
reset role;
select throws_ok(
  $$delete from public.subscription_plans where id = 'e9300000-0000-0000-0000-000000000001'$$,
  '23503', null, 'a plan with agreements cannot be deleted'
);
select throws_ok(
  $$delete from public.subscriptions where id = 'e9200000-0000-0000-0000-000000000001'$$,
  '23503', null, 'a subscription whose plan has agreements cannot be deleted'
);

-- ---- no history: remove and replace work ----
delete from public.cancellation_agreements where id = current_setting('t.nested')::uuid;
set local role authenticated;
set local request.jwt.claims to '{"sub":"e9000000-0000-0000-0000-0000000000a1","role":"authenticated"}';
select lives_ok(
  $$select public.admin_remove_agreement(current_setting('t.ag')::uuid)$$,
  'remove works when the compensation has no history'
);
select ok(
  not exists (select 1 from public.cancellation_agreements a where a.id = current_setting('t.ag')::uuid)
  and not exists (select 1 from public.subscriptions s where s.id = current_setting('t.comp')::uuid),
  'remove deleted the agreement and its compensation'
);
select set_config('t.ag', public.admin_record_agreement('e9400000-0000-0000-0000-000000000010',
  'e9300000-0000-0000-0000-000000000001', 'compensation',
  '{"cycle_id":"e9110000-0000-0000-0000-0000000000a1","first_class":"2031-03-03","class_count":4}')::text, true);
select set_config('t.comp', (select a.compensation_id::text from public.cancellation_agreements a
  where a.id = current_setting('t.ag')::uuid), true);
select lives_ok(
  $$select public.admin_record_agreement('e9400000-0000-0000-0000-000000000010',
      'e9300000-0000-0000-0000-000000000001', 'refund', null, 30, 'cash', '2031-03-12')$$,
  'replace works when the compensation has no history'
);
select ok(
  not exists (select 1 from public.subscriptions s where s.id = current_setting('t.comp')::uuid)
  and (select count(*)::integer from public.cancellation_agreements a
       where a.plan_id = 'e9300000-0000-0000-0000-000000000001'
         and a.cancellation_id = 'e9400000-0000-0000-0000-000000000010') = 1,
  'replace deleted the old compensation and kept one agreement for the pair'
);
select ok(
  (select count(*)::integer from public.subscriptions s where s.person_id = 'e9000000-0000-0000-0000-0000000000c1') = 1,
  'no compensation subscription is left behind'
);
select is(
  (select c.confdeltype::text from pg_constraint c where c.conname = 'cancellation_agreements_plan_id_fkey'),
  'r', 'the plan foreign key restricts the delete'
);
select ok(
  has_function_privilege('authenticated', 'public.admin_remove_agreement(uuid)', 'EXECUTE'),
  'authenticated keeps execute on admin_remove_agreement'
);

select * from finish();
rollback;
