-- Reasons of a class change (20261223120000_class_change_reasons.sql;
-- odd/tasks/class-reasons T2, S1-S3): the list grouped by who is responsible,
-- and the reason of each cancellation, postponement and replacement.
-- Fixtures are inserted as postgres, in March 2026, with a room and teachers of
-- their own; roles are switched with `set local role`. The outer rollback undoes
-- everything.
begin;

select plan(24);

-- ---- fixtures (as postgres) ----
insert into auth.users (
  id, instance_id, aud, role, email, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at
) values
  (
    'd8000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-000000000000',
    'authenticated', 'authenticated', 'reason-admin@example.com', now(),
    '{"provider":"email","providers":["email"]}',
    '{"full_name":"Admin Reason","consent_version":"2026-01-01"}', now(), now()
  ),
  (
    'd8000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-000000000000',
    'authenticated', 'authenticated', 'reason-member@example.com', now(),
    '{"provider":"email","providers":["email"]}',
    '{"full_name":"Member Reason","consent_version":"2026-01-01"}', now(), now()
  );
update public.profiles set is_admin = true where id = 'd8000000-0000-0000-0000-0000000000a1';

insert into public.rooms (id, name) values ('reason-room', 'Reason Room');
insert into public.genres (id, name) values ('reason-genre', 'Reason Genre');
insert into public.teachers (id, name) values ('reason-titular', 'Reason Titular'), ('reason-other', 'Reason Other');
-- Wednesdays 4, 11, 18 and 25 March 2026.
insert into public.courses (id, genre_id, teacher_id, room_id, level, starts_on) values
  ('d8100000-0000-0000-0000-0000000000a1', 'reason-genre', 'reason-titular', 'reason-room', 'A', '2026-03-01');
insert into public.course_cycles (id, course_id, starts_on, ends_on) values
  ('d8110000-0000-0000-0000-0000000000a1', 'd8100000-0000-0000-0000-0000000000a1', '2026-03-01', '2026-03-31');
insert into public.cycle_slots (cycle_id, weekday, starts_at, ends_at) values
  ('d8110000-0000-0000-0000-0000000000a1', 3, '19:00', '20:30');
insert into public.class_cancellations (id, course_id, date, starts_at) values
  ('d8200000-0000-0000-0000-000000000001', 'd8100000-0000-0000-0000-0000000000a1', '2026-03-04', '19:00');
insert into public.class_postponements (id, course_id, date, starts_at, new_date, new_starts_at, new_ends_at) values
  ('d8300000-0000-0000-0000-000000000001', 'd8100000-0000-0000-0000-0000000000a1', '2026-03-11', '19:00',
    '2026-03-14', '13:00', '14:30');
insert into public.class_replacements (id, course_id, date, starts_at, teacher_id) values
  ('d8400000-0000-0000-0000-000000000001', 'd8100000-0000-0000-0000-0000000000a1', '2026-03-18', '19:00', 'reason-other'),
  ('d8400000-0000-0000-0000-000000000002', 'd8100000-0000-0000-0000-0000000000a1', '2026-03-25', '19:00', 'reason-other');

select ok(
  (select relrowsecurity from pg_class where oid = 'public.class_change_reasons'::regclass),
  'RLS is enabled on class_change_reasons'
);

-- ---- admin ----
set local role authenticated;
set local request.jwt.claims to '{"sub":"d8000000-0000-0000-0000-0000000000a1","role":"authenticated"}';

select results_eq(
  $$select id, party, label from public.class_change_reasons order by position$$,
  $$values
    ('teacher-emergency', 'teacher', 'Emergencia'),
    ('teacher-health', 'teacher', 'Salud'),
    ('teacher-personal', 'teacher', 'Personal'),
    ('academy-not-opened', 'academy', 'El encargado no abrió'),
    ('academy-manager-health', 'academy', 'Salud del encargado'),
    ('academy-maintenance', 'academy', 'Mantenimiento del local'),
    ('external-holiday', 'external', 'Feriado decretado'),
    ('external-strike', 'external', 'Paro'),
    ('other', 'other', 'Otro motivo')$$,
  'the admin reads the reasons grouped by who is responsible'
);
select throws_ok(
  $$insert into public.class_change_reasons (id, party, label, position) values ('new', 'other', 'New', 99)$$,
  '42501', null, 'the list is not written through the API'
);

select lives_ok(
  $$insert into public.class_cancellation_reasons (cancellation_id, reason_id)
    values ('d8200000-0000-0000-0000-000000000001', 'academy-maintenance')$$,
  'a cancellation takes a reason without a detail'
);
select lives_ok(
  $$insert into public.class_postponement_reasons (postponement_id, reason_id, reason)
    values ('d8300000-0000-0000-0000-000000000001', 'other', 'Rehearsal')$$,
  'a postponement takes another reason with its detail'
);
select lives_ok(
  $$insert into public.class_replacement_notes (replacement_id, reason_id, note)
    values ('d8400000-0000-0000-0000-000000000001', 'teacher-personal', 'At a congress')$$,
  'a replacement takes a reason and a detail'
);
select lives_ok(
  $$insert into public.class_replacement_notes (replacement_id, note)
    values ('d8400000-0000-0000-0000-000000000002', 'Only a text')$$,
  'a text without a reason is still accepted, as the earlier code sends it'
);

select throws_ok(
  $$update public.class_cancellation_reasons set reason_id = 'other'$$,
  '23514', null, 'another reason needs its detail on a cancellation'
);
select throws_ok(
  $$update public.class_postponement_reasons set reason = null$$,
  '23514', null, 'another reason needs its detail on a postponement'
);
select throws_ok(
  $$update public.class_replacement_notes set reason_id = 'other', note = null$$,
  '23514', null, 'another reason needs its detail on a replacement'
);
select throws_ok(
  $$update public.class_cancellation_reasons set reason_id = null$$,
  '23514', null, 'a cancellation reason is never empty'
);
select throws_ok(
  $$update public.class_replacement_notes set reason_id = null, note = null$$,
  '23514', null, 'a replacement reason is never empty'
);
select throws_ok(
  $$update public.class_cancellation_reasons set reason_id = 'unknown'$$,
  '23503', null, 'a reason is one of the list'
);
select throws_ok(
  $$update public.class_cancellation_reasons set reason = ''$$,
  '23514', null, 'a detail is not blank'
);

select results_eq(
  $$select class_date, replacement_reason_party, replacement_reason_label, replacement_note
    from public.admin_taught_classes('2026-03-01', '2026-03-31')
    where course_id = 'd8100000-0000-0000-0000-0000000000a1'$$,
  $$values
    ('2026-03-14'::date, null::text, null::text, null::text),
    ('2026-03-18'::date, 'teacher', 'Personal', 'At a congress'),
    ('2026-03-25'::date, null::text, null::text, 'Only a text')$$,
  'the taught classes carry the reason of a replacement'
);

-- ---- member, anon ----
set local request.jwt.claims to '{"sub":"d8000000-0000-0000-0000-0000000000b1","role":"authenticated"}';
select is_empty($$select 1 from public.class_change_reasons$$, 'a member reads no list');
select is_empty(
  $$select reason_id from public.class_cancellation_reasons$$, 'a member reads no reason of a cancellation'
);
select throws_ok(
  $$select * from public.admin_taught_classes('2026-03-01', '2026-03-31')$$,
  '42501', null, 'a member cannot read the taught classes'
);

reset role;
set local role anon;
set local request.jwt.claims to '{"role":"anon"}';
select throws_ok(
  $$select 1 from public.class_change_reasons$$, '42501', null, 'anon cannot read the list'
);
select throws_ok(
  $$select * from public.admin_taught_classes('2026-03-01', '2026-03-31')$$,
  '42501', null, 'anon cannot call the function'
);

-- ---- the list as the owner edits it ----
reset role;
select throws_ok(
  $$delete from public.class_change_reasons where id = 'teacher-personal'$$,
  '23503', null, 'a reason in use cannot be deleted'
);
select throws_ok(
  $$insert into public.class_change_reasons (id, party, label, position) values ('new', 'nobody', 'New', 99)$$,
  '23514', null, 'the responsible party is one of the four'
);

select throws_ok(
  $$insert into public.class_change_reasons (id, party, label, position) values ('rehearsal', 'other', 'Rehearsal', 99)$$,
  '23514', null, 'the group "other" has only the reason that asks for a text'
);
select lives_ok(
  $$insert into public.class_change_reasons (id, party, label, position) values ('academy-rehearsal', 'academy', 'Rehearsal', 65)$$,
  'a new reason of a responsible party is just a row'
);

select * from finish();
rollback;
