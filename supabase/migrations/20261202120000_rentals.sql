-- Space rentals (business model delivery 2, odd/tasks/business-model-d2-rentals
-- S1 S2 S5-S11, A2 A5 A6, data contract L33): who rents, the hourly rate as
-- data, one-off rentals, rentals that repeat every week, their payments,
-- cancelled class dates, and the rule that nothing occupies the room twice.
-- Proven by supabase/tests/database/rentals.test.sql, rentals_edges.test.sql and
-- recurring_rentals.test.sql.
--
-- Database Security Contract for this file:
-- - renters, rentals, recurring_rentals, recurring_rental_cancellations,
--   rent_payments and class_cancellation_reasons are admin only: SELECT and
--   writes for authenticated, filtered by private.is_admin() policies;
--   nothing for anon. Private values (who rents, the rent, the notes, the
--   reasons) live in these tables, never in a column of a table anon or
--   members can read: column privileges cannot tell the admin from a member,
--   both sign in as authenticated (odd/tasks/business-model-d2-rentals L13).
-- - public.rental_blocks is the only public door to rentals: a view that
--   exposes five columns (room_id, date, starts_at, ends_at, title) of the
--   rentals that occupy the room from yesterday to eight days ahead, and
--   nothing else. anon and authenticated may select it. It is owned by the
--   migration role and runs with its rights on purpose: the tables behind it
--   stay admin only, and the view is what picks the columns and the rows
--   (security_barrier, so a caller's filter cannot see a row the view hides).
-- - room_rates is a published price, like course prices: anon and
--   authenticated read every row; only the admin writes.
-- - class_cancellations is public like the rest of the catalog: anon and
--   authenticated read every row (the public schedule leaves those dates
--   out); only the admin writes.
-- - courses is untouched: an academy course has no renter and no rent. A
--   rented course is a repeating rental, kept apart from the academy
--   (L32, S8).
-- Every table revokes first (Supabase's default privileges grant anon and
-- authenticated on any new public table), and every function revokes EXECUTE.

-- ------------------------------------------------------------
-- renters (S5): a record of who rents; no account is required.
-- ------------------------------------------------------------
create table public.renters (
  id uuid primary key default gen_random_uuid (),
  name text not null check (char_length(name) between 1 and 120),
  phone text check (char_length(phone) between 1 and 40),
  email text check (char_length(email) between 3 and 254),
  note text check (char_length(note) between 1 and 500),
  created_at timestamptz not null default now ()
);

-- ------------------------------------------------------------
-- room_rates (S1): the hourly price as data, by time of day, so the price can
-- differ by time later. One flat rate today is one range per room. Times
-- become timestamps on an arbitrary fixed day, because Postgres has no time
-- range type; only the time of day matters. No rate is inserted here: the
-- client has not given the price yet.
-- ------------------------------------------------------------
create table public.room_rates (
  id uuid primary key default gen_random_uuid (),
  room_id text not null references public.rooms (id) on delete restrict,
  starts_at time not null,
  ends_at time not null,
  hourly_price numeric(10, 2) not null check (hourly_price >= 0),
  constraint room_rates_ordered check (ends_at > starts_at),
  constraint room_rates_no_overlap exclude using gist (
    room_id with =,
    tsrange (date '2000-01-01' + starts_at, date '2000-01-01' + ends_at) with &&
  )
);

-- ------------------------------------------------------------
-- rentals (S2, S6, S9, S10): one block of hours in a room on one date, inside
-- the academy's hours (08:00-22:30). Two active rentals of one room never
-- overlap; touching ends do not overlap ('[)' bounds). A cancelled rental keeps
-- its record and occupies nothing: the exclusion constraint is partial and the
-- clash rule skips it. public_title is the text the public schedule shows
-- when the academy agreed to publish the rental (null = "Espacio alquilado");
-- the table itself is never public (see rental_blocks). The clash with
-- classes and repeating rentals is the trigger at the end of this file.
-- ------------------------------------------------------------
create table public.rentals (
  id uuid primary key default gen_random_uuid (),
  room_id text not null references public.rooms (id) on delete restrict,
  renter_id uuid not null references public.renters (id) on delete restrict,
  date date not null,
  starts_at time not null,
  ends_at time not null,
  rent numeric(10, 2) not null check (rent >= 0),
  note text check (char_length(note) between 1 and 500),
  public_title text check (char_length(public_title) between 1 and 80),
  cancelled_at timestamptz,
  cancel_reason text check (char_length(cancel_reason) between 1 and 500),
  created_at timestamptz not null default now (),
  constraint rentals_ordered check (ends_at > starts_at),
  constraint rentals_opening_hours check (starts_at >= '08:00' and ends_at <= '22:30'),
  constraint rentals_cancel_reason_needs_cancellation check (cancel_reason is null or cancelled_at is not null),
  constraint rentals_no_overlap exclude using gist (
    room_id with =,
    tsrange (date + starts_at, date + ends_at) with &&
  ) where (cancelled_at is null)
);

-- ------------------------------------------------------------
-- recurring_rentals (S8, S10, S11): a rental that repeats every week, on one
-- or more weekdays (0 = Sunday ... 6 = Saturday, as cycle_slots and
-- extract(dow)), at one time range, from starts_on until ends_on (null =
-- until further notice). The admin cancels it from a date on (cancelled_from)
-- or one date at a time (recurring_rental_cancellations); last_on is the last
-- date it can occur. It occurs on a date when starts_on <= date, last_on is
-- null or >= date, the date's weekday is in weekdays, and no cancelled date
-- names it. monthly_rent is an agreed amount per month (null = hours x rate x
-- the dates of the month). Different hours on different days are two rentals.
-- Admin only; the public sees its occurrences through rental_blocks.
-- ------------------------------------------------------------
create table public.recurring_rentals (
  id uuid primary key default gen_random_uuid (),
  room_id text not null references public.rooms (id) on delete restrict,
  renter_id uuid not null references public.renters (id) on delete restrict,
  weekdays smallint[] not null,
  starts_at time not null,
  ends_at time not null,
  starts_on date not null,
  ends_on date,
  monthly_rent numeric(10, 2) check (monthly_rent >= 0),
  public_title text check (char_length(public_title) between 1 and 80),
  note text check (char_length(note) between 1 and 500),
  cancelled_from date,
  cancel_reason text check (char_length(cancel_reason) between 1 and 500),
  last_on date generated always as (least(ends_on, cancelled_from - 1)) stored,
  created_at timestamptz not null default now (),
  constraint recurring_rentals_weekdays check (
    array_ndims (weekdays) = 1
    and cardinality (weekdays) between 1 and 7
    and weekdays <@ array[0, 1, 2, 3, 4, 5, 6]::smallint[]
  ),
  constraint recurring_rentals_ordered check (ends_at > starts_at),
  constraint recurring_rentals_opening_hours check (starts_at >= '08:00' and ends_at <= '22:30'),
  constraint recurring_rentals_dates_ordered check (ends_on is null or ends_on >= starts_on),
  constraint recurring_rentals_cancel_reason_needs_cancellation check (
    cancel_reason is null or cancelled_from is not null
  )
);

-- One cancelled date of a repeating rental (S10): the room is free that day.
create table public.recurring_rental_cancellations (
  id uuid primary key default gen_random_uuid (),
  recurring_rental_id uuid not null references public.recurring_rentals (id) on delete cascade,
  date date not null,
  reason text check (char_length(reason) between 1 and 500),
  created_at timestamptz not null default now (),
  constraint recurring_rental_cancellations_unique unique (recurring_rental_id, date)
);

-- ------------------------------------------------------------
-- rent_payments (S3, A5): a payment pays one rental, or one month of a
-- repeating rental (month = its first day). Several payments may add up to
-- the rent.
-- ------------------------------------------------------------
create table public.rent_payments (
  id uuid primary key default gen_random_uuid (),
  rental_id uuid references public.rentals (id) on delete restrict,
  recurring_rental_id uuid references public.recurring_rentals (id) on delete restrict,
  month date,
  amount numeric(10, 2) not null check (amount > 0),
  method text not null check (method in ('cash', 'qr', 'transfer', 'card')),
  paid_on date not null,
  note text check (char_length(note) between 1 and 500),
  created_at timestamptz not null default now (),
  constraint rent_payments_one_target check (
    (rental_id is not null and recurring_rental_id is null and month is null)
    or (rental_id is null and recurring_rental_id is not null and month is not null)
  ),
  constraint rent_payments_month_start check (extract(day from month) = 1)
);

-- ------------------------------------------------------------
-- class_cancellations (S7, A6): one cancelled occurrence of a course (its
-- date and the slot's start time). It leaves the schedule and frees the room.
-- Its optional reason is admin only, so it lives in class_cancellation_reasons.
-- ------------------------------------------------------------
create table public.class_cancellations (
  id uuid primary key default gen_random_uuid (),
  course_id uuid not null references public.courses (id) on delete cascade,
  date date not null,
  starts_at time not null,
  created_at timestamptz not null default now (),
  constraint class_cancellations_unique unique (course_id, date, starts_at)
);

create table public.class_cancellation_reasons (
  cancellation_id uuid primary key references public.class_cancellations (id) on delete cascade,
  reason text not null check (char_length(reason) between 1 and 500)
);

-- ------------------------------------------------------------
-- A cancellation must name a real occurrence: a cycle of the course covers
-- the date and has a slot on that weekday at that start time. Weekday follows
-- cycle_slots: 0 = Sunday ... 6 = Saturday, as extract(dow) counts.
-- SECURITY DEFINER so it sees every cycle whatever the caller may read.
-- ------------------------------------------------------------
create function private.check_class_cancellation()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (
    select 1
    from public.course_cycles cc
    join public.cycle_slots s on s.cycle_id = cc.id
    where cc.course_id = new.course_id
      and cc.starts_on <= new.date
      and (cc.ends_on is null or cc.ends_on >= new.date)
      and s.weekday = extract(dow from new.date)
      and s.starts_at = new.starts_at
  ) then
    raise exception 'course % has no class on % at %', new.course_id, new.date, new.starts_at
      using errcode = '23514';
  end if;
  return new;
end;
$$;

revoke execute on function private.check_class_cancellation () from public, anon, authenticated;

create trigger class_cancellations_name_an_occurrence
before insert or update of course_id, date, starts_at on public.class_cancellations
for each row execute function private.check_class_cancellation ();

-- ------------------------------------------------------------
-- The clash rule (S6, A2, A6, L33): nothing occupies a room twice.
--   (a) an active rental against a class occurrence,
--   (b) an active rental against an occurrence of a repeating rental,
--   (c) a repeating rental against a class,
--   (d) two repeating rentals.
-- A class occurs on a date when a cycle of its course covers the date, a slot
-- of that cycle falls on the date's weekday, and no class cancellation names
-- (course, date, slot start). A repeating rental occurs as described at its
-- table. A cancelled rental occupies nothing. Holidays do not free the room.
-- Touching ends do not clash.
-- In (a) and (b) the cancelled dates are honoured: a cancelled class date or a
-- cancelled date of a repeating rental makes room for a one-off rental. In (c)
-- and (d) they are not looked at: a cancelled date makes room for a one-off
-- rental, never for something that repeats. Academy course against academy
-- course stays unchecked in the database (out of scope).
-- In (c) and (d) a pair clashes when the weekdays, the hours and the dates
-- all meet: some weekday of both, overlapping hours, and a date of that
-- weekday inside both date ranges (the first such date on or after the later
-- start is not past the earlier last date; a null last date has no end). A
-- repeating rental with last_on before starts_on has no dates and clashes
-- with nothing.
--
-- One statement-level check after every write that can create a clash:
-- rentals (insert, moved, un-cancelled), recurring_rentals (insert, moved,
-- weekdays, hours, dates or cancellation changed), recurring_rental_cancellations
-- (deleted or moved: the occurrence comes back), cycle_slots (insert, moved),
-- course_cycles (dates or course changed; a new cycle has no slots yet),
-- courses (room changed), class_cancellations (deleted or moved). It checks
-- everything, so a write is refused whatever it changed. SECURITY DEFINER so
-- it sees every row whatever the caller's RLS lets it read.
-- shortcut: scans every rental on each guarded write, fine for one academy;
-- bound it by date if rentals reach the tens of thousands.
-- ------------------------------------------------------------
create function private.check_room_clashes()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_clash record;
begin
  -- Held to commit, one key for all rooms: concurrent writes check in turn, and a write that moves a course or cycle changes which room is at stake. Taken before any read so a second writer, under READ COMMITTED, reads what the first one committed.
  perform pg_advisory_xact_lock(hashtextextended('public.rentals clash check', 0));

  -- (a) an active rental against a class occurrence
  select r.room_id, r.date, r.starts_at, r.ends_at, c.id as course_id, s.starts_at as class_starts_at
  into v_clash
  from public.rentals r
  join public.courses c on c.room_id = r.room_id
  join public.course_cycles cc
    on cc.course_id = c.id
    and cc.starts_on <= r.date
    and (cc.ends_on is null or cc.ends_on >= r.date)
  join public.cycle_slots s
    on s.cycle_id = cc.id
    and s.weekday = extract(dow from r.date)
    and s.starts_at < r.ends_at
    and r.starts_at < s.ends_at
  where r.cancelled_at is null
    and not exists (
      select 1
      from public.class_cancellations x
      where x.course_id = c.id and x.date = r.date and x.starts_at = s.starts_at
    )
  limit 1;

  if found then
    raise exception 'room % is taken on %: a rental from % to % overlaps a class', v_clash.room_id, v_clash.date,
      v_clash.starts_at, v_clash.ends_at
      using errcode = '23P01',
        detail = format('course %s, class at %s', v_clash.course_id, v_clash.class_starts_at);
  end if;

  -- (b) an active rental against an occurrence of a repeating rental
  select r.room_id, r.date, r.starts_at, r.ends_at, rr.id as recurring_rental_id
  into v_clash
  from public.rentals r
  join public.recurring_rentals rr
    on rr.room_id = r.room_id
    and rr.starts_on <= r.date
    and (rr.last_on is null or rr.last_on >= r.date)
    and extract(dow from r.date)::smallint = any (rr.weekdays)
    and rr.starts_at < r.ends_at
    and r.starts_at < rr.ends_at
  where r.cancelled_at is null
    and not exists (
      select 1
      from public.recurring_rental_cancellations x
      where x.recurring_rental_id = rr.id and x.date = r.date
    )
  limit 1;

  if found then
    raise exception 'room % is taken on %: a rental from % to % overlaps a repeating rental', v_clash.room_id,
      v_clash.date, v_clash.starts_at, v_clash.ends_at
      using errcode = '23P01', detail = format('repeating rental %s', v_clash.recurring_rental_id);
  end if;

  -- (c) a repeating rental against a class
  select rr.room_id, s.weekday, rr.starts_at, rr.ends_at, rr.id as recurring_rental_id, c.id as course_id
  into v_clash
  from public.recurring_rentals rr
  join public.courses c on c.room_id = rr.room_id
  join public.course_cycles cc on cc.course_id = c.id
  join public.cycle_slots s
    on s.cycle_id = cc.id
    and s.weekday = any (rr.weekdays)
    and s.starts_at < rr.ends_at
    and rr.starts_at < s.ends_at
  cross join lateral (
    select
      greatest(cc.starts_on, rr.starts_on) as lo,
      least(cc.ends_on, rr.last_on) as hi
  ) w
  where w.lo + ((s.weekday - extract(dow from w.lo)::int + 7) % 7) <= coalesce(w.hi, 'infinity'::date)
  limit 1;

  if found then
    raise exception 'room % is taken on weekday %: a repeating rental from % to % overlaps a class', v_clash.room_id,
      v_clash.weekday, v_clash.starts_at, v_clash.ends_at
      using errcode = '23P01',
        detail = format('repeating rental %s, course %s', v_clash.recurring_rental_id, v_clash.course_id);
  end if;

  -- (d) two repeating rentals
  select a.room_id, d.weekday, a.id as recurring_rental_id, b.id as other_id
  into v_clash
  from public.recurring_rentals a
  join public.recurring_rentals b
    on b.room_id = a.room_id
    and b.id > a.id
    and a.starts_at < b.ends_at
    and b.starts_at < a.ends_at
  cross join lateral (
    select
      greatest(a.starts_on, b.starts_on) as lo,
      least(a.last_on, b.last_on) as hi
  ) w
  cross join lateral unnest(a.weekdays) as d (weekday)
  where d.weekday = any (b.weekdays)
    and w.lo + ((d.weekday - extract(dow from w.lo)::int + 7) % 7) <= coalesce(w.hi, 'infinity'::date)
  limit 1;

  if found then
    raise exception 'room % is taken on weekday %: two repeating rentals overlap', v_clash.room_id, v_clash.weekday
      using errcode = '23P01',
        detail = format('repeating rentals %s and %s', v_clash.recurring_rental_id, v_clash.other_id);
  end if;
  return null;
end;
$$;

revoke execute on function private.check_room_clashes () from public, anon, authenticated;

create trigger rentals_check_room_clashes
after insert or update of room_id, date, starts_at, ends_at, cancelled_at on public.rentals
for each statement execute function private.check_room_clashes ();

create trigger recurring_rentals_check_room_clashes
after insert or update of room_id, weekdays, starts_at, ends_at, starts_on, ends_on, cancelled_from
on public.recurring_rentals
for each statement execute function private.check_room_clashes ();

create trigger recurring_rental_cancellations_check_room_clashes
after delete or update of recurring_rental_id, date on public.recurring_rental_cancellations
for each statement execute function private.check_room_clashes ();

create trigger cycle_slots_check_room_clashes
after insert or update of cycle_id, weekday, starts_at, ends_at on public.cycle_slots
for each statement execute function private.check_room_clashes ();

create trigger course_cycles_check_room_clashes
after update of course_id, starts_on, ends_on on public.course_cycles
for each statement execute function private.check_room_clashes ();

create trigger courses_check_room_clashes
after update of room_id on public.courses
for each statement execute function private.check_room_clashes ();

create trigger class_cancellations_check_room_clashes
after delete or update of course_id, date, starts_at on public.class_cancellations
for each statement execute function private.check_room_clashes ();

-- ------------------------------------------------------------
-- rental_blocks (S9): what the public schedule may know about rentals. Every
-- active rental, and every occurrence of a repeating rental that no cancelled
-- date names, from yesterday to eight days ahead (the Lima calendar day, like
-- the rest of the schedule). The title is the text the academy agreed to
-- publish, or null ("Espacio alquilado"). Nothing else leaves the admin-only
-- tables: not who rents, the rent, the notes, the reasons or the ids.
-- This is a view on purpose, owned by the migration role so it reads tables
-- that anon and members cannot (the same reason the tables hold their
-- private values apart): a column or row grant on the tables cannot tell the
-- admin from a member. security_barrier keeps a caller's filter from seeing a
-- row the view hides.
-- ------------------------------------------------------------
create view public.rental_blocks
with (security_barrier = true) as
with today as (
  -- Not private.lima_today(): a function in a view is checked against the caller, who may not run it.
  select (now() at time zone 'America/Lima')::date as day
)
select r.room_id, r.date, r.starts_at, r.ends_at, r.public_title as title
from public.rentals r, today t
where r.cancelled_at is null
  and r.date between t.day - 1 and t.day + 8
union all
select rr.room_id, d.day, rr.starts_at, rr.ends_at, rr.public_title
from public.recurring_rentals rr
cross join lateral (
  select t.day - 1 + g.n as day from today t, generate_series(0, 9) as g (n)
) d
where d.day >= rr.starts_on
  and (rr.last_on is null or d.day <= rr.last_on)
  and extract(dow from d.day)::smallint = any (rr.weekdays)
  and not exists (
    select 1
    from public.recurring_rental_cancellations x
    where x.recurring_rental_id = rr.id and x.date = d.day
  );

-- ------------------------------------------------------------
-- Privileges and policies
-- ------------------------------------------------------------
alter table public.renters enable row level security;
alter table public.room_rates enable row level security;
alter table public.rentals enable row level security;
alter table public.rent_payments enable row level security;
alter table public.class_cancellations enable row level security;
alter table public.recurring_rentals enable row level security;
alter table public.recurring_rental_cancellations enable row level security;
alter table public.class_cancellation_reasons enable row level security;

revoke all on public.renters from public, anon, authenticated;
revoke all on public.room_rates from public, anon, authenticated;
revoke all on public.rentals from public, anon, authenticated;
revoke all on public.rent_payments from public, anon, authenticated;
revoke all on public.class_cancellations from public, anon, authenticated;
revoke all on public.recurring_rentals from public, anon, authenticated;
revoke all on public.recurring_rental_cancellations from public, anon, authenticated;
revoke all on public.rental_blocks from public, anon, authenticated;
revoke all on public.class_cancellation_reasons from public, anon, authenticated;

grant select, insert, update, delete on public.renters, public.room_rates, public.rentals,
  public.rent_payments, public.class_cancellations, public.recurring_rentals,
  public.recurring_rental_cancellations, public.class_cancellation_reasons to authenticated;
grant select on public.room_rates, public.class_cancellations, public.rental_blocks to anon, authenticated;

create policy room_rates_select on public.room_rates for select to anon, authenticated using (true);
create policy class_cancellations_select on public.class_cancellations for select to anon, authenticated
using (true);

create policy renters_admin_select on public.renters for select to authenticated
using ((select private.is_admin ()));
create policy renters_admin_insert on public.renters for insert to authenticated
with check ((select private.is_admin ()));
create policy renters_admin_update on public.renters for update to authenticated
using ((select private.is_admin ())) with check ((select private.is_admin ()));
create policy renters_admin_delete on public.renters for delete to authenticated
using ((select private.is_admin ()));

create policy room_rates_admin_insert on public.room_rates for insert to authenticated
with check ((select private.is_admin ()));
create policy room_rates_admin_update on public.room_rates for update to authenticated
using ((select private.is_admin ())) with check ((select private.is_admin ()));
create policy room_rates_admin_delete on public.room_rates for delete to authenticated
using ((select private.is_admin ()));

create policy rentals_admin_select on public.rentals for select to authenticated
using ((select private.is_admin ()));
create policy rentals_admin_insert on public.rentals for insert to authenticated
with check ((select private.is_admin ()));
create policy rentals_admin_update on public.rentals for update to authenticated
using ((select private.is_admin ())) with check ((select private.is_admin ()));
create policy rentals_admin_delete on public.rentals for delete to authenticated
using ((select private.is_admin ()));

create policy rent_payments_admin_select on public.rent_payments for select to authenticated
using ((select private.is_admin ()));
create policy rent_payments_admin_insert on public.rent_payments for insert to authenticated
with check ((select private.is_admin ()));
create policy rent_payments_admin_update on public.rent_payments for update to authenticated
using ((select private.is_admin ())) with check ((select private.is_admin ()));
create policy rent_payments_admin_delete on public.rent_payments for delete to authenticated
using ((select private.is_admin ()));

create policy class_cancellations_admin_insert on public.class_cancellations for insert to authenticated
with check ((select private.is_admin ()));
create policy class_cancellations_admin_update on public.class_cancellations for update to authenticated
using ((select private.is_admin ())) with check ((select private.is_admin ()));
create policy class_cancellations_admin_delete on public.class_cancellations for delete to authenticated
using ((select private.is_admin ()));

create policy recurring_rentals_admin_select on public.recurring_rentals for select to authenticated
using ((select private.is_admin ()));
create policy recurring_rentals_admin_insert on public.recurring_rentals for insert to authenticated
with check ((select private.is_admin ()));
create policy recurring_rentals_admin_update on public.recurring_rentals for update to authenticated
using ((select private.is_admin ())) with check ((select private.is_admin ()));
create policy recurring_rentals_admin_delete on public.recurring_rentals for delete to authenticated
using ((select private.is_admin ()));

create policy recurring_rental_cancellations_admin_select on public.recurring_rental_cancellations for select to authenticated
using ((select private.is_admin ()));
create policy recurring_rental_cancellations_admin_insert on public.recurring_rental_cancellations for insert to authenticated
with check ((select private.is_admin ()));
create policy recurring_rental_cancellations_admin_update on public.recurring_rental_cancellations for update to authenticated
using ((select private.is_admin ())) with check ((select private.is_admin ()));
create policy recurring_rental_cancellations_admin_delete on public.recurring_rental_cancellations for delete to authenticated
using ((select private.is_admin ()));

create policy class_cancellation_reasons_admin_select on public.class_cancellation_reasons for select to authenticated
using ((select private.is_admin ()));
create policy class_cancellation_reasons_admin_insert on public.class_cancellation_reasons for insert to authenticated
with check ((select private.is_admin ()));
create policy class_cancellation_reasons_admin_update on public.class_cancellation_reasons for update to authenticated
using ((select private.is_admin ())) with check ((select private.is_admin ()));
create policy class_cancellation_reasons_admin_delete on public.class_cancellation_reasons for delete to authenticated
using ((select private.is_admin ()));
