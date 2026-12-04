-- Sign-ups to the academy's single classes (20261209130000_single_class_signups.sql;
-- odd/tasks/business-model-d5-single-classes S2 S3 S4 S5 S6 S10 S11 S12,
-- D3-D6 D8): the web and member sign-ups, places, the possible duplicate, the
-- admin's list, attendance, the roster and the teacher's classes.
-- Fixtures sit in 2032 (sala-1) or in 2020 (ended classes), far from the seed.
-- Roles are switched with `set local role`; the outer rollback undoes all.
begin;

select plan(100);

-- ---- fixtures (as postgres) ----
insert into auth.users (
  id, instance_id, aud, role, email, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at
) values
  ('d6000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
   'ss-admin@example.com', now(), '{"provider":"email","providers":["email"]}',
   '{"full_name":"Admin Signups","consent_version":"2026-01-01"}', now(), now()),
  ('d6000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
   'ss-member@example.com', now(), '{"provider":"email","providers":["email"]}',
   '{"full_name":"Member One","consent_version":"2026-01-01"}', now(), now()),
  ('d6000000-0000-0000-0000-0000000000b2', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
   'ss-teacher@example.com', now(), '{"provider":"email","providers":["email"]}',
   '{"full_name":"Teacher Account","consent_version":"2026-01-01"}', now(), now()),
  ('d6000000-0000-0000-0000-0000000000b3', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
   'ss-other@example.com', now(), '{"provider":"email","providers":["email"]}',
   '{"full_name":"Other Member","consent_version":"2026-01-01"}', now(), now()),
  ('d6000000-0000-0000-0000-0000000000b4', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
   'SS-Upper@Example.com', now(), '{"provider":"email","providers":["email"]}',
   '{"full_name":"Upper Member","consent_version":"2026-01-01"}', now(), now());
update public.profiles set is_admin = true where id = 'd6000000-0000-0000-0000-0000000000a1';

insert into public.genres (id, name) values ('ss-genre', 'Salsa Signups');
insert into public.teachers (id, name) values ('ss-teacher', 'Teacher One'), ('ss-teacher2', 'Teacher Two');
insert into public.teacher_accounts (teacher_id, profile_id) values
  ('ss-teacher', 'd6000000-0000-0000-0000-0000000000b2'),
  ('ss-teacher2', 'd6000000-0000-0000-0000-0000000000b3');

-- A: upcoming, 2 places. R: upcoming, 50 places (rate limit). F: upcoming, far
-- ahead (retention). P: ended 2020 (sign-ups written directly).
insert into public.single_classes (id, name, genre_id, teacher_id, day, starts_at, ends_at, price, places) values
  ('d6100000-0000-0000-0000-00000000000a', 'Class A', 'ss-genre', 'ss-teacher', '2032-03-10', '10:00', '12:00', 35, 2),
  ('d6100000-0000-0000-0000-00000000000b', 'Class R', 'ss-genre', 'ss-teacher', '2032-03-11', '10:00', '12:00', 20, 50),
  ('d6100000-0000-0000-0000-00000000000c', 'Class F', 'ss-genre', 'ss-teacher', '2060-03-10', '10:00', '12:00', 20, 5),
  ('d6100000-0000-0000-0000-00000000000e', 'Class U', 'ss-genre', 'ss-teacher', '2032-03-15', '10:00', '12:00', 20, 5),
  ('d6100000-0000-0000-0000-00000000000d', 'Class P', 'ss-genre', 'ss-teacher', '2020-01-06', '10:00', '12:00', 25, 5);

-- Ended class P: a confirmed, a pending that expired, a pending expired by
-- date only (expires_at past), a rejected, each with its own guest.
insert into public.people (id, first_name, last_name, phone, email) values
  ('d6200000-0000-0000-0000-000000000001', 'Pia', 'Confirmed', '+51911000001', 'pia@ss.test'),
  ('d6200000-0000-0000-0000-000000000002', 'Pablo', 'Expired', '+51911000002', 'pablo@ss.test'),
  ('d6200000-0000-0000-0000-000000000003', 'Paz', 'Rejected', '+51911000003', 'paz@ss.test'),
  ('d6200000-0000-0000-0000-000000000004', 'Paco', 'Custom', null, 'paco@ss.test');
insert into public.subscriptions (id, person_id, origin, single_class_id, source, status, amount, decided_at, expires_at,
  terms_version, accepted_at) values
  ('d6300000-0000-0000-0000-000000000001', 'd6200000-0000-0000-0000-000000000001', 'single',
   'd6100000-0000-0000-0000-00000000000d', 'web', 'confirmed', 25, now(), '2020-01-06 17:00+00', '2026-12-04', now()),
  ('d6300000-0000-0000-0000-000000000002', 'd6200000-0000-0000-0000-000000000002', 'single',
   'd6100000-0000-0000-0000-00000000000d', 'web', 'pending', 25, null, '2020-01-06 17:00+00', '2026-12-04', now()),
  ('d6300000-0000-0000-0000-000000000003', 'd6200000-0000-0000-0000-000000000003', 'single',
   'd6100000-0000-0000-0000-00000000000d', 'web', 'rejected', 25, now(), '2020-01-06 17:00+00', '2026-12-04', now());
-- Two pending custom subscriptions (a course sign-up's shape): previous
-- confirm and reject behavior.
insert into public.subscriptions (id, person_id, origin, source, status, amount) values
  ('d6300000-0000-0000-0000-000000000011', 'd6200000-0000-0000-0000-000000000004', 'custom', 'admin', 'pending', 100),
  ('d6300000-0000-0000-0000-000000000012', 'd6200000-0000-0000-0000-000000000004', 'custom', 'admin', 'pending', 100);

select ok(
  (select bool_and(relrowsecurity) from pg_class
   where oid in ('public.terms_versions'::regclass, 'public.single_class_absences'::regclass)),
  'RLS is on for terms_versions and single_class_absences'
);
select ok(
  exists (select 1 from public.terms_versions where version = '2026-12-04')
  and exists (select 1 from public.privacy_notice_versions where version = '2026-12-04'),
  'the terms version and the privacy notice version of 2026-12-04 exist'
);

-- ---- who may call the web sign-up ----
set local role anon;
select throws_ok(
  $$select public.web_sign_up_single_class('d6100000-0000-0000-0000-00000000000a', 'A', 'B', null, 'a@b.co', false,
    '2026-12-04', '2026-12-04')$$,
  '42501', null, 'anon cannot call the web sign-up'
);
reset role;
set local role authenticated;
set local request.jwt.claims to '{"sub":"d6000000-0000-0000-0000-0000000000b1","role":"authenticated"}';
select throws_ok(
  $$select public.web_sign_up_single_class('d6100000-0000-0000-0000-00000000000a', 'A', 'B', null, 'a@b.co', false,
    '2026-12-04', '2026-12-04')$$,
  '42501', null, 'a member cannot call the web sign-up'
);
reset role;

-- ---- the web sign-up (service_role) ----
set local role service_role;
select is(
  public.web_sign_up_single_class('d6100000-0000-0000-0000-00000000000a', '  Gina ', 'Guest', '987 654 321',
    ' GINA@Example.COM ', true, '2026-12-04', '2026-12-04'),
  'ok', 'a guest signs up'
);
reset role;
select is(
  (select (s.status, s.source, s.origin, s.amount, s.terms_version, s.privacy_version, s.accepted_at is not null,
      s.expires_at = ('2032-03-10 12:00'::timestamp at time zone 'America/Lima'))::text
   from public.subscriptions s join public.people pe on pe.id = s.person_id where pe.email = 'gina@example.com'),
  '(pending,web,single,35.00,2026-12-04,2026-12-04,t,t)',
  'the sign-up is pending, priced at the class price, ends with the class and stores the consent'
);
select is(
  (select (pe.first_name, pe.last_name, pe.phone, pe.profile_id is null, pe.marketing_granted_by)::text
   from public.people pe where pe.email = 'gina@example.com'),
  '(Gina,Guest,+51987654321,t,self)',
  'the guest is a new person with a trimmed name, a +51 phone, a lowercase email and the marketing box ticked'
);
set local role service_role;
select is(
  public.web_sign_up_single_class('d6100000-0000-0000-0000-00000000000a', 'Hugo', 'Guest', null,
    'hugo@example.com', false, '2026-12-04', '2026-12-04'),
  'ok', 'a second guest signs up'
);
reset role;
select is(
  (select marketing_granted_at from public.people where email = 'hugo@example.com'), null,
  'an unticked marketing box grants nothing'
);

-- Class A has 2 places, both taken: a third is told it is full.
set local role service_role;
select is(
  public.web_sign_up_single_class('d6100000-0000-0000-0000-00000000000a', 'Ivan', 'Guest', null,
    'ivan@example.com', false, '2026-12-04', '2026-12-04'),
  'full', 'a full class takes no more sign-ups'
);
-- The same email again, whatever its case: ok and nothing written.
select is(
  public.web_sign_up_single_class('d6100000-0000-0000-0000-00000000000a', 'Gina', 'Again', null,
    'Gina@Example.com', false, '2026-12-04', '2026-12-04'),
  'full', 'on a full class a contact already signed up gets full, as any other'
);
select is(
  public.web_sign_up_single_class('d6100000-0000-0000-0000-00000000000a', 'Gina', 'Again', '+51 987-654-321', null,
    false, '2026-12-04', '2026-12-04'),
  'full', 'a phone already signed up gets full too'
);
reset role;
select is(
  (select count(*)::int from public.subscriptions where single_class_id = 'd6100000-0000-0000-0000-00000000000a'),
  2, 'a repeated sign-up writes nothing'
);
select is(
  (select count(*)::int from public.people where email = 'gina@example.com' or first_name = 'Gina'), 1,
  'a repeated sign-up creates no person'
);

set local role service_role;
select is(public.web_sign_up_single_class('d6100000-0000-0000-0000-0000000000ff', 'A', 'B', null, 'x@y.co', false,
  '2026-12-04', '2026-12-04'), 'not_found', 'an unknown class is not found');
select is(public.web_sign_up_single_class('d6100000-0000-0000-0000-00000000000d', 'A', 'B', null, 'x@y.co', false,
  '2026-12-04', '2026-12-04'), 'not_found', 'an ended class is not found');
select throws_ok(
  $$select public.web_sign_up_single_class('d6100000-0000-0000-0000-00000000000b', '', 'B', null, 'x@y.co', false,
    '2026-12-04', '2026-12-04')$$, '22023', null, 'a first name is required');
select throws_ok(
  $$select public.web_sign_up_single_class('d6100000-0000-0000-0000-00000000000b', 'A', '  ', null, 'x@y.co', false,
    '2026-12-04', '2026-12-04')$$, '22023', null, 'a last name is required');
select throws_ok(
  $$select public.web_sign_up_single_class('d6100000-0000-0000-0000-00000000000b', 'A', 'B', null, null, false,
    '2026-12-04', '2026-12-04')$$, '22023', null, 'a phone or an email is required');
select throws_ok(
  $$select public.web_sign_up_single_class('d6100000-0000-0000-0000-00000000000b', 'A', 'B', '123', null, false,
    '2026-12-04', '2026-12-04')$$, '22023', null, 'a phone must be valid');
select throws_ok(
  $$select public.web_sign_up_single_class('d6100000-0000-0000-0000-00000000000b', 'A', 'B', null, 'x@y.co', false,
    '2026-12-04', '1999-01-01')$$, '22023', null, 'an unknown terms version is refused');
select throws_ok(
  $$select public.web_sign_up_single_class('d6100000-0000-0000-0000-00000000000b', 'A', 'B', null, 'x@y.co', false,
    '1999-01-01', '2026-12-04')$$, '22023', null, 'an unknown privacy version is refused');

-- Rate limit: ten in a minute, the eleventh is refused.
select is(
  (select count(*)::int from (
    select public.web_sign_up_single_class('d6100000-0000-0000-0000-00000000000b', 'Bot', 'N' || n, null,
      'bot' || n || '@ss.test', false, '2026-12-04', '2026-12-04') as r
    from generate_series(1, 10) n
  ) x where r = 'ok'),
  10, 'ten sign-ups in a minute are accepted'
);
select is(
  public.web_sign_up_single_class('d6100000-0000-0000-0000-00000000000b', 'Bot', 'N11', null, 'bot11@ss.test', false,
    '2026-12-04', '2026-12-04'),
  'rate_limited', 'the eleventh in the same minute is refused'
);
select is(
  public.web_sign_up_single_class('d6100000-0000-0000-0000-00000000000b', 'Bot', 'N1', null, 'bot1@ss.test', false,
    '2026-12-04', '2026-12-04'),
  'rate_limited', 'a contact already signed up gets rate_limited as well'
);
reset role;

-- ---- the same contact again: ok, nothing written (class U has room) ----
set local role service_role;
select is(
  public.web_sign_up_single_class('d6100000-0000-0000-0000-00000000000e', 'Una', 'Guest', '912 345 678', 'una@ss.test',
    false, '2026-12-04', '2026-12-04'),
  'ok', 'a guest signs up to a class with room');
select is(
  public.web_sign_up_single_class('d6100000-0000-0000-0000-00000000000e', 'Una', 'Again', null, ' UNA@SS.TEST ',
    false, '2026-12-04', '2026-12-04'),
  'ok', 'the same email, typed in other case, sees the same answer');
select is(
  public.web_sign_up_single_class('d6100000-0000-0000-0000-00000000000e', 'Una', 'Again', '+51-912-345-678', null,
    false, '2026-12-04', '2026-12-04'),
  'ok', 'the same phone, typed differently, sees the same answer');
reset role;
select is(
  (select count(*)::int from public.subscriptions where single_class_id = 'd6100000-0000-0000-0000-00000000000e'), 1,
  'and neither wrote anything');
-- An account whose email has capitals and a live sign-up: its email matches whatever the case.
insert into public.subscriptions (person_id, origin, single_class_id, source, status, amount, expires_at, terms_version, accepted_at)
select pe.id, 'single', 'd6100000-0000-0000-0000-00000000000e', 'web', 'pending', 20, '2032-03-15 17:00+00',
  '2026-12-04', now()
from public.people pe where pe.profile_id = 'd6000000-0000-0000-0000-0000000000b4';
set local role service_role;
select is(
  public.web_sign_up_single_class('d6100000-0000-0000-0000-00000000000e', 'Up', 'Per', null, 'ss-upper@example.com',
    false, '2026-12-04', '2026-12-04'),
  'ok', 'an account email with capitals is matched');
reset role;
select is(
  (select count(*)::int from public.subscriptions where single_class_id = 'd6100000-0000-0000-0000-00000000000e'), 2,
  'and nothing was written for it');

-- ---- the member's sign-up ----
set local role anon;
select throws_ok($$select public.request_single_class('d6100000-0000-0000-0000-00000000000b', '2026-12-04')$$,
  '42501', null, 'anon cannot request a single class');
reset role;
set local role authenticated;
set local request.jwt.claims to '{"sub":"d6000000-0000-0000-0000-0000000000b1","role":"authenticated"}';
select is(public.request_single_class('d6100000-0000-0000-0000-00000000000b', '2026-12-04'), 'ok',
  'a member signs up as themselves');
select is(public.request_single_class('d6100000-0000-0000-0000-00000000000b', '2026-12-04'), 'ok',
  'asking again answers ok');
select is(public.request_single_class('d6100000-0000-0000-0000-0000000000ff', '2026-12-04'), 'not_found',
  'an unknown class is not found for a member');
select is(public.request_single_class('d6100000-0000-0000-0000-00000000000d', '2026-12-04'), 'not_found',
  'an ended class is not found for a member');
select throws_ok($$select public.request_single_class('d6100000-0000-0000-0000-00000000000b', '1999-01-01')$$,
  '22023', null, 'an unknown terms version is refused for a member');
select is(public.request_single_class('d6100000-0000-0000-0000-00000000000a', '2026-12-04'), 'full',
  'a member is told a full class is full');
reset role;
select is(
  (select (s.status, s.source, s.amount, s.terms_version, s.privacy_version is null, s.accepted_at is not null)::text
   from public.subscriptions s join public.people pe on pe.id = s.person_id
   where pe.profile_id = 'd6000000-0000-0000-0000-0000000000b1'
     and s.single_class_id = 'd6100000-0000-0000-0000-00000000000b'),
  '(pending,web,20.00,2026-12-04,t,t)', 'the member sign-up stores the terms and no privacy version'
);
select is(
  (select count(*)::int from public.subscriptions s join public.people pe on pe.id = s.person_id
   where pe.profile_id = 'd6000000-0000-0000-0000-0000000000b1'), 1, 'asking twice made one sign-up'
);
-- The account's email answers ok to a web sign-up and writes nothing.
set local role service_role;
select is(
  public.web_sign_up_single_class('d6100000-0000-0000-0000-00000000000b', 'Member', 'One', null, 'ss-member@example.com',
    false, '2026-12-04', '2026-12-04'),
  'rate_limited', 'on a rate-limited class a member''s email already signed up gets rate_limited');
reset role;
select is(
  (select count(*)::int from public.subscriptions where single_class_id = 'd6100000-0000-0000-0000-00000000000b'),
  11, 'and writes nothing');

-- ---- places ----
select is(
  (select places_left from public.single_class_offers where id = 'd6100000-0000-0000-0000-00000000000a'), 0,
  'places left count pending sign-ups');
-- Class P: confirmed 1, expired pending 0, rejected 0.
set local role authenticated;
set local request.jwt.claims to '{"sub":"d6000000-0000-0000-0000-0000000000a1","role":"authenticated"}';
select is(
  (select (g.taken, g.confirmed, g.pending)::text from public.admin_get_single_class('d6100000-0000-0000-0000-00000000000d') g),
  '(1,1,0)', 'an expired pending and a rejected sign-up take no place');
select is(
  (select (g.taken, g.confirmed, g.pending)::text from public.admin_get_single_class('d6100000-0000-0000-0000-00000000000a') g),
  '(2,0,2)', 'the admin read counts taken, confirmed and pending');
select is(
  (select l.taken from public.admin_list_single_classes('upcoming') l where l.id = 'd6100000-0000-0000-0000-00000000000a'),
  2, 'the admin list counts taken');
select throws_ok(
  $$select public.admin_save_single_class('d6100000-0000-0000-0000-00000000000a', 'Class A', 'ss-genre', 'ss-teacher',
    '2032-03-10', '10:00', '12:00', 35, 1)$$,
  '23514', null, 'places cannot go below the sign-ups taken');
select lives_ok(
  $$select public.admin_save_single_class('d6100000-0000-0000-0000-00000000000a', 'Class A', 'ss-genre', 'ss-teacher',
    '2032-03-10', '10:00', '12:00', 35, 2)$$,
  'places can equal the sign-ups taken');
-- Reject frees the place at once.
select lives_ok(
  $$select public.admin_reject_subscription((select s.id from public.subscriptions s join public.people pe on pe.id = s.person_id
    where pe.email = 'hugo@example.com'), 'No payment')$$,
  'the admin rejects a single-class sign-up');
reset role;
select is(
  (select places_left from public.single_class_offers where id = 'd6100000-0000-0000-0000-00000000000a'), 1,
  'a rejected sign-up frees its place at once');
-- Moving the class moves the sign-ups' expiry.
set local role authenticated;
set local request.jwt.claims to '{"sub":"d6000000-0000-0000-0000-0000000000a1","role":"authenticated"}';
select lives_ok(
  $$select public.admin_save_single_class('d6100000-0000-0000-0000-00000000000a', 'Class A', 'ss-genre', 'ss-teacher',
    '2032-03-12', '15:00', '17:00', 35, 2)$$,
  'the admin moves the class');
reset role;
select is(
  (select expires_at = ('2032-03-12 17:00'::timestamp at time zone 'America/Lima') from public.subscriptions s
   join public.people pe on pe.id = s.person_id where pe.email = 'gina@example.com'),
  true, 'the sign-ups follow the class to its new end');

-- ---- confirm and reject on the existing RPCs ----
set local role authenticated;
set local request.jwt.claims to '{"sub":"d6000000-0000-0000-0000-0000000000a1","role":"authenticated"}';
select lives_ok(
  $$select public.admin_confirm_subscription((select s.id from public.subscriptions s join public.people pe on pe.id = s.person_id
    where pe.email = 'gina@example.com'), 35, 'cash', '2026-12-01')$$,
  'the admin confirms a single-class sign-up with its payment');
select is(
  (select (s.status, (select sum(x.amount) from public.subscription_payments x where x.subscription_id = s.id))::text
   from public.subscriptions s join public.people pe on pe.id = s.person_id where pe.email = 'gina@example.com'),
  '(confirmed,35.00)', 'the sign-up is confirmed and paid');
select throws_ok(
  $$select public.admin_confirm_subscription('d6300000-0000-0000-0000-000000000002', 25, 'cash', '2026-12-01')$$,
  '23514', null, 'an expired single-class sign-up cannot be confirmed');
select lives_ok(
  $$select public.admin_confirm_subscription('d6300000-0000-0000-0000-000000000011', 100, 'cash', '2026-12-01')$$,
  'a course-style subscription is still confirmed as before');
select lives_ok(
  $$select public.admin_reject_subscription('d6300000-0000-0000-0000-000000000012', 'No')$$,
  'a course-style subscription is still rejected as before');
select is(
  (select (status, rejection_reason)::text from public.subscriptions where id = 'd6300000-0000-0000-0000-000000000012'),
  '(rejected,No)', 'and keeps its reason');

-- ---- the admin's subscriptions list ----
select is(
  (select (l.origin, l.person_full_name, l.status, l.amount, l.paid_total, l.single_class_name, l.single_class_day,
      l.single_class_starts_at, l.single_class_ends_at)::text
   from public.admin_list_subscriptions('confirmed') l where l.id = 'd6300000-0000-0000-0000-000000000001'),
  '(single,"Pia Confirmed",confirmed,25.00,0,"Class P",2020-01-06,10:00:00,12:00:00)',
  'the list names the class of a single sign-up and keeps its old columns');
select is(
  (select (l.origin, l.person_full_name, l.status, l.paid_total, l.single_class_name, l.possible_duplicate)::text
   from public.admin_list_subscriptions('confirmed') l where l.id = 'd6300000-0000-0000-0000-000000000011'),
  '(custom,"Paco Custom",confirmed,100.00,,f)', 'a course-style row has no class and no duplicate');

-- ---- the possible duplicate ----
reset role;
-- Dora (guest) shares the email of the account of Member One; Elsa and Eli share a phone.
insert into public.people (id, first_name, last_name, phone, email) values
  ('d6200000-0000-0000-0000-000000000010', 'Dora', 'Dup', null, 'ss-member@example.com'),
  ('d6200000-0000-0000-0000-000000000011', 'Elsa', 'Phone', '+51911222333', null),
  ('d6200000-0000-0000-0000-000000000012', 'Eli', 'Phone', '+51911222333', null),
  ('d6200000-0000-0000-0000-000000000013', 'Uma', 'Unique', '+51911999999', 'uma@ss.test');
set local role authenticated;
set local request.jwt.claims to '{"sub":"d6000000-0000-0000-0000-0000000000a1","role":"authenticated"}';
select is(
  (select array_agg(s.first_name order by s.first_name) from public.admin_search_people('', 200) s
   where s.possible_duplicate and s.first_name in ('Dora', 'Elsa', 'Eli', 'Uma')),
  array['Dora', 'Eli', 'Elsa'],
  'a guest whose email or phone equals another person''s is a possible duplicate; a unique one is not');
select is(
  (select array_agg(g.possible_duplicate order by p.first_name) from (values
    ('d6200000-0000-0000-0000-000000000010'::uuid), ('d6200000-0000-0000-0000-000000000013')) v (id)
   cross join lateral public.admin_get_person(v.id) g join public.people p on p.id = g.id),
  array[true, false], 'admin_get_person flags a possible duplicate and leaves a unique guest alone');
select is(
  (select s.possible_duplicate from public.admin_search_people('ss-member@example.com', 10) s where s.account_id is not null),
  false, 'the account itself is never marked');

-- A sign-up by Dora shows the flag in the list and in the class sign-ups.
reset role;
insert into public.subscriptions (id, person_id, origin, single_class_id, source, status, amount, expires_at, terms_version, accepted_at)
values ('d6300000-0000-0000-0000-000000000020', 'd6200000-0000-0000-0000-000000000010', 'single',
  'd6100000-0000-0000-0000-00000000000b', 'web', 'pending', 20, '2032-03-11 17:00+00', '2026-12-04', now());
set local role authenticated;
set local request.jwt.claims to '{"sub":"d6000000-0000-0000-0000-0000000000a1","role":"authenticated"}';
select is(
  (select l.possible_duplicate from public.admin_list_subscriptions('pending') l
   where l.id = 'd6300000-0000-0000-0000-000000000020'),
  true, 'the subscriptions list flags a possible duplicate');
select is(
  (select (g.kind, g.status, g.possible_duplicate, g.has_account, g.contact)::text
   from public.admin_single_class_signups('d6100000-0000-0000-0000-00000000000b') g
   where g.person_id = 'd6200000-0000-0000-0000-000000000010'),
  '(email,pending,t,f,ss-member@example.com)', 'the class sign-ups flag it and give the contact');

-- ---- the class sign-ups list ----
select is(
  (select (g.full_name, g.status, g.has_account, g.kind, g.contact, g.absent)::text
   from public.admin_single_class_signups('d6100000-0000-0000-0000-00000000000d') g
   where g.subscription_id = 'd6300000-0000-0000-0000-000000000002'),
  '("Pablo Expired",expired,f,email,pablo@ss.test,f)', 'a pending sign-up past its end reads as expired');
select is(
  (select count(*)::int from public.admin_single_class_signups('d6100000-0000-0000-0000-00000000000d')), 3,
  'the list holds every sign-up of the class');
select is(
  (select g.has_account from public.admin_single_class_signups('d6100000-0000-0000-0000-00000000000b') g
   where g.full_name = 'Member One'), true, 'a member''s sign-up says it has an account');

-- ---- attendance ----
select lives_ok(
  $$select public.admin_mark_single_class_absence('d6300000-0000-0000-0000-000000000001')$$,
  'the admin marks a confirmed sign-up of a started class absent');
select is(
  (select g.absent from public.admin_single_class_signups('d6100000-0000-0000-0000-00000000000d') g
   where g.subscription_id = 'd6300000-0000-0000-0000-000000000001'), true, 'the absence shows');
select throws_ok(
  $$select public.admin_mark_single_class_absence('d6300000-0000-0000-0000-000000000002')$$,
  '23514', null, 'a sign-up that is not confirmed cannot be marked absent');
select throws_ok(
  $$select public.admin_mark_single_class_absence((select s.id from public.subscriptions s join public.people pe on pe.id = s.person_id
    where pe.email = 'gina@example.com'))$$,
  '23514', null, 'a class that has not started cannot have absences');
select throws_ok(
  $$select public.admin_mark_single_class_absence('d6300000-0000-0000-0000-0000000000ff')$$,
  'P0002', null, 'an unknown sign-up is not found');
select throws_ok(
  $$select public.admin_mark_single_class_absence('d6300000-0000-0000-0000-000000000011')$$,
  'P0002', null, 'a sign-up that is not a single class is not found');
select lives_ok(
  $$select public.admin_mark_single_class_absence('d6300000-0000-0000-0000-000000000001')$$,
  'marking twice is harmless');

-- The roster (admin sees pending and confirmed, not rejected or expired).
select is(
  (select array_agg(r.display_name || '|' || r.absent order by r.display_name)
   from public.single_class_roster('d6100000-0000-0000-0000-00000000000d') r),
  array['Pia Confirmed|true'], 'the admin roster has live sign-ups and their absence');

-- ---- members and teachers ----
reset role;
set local role authenticated;
set local request.jwt.claims to '{"sub":"d6000000-0000-0000-0000-0000000000b1","role":"authenticated"}';
select throws_ok($$select public.admin_mark_single_class_absence('d6300000-0000-0000-0000-000000000001')$$,
  '42501', null, 'a member cannot mark absences');
select throws_ok($$select public.admin_clear_single_class_absence('d6300000-0000-0000-0000-000000000001')$$,
  '42501', null, 'a member cannot clear absences');
select throws_ok($$select * from public.admin_single_class_signups('d6100000-0000-0000-0000-00000000000b')$$,
  '42501', null, 'a member cannot read the class sign-ups');
select throws_ok($$select * from public.single_class_roster('d6100000-0000-0000-0000-00000000000b')$$,
  '42501', null, 'a member cannot read a roster');
select throws_ok($$select * from public.my_single_classes('2032-03-01', '2032-03-31')$$,
  '42501', null, 'a member is not a teacher');
select is(
  (select (m.name, m.day, m.starts_at, m.ends_at, m.teacher_name, m.status, m.amount)::text
   from public.my_single_class_signups() m where m.single_class_id = 'd6100000-0000-0000-0000-00000000000b'),
  '("Class R",2032-03-11,10:00:00,12:00:00,"Teacher One",pending,20.00)', 'a member reads their own single-class sign-ups');
select is((select count(*)::int from public.my_single_class_signups()), 1, 'and only their own');
reset role;

-- Teacher One's account.
set local role authenticated;
set local request.jwt.claims to '{"sub":"d6000000-0000-0000-0000-0000000000b2","role":"authenticated"}';
select is(
  (select array_agg(r.display_name order by r.display_name) from public.single_class_roster('d6100000-0000-0000-0000-00000000000a') r),
  array['Gina Guest'], 'the teacher of the class reads the names of its live sign-ups');
select is(
  (select array_agg(x.n order by x.ord) from pg_proc p
   cross join lateral unnest(p.proargnames, p.proargmodes) with ordinality as x (n, m, ord)
   where p.proname = 'single_class_roster' and x.m = 't'),
  array['display_name', 'absent'], 'the roster returns names and the absent flag only');
select throws_ok($$select * from public.admin_single_class_signups('d6100000-0000-0000-0000-00000000000a')$$,
  '42501', null, 'a teacher cannot read the admin sign-ups');
select is(
  (select array_agg(c.name || '|' || c.signed_up order by c.name) from public.my_single_classes('2032-03-01', '2032-03-31') c),
  array['Class A|1', 'Class R|12', 'Class U|2'],
  'a teacher reads their single classes in the range with the count signed up');
select throws_ok($$select * from public.my_single_classes('2032-01-01', '2032-12-31')$$,
  '22023', null, 'the range is at most 62 days');
reset role;

-- Teacher Two's account sees nothing of Teacher One's classes.
set local role authenticated;
set local request.jwt.claims to '{"sub":"d6000000-0000-0000-0000-0000000000b3","role":"authenticated"}';
select throws_ok($$select * from public.single_class_roster('d6100000-0000-0000-0000-00000000000a')$$,
  '42501', null, 'another teacher cannot read the roster');
select is((select count(*)::int from public.my_single_classes('2032-03-01', '2032-03-31')), 0,
  'another teacher has none of those classes');
reset role;

-- Clearing the absence.
set local role authenticated;
set local request.jwt.claims to '{"sub":"d6000000-0000-0000-0000-0000000000a1","role":"authenticated"}';
select lives_ok($$select public.admin_clear_single_class_absence('d6300000-0000-0000-0000-000000000001')$$,
  'the admin clears an absence');
select is(
  (select g.absent from public.admin_single_class_signups('d6100000-0000-0000-0000-00000000000d') g
   where g.subscription_id = 'd6300000-0000-0000-0000-000000000001'), false, 'the absence is gone');
reset role;

-- ---- one live sign-up per person per class ----
select throws_ok(
  $$insert into public.subscriptions (person_id, origin, single_class_id, source, status, amount, expires_at, terms_version, accepted_at)
    values ('d6200000-0000-0000-0000-000000000010', 'single', 'd6100000-0000-0000-0000-00000000000b', 'web', 'pending',
      20, '2032-03-11 17:00+00', '2026-12-04', now())$$,
  '23505', null, 'a person has one live sign-up per class');
select throws_ok(
  $$insert into public.subscriptions (person_id, origin, source, status, amount) values
    ('d6200000-0000-0000-0000-000000000010', 'single', 'web', 'pending', 20)$$,
  '23514', null, 'a single sign-up names its class');

-- ---- retention: a guest with a live sign-up is not purged ----
insert into public.people (id, first_name, last_name, email, created_at, updated_at)
values ('d6200000-0000-0000-0000-000000000030', 'Old', 'Guest', 'old@ss.test', now() - interval '3 years', now() - interval '3 years');
insert into public.subscriptions (person_id, origin, single_class_id, source, status, amount, created_at, expires_at,
  terms_version, accepted_at)
values ('d6200000-0000-0000-0000-000000000030', 'single', 'd6100000-0000-0000-0000-00000000000c', 'web', 'pending', 20,
  now() - interval '3 years', '2060-03-10 17:00+00', '2026-12-04', now() - interval '3 years');
select private.purge_dormant_people ();
select is(
  (select count(*)::int from public.people where id = 'd6200000-0000-0000-0000-000000000030'), 1,
  'the people purge keeps a guest whose single class is still ahead');

-- ---- what the admin screens read besides names ----
set local role authenticated;
set local request.jwt.claims to '{"sub":"d6000000-0000-0000-0000-0000000000a1","role":"authenticated"}';
select is(
  (select (g.genre_id, g.teacher_id)::text from public.admin_get_single_class('d6100000-0000-0000-0000-00000000000a') g),
  '(ss-genre,ss-teacher)', 'the admin read gives the genre and teacher ids, so an edit keeps them');
select is(
  (select l.attended from public.admin_list_single_classes('past') l where l.id = 'd6100000-0000-0000-0000-00000000000d'),
  1, 'the past list counts who came: the confirmed sign-ups not marked absent');
select public.admin_mark_single_class_absence('d6300000-0000-0000-0000-000000000001');
select is(
  (select l.attended from public.admin_list_single_classes('past') l where l.id = 'd6100000-0000-0000-0000-00000000000d'),
  0, 'an absence takes one off who came');
select is(
  (select (g.amount, g.created_at is not null)::text from public.admin_single_class_signups('d6100000-0000-0000-0000-00000000000d') g
   where g.subscription_id = 'd6300000-0000-0000-0000-000000000001'),
  '(25.00,t)', 'the class sign-ups give the amount and when it was made, as the payment panels need');
select is(
  (select array_agg(distinct l.has_account order by l.has_account) from public.admin_list_subscriptions() l
   where l.person_full_name in ('Pia Confirmed', 'Member One')),
  array[false, true], 'the subscriptions list says whether the person has an account');
reset role;

select * from finish();
rollback;
