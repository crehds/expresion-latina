-- class_roster names an account only where private.people_directory would (d4-follow-ups S6),
-- and lists the same people that class_summaries counts as enrolled for a class not cancelled.
begin;
select plan(5);

insert into auth.users (
  id, instance_id, aud, role, email, email_confirmed_at, last_sign_in_at, raw_app_meta_data, raw_user_meta_data,
  created_at, updated_at
)
select v.id::uuid, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', v.email, v.confirmed, now(),
  '{"provider":"email","providers":["email"]}',
  ('{"full_name":"' || v.name || '","consent_version":"2026-01-01"}')::jsonb, now(), now()
from (
  values
    ('ffff0000-0000-0000-0000-0000000000a1', 'admin@prb.test', 'Ada Admin', now()),
    ('ffff0000-0000-0000-0000-0000000000b1', 'noconsent@prb.test', 'Nora NoConsent', now()),
    ('ffff0000-0000-0000-0000-0000000000b2', 'unconfirmed@prb.test', 'Ugo Unconfirmed', null::timestamptz),
    ('ffff0000-0000-0000-0000-0000000000b3', 'ok@prb.test', 'Olga Ok', now())
) as v (id, email, name, confirmed);

update public.profiles set is_admin = true where id = 'ffff0000-0000-0000-0000-0000000000a1';
update public.profiles set consent_at = null where id = 'ffff0000-0000-0000-0000-0000000000b1';
update public.profiles set consent_at = coalesce(consent_at, now()), full_name = 'Ugo Unconfirmed'
  where id = 'ffff0000-0000-0000-0000-0000000000b2';
insert into public.profiles (id, full_name, consent_version, consent_at)
select 'ffff0000-0000-0000-0000-0000000000b2', 'Ugo Unconfirmed', '2026-01-01', now()
where not exists (select 1 from public.profiles where id = 'ffff0000-0000-0000-0000-0000000000b2');
insert into public.people (profile_id)
select v.id::uuid from (values ('ffff0000-0000-0000-0000-0000000000b1'), ('ffff0000-0000-0000-0000-0000000000b2'),
  ('ffff0000-0000-0000-0000-0000000000b3')) as v (id)
where not exists (select 1 from public.people pe where pe.profile_id = v.id::uuid);

insert into public.teachers (id, name) values ('prb-t', 'Teacher P');
insert into public.rooms (id, name) values ('sala-prb', 'Sala P');
insert into public.genres (id, name) values ('prb-genre', 'P Genre');
insert into public.courses (id, genre_id, teacher_id, room_id, starts_on) values
  ('ffff0000-0000-0000-0000-000000000101', 'prb-genre', 'prb-t', 'sala-prb', '2026-01-01');
insert into public.course_cycles (id, course_id, starts_on, ends_on, monthly_price) values
  ('ffff0000-0000-0000-0000-000000000201', 'ffff0000-0000-0000-0000-000000000101', '2026-11-01', '2026-11-30', 100);
insert into public.cycle_slots (cycle_id, weekday, starts_at, ends_at) values
  ('ffff0000-0000-0000-0000-000000000201', 1, '19:00', '20:30');
insert into public.subscriptions (id, person_id, origin, source, status, amount, decided_at)
select v.id::uuid, (select pe.id from public.people pe where pe.profile_id = v.account::uuid),
  'course', 'admin', 'confirmed', 100, now()
from (values
  ('ffff0000-0000-0000-0000-000000000301', 'ffff0000-0000-0000-0000-0000000000b1'),
  ('ffff0000-0000-0000-0000-000000000302', 'ffff0000-0000-0000-0000-0000000000b2'),
  ('ffff0000-0000-0000-0000-000000000303', 'ffff0000-0000-0000-0000-0000000000b3')) as v (id, account);
insert into public.subscription_plans (id, subscription_id, course_id, cycle_id, first_class, class_count)
select ('ffff0000-0000-0000-0000-00000000040' || n)::uuid, ('ffff0000-0000-0000-0000-00000000030' || n)::uuid,
  'ffff0000-0000-0000-0000-000000000101', 'ffff0000-0000-0000-0000-000000000201', null, null
from generate_series(1, 3) n;

select results_eq(
  $$select d.full_name from private.people_directory () d
    where d.account_id in ('ffff0000-0000-0000-0000-0000000000b1', 'ffff0000-0000-0000-0000-0000000000b2',
      'ffff0000-0000-0000-0000-0000000000b3')$$,
  $$values ('Olga Ok'::text)$$,
  'fixture: the directory hides the account with no consent and the unconfirmed one');

set local role authenticated;
set local request.jwt.claims to '{"sub":"ffff0000-0000-0000-0000-0000000000a1","role":"authenticated"}';
select is(
  (select count(*)::int from public.class_roster('ffff0000-0000-0000-0000-000000000101', '2026-11-02', '19:00')),
  3, 'the admin''s roster lists all three');
select results_eq(
  $$select display_name from public.class_roster('ffff0000-0000-0000-0000-000000000101', '2026-11-02', '19:00')
    where display_name is not null$$,
  $$values ('Olga Ok'::text)$$,
  'the admin''s roster names only the account the directory shows');
select is(
  (select count(*)::int from public.class_roster('ffff0000-0000-0000-0000-000000000101', '2026-11-02', '19:00')
   where display_name like '%@%' or display_name in ('Nora NoConsent', 'Ugo Unconfirmed')),
  0, 'no email or hidden name reaches the admin''s roster');
select is(
  (select count(*)::int from public.class_summaries('2026-11-01', '2026-11-30')
   where course_id = 'ffff0000-0000-0000-0000-000000000101' and enrolled = 3),
  5, 'summaries: the five Mondays of November, three enrolled each');

select * from finish();
rollback;
