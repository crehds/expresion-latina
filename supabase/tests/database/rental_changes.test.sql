-- Rental changes (20261225140000_rental_changes.sql; odd/tasks/single-class-rental-changes
-- S4 S6): postponing a rental, its old date, and the agreements with the renter.
-- Fixtures sit in a room of their own, far from the seed's dates; roles are switched with
-- `set local role`. The outer rollback undoes everything.
begin;

select plan(31);

select ok(
  (select bool_and(relrowsecurity) from pg_class where oid in (
    'public.rental_postponements'::regclass, 'public.rental_agreements'::regclass
  )),
  'RLS is enabled on both tables'
);

insert into auth.users (
  id, instance_id, aud, role, email, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at
) values
  (
    'd6000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-000000000000',
    'authenticated', 'authenticated', 'chg-admin@example.com', now(),
    '{"provider":"email","providers":["email"]}',
    '{"full_name":"Admin Changes","consent_version":"2026-01-01"}', now(), now()
  ),
  (
    'd6000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-000000000000',
    'authenticated', 'authenticated', 'chg-member@example.com', now(),
    '{"provider":"email","providers":["email"]}',
    '{"full_name":"Member Changes","consent_version":"2026-01-01"}', now(), now()
  );
update public.profiles set is_admin = true where id = 'd6000000-0000-0000-0000-0000000000a1';

insert into public.rooms (id, name) values ('chg-room', 'Change Room');
insert into public.renters (id, name) values ('d6200000-0000-0000-0000-0000000000a1', 'Renter Change');
insert into public.rentals (id, room_id, renter_id, date, starts_at, ends_at, rent, cancelled_at) values
  ('d6300000-0000-0000-0000-000000000001', 'chg-room', 'd6200000-0000-0000-0000-0000000000a1', '2031-07-02', '12:00', '14:00', 80, null),
  ('d6300000-0000-0000-0000-000000000002', 'chg-room', 'd6200000-0000-0000-0000-0000000000a1', '2031-07-03', '12:00', '14:00', 80, null),
  ('d6300000-0000-0000-0000-000000000003', 'chg-room', 'd6200000-0000-0000-0000-0000000000a1', '2031-07-04', '12:00', '14:00', 80, now()),
  ('d6300000-0000-0000-0000-000000000004', 'chg-room', 'd6200000-0000-0000-0000-0000000000a1', '2031-07-05', '12:00', '14:00', 80, null);
insert into public.recurring_rentals (id, room_id, renter_id, weekdays, starts_at, ends_at, starts_on) values
  ('d6400000-0000-0000-0000-000000000001', 'chg-room', 'd6200000-0000-0000-0000-0000000000a1', '{1}', '08:00', '09:00', '2031-07-01');
insert into public.rent_payments (rental_id, amount, method, paid_on) values
  ('d6300000-0000-0000-0000-000000000001', 80, 'cash', '2031-06-01');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"d6000000-0000-0000-0000-0000000000b1","role":"authenticated"}', true);

select throws_ok(
  $$select public.admin_postpone_rental('d6300000-0000-0000-0000-000000000001', '2031-07-09', '12:00', '13:30')$$,
  '42501', null, 'a member cannot postpone a rental'
);
select throws_ok(
  $$insert into public.rental_agreements (rental_id, agreement) values ('d6300000-0000-0000-0000-000000000001', 'x')$$,
  '42501', null, 'a member cannot record an agreement'
);

select set_config('request.jwt.claims', '{"sub":"d6000000-0000-0000-0000-0000000000a1","role":"authenticated"}', true);

select throws_ok(
  $$select public.admin_postpone_rental('d6300000-0000-0000-0000-000000000009', '2031-07-09', '12:00', '13:30')$$,
  'P0002', null, 'an unknown rental is refused'
);
select throws_ok(
  $$select public.admin_postpone_rental('d6300000-0000-0000-0000-000000000003', '2031-07-09', '12:00', '13:30')$$,
  '22023', 'the rental is cancelled', 'a cancelled rental is not postponed'
);
select throws_ok(
  $$select public.admin_postpone_rental('d6300000-0000-0000-0000-000000000001', '2031-07-02', '12:00', '14:00')$$,
  '22023', 'the date and hours are the same', 'the same date and hours are refused'
);
select throws_ok(
  $$select public.admin_postpone_rental('d6300000-0000-0000-0000-000000000001', '2020-07-09', '12:00', '14:00')$$,
  '22023', 'the date is past', 'a date already past is refused'
);
select throws_ok(
  $$select public.admin_postpone_rental('d6300000-0000-0000-0000-000000000001', '2031-07-09', '07:00', '08:00')$$,
  '23514', null, 'hours before 08:00 are refused'
);
select throws_ok(
  $$select public.admin_postpone_rental('d6300000-0000-0000-0000-000000000001', '2031-07-09', '22:00', '23:00')$$,
  '23514', null, 'hours after 22:30 are refused'
);
select throws_ok(
  $$select public.admin_postpone_rental('d6300000-0000-0000-0000-000000000001', '2031-07-03', '13:00', '15:00')$$,
  '23P01', null, 'a room taken by another rental is refused'
);
-- 2031-07-07 is a Monday: the repeating rental has the room from 08:00 to 09:00.
select throws_ok(
  $$select public.admin_postpone_rental('d6300000-0000-0000-0000-000000000001', '2031-07-07', '08:30', '10:00')$$,
  '23P01', null, 'a room taken by a repeating rental is refused'
);
select is(
  (select count(*)::int from public.rental_postponements where rental_id = 'd6300000-0000-0000-0000-000000000001'),
  0, 'a refused postponement records nothing'
);

select lives_ok(
  $$select public.admin_postpone_rental('d6300000-0000-0000-0000-000000000001', '2031-07-09', '12:00', '13:30', '  Viaja esa semana.  ')$$,
  'an admin postpones a rental'
);
select results_eq(
  $$select date, starts_at, ends_at, rent from public.rentals where id = 'd6300000-0000-0000-0000-000000000001'$$,
  $$values ('2031-07-09'::date, '12:00'::time, '13:30'::time, 80.00::numeric(10, 2))$$,
  'the rental moves and keeps its rent'
);
select results_eq(
  $$select old_date, old_starts_at, old_ends_at, reason, created_by from public.rental_postponements
    where rental_id = 'd6300000-0000-0000-0000-000000000001'$$,
  $$values ('2031-07-02'::date, '12:00'::time, '14:00'::time, 'Viaja esa semana.', 'd6000000-0000-0000-0000-0000000000a1'::uuid)$$,
  'the old date, hours and reason are recorded'
);
select is(
  (select count(*)::int from public.rent_payments where rental_id = 'd6300000-0000-0000-0000-000000000001'),
  1, 'its payments stay'
);
select lives_ok(
  $$select public.admin_postpone_rental('d6300000-0000-0000-0000-000000000001', '2031-07-09', '12:00', '14:00', '')$$,
  'it can be postponed again, by hours only and with no reason'
);
select is(
  (select count(*)::int from public.rental_postponements
    where rental_id = 'd6300000-0000-0000-0000-000000000001' and reason is null),
  1, 'an empty reason is no reason'
);
select throws_ok(
  $$insert into public.rental_postponements (rental_id, old_date, old_starts_at, old_ends_at)
    values ('d6300000-0000-0000-0000-000000000001', '2031-07-02', '12:00', '14:00')$$,
  '42501', null, 'postponements are written only by the function'
);

-- ---- agreements ----
select lives_ok(
  $$insert into public.rental_agreements (rental_id, agreement) values ('d6300000-0000-0000-0000-000000000003', 'Sin devolución.')$$,
  'an agreement of one rental, with no refund'
);
select lives_ok(
  $$insert into public.rental_agreements (recurring_rental_id, month, agreement, amount, method, refunded_on)
    values ('d6400000-0000-0000-0000-000000000001', '2031-07-01', 'Se devuelve una fecha.', 20, 'transfer', '2031-07-02')$$,
  'an agreement of a month of a repeating rental, with its refund'
);
select throws_ok(
  $$insert into public.rental_agreements (rental_id, agreement, amount) values ('d6300000-0000-0000-0000-000000000003', 'x', 20)$$,
  '23514', null, 'a refund needs amount, method and date'
);
select throws_ok(
  $$insert into public.rental_agreements (rental_id, agreement, amount, method, refunded_on)
    values ('d6300000-0000-0000-0000-000000000003', 'x', 0, 'cash', '2031-07-02')$$,
  '23514', null, 'a refund is more than zero'
);
select throws_ok(
  $$insert into public.rental_agreements (rental_id, agreement) values ('d6300000-0000-0000-0000-000000000003', '')$$,
  '23514', null, 'an agreement needs its text'
);
select throws_ok(
  $$insert into public.rental_agreements (recurring_rental_id, agreement) values ('d6400000-0000-0000-0000-000000000001', 'x')$$,
  '23514', null, 'a repeating rental needs the month'
);
select throws_ok(
  $$insert into public.rental_agreements (recurring_rental_id, month, agreement) values ('d6400000-0000-0000-0000-000000000001', '2031-07-02', 'x')$$,
  '23514', null, 'the month is its first day'
);
select throws_ok(
  $$delete from public.rentals where id = 'd6300000-0000-0000-0000-000000000003'$$,
  '23503', null, 'a rental with agreements is not deleted'
);
select throws_ok(
  $$delete from public.recurring_rentals where id = 'd6400000-0000-0000-0000-000000000001'$$,
  '23503', null, 'a repeating rental with agreements is not deleted'
);
select lives_ok(
  $$delete from public.rental_agreements where rental_id = 'd6300000-0000-0000-0000-000000000003'$$,
  'an admin removes an agreement'
);
select public.admin_postpone_rental('d6300000-0000-0000-0000-000000000004', '2031-07-12', '12:00', '14:00');
select lives_ok(
  $$delete from public.rentals where id = 'd6300000-0000-0000-0000-000000000004'$$,
  'a postponed rental with no payments and no agreements is deleted as before'
);

select set_config('request.jwt.claims', '{"sub":"d6000000-0000-0000-0000-0000000000b1","role":"authenticated"}', true);
select is(
  (select count(*)::int from public.rental_agreements) + (select count(*)::int from public.rental_postponements),
  0, 'a member reads neither table'
);

select * from finish();
rollback;
