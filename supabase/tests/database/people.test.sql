-- People (business model delivery 3, odd/tasks/business-model-d3-people T3a:
-- S2, S3 and the people side of S12). Proves
-- supabase/migrations/20261203120000_people.sql and
-- 20261203130000_people_admin_link.sql: a person with or without an account,
-- how an account gets its person, the possible matches by confirmed email and
-- the link the admin confirms, the marketing consent, the admin's directory and
-- possible duplicates, who reads and who writes, and what goes with a deleted
-- account.
--
-- Same conventions as the other files here: every auth user is inserted up
-- front as postgres, before any `set local role` (the PR2a2 gotcha); the ones a
-- scenario needs later start unconfirmed and are confirmed with an UPDATE, the
-- way GoTrue confirms an email. Ids the assertions need are kept with
-- set_config (local to the transaction) so any role can read them. No
-- SAVEPOINT anywhere; the outer `rollback;` undoes everything. Every email
-- here ends in @people.test, so no seeded person ever matches a search.
begin;

select plan(179);

-- Accounts:
--   01 Adela Admin   the admin (consent, email confirmed);
--   02 Marta Solis   ticked the marketing box at the email sign-up;
--   03 Nico Vera     did not;
--   04 Uma Ugarte    email sign-up never confirmed (ticked the box);
--   05 Gina          Google: email confirmed by Google, notice not accepted yet;
--   06 Linda         email sign-up, confirmed later, with the email of a person
--                    the admin registers;
--   07 Tina Twin     confirmed later, with an email two registered people share;
--   08 Pedro Ruiz    confirmed later, with the name of a registered person;
--   09 Vera Vidal    email sign-up that ticked the box, confirmed later (the
--                    real sign-up path);
--   0a (no name)     Google with no name in its metadata.
insert into auth.users (
  id, instance_id, aud, role, email, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at
) values
  ('aaaa0000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
   'admin@people.test', now(), '{"provider":"email","providers":["email"]}',
   '{"full_name":"Adela Admin","consent_version":"2026-01-01"}', now(), now()),
  ('aaaa0000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
   'marta@people.test', now(), '{"provider":"email","providers":["email"]}',
   '{"full_name":"Marta Solis","consent_version":"2026-01-01","marketing_consent":true}', now(), now()),
  ('aaaa0000-0000-0000-0000-000000000003', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
   'nico@people.test', now(), '{"provider":"email","providers":["email"]}',
   '{"full_name":"Nico Vera","consent_version":"2026-01-01"}', now(), now()),
  ('aaaa0000-0000-0000-0000-000000000004', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
   'uma@people.test', null, '{"provider":"email","providers":["email"]}',
   '{"full_name":"Uma Ugarte","consent_version":"2026-01-01","marketing_consent":true}', now(), now()),
  ('aaaa0000-0000-0000-0000-000000000005', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
   'gina@people.test', now(), '{"provider":"google","providers":["google"]}',
   '{"full_name":"Gina Google","marketing_consent":true}', now(), now()),
  ('aaaa0000-0000-0000-0000-000000000006', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
   'linda@people.test', null, '{"provider":"email","providers":["email"]}',
   '{"full_name":"Linda Paz Ortiz","consent_version":"2026-01-01"}', now(), now()),
  ('aaaa0000-0000-0000-0000-000000000007', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
   'twin@people.test', null, '{"provider":"email","providers":["email"]}',
   '{"full_name":"Tina Twin","consent_version":"2026-01-01"}', now(), now()),
  ('aaaa0000-0000-0000-0000-000000000008', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
   'pedro@people.test', null, '{"provider":"email","providers":["email"]}',
   '{"full_name":"Pedro Ruiz","consent_version":"2026-01-01"}', now(), now()),
  ('aaaa0000-0000-0000-0000-000000000009', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
   'vera@people.test', null, '{"provider":"email","providers":["email"]}',
   '{"full_name":"Vera Vidal","consent_version":"2026-01-01","marketing_consent":true}', now(), now()),
  ('aaaa0000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
   'noname@people.test', now(), '{"provider":"google","providers":["google"]}', '{}', now(), now());

update public.profiles set is_admin = true where id = 'aaaa0000-0000-0000-0000-000000000001';

do $$
begin
  perform set_config('t.nico', (select id::text from public.people where profile_id = 'aaaa0000-0000-0000-0000-000000000003'), true);
  perform set_config('t.marta', (select id::text from public.people where profile_id = 'aaaa0000-0000-0000-0000-000000000002'), true);
end;
$$;

-- ------------------------------------------------------------
-- 1. An account gets its person when it enters the directory.
-- ------------------------------------------------------------
select is(
  (select count(*)::int from public.people where profile_id = 'aaaa0000-0000-0000-0000-000000000001'),
  1,
  'an account with consent and a confirmed email has a person'
);
select ok(
  (select first_name is null and last_name is null and email is null
   from public.people where profile_id = 'aaaa0000-0000-0000-0000-000000000003'),
  'the person of an account holds no name and no email: those are the account''s'
);
select is(
  (select marketing_granted_by from public.people where profile_id = 'aaaa0000-0000-0000-0000-000000000002'),
  'self',
  'the marketing box ticked at the email sign-up is recorded as granted by the person'
);
select ok(
  (select marketing_granted_at = now() and marketing_withdrawn_at is null
   from public.people where profile_id = 'aaaa0000-0000-0000-0000-000000000002'),
  'the grant of the sign-up is dated and active'
);
select ok(
  (select marketing_granted_at is null from public.people where profile_id = 'aaaa0000-0000-0000-0000-000000000003'),
  'an email sign-up without the box grants nothing'
);
select is(
  (select count(*)::int from public.people where profile_id = 'aaaa0000-0000-0000-0000-000000000004'),
  0,
  'an account whose email is not confirmed has no person'
);
select is(
  (select count(*)::int from public.people where profile_id = 'aaaa0000-0000-0000-0000-000000000005'),
  0,
  'a Google account that has not accepted the privacy notice has no person'
);

-- ------------------------------------------------------------
-- 2. The table keeps its shape whoever writes (as postgres here).
-- ------------------------------------------------------------
select throws_ok(
  $$insert into public.people (first_name) values ('Solo')$$,
  '23514', null,
  'a person without an account needs a last name'
);
select throws_ok(
  $$insert into public.people (profile_id, first_name, last_name)
    values ('aaaa0000-0000-0000-0000-000000000004', 'Uma', 'Ugarte')$$,
  '23514', null,
  'the person of an account cannot hold a name of its own'
);
select throws_ok(
  $$insert into public.people (profile_id) values ('aaaa0000-0000-0000-0000-000000000003')$$,
  '23505', null,
  'an account has at most one person'
);
select throws_ok(
  $$insert into public.people (first_name, last_name, phone) values ('A', 'B', '987654321')$$,
  '23514', null,
  'a stored phone is in E.164 form'
);
select throws_ok(
  $$insert into public.people (first_name, last_name, email) values ('A', 'B', 'Ana@People.test')$$,
  '23514', null,
  'a stored email is in lower case'
);
select throws_ok(
  $$insert into public.people (first_name, last_name, dni) values ('A', 'B', '1234')$$,
  '23514', null,
  'a stored DNI has eight digits'
);
select throws_ok(
  $$insert into public.people (first_name, last_name) values (E'\tAna', 'B')$$,
  '23514', null,
  'a stored name has no whitespace around it, a tab included'
);

-- ------------------------------------------------------------
-- 3. Normalization.
-- ------------------------------------------------------------
select is(private.normalize_phone('987 654 321'), '+51987654321', 'a Peruvian mobile gets +51');
select is(private.normalize_phone('+51 987-654-321'), '+51987654321', 'spaces and dashes go from a phone');
select is(private.normalize_phone('51 (987) 654.321'), '+51987654321', 'a mobile typed with 51 and no plus gets the plus');
select is(private.normalize_phone('+51 1 234 5678'), '+5112345678', 'a Peruvian landline in international form is kept');
select is(private.normalize_phone('+1 (202) 555-0143'), '+12025550143', 'a foreign number in international form is kept');
select is(private.normalize_phone('   '), null, 'a blank phone is no phone');
select throws_ok($$select private.normalize_phone('98765')$$, '22023', null, 'a number too short is refused');
select throws_ok($$select private.normalize_phone('234 5678')$$, '22023', null, 'a landline without +51 is refused');
select throws_ok(
  $$select private.normalize_phone('+51 812 345 678')$$,
  '22023', null,
  'a +51 number that is neither a mobile nor a landline is refused'
);
select is(private.normalize_email('  Rosa@People.TEST '), 'rosa@people.test', 'an email is trimmed and lower-cased');
select is(private.normalize_email(' '), null, 'a blank email is no email');
select throws_ok($$select private.normalize_email('ana@')$$, '22023', null, 'an email without a domain is refused');

-- ------------------------------------------------------------
-- 4. Nobody but the admin reads or writes anyone else.
-- ------------------------------------------------------------
set local role anon;

select throws_ok($$select count(*) from public.people$$, '42501', null, 'anon cannot read people');
select throws_ok($$select * from public.admin_search_people('')$$, '42501', null, 'anon cannot search the directory');
select throws_ok($$select public.set_my_phone('987654321')$$, '42501', null, 'anon cannot set a phone');

reset role;

select is(
  (select count(*)::int
   from pg_proc p
   where p.pronamespace = 'public'::regnamespace
     and p.proname in ('admin_search_people', 'admin_get_person', 'admin_find_duplicate_people', 'admin_save_person',
                       'admin_delete_person', 'set_my_phone', 'set_my_marketing', 'admin_list_person_matches',
                       'admin_link_person')
     and has_function_privilege('anon', p.oid, 'EXECUTE')),
  0,
  'anon can execute none of the nine people functions'
);
select is(
  (select count(*)::int
   from pg_proc p
   where p.pronamespace = 'private'::regnamespace
     and p.proname in ('normalize_phone', 'normalize_email', 'trim_text', 'set_marketing', 'ensure_account_person',
                       'give_account_its_person', 'people_directory', 'person_matches', 'move_person_records')
     and has_function_privilege('authenticated', p.oid, 'EXECUTE')),
  0,
  'a member can execute none of the private people helpers'
);

set local role authenticated;
set local request.jwt.claims to '{"sub":"aaaa0000-0000-0000-0000-000000000003","role":"authenticated"}';

select is((select count(*)::int from public.people), 1, 'a member reads one person');
select is(
  (select profile_id from public.people),
  'aaaa0000-0000-0000-0000-000000000003'::uuid,
  'the one person a member reads is their own'
);
select throws_ok(
  $$insert into public.people (first_name, last_name) values ('A', 'B')$$,
  '42501', null,
  'a member cannot insert a person'
);
select throws_ok($$update public.people set phone = '+51987654321'$$, '42501', null, 'a member cannot update a person directly');
select throws_ok(
  $$update public.people set profile_id = 'aaaa0000-0000-0000-0000-000000000001'$$,
  '42501', null,
  'a member cannot move their person to another account'
);
select throws_ok($$update public.people set linked_at = now()$$, '42501', null, 'a member cannot set linked_at');
select throws_ok(
  $$update public.people set marketing_granted_at = now(), marketing_granted_by = 'admin'$$,
  '42501', null,
  'a member cannot write the marketing columns directly'
);
select throws_ok(
  $$select private.set_marketing(current_setting('t.nico')::uuid, true, 'admin')$$,
  '42501', null,
  'a member cannot call the private marketing helper'
);
select throws_ok($$delete from public.people$$, '42501', null, 'a member cannot delete a person');
select throws_ok($$select * from public.admin_search_people('')$$, '42501', null, 'a member cannot search the directory');
select throws_ok(
  $$select * from public.admin_get_person(current_setting('t.nico')::uuid)$$,
  '42501', null,
  'a member cannot read through admin_get_person'
);
select throws_ok(
  $$select public.admin_save_person(null, 'A', 'B', null, null, null, false)$$,
  '42501', null,
  'a member cannot register a person'
);
select throws_ok(
  $$select public.admin_delete_person(current_setting('t.nico')::uuid)$$,
  '42501', null,
  'a member cannot delete a person'
);
select throws_ok(
  $$select * from public.admin_find_duplicate_people('a@b.pe', null)$$,
  '42501', null,
  'a member cannot look for duplicates'
);
select throws_ok(
  $$select * from public.admin_list_person_matches()$$,
  '42501', null,
  'a member cannot list possible matches'
);
select throws_ok(
  $$select public.admin_link_person(current_setting('t.nico')::uuid, current_setting('t.nico')::uuid)$$,
  '42501', null,
  'a member cannot link people'
);

reset role;

-- ------------------------------------------------------------
-- 5. The admin registers people without an account.
-- ------------------------------------------------------------
set local role authenticated;
set local request.jwt.claims to '{"sub":"aaaa0000-0000-0000-0000-000000000001","role":"authenticated"}';

select lives_ok(
  $$select public.admin_save_person(null, '  Rosa ', ' Huamán Torres ', '966 111 222', ' 12345678 ', ' Rosa@People.TEST ', true)$$,
  'the admin registers a person without an account'
);
select lives_ok(
  $$select public.admin_save_person(null, 'Hugo', 'Campos', '', '  ', null, false)$$,
  'the admin registers a person with only a name'
);
select throws_ok(
  $$select public.admin_save_person(null, '  ', 'Campos', null, null, null, false)$$,
  '22023', null,
  'a first name is required'
);
select throws_ok(
  $$select public.admin_save_person(null, E'\t', 'Campos', null, null, null, false)$$,
  '22023', null,
  'a first name made only of a tab is no name'
);
select lives_ok(
  $$select public.admin_save_person(null, E'\tIris\n', E' Tello\t', null, E'\t11223344\n', E'\tIris@People.test\n', false)$$,
  'the admin registers a person whose fields come with tabs and line breaks'
);
select throws_ok(
  $$select public.admin_save_person(null, 'Hugo', null, null, null, null, false)$$,
  '22023', null,
  'a last name is required'
);
select throws_ok(
  $$select public.admin_save_person(null, 'Hugo', 'Campos', null, '1234', null, false)$$,
  '22023', null,
  'a DNI has eight digits'
);
select throws_ok(
  $$select public.admin_save_person(null, 'Hugo', 'Campos', null, null, 'ana@', false)$$,
  '22023', null,
  'an invalid email is refused'
);
select throws_ok(
  $$select public.admin_save_person(null, 'Hugo', 'Campos', '98765', null, null, false)$$,
  '22023', null,
  'an invalid phone is refused'
);
select lives_ok(
  $$select public.admin_save_person(null, 'Hugo', 'Nulo', null, null, null, null)$$,
  'a person can be registered without a marketing value'
);

reset role;

select ok(
  (select marketing_granted_at is null and marketing_withdrawn_at is null
   from public.people where first_name = 'Hugo' and last_name = 'Nulo'),
  'no marketing value grants nothing'
);

do $$
begin
  perform set_config('t.rosa', (select id::text from public.people where email = 'rosa@people.test'), true);
  perform set_config('t.hugo', (select id::text from public.people where first_name = 'Hugo' and last_name = 'Campos'), true);
end;
$$;

select is(
  (select row(first_name, last_name, phone, dni, email, profile_id)::text
   from public.people where id = current_setting('t.rosa')::uuid),
  row('Rosa', 'Huamán Torres', '+51966111222', '12345678', 'rosa@people.test', null::uuid)::text,
  'a person is stored normalized: trimmed, the email in lower case, the phone with +51'
);
select is(
  (select marketing_granted_by from public.people where id = current_setting('t.rosa')::uuid),
  'admin',
  'the box ticked by the admin is recorded as granted by the admin'
);
select ok(
  (select phone is null and dni is null and email is null and marketing_granted_at is null
   from public.people where id = current_setting('t.hugo')::uuid),
  'blank optional fields are stored as nothing'
);
select is(
  (select row(first_name, last_name, dni, email)::text from public.people where email = 'iris@people.test'),
  row('Iris', 'Tello', '11223344', 'iris@people.test')::text,
  'all whitespace around the names, the DNI and the email is trimmed'
);

-- ------------------------------------------------------------
-- 6. The admin reads every person, and the directory.
-- ------------------------------------------------------------
insert into public.paid_periods (member_id, starts_on, ends_on, recorded_by)
values ('aaaa0000-0000-0000-0000-000000000003', private.lima_today () - 1, private.lima_today () + 10, null);

set local role authenticated;
set local request.jwt.claims to '{"sub":"aaaa0000-0000-0000-0000-000000000001","role":"authenticated"}';

select is(
  (select count(*)::int from public.people where id = current_setting('t.rosa')::uuid),
  1,
  'the admin reads a person without an account'
);
select is(
  (select count(*)::int from public.people where profile_id = 'aaaa0000-0000-0000-0000-000000000003'),
  1,
  'the admin reads the person of an account'
);
select set_eq(
  $$select full_name from public.admin_search_people('people.test')$$,
  array['Adela Admin', 'Iris Tello', 'Marta Solis', 'Nico Vera', 'Rosa Huamán Torres'],
  'the directory lists people without an account and the accounts with consent and a confirmed email, no others'
);
select results_eq(
  $$select account_id, email, first_name, last_name from public.admin_search_people('nico@people.test')$$,
  $$values ('aaaa0000-0000-0000-0000-000000000003'::uuid, 'nico@people.test'::text, null::text, null::text)$$,
  'an account is listed with its account id, its name and its email'
);
select results_eq(
  $$select account_id, full_name, first_name, last_name, phone, dni, email
    from public.admin_search_people('rosa@people.test')$$,
  $$values (null::uuid, 'Rosa Huamán Torres'::text, 'Rosa'::text, 'Huamán Torres'::text, '+51966111222'::text,
            '12345678'::text, 'rosa@people.test'::text)$$,
  'a person without an account is listed with no account and their own data'
);
select ok(
  current_setting('t.rosa')::uuid in (select id from public.admin_search_people('966 111')),
  'the directory finds a person by the digits of their phone'
);
select results_eq(
  $$select paid_until, is_active from public.admin_search_people('nico@people.test')$$,
  $$values (((now() at time zone 'America/Lima')::date + 10), true)$$,
  'an account is listed with its pase libre, as admin_search_members lists it'
);
select results_eq(
  $$select paid_until, is_active from public.admin_search_people('rosa@people.test')$$,
  $$values (null::date, false)$$,
  'a person without an account has no pase libre'
);
select throws_ok($$select * from public.admin_search_people('', 0)$$, '22023', null, 'the page size is bounded');
select results_eq(
  $$select * from public.admin_get_person(current_setting('t.rosa')::uuid)$$,
  $$select * from public.admin_search_people('rosa@people.test')$$,
  'admin_get_person returns the row the directory lists'
);
select is_empty(
  $$select * from public.admin_get_person('00000000-0000-0000-0000-000000000000')$$,
  'an unknown id returns no row'
);
select results_eq(
  $$select id, full_name from public.admin_search_members('nico@people.test')$$,
  $$values ('aaaa0000-0000-0000-0000-000000000003'::uuid, 'Nico Vera'::text)$$,
  'admin_search_members keeps working'
);

-- The directory applies the gates itself, even to an account that somehow has
-- a person: Uma's email is not confirmed.
reset role;
insert into public.people (profile_id) values ('aaaa0000-0000-0000-0000-000000000004');
set local role authenticated;

select is_empty(
  $$select * from public.admin_search_people('uma@people.test')$$,
  'the directory leaves out an account whose email is not confirmed'
);

reset role;
delete from public.people where profile_id = 'aaaa0000-0000-0000-0000-000000000004';
set local role authenticated;

-- ------------------------------------------------------------
-- 7. Possible duplicates.
-- ------------------------------------------------------------
select results_eq(
  $$select id, account_id, email_matches, phone_matches from public.admin_find_duplicate_people(null, '966-111-222')$$,
  $$values (current_setting('t.rosa')::uuid, null::uuid, false, true)$$,
  'a person with the same phone is a possible duplicate'
);
select is_empty(
  $$select * from public.admin_find_duplicate_people(null, '966111222', current_setting('t.rosa')::uuid)$$,
  'the person being edited is not their own duplicate'
);
select results_eq(
  $$select id, account_id, email_matches, phone_matches from public.admin_find_duplicate_people(' NICO@people.test ', null)$$,
  $$values (current_setting('t.nico')::uuid, 'aaaa0000-0000-0000-0000-000000000003'::uuid, true, false)$$,
  'an account with the same email (once normalized) is a possible duplicate'
);
select is_empty(
  $$select * from public.admin_find_duplicate_people('nico@people.test', null, current_setting('t.nico')::uuid)$$,
  'the account''s own person is left out when it is the one being edited'
);
select results_eq(
  $$select id, email_matches, phone_matches from public.admin_find_duplicate_people('rosa@people.test', '+51966111222')$$,
  $$values (current_setting('t.rosa')::uuid, true, true)$$,
  'a person matching on both is listed once, with both matches'
);
select is_empty($$select * from public.admin_find_duplicate_people(null, null)$$, 'nothing to compare finds nothing');
select throws_ok(
  $$select * from public.admin_find_duplicate_people(null, '123')$$,
  '22023', null,
  'an invalid phone is refused'
);

-- ------------------------------------------------------------
-- 8. The admin edits any person's contact data, and deletes people without
--    an account.
-- ------------------------------------------------------------
reset role;
update public.people set marketing_granted_at = '2020-01-01 00:00:00+00' where id = current_setting('t.rosa')::uuid;
set local role authenticated;

select lives_ok(
  $$select public.admin_save_person(current_setting('t.rosa')::uuid, 'Rosa María', 'Huamán', '+51 912 345 678', null,
                                     'rosa.maria@people.test', true)$$,
  'the admin edits a person without an account'
);
select is(
  (select row(first_name, last_name, phone, dni, email, marketing_granted_at, marketing_withdrawn_at)::text
   from public.people where id = current_setting('t.rosa')::uuid),
  row('Rosa María', 'Huamán', '+51912345678', null::text, 'rosa.maria@people.test',
      '2020-01-01 00:00:00+00'::timestamptz, null::timestamptz)::text,
  'an edit stores the new data and keeps a grant that stays ticked as it was'
);
select lives_ok(
  $$select public.admin_save_person(current_setting('t.rosa')::uuid, 'Rosa María', 'Huamán', '+51912345678', null,
                                     'rosa.maria@people.test', false)$$,
  'the admin unticks the marketing box'
);
select ok(
  (select marketing_withdrawn_at = now() and marketing_granted_at = '2020-01-01 00:00:00+00'
   from public.people where id = current_setting('t.rosa')::uuid),
  'a withdrawal is dated and keeps the grant it withdraws'
);
select lives_ok(
  $$select public.admin_save_person(current_setting('t.rosa')::uuid, 'Rosa María', 'Huamán', '+51912345678', null,
                                     'rosa.maria@people.test', true)$$,
  'the admin ticks it again'
);
select ok(
  (select marketing_granted_at = now() and marketing_granted_by = 'admin' and marketing_withdrawn_at is null
   from public.people where id = current_setting('t.rosa')::uuid),
  'granting again is dated anew and active'
);
-- Marta ticked the box herself at sign-up: an edit of her phone that sends no
-- marketing value leaves her decision as it is.
select lives_ok(
  $$select public.admin_save_person(current_setting('t.marta')::uuid, null, null, '912 000 333', null, null, null)$$,
  'the admin edits an account''s phone without a marketing value'
);
select ok(
  (select phone = '+51912000333' and marketing_granted_by = 'self' and marketing_withdrawn_at is null
   from public.people where id = current_setting('t.marta')::uuid),
  'an edit without a marketing value keeps the member''s own grant'
);
select lives_ok(
  $$select public.admin_save_person(current_setting('t.marta')::uuid, null, null, '912 000 333', '44445555', null, false)$$,
  'the admin edits the phone, DNI and marketing of an account''s person'
);
select is(
  (select row(first_name, last_name, email, phone, dni, marketing_withdrawn_at = now())::text
   from public.people where id = current_setting('t.marta')::uuid),
  row(null::text, null::text, null::text, '+51912000333', '44445555', true)::text,
  'the account''s person gets the phone, the DNI and the withdrawal, and still no name or email of its own'
);
select throws_ok(
  $$select public.admin_save_person(current_setting('t.marta')::uuid, 'Marta', 'Solis', null, null, null, false)$$,
  '22023', 'the name and email of an account''s person are the account''s',
  'the name of an account''s person is the account''s: the admin cannot set one'
);
select throws_ok(
  $$select public.admin_save_person(current_setting('t.marta')::uuid, null, null, null, null, 'otra@people.test', false)$$,
  '22023', 'the name and email of an account''s person are the account''s',
  'the email of an account''s person is the account''s: the admin cannot set one'
);
select throws_ok(
  $$select public.admin_save_person('00000000-0000-0000-0000-000000000000', 'A', 'B', null, null, null, false)$$,
  'P0002', null,
  'an unknown person cannot be edited'
);
select lives_ok(
  $$select public.admin_delete_person(current_setting('t.hugo')::uuid)$$,
  'the admin deletes a person without an account'
);
select is(
  (select count(*)::int from public.people where id = current_setting('t.hugo')::uuid),
  0,
  'the deleted person is gone'
);
select throws_ok(
  $$select public.admin_delete_person(current_setting('t.nico')::uuid)$$,
  'P0002', null,
  'the admin cannot delete the person of an account'
);

reset role;

-- ------------------------------------------------------------
-- 9. A member writes only their own phone and marketing consent.
-- ------------------------------------------------------------
set local role authenticated;
set local request.jwt.claims to '{"sub":"aaaa0000-0000-0000-0000-000000000003","role":"authenticated"}';

select lives_ok($$select public.set_my_phone(' 912 345 678 ')$$, 'a member sets their phone');
select is((select phone from public.people), '+51912345678', 'the member''s phone is stored with +51');
select throws_ok($$select public.set_my_phone('123')$$, '22023', null, 'a member''s invalid phone is refused');
select lives_ok($$select public.set_my_phone('')$$, 'a member removes their phone');
select is((select phone from public.people), null, 'a blank phone clears it');
select lives_ok($$select public.set_my_marketing(true)$$, 'a member ticks the marketing box');
select ok(
  (select marketing_granted_by = 'self' and marketing_granted_at = now() and marketing_withdrawn_at is null
   from public.people),
  'the member''s grant is dated and recorded as their own'
);
select lives_ok($$select public.set_my_marketing(false)$$, 'a member withdraws it');
select ok((select marketing_withdrawn_at = now() from public.people), 'the member''s withdrawal is dated');

reset role;
update public.people
set marketing_granted_at = '2020-01-01 00:00:00+00', marketing_withdrawn_at = '2020-02-01 00:00:00+00'
where profile_id = 'aaaa0000-0000-0000-0000-000000000003';
set local role authenticated;

select lives_ok($$select public.set_my_marketing(true)$$, 'a member ticks it again');
select ok(
  (select marketing_granted_at = now() and marketing_withdrawn_at is null from public.people),
  'the member''s new grant is dated anew and active'
);
select throws_ok($$select public.set_my_marketing(null)$$, '22023', null, 'the member''s box is either ticked or not');

set local request.jwt.claims to '{"sub":"aaaa0000-0000-0000-0000-000000000004","role":"authenticated"}';

select throws_ok($$select public.set_my_phone('912345678')$$, 'P0002', null, 'an account without a person has no phone to set');

set local request.jwt.claims to '{"role":"authenticated"}';

select throws_ok($$select public.set_my_marketing(true)$$, '42501', null, 'a caller without an account writes nothing');

-- Marta ticked the box at sign-up and the admin withdrew it above.
set local request.jwt.claims to '{"sub":"aaaa0000-0000-0000-0000-000000000002","role":"authenticated"}';

select lives_ok($$select public.record_consent('2026-01-01')$$, 'a member accepts the privacy notice again');

reset role;

select ok(
  (select marketing_withdrawn_at is not null from public.people where id = current_setting('t.marta')::uuid),
  'accepting the notice again does not grant marketing again, even to an account that ticked it at sign-up'
);

set local role authenticated;

reset role;

-- ------------------------------------------------------------
-- 10. No link without the admin: possible matches by confirmed email, and the
--     link the admin confirms.
-- ------------------------------------------------------------
set local role authenticated;
set local request.jwt.claims to '{"sub":"aaaa0000-0000-0000-0000-000000000001","role":"authenticated"}';

select lives_ok(
  $$select public.admin_save_person(null, 'Linda', 'Paz', '999 888 777', '87654321', ' LINDA@people.test', true)$$,
  'the admin registers Linda with her email, a DNI and the marketing box'
);
select lives_ok(
  $$select public.admin_save_person(null, 'Gina', 'Gómez', null, null, 'gina@people.test', false)$$,
  'the admin registers Gina with her email'
);
select lives_ok(
  $$select public.admin_save_person(null, 'Tomás', 'Twin', null, null, 'twin@people.test', false)$$,
  'the admin registers a first person with a shared email'
);
select lives_ok(
  $$select public.admin_save_person(null, 'Teresa', 'Twin', null, null, 'twin@people.test', false)$$,
  'the admin registers a second person with the same email'
);
select lives_ok(
  $$select public.admin_save_person(null, 'Pedro', 'Ruiz', null, null, null, false)$$,
  'the admin registers Pedro with no email'
);

reset role;

do $$
begin
  perform set_config('t.linda', (select id::text from public.people where email = 'linda@people.test'), true);
  perform set_config('t.gina', (select id::text from public.people where email = 'gina@people.test'), true);
  perform set_config('t.tomas', (select id::text from public.people where first_name = 'Tomás' and last_name = 'Twin'), true);
  perform set_config('t.teresa', (select id::text from public.people where first_name = 'Teresa' and last_name = 'Twin'), true);
  perform set_config('t.pedro', (select id::text from public.people where first_name = 'Pedro' and last_name = 'Ruiz'), true);
end;
$$;

-- Linda's account accepts the notice again while its email is unconfirmed: one
-- of the moments an account gets its person, refused for an unconfirmed email.
set local role authenticated;
set local request.jwt.claims to '{"sub":"aaaa0000-0000-0000-0000-000000000006","role":"authenticated"}';
select lives_ok($$select public.record_consent('2026-01-01')$$, 'an account with an unconfirmed email accepts the notice again');
reset role;

select ok(
  (select profile_id is null from public.people where id = current_setting('t.linda')::uuid),
  'an account with an unconfirmed email is not linked to the person registered with that email'
);
select is(
  (select count(*)::int from public.people where profile_id = 'aaaa0000-0000-0000-0000-000000000006'),
  0,
  'the account with an unconfirmed email has no person'
);

update auth.users set email_confirmed_at = now() where id = 'aaaa0000-0000-0000-0000-000000000006';

do $$
begin
  perform set_config('t.linda_account', (select id::text from public.people where profile_id = 'aaaa0000-0000-0000-0000-000000000006'), true);
end;
$$;

select ok(
  (select profile_id is null and first_name = 'Linda' and email = 'linda@people.test'
   from public.people where id = current_setting('t.linda')::uuid),
  'confirming the email links nothing: the registered person stays without an account, with their own name and email'
);
select isnt(
  current_setting('t.linda_account')::uuid,
  current_setting('t.linda')::uuid,
  'the account gets a new person of its own'
);

set local role authenticated;
set local request.jwt.claims to '{"sub":"aaaa0000-0000-0000-0000-000000000006","role":"authenticated"}';

select results_eq(
  $$select id from public.people$$,
  $$values (current_setting('t.linda_account')::uuid)$$,
  'the account reads its own person and nothing of the registered one'
);
select lives_ok($$select public.set_my_phone('955 000 111')$$, 'the account adds a phone of its own');

reset role;

select ok(
  (select profile_id is null from public.people where id = current_setting('t.gina')::uuid),
  'a Google account is not linked before it accepts the privacy notice'
);

set local role authenticated;
set local request.jwt.claims to '{"sub":"aaaa0000-0000-0000-0000-000000000005","role":"authenticated"}';

select lives_ok($$select public.record_consent('2026-01-01')$$, 'the Google account accepts the notice');

reset role;

select ok(
  (select profile_id is null from public.people where id = current_setting('t.gina')::uuid),
  'accepting the notice links nothing either'
);
select ok(
  (select marketing_granted_at is null from public.people where profile_id = 'aaaa0000-0000-0000-0000-000000000005'),
  'a marketing flag in Google''s metadata grants nothing: a Google account grants it from Mi cuenta'
);

-- The real email sign-up: the box ticked, the account created unconfirmed and
-- its email confirmed later by GoTrue's UPDATE.
update auth.users set email_confirmed_at = now() where id = 'aaaa0000-0000-0000-0000-000000000009';

select ok(
  (select marketing_granted_by = 'self' and marketing_granted_at = now() and marketing_withdrawn_at is null
   from public.people where profile_id = 'aaaa0000-0000-0000-0000-000000000009'),
  'the box ticked at an email sign-up is recorded when the email is confirmed later'
);

-- A Google account whose metadata has no name keeps a blank account name.
set local role authenticated;
set local request.jwt.claims to '{"sub":"aaaa0000-0000-0000-0000-00000000000a","role":"authenticated"}';

select lives_ok($$select public.record_consent('2026-01-01')$$, 'a Google account with no name accepts the notice');

set local request.jwt.claims to '{"sub":"aaaa0000-0000-0000-0000-000000000001","role":"authenticated"}';

select results_eq(
  $$select full_name from public.admin_search_people('noname')$$,
  $$values ('noname@people.test'::text)$$,
  'an account with no name is listed and found under its email'
);

reset role;

update auth.users set email_confirmed_at = now()
where id in ('aaaa0000-0000-0000-0000-000000000007', 'aaaa0000-0000-0000-0000-000000000008');

select is(
  (select count(*)::int from public.people where email = 'twin@people.test' and profile_id is null),
  2,
  'when two people share the email, neither is linked'
);
select ok(
  (select first_name is null from public.people where profile_id = 'aaaa0000-0000-0000-0000-000000000007'),
  'the account with that email gets a person of its own instead'
);
select ok(
  (select profile_id is null from public.people where first_name = 'Pedro' and last_name = 'Ruiz'),
  'a person is never linked by name'
);
select is(
  (select count(*)::int from public.people where profile_id = 'aaaa0000-0000-0000-0000-000000000008'),
  1,
  'the account with the same name gets its own person'
);

do $$
begin
  perform set_config('t.tina_account', (select id::text from public.people where profile_id = 'aaaa0000-0000-0000-0000-000000000007'), true);
  perform set_config('t.pedro_account', (select id::text from public.people where profile_id = 'aaaa0000-0000-0000-0000-000000000008'), true);
end;
$$;

-- A match needs the account's email confirmed. Uma's is not: her account gets a
-- person by hand here, and someone is registered with her email.
insert into public.people (profile_id) values ('aaaa0000-0000-0000-0000-000000000004');
insert into public.people (first_name, last_name, email) values ('Uma', 'Registrada', 'uma@people.test');

set local role authenticated;
set local request.jwt.claims to '{"sub":"aaaa0000-0000-0000-0000-000000000001","role":"authenticated"}';

select is_empty(
  $$select * from public.admin_list_person_matches() where email = 'uma@people.test'$$,
  'an account whose email is not confirmed is never a possible match'
);

reset role;
delete from public.people where profile_id = 'aaaa0000-0000-0000-0000-000000000004' or email = 'uma@people.test';
set local role authenticated;

select results_eq(
  $$select person_id, person_full_name, account_person_id, account_id, account_full_name, email
    from public.admin_list_person_matches(current_setting('t.linda')::uuid)$$,
  $$values (current_setting('t.linda')::uuid, 'Linda Paz'::text, current_setting('t.linda_account')::uuid,
            'aaaa0000-0000-0000-0000-000000000006'::uuid, 'Linda Paz Ortiz'::text, 'linda@people.test'::text)$$,
  'a registered person and the account with the same confirmed email are a possible match'
);
select results_eq(
  $$select person_id from public.admin_list_person_matches(current_setting('t.linda_account')::uuid)$$,
  $$values (current_setting('t.linda')::uuid)$$,
  'the match is found from the account''s side too'
);
select set_eq(
  $$select person_id from public.admin_list_person_matches(current_setting('t.tina_account')::uuid)$$,
  $$values (current_setting('t.tomas')::uuid), (current_setting('t.teresa')::uuid)$$,
  'every registered person with the account''s email is a possible match'
);
select is(
  (select count(*)::int from public.admin_list_person_matches() where email like '%@people.test'),
  4,
  'the whole list holds Linda, Gina and the two Twins'
);
select results_eq(
  $$select id, has_match from public.admin_search_people('linda@people.test')$$,
  $$values (current_setting('t.linda')::uuid, true), (current_setting('t.linda_account')::uuid, true)$$,
  'the directory lists both, each with its possible match'
);
select is(
  (select has_match from public.admin_get_person(current_setting('t.rosa')::uuid)),
  false,
  'a person with no possible match says so'
);

select throws_ok(
  $$select public.admin_link_person(current_setting('t.pedro')::uuid, current_setting('t.pedro_account')::uuid)$$,
  '23514', null,
  'a link is refused when the emails do not match'
);
select throws_ok(
  $$select public.admin_link_person('00000000-0000-0000-0000-000000000000', current_setting('t.linda_account')::uuid)$$,
  'P0002', null,
  'a link to a registered person who is gone is refused'
);
select throws_ok(
  $$select public.admin_link_person(current_setting('t.linda')::uuid, '00000000-0000-0000-0000-000000000000')$$,
  'P0002', null,
  'a link to an account''s person who is gone is refused'
);
select throws_ok(
  $$select public.admin_link_person(current_setting('t.linda')::uuid, current_setting('t.rosa')::uuid)$$,
  'P0002', null,
  'the account side of a link must be the person of an account'
);
select throws_ok(
  $$select public.admin_link_person(current_setting('t.gina')::uuid, current_setting('t.gina')::uuid)$$,
  'P0002', null,
  'a link with the same id on both sides is refused'
);
-- What one session can pin of the link's concurrency: it locks the account's
-- profile before the people rows, the order an account's deletion takes them.
-- That this order prevents the deadlock needs two sessions (see the migration).
select ok(
  (select position('for key share' in d) between 1 and position('for update' in d) - 1
   from (select lower(pg_get_functiondef('public.admin_link_person(uuid, uuid)'::regprocedure)) as d) f),
  'admin_link_person locks the account''s profile before the people rows'
);
select lives_ok(
  $$select public.admin_save_person(current_setting('t.linda_account')::uuid, null, null, '955 000 111', '11112222', null, false)$$,
  'the admin sets a DNI on an account''s own person'
);

select is(
  public.admin_link_person(current_setting('t.linda')::uuid, current_setting('t.linda_account')::uuid),
  current_setting('t.linda')::uuid,
  'the admin links the registered person to the account'
);

reset role;

select is(
  (select profile_id from public.people where id = current_setting('t.linda')::uuid),
  'aaaa0000-0000-0000-0000-000000000006'::uuid,
  'the registered person is now the account''s person'
);
select is(
  (select count(*)::int from public.people where id = current_setting('t.linda_account')::uuid),
  0,
  'the account''s own row goes away'
);
select is(
  (select count(*)::int from public.people where profile_id = 'aaaa0000-0000-0000-0000-000000000006'),
  1,
  'the account has one person'
);
select ok(
  (select first_name is null and last_name is null and email is null
     and phone = '+51999888777' and dni = '87654321'
     and marketing_granted_by = 'admin' and marketing_withdrawn_at is null and linked_at = now()
   from public.people where id = current_setting('t.linda')::uuid),
  'the linked person keeps the registered phone, DNI and marketing, takes the account''s name and email, and is dated'
);

set local role authenticated;
set local request.jwt.claims to '{"sub":"aaaa0000-0000-0000-0000-000000000006","role":"authenticated"}';

select results_eq(
  $$select id from public.people$$,
  $$values (current_setting('t.linda')::uuid)$$,
  'after the link the account reads the linked person'
);

set local request.jwt.claims to '{"sub":"aaaa0000-0000-0000-0000-000000000001","role":"authenticated"}';

select results_eq(
  $$select id, account_id, full_name, has_match from public.admin_search_people('linda@people.test')$$,
  $$values (current_setting('t.linda')::uuid, 'aaaa0000-0000-0000-0000-000000000006'::uuid, 'Linda Paz Ortiz'::text, false)$$,
  'the directory lists the linked person once, with the account''s name and no match left'
);
select lives_ok(
  $$select public.admin_save_person(current_setting('t.linda')::uuid, null, null, '911 222 333', '87654321', null, true)$$,
  'the admin edits the contact data of a linked person'
);
select is(
  (select phone from public.people where id = current_setting('t.linda')::uuid),
  '+51911222333',
  'the linked person''s phone is the one the admin set'
);
select throws_ok(
  $$select public.admin_link_person(current_setting('t.linda')::uuid, current_setting('t.linda_account')::uuid)$$,
  'P0002', null,
  'linking again is refused: the account''s own row is gone'
);
select throws_ok(
  $$select public.admin_link_person(current_setting('t.linda')::uuid, current_setting('t.tina_account')::uuid)$$,
  '23505', null,
  'a registered person who already has an account cannot be linked again'
);

-- Tina's own row has a phone and a withdrawal more recent than the grant the
-- admin recorded for Tomás.
reset role;
update public.people
set phone = '+51955222333', marketing_granted_at = '2020-01-01 00:00:00+00', marketing_granted_by = 'self',
  marketing_withdrawn_at = '2022-01-01 00:00:00+00'
where profile_id = 'aaaa0000-0000-0000-0000-000000000007';
update public.people
set marketing_granted_at = '2021-01-01 00:00:00+00', marketing_granted_by = 'admin'
where id = current_setting('t.tomas')::uuid;
set local role authenticated;

select lives_ok(
  $$select public.admin_link_person(current_setting('t.tomas')::uuid, current_setting('t.tina_account')::uuid)$$,
  'the admin links one of the two people who share the email'
);
select is_empty(
  $$select * from public.admin_list_person_matches(current_setting('t.teresa')::uuid)$$,
  'once the account has a linked person, the other person with its email is no longer a match'
);

reset role;

select is(
  (select phone from public.people where id = current_setting('t.tomas')::uuid),
  '+51955222333',
  'a phone the registered person lacks comes from the account''s own row'
);
select ok(
  (select marketing_granted_by = 'self' and marketing_granted_at = '2020-01-01 00:00:00+00'
     and marketing_withdrawn_at = '2022-01-01 00:00:00+00'
   from public.people where id = current_setting('t.tomas')::uuid),
  'the more recent marketing decision of the two is kept: the account''s withdrawal is not lost'
);

-- Gina: the account's own grant is newer than the registered person's
-- withdrawal; and for a moment the account has no recorded consent.
do $$
begin
  perform set_config('t.gina_account', (select id::text from public.people where profile_id = 'aaaa0000-0000-0000-0000-000000000005'), true);
end;
$$;
update public.people
set marketing_granted_at = '2020-01-01 00:00:00+00', marketing_granted_by = 'admin',
  marketing_withdrawn_at = '2021-01-01 00:00:00+00'
where id = current_setting('t.gina')::uuid;
update public.people
set marketing_granted_at = '2022-01-01 00:00:00+00', marketing_granted_by = 'self', marketing_withdrawn_at = null
where profile_id = 'aaaa0000-0000-0000-0000-000000000005';
update public.profiles set consent_at = null where id = 'aaaa0000-0000-0000-0000-000000000005';
set local role authenticated;

select throws_ok(
  $$select public.admin_link_person(current_setting('t.gina')::uuid, current_setting('t.gina_account')::uuid)$$,
  '23514', null,
  'a link is refused while the account has no recorded consent'
);

reset role;
update public.profiles set consent_at = now() where id = 'aaaa0000-0000-0000-0000-000000000005';
set local role authenticated;

select lives_ok(
  $$select public.admin_link_person(current_setting('t.gina')::uuid, current_setting('t.gina_account')::uuid)$$,
  'the admin links Gina once the account has its consent again'
);

reset role;

select ok(
  (select marketing_granted_by = 'self' and marketing_granted_at = '2022-01-01 00:00:00+00'
     and marketing_withdrawn_at is null
   from public.people where id = current_setting('t.gina')::uuid),
  'the account''s newer grant is kept over the registered person''s older withdrawal'
);

-- private.ensure_account_person is what the migration's backfill runs for
-- every existing account.
delete from public.people where profile_id = 'aaaa0000-0000-0000-0000-000000000003';

do $$
begin
  perform private.ensure_account_person ('aaaa0000-0000-0000-0000-000000000003');
  perform private.ensure_account_person ('aaaa0000-0000-0000-0000-000000000003');
  perform private.ensure_account_person ('aaaa0000-0000-0000-0000-000000000004');
end;
$$;

select is(
  (select count(*)::int from public.people where profile_id = 'aaaa0000-0000-0000-0000-000000000003'),
  1,
  'ensure_account_person gives an account in the directory one person, however often it runs'
);
select is(
  (select count(*)::int from public.people where profile_id = 'aaaa0000-0000-0000-0000-000000000004'),
  0,
  'ensure_account_person gives nothing to an account whose email is not confirmed'
);

-- ------------------------------------------------------------
-- 11. A deleted account takes its person with it.
-- ------------------------------------------------------------
set local role authenticated;
set local request.jwt.claims to '{"sub":"aaaa0000-0000-0000-0000-000000000002","role":"authenticated"}';

select lives_ok($$select public.delete_my_account()$$, 'a member deletes their account');

reset role;

select is(
  (select count(*)::int from public.people where profile_id = 'aaaa0000-0000-0000-0000-000000000002'),
  0,
  'deleting an account deletes its person'
);
select is(private.delete_account ('aaaa0000-0000-0000-0000-000000000006'), 1, 'a purge deletes an account linked to a registered person');
select is(
  (select count(*)::int from public.people where id = current_setting('t.linda')::uuid),
  0,
  'the linked person goes with the account'
);

-- A registered person who only shares a name (Pedro) or an email (Teresa) with
-- an account is untouched when that account goes.
do $$
begin
  perform set_config('t.pedro_row', (select row(p.*)::text from public.people p where p.id = current_setting('t.pedro')::uuid), true);
  perform set_config('t.teresa_row', (select row(p.*)::text from public.people p where p.id = current_setting('t.teresa')::uuid), true);
end;
$$;

set local role authenticated;
set local request.jwt.claims to '{"sub":"aaaa0000-0000-0000-0000-000000000008","role":"authenticated"}';

select lives_ok($$select public.delete_my_account()$$, 'an account with the name of a registered person deletes itself');

reset role;

select is(
  (select row(p.*)::text from public.people p where p.id = current_setting('t.pedro')::uuid),
  current_setting('t.pedro_row'),
  'deleting an account leaves the registered person with its name unchanged'
);
select is(private.delete_account ('aaaa0000-0000-0000-0000-000000000007'), 1, 'a purge deletes an account whose email a registered person shares');
select is(
  (select row(p.*)::text from public.people p where p.id = current_setting('t.teresa')::uuid),
  current_setting('t.teresa_row'),
  'purging an account leaves the registered person with its email unchanged'
);

select * from finish();

rollback;
