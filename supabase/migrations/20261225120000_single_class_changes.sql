-- Changes of an academy's single class (odd/tasks/single-class-rental-changes S1-S3
-- S6, L5): cancelling it, restoring it and moving it to another date, always with a
-- reason of the shared list. Proven by
-- supabase/tests/database/single_class_changes.test.sql.
--
-- - The class row holds its current date and whether it is cancelled, so places,
--   the roster, the expiry and the teacher's month follow it with no second rule.
--   Each move adds a row to single_class_postponements with the date it left.
-- - A cancelled class frees the room, takes no sign-ups and is not taught. Its
--   sign-ups and payments stay as they are.
-- - An agreement (public.cancellation_agreements) can now be for a sign-up or for a
--   replaced class; the functions that record them come in the next migrations.
--
-- Database Security Contract for this file:
-- - single_class_postponements: RLS on, every client privilege revoked, as
--   single_classes; both are written through the admin RPCs below only.
-- - A visitor learns that a class was cancelled (cancelled_single_classes) or moved
--   (single_class_offers.moved_from_*), never why, nor who signed up.
-- - The code in production keeps working: every function keeps its signature and
--   its columns, and single_class_offers only gains columns at the end.
-- Errors: 42501 not admin; P0002 no such class; 22023 a bad value (reason, detail,
-- date or hours); 23514 the class is cancelled (or is not, on restore), or outside
-- opening hours; 23503 it has absences marked, or agreements on restore; 23P01 the
-- room is taken.

-- ------------------------------------------------------------
-- 1. The state of a class and the dates it left.
-- ------------------------------------------------------------
alter table public.single_classes
  add column cancelled_at timestamptz,
  add column cancel_reason_id text references public.class_change_reasons (id) on delete restrict,
  add column cancel_detail text check (char_length(cancel_detail) between 1 and 500),
  add constraint single_classes_cancel_reason check (
    case
      when cancelled_at is null then cancel_reason_id is null and cancel_detail is null
      else cancel_reason_id is not null and (cancel_reason_id <> 'other' or cancel_detail is not null)
    end
  );

create table public.single_class_postponements (
  id uuid primary key default gen_random_uuid (),
  single_class_id uuid not null references public.single_classes (id) on delete cascade,
  old_day date not null,
  old_starts_at time not null,
  old_ends_at time not null,
  reason_id text not null references public.class_change_reasons (id) on delete restrict,
  detail text check (char_length(detail) between 1 and 500),
  -- clock_timestamp: the first move is told by this order, also inside one transaction.
  created_at timestamptz not null default clock_timestamp (),
  created_by uuid references public.profiles (id) on delete set null,
  constraint single_class_postponements_given check (detail is not null or reason_id <> 'other')
);

create index single_class_postponements_class_idx on public.single_class_postponements (single_class_id, created_at);

alter table public.single_class_postponements enable row level security;
revoke all on public.single_class_postponements from public, anon, authenticated;

-- Where a moved class was at first; no row for a class that is there (never moved, or
-- moved back).
create view private.single_class_origins as
select o.*
from (
  select distinct on (x.single_class_id) x.single_class_id, x.old_day, x.old_starts_at, x.old_ends_at
  from public.single_class_postponements x
  order by x.single_class_id, x.created_at, x.id
) o
join public.single_classes s on s.id = o.single_class_id
where (o.old_day, o.old_starts_at, o.old_ends_at) <> (s.day, s.starts_at, s.ends_at);

revoke all on private.single_class_origins from public, anon, authenticated;

-- ------------------------------------------------------------
-- 2. What an agreement can be for: one sign-up (signup_id, which has no plan: one
-- agreement each, whatever the cause) or a plan's replaced class (replacement_id).
-- The code in production matches agreements by plan, so it does not see a sign-up's.
-- ------------------------------------------------------------
alter table public.cancellation_agreements
  alter column plan_id drop not null,
  add column signup_id uuid references public.subscriptions (id) on delete restrict,
  add column replacement_id uuid references public.class_replacements (id) on delete restrict,
  drop constraint cancellation_agreements_one_class,
  add constraint cancellation_agreements_one_class
    check (num_nonnulls(cancellation_id, postponement_id, replacement_id, signup_id) = 1),
  add constraint cancellation_agreements_plan check ((plan_id is null) = (signup_id is not null)),
  add constraint cancellation_agreements_signup unique (signup_id),
  add constraint cancellation_agreements_replacement_pair unique (replacement_id, plan_id);

-- ------------------------------------------------------------
-- 3. The room: a cancelled class frees it. Rules (e), (e'), (f), (g) and (h) of
-- private.check_room_clashes (20261221120000_class_postponements.sql) skip it; the
-- others are unchanged. Restoring a class asks the room again.
-- ------------------------------------------------------------
create or replace function private.check_room_clashes()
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
    and not exists (
      select 1
      from public.class_postponements x
      where x.course_id = c.id and x.date = r.date and x.starts_at = s.starts_at
    )
  limit 1;

  if not found then
    -- (a') an active rental against a moved class
    select r.room_id, r.date, r.starts_at, r.ends_at, m.course_id, m.new_starts_at as class_starts_at
    into v_clash
    from public.class_postponements m
    join public.courses c on c.id = m.course_id
    join public.rentals r
      on r.room_id = c.room_id
      and r.date = m.new_date
      and r.cancelled_at is null
      and r.starts_at < m.new_ends_at
      and m.new_starts_at < r.ends_at
    limit 1;
  end if;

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
  -- (e) a single class against a class occurrence
  select s.room_id, s.day, s.starts_at, s.ends_at, c.id as course_id
  into v_clash
  from public.single_classes s
  join public.courses c on c.room_id = s.room_id
  join public.course_cycles cc
    on cc.course_id = c.id
    and cc.starts_on <= s.day
    and (cc.ends_on is null or cc.ends_on >= s.day)
  join public.cycle_slots k
    on k.cycle_id = cc.id
    and k.weekday = extract(dow from s.day)
    and k.starts_at < s.ends_at
    and s.starts_at < k.ends_at
  where s.cancelled_at is null
    and not exists (
      select 1
      from public.class_cancellations x
      where x.course_id = c.id and x.date = s.day and x.starts_at = k.starts_at
    )
    and not exists (
      select 1
      from public.class_postponements x
      where x.course_id = c.id and x.date = s.day and x.starts_at = k.starts_at
    )
  limit 1;

  if not found then
    -- (e') a single class against a moved class
    select s.room_id, s.day, s.starts_at, s.ends_at, m.course_id
    into v_clash
    from public.class_postponements m
    join public.courses c on c.id = m.course_id
    join public.single_classes s
      on s.room_id = c.room_id
      and s.cancelled_at is null
      and s.day = m.new_date
      and s.starts_at < m.new_ends_at
      and m.new_starts_at < s.ends_at
    limit 1;
  end if;

  if found then
    raise exception 'room % is taken on %: a single class from % to % overlaps a class', v_clash.room_id, v_clash.day,
      v_clash.starts_at, v_clash.ends_at
      using errcode = '23P01', detail = format('course %s', v_clash.course_id);
  end if;

  -- (f) a single class against an active rental
  select s.room_id, s.day, s.starts_at, s.ends_at, r.id as rental_id
  into v_clash
  from public.single_classes s
  join public.rentals r
    on r.room_id = s.room_id
    and r.date = s.day
    and r.cancelled_at is null
    and r.starts_at < s.ends_at
    and s.starts_at < r.ends_at
  where s.cancelled_at is null
  limit 1;

  if found then
    raise exception 'room % is taken on %: a single class from % to % overlaps a rental', v_clash.room_id, v_clash.day,
      v_clash.starts_at, v_clash.ends_at
      using errcode = '23P01', detail = format('rental %s', v_clash.rental_id);
  end if;

  -- (g) a single class against an occurrence of a repeating rental
  select s.room_id, s.day, s.starts_at, s.ends_at, rr.id as recurring_rental_id
  into v_clash
  from public.single_classes s
  join public.recurring_rentals rr
    on rr.room_id = s.room_id
    and rr.starts_on <= s.day
    and (rr.last_on is null or rr.last_on >= s.day)
    and extract(dow from s.day)::smallint = any (rr.weekdays)
    and rr.starts_at < s.ends_at
    and s.starts_at < rr.ends_at
  where s.cancelled_at is null
    and not exists (
      select 1
      from public.recurring_rental_cancellations x
      where x.recurring_rental_id = rr.id and x.date = s.day
    )
  limit 1;

  if found then
    raise exception 'room % is taken on %: a single class from % to % overlaps a repeating rental', v_clash.room_id,
      v_clash.day, v_clash.starts_at, v_clash.ends_at
      using errcode = '23P01', detail = format('repeating rental %s', v_clash.recurring_rental_id);
  end if;

  -- (h) two single classes
  select a.room_id, a.day, a.id as single_class_id, b.id as other_id
  into v_clash
  from public.single_classes a
  join public.single_classes b
    on b.room_id = a.room_id
    and b.day = a.day
    and b.id > a.id
    and a.starts_at < b.ends_at
    and b.starts_at < a.ends_at
  where a.cancelled_at is null and b.cancelled_at is null
  limit 1;

  if found then
    raise exception 'room % is taken on %: two single classes overlap', v_clash.room_id, v_clash.day
      using errcode = '23P01',
        detail = format('single classes %s and %s', v_clash.single_class_id, v_clash.other_id);
  end if;

  -- (i) a moved class against an occurrence of a repeating rental
  select c.room_id, m.new_date, m.new_starts_at, m.new_ends_at, rr.id as recurring_rental_id, m.course_id
  into v_clash
  from public.class_postponements m
  join public.courses c on c.id = m.course_id
  join public.recurring_rentals rr
    on rr.room_id = c.room_id
    and rr.starts_on <= m.new_date
    and (rr.last_on is null or rr.last_on >= m.new_date)
    and extract(dow from m.new_date)::smallint = any (rr.weekdays)
    and rr.starts_at < m.new_ends_at
    and m.new_starts_at < rr.ends_at
  where not exists (
      select 1
      from public.recurring_rental_cancellations x
      where x.recurring_rental_id = rr.id and x.date = m.new_date
    )
  limit 1;

  if found then
    raise exception 'room % is taken on %: a moved class from % to % overlaps a repeating rental', v_clash.room_id,
      v_clash.new_date, v_clash.new_starts_at, v_clash.new_ends_at
      using errcode = '23P01',
        detail = format('repeating rental %s, course %s', v_clash.recurring_rental_id, v_clash.course_id);
  end if;
  return null;
end;
$$;

drop trigger single_classes_check_room_clashes on public.single_classes;
create trigger single_classes_check_room_clashes
after insert or update of room_id, day, starts_at, ends_at, cancelled_at on public.single_classes
for each statement execute function private.check_room_clashes ();

-- Same rule for what the create, edit and postpone panels are told.
create or replace function public.admin_single_class_clashes(
  p_day date,
  p_starts_at time,
  p_ends_at time,
  p_exclude uuid default null
)
returns table (kind text, label text, starts_at time, ends_at time)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not private.is_admin () then
    raise exception 'admin role required' using errcode = '42501';
  end if;
  if p_day is null or p_starts_at is null or p_ends_at is null or p_ends_at <= p_starts_at then
    raise exception 'the day and the hours are required, and the class must end after it starts'
      using errcode = '22023';
  end if;
  return query
  select u.kind, u.label, u.starts_at, u.ends_at
  from (
    select 'course'::text as kind, concat_ws(' · ', g.name, c.level) as label, k.starts_at, k.ends_at
    from public.courses c
    join public.genres g on g.id = c.genre_id
    join public.course_cycles cc
      on cc.course_id = c.id and cc.starts_on <= p_day and (cc.ends_on is null or cc.ends_on >= p_day)
    join public.cycle_slots k
      on k.cycle_id = cc.id and k.weekday = extract(dow from p_day)
    where c.room_id = 'sala-1'
      and not exists (
        select 1 from public.class_cancellations x
        where x.course_id = c.id and x.date = p_day and x.starts_at = k.starts_at
      )
      and not exists (
        select 1 from public.class_postponements x
        where x.course_id = c.id and x.date = p_day and x.starts_at = k.starts_at
      )
    union all
    select 'course', concat_ws(' · ', g.name, c.level), m.new_starts_at, m.new_ends_at
    from public.class_postponements m
    join public.courses c on c.id = m.course_id
    join public.genres g on g.id = c.genre_id
    where c.room_id = 'sala-1' and m.new_date = p_day and m.id is distinct from p_exclude
    union all
    select 'rental', 'Alquiler', r.starts_at, r.ends_at
    from public.rentals r
    where r.room_id = 'sala-1' and r.date = p_day and r.cancelled_at is null
    union all
    select 'rental', 'Alquiler', rr.starts_at, rr.ends_at
    from public.recurring_rentals rr
    where rr.room_id = 'sala-1'
      and rr.starts_on <= p_day
      and (rr.last_on is null or rr.last_on >= p_day)
      and extract(dow from p_day)::smallint = any (rr.weekdays)
      and not exists (
        select 1 from public.recurring_rental_cancellations x
        where x.recurring_rental_id = rr.id and x.date = p_day
      )
    union all
    select 'single', s.name, s.starts_at, s.ends_at
    from public.single_classes s
    where s.room_id = 'sala-1' and s.day = p_day and s.cancelled_at is null and s.id is distinct from p_exclude
  ) u
  where u.starts_at < p_ends_at and p_starts_at < u.ends_at
  order by u.starts_at, u.kind;
end;
$$;

-- ------------------------------------------------------------
-- 4. Cancel, restore and postpone.
-- ------------------------------------------------------------
-- The detail to store with a reason of the list; refuses what the forms refuse.
create function private.change_detail(p_reason_id text, p_detail text)
returns text
language plpgsql
stable
set search_path = ''
as $$
declare
  v_detail text := nullif(private.trim_text (p_detail), '');
begin
  if not exists (select 1 from public.class_change_reasons r where r.id = p_reason_id) then
    raise exception 'a reason of the list is required' using errcode = '22023';
  end if;
  if p_reason_id = 'other' and v_detail is null then
    raise exception 'another reason needs its detail' using errcode = '22023';
  end if;
  if char_length(v_detail) > 500 then
    raise exception 'a detail has at most 500 characters' using errcode = '22023';
  end if;
  return v_detail;
end;
$$;

-- Whether somebody who goes was marked as not coming: the class was given as it stands.
create function private.single_class_marked(p_id uuid)
returns boolean
language sql
stable
set search_path = ''
as $$
  select exists (
    select 1
    from public.single_class_absences a
    join private.live_single_signups s on s.id = a.subscription_id
    where s.single_class_id = p_id
  );
$$;

revoke execute on function private.change_detail (text, text) from public, anon, authenticated;
revoke execute on function private.single_class_marked (uuid) from public, anon, authenticated;

-- Also after its hour: the class that nobody could open is recorded later.
create function public.admin_cancel_single_class(p_id uuid, p_reason_id text, p_detail text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_detail text;
  v_cancelled timestamptz;
begin
  if not private.is_admin () then
    raise exception 'admin role required' using errcode = '42501';
  end if;
  v_detail := private.change_detail (p_reason_id, p_detail);
  select c.cancelled_at into v_cancelled from public.single_classes c where c.id = p_id for update;
  if not found then
    raise exception 'no single class has this id' using errcode = 'P0002';
  end if;
  if v_cancelled is not null then
    raise exception 'the class is already cancelled' using errcode = '23514';
  end if;
  if private.single_class_marked (p_id) then
    raise exception 'the class has absences: clear them first' using errcode = '23503';
  end if;
  update public.single_classes c
  set cancelled_at = now (), cancel_reason_id = p_reason_id, cancel_detail = v_detail
  where c.id = p_id;
end;
$$;

-- An agreement of an earlier move does not stop it: that person was already out.
create function public.admin_restore_single_class(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_cancelled timestamptz;
begin
  if not private.is_admin () then
    raise exception 'admin role required' using errcode = '42501';
  end if;
  select c.cancelled_at into v_cancelled from public.single_classes c where c.id = p_id for update;
  if not found then
    raise exception 'no single class has this id' using errcode = 'P0002';
  end if;
  if v_cancelled is null then
    raise exception 'the class is not cancelled' using errcode = '23514';
  end if;
  if exists (
    select 1
    from public.cancellation_agreements a
    join public.subscriptions s on s.id = a.signup_id
    where s.single_class_id = p_id and a.created_at >= v_cancelled
  ) then
    raise exception 'the cancelled class has agreements: remove them first' using errcode = '23503';
  end if;
  update public.single_classes c
  set cancelled_at = null, cancel_reason_id = null, cancel_detail = null
  where c.id = p_id;
end;
$$;

-- Moves the class with its sign-ups, which expire with its new end. Postponing again
-- is the way back: there is no undo.
create function public.admin_postpone_single_class(
  p_id uuid,
  p_day date,
  p_starts_at time,
  p_ends_at time,
  p_reason_id text,
  p_detail text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_detail text;
  v_class public.single_classes;
begin
  if not private.is_admin () then
    raise exception 'admin role required' using errcode = '42501';
  end if;
  if p_day is null or p_starts_at is null or p_ends_at is null or p_ends_at <= p_starts_at then
    raise exception 'the day and the hours are required, and the class must end after it starts'
      using errcode = '22023';
  end if;
  if (p_day + p_ends_at) at time zone 'America/Lima' <= now () then
    raise exception 'the new date already passed' using errcode = '22023';
  end if;
  v_detail := private.change_detail (p_reason_id, p_detail);
  select * into v_class from public.single_classes c where c.id = p_id for update;
  if not found then
    raise exception 'no single class has this id' using errcode = 'P0002';
  end if;
  if v_class.cancelled_at is not null then
    raise exception 'a cancelled class cannot be postponed' using errcode = '23514';
  end if;
  if (v_class.day, v_class.starts_at, v_class.ends_at) = (p_day, p_starts_at, p_ends_at) then
    raise exception 'the class is already at that date and hours' using errcode = '22023';
  end if;
  if private.single_class_marked (p_id) then
    raise exception 'the class has absences: clear them first' using errcode = '23503';
  end if;
  insert into public.single_class_postponements (
    single_class_id, old_day, old_starts_at, old_ends_at, reason_id, detail, created_by
  ) values (p_id, v_class.day, v_class.starts_at, v_class.ends_at, p_reason_id, v_detail, auth.uid ());
  update public.single_classes c
  set day = p_day, starts_at = p_starts_at, ends_at = p_ends_at
  where c.id = p_id;
  update public.subscriptions s
  set expires_at = (p_day + p_ends_at) at time zone 'America/Lima'
  where s.single_class_id = p_id;
end;
$$;

revoke execute on function public.admin_cancel_single_class (uuid, text, text) from public, anon;
revoke execute on function public.admin_restore_single_class (uuid) from public, anon;
revoke execute on function public.admin_postpone_single_class (uuid, date, time, time, text, text) from public, anon;
grant execute on function public.admin_cancel_single_class (uuid, text, text) to authenticated;
grant execute on function public.admin_restore_single_class (uuid) to authenticated;
grant execute on function public.admin_postpone_single_class (uuid, date, time, time, text, text) to authenticated;

-- ------------------------------------------------------------
-- 5. What a cancelled class no longer does. Same bodies as before
-- (20261209130000_single_class_signups.sql) plus that check; create or replace
-- keeps their grants. A sign-up to it answers 'not_found', as to an ended one.
-- ------------------------------------------------------------
create or replace function public.admin_save_single_class(
  p_id uuid default null,
  p_name text default null,
  p_genre_id text default null,
  p_teacher_id text default null,
  p_day date default null,
  p_starts_at time default null,
  p_ends_at time default null,
  p_price numeric default null,
  p_places int default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_name text := private.trim_text (coalesce(p_name, ''));
  v_id uuid;
  v_ended boolean;
  v_cancelled boolean;
begin
  if not private.is_admin () then
    raise exception 'admin role required' using errcode = '42501';
  end if;
  if char_length(v_name) not between 1 and 120 then
    raise exception 'the name must be between 1 and 120 characters' using errcode = '22023';
  end if;
  if p_day is null or p_starts_at is null or p_ends_at is null then
    raise exception 'the day and the hours are required' using errcode = '22023';
  end if;
  if p_ends_at <= p_starts_at then
    raise exception 'a class must end after it starts' using errcode = '22023';
  end if;
  if p_price is null or p_price <= 0 then
    raise exception 'the price must be above zero' using errcode = '22023';
  end if;
  if p_places is null or p_places < 1 then
    raise exception 'a class has at least one place' using errcode = '22023';
  end if;
  if not exists (select 1 from public.genres g where g.id = p_genre_id) then
    raise exception 'no genre has this id' using errcode = '22023';
  end if;
  if not exists (select 1 from public.teachers t where t.id = p_teacher_id) then
    raise exception 'no teacher has this id' using errcode = '22023';
  end if;

  if p_id is null then
    insert into public.single_classes (name, genre_id, teacher_id, day, starts_at, ends_at, price, places, created_by)
    values (v_name, p_genre_id, p_teacher_id, p_day, p_starts_at, p_ends_at, p_price, p_places, auth.uid ())
    returning single_classes.id into v_id;
  else
    select (s.day + s.ends_at) at time zone 'America/Lima' <= now (), s.cancelled_at is not null
    into v_ended, v_cancelled
    from public.single_classes s
    where s.id = p_id
    for update;
    if not found then
      raise exception 'no single class has this id' using errcode = 'P0002';
    end if;
    if v_ended then
      raise exception 'an ended class cannot be edited' using errcode = '23514';
    end if;
    if v_cancelled then
      raise exception 'a cancelled class cannot be edited' using errcode = '23514';
    end if;
    if p_places < (select c.confirmed + c.pending from private.single_class_counts (p_id) c) then
      raise exception 'the places cannot go below the sign-ups taken' using errcode = '23514';
    end if;
    update public.single_classes s
    set name = v_name, genre_id = p_genre_id, teacher_id = p_teacher_id, day = p_day,
      starts_at = p_starts_at, ends_at = p_ends_at, price = p_price, places = p_places
    where s.id = p_id;
    -- A sign-up expires when its class ends.
    update public.subscriptions x
    set expires_at = (p_day + p_ends_at) at time zone 'America/Lima'
    where x.single_class_id = p_id;
    v_id := p_id;
  end if;
  return v_id;
end;
$$;

create or replace function public.web_sign_up_single_class(
  p_class_id uuid,
  p_first_name text,
  p_last_name text,
  p_phone text,
  p_email text,
  p_marketing boolean,
  p_privacy_version text,
  p_terms_version text
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_first text := private.trim_text (coalesce(p_first_name, ''));
  v_last text := private.trim_text (coalesce(p_last_name, ''));
  v_phone text;
  v_email text;
  v_class public.single_classes;
  v_person uuid;
begin
  if char_length(v_first) not between 1 and 60 or char_length(v_last) not between 1 and 60 then
    raise exception 'first and last name must be between 1 and 60 characters' using errcode = '22023';
  end if;
  v_phone := private.normalize_phone (p_phone);
  v_email := private.normalize_email (p_email);
  if v_phone is null and v_email is null then
    raise exception 'a phone or an email is required' using errcode = '22023';
  end if;
  if not exists (select 1 from public.privacy_notice_versions v where v.version = p_privacy_version)
    or not exists (select 1 from public.terms_versions v where v.version = p_terms_version) then
    raise exception 'unknown privacy notice or terms version' using errcode = '22023';
  end if;

  -- The class row is the lock: sign-ups to one class count places in turn.
  select * into v_class from public.single_classes c where c.id = p_class_id for update;
  if not found or v_class.cancelled_at is not null
    or (v_class.day + v_class.ends_at) at time zone 'America/Lima' <= now () then
    return 'not_found';
  end if;

  -- The answer must not depend on whether this email or phone is already
  -- signed up: the checks that do not look at the contact come first.
  if (
    select count(*) from public.subscriptions s
    where s.single_class_id = p_class_id and s.source = 'web' and s.privacy_version is not null
      and s.created_at > now () - interval '1 minute'
  ) >= 10 then
    return 'rate_limited';
  end if;

  if (select c.confirmed + c.pending from private.single_class_counts (p_class_id) c) >= v_class.places then
    return 'full';
  end if;

  -- Only this class's own live sign-ups are compared.
  if exists (
    select 1
    from private.live_single_signups l
    join public.people pe on pe.id = l.person_id
    left join auth.users u on u.id = pe.profile_id
    where l.single_class_id = p_class_id
      and (
        (v_email is not null and private.email_key (coalesce(u.email::text, pe.email)) = v_email)
        or (v_phone is not null and pe.phone = v_phone)
      )
  ) then
    return 'ok';
  end if;

  insert into public.people (first_name, last_name, phone, email)
  values (v_first, v_last, v_phone, v_email)
  returning people.id into v_person;
  if coalesce(p_marketing, false) then
    perform private.set_marketing (v_person, true, 'self');
  end if;
  insert into public.subscriptions (
    person_id, origin, single_class_id, source, status, amount, expires_at,
    privacy_version, terms_version, accepted_at
  )
  values (
    v_person, 'single', p_class_id, 'web', 'pending', v_class.price,
    (v_class.day + v_class.ends_at) at time zone 'America/Lima', p_privacy_version, p_terms_version, now ()
  );
  return 'ok';
end;
$$;

create or replace function public.request_single_class(p_class_id uuid, p_terms_version text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_person uuid := private.my_person_for_request ();
  v_class public.single_classes;
begin
  if not exists (select 1 from public.terms_versions v where v.version = p_terms_version) then
    raise exception 'unknown terms version' using errcode = '22023';
  end if;
  select * into v_class from public.single_classes c where c.id = p_class_id for update;
  if not found or v_class.cancelled_at is not null
    or (v_class.day + v_class.ends_at) at time zone 'America/Lima' <= now () then
    return 'not_found';
  end if;
  if exists (
    select 1 from private.live_single_signups l
    where l.single_class_id = p_class_id and l.person_id = v_person
  ) then
    return 'ok';
  end if;
  if (select c.confirmed + c.pending from private.single_class_counts (p_class_id) c) >= v_class.places then
    return 'full';
  end if;
  insert into public.subscriptions (
    person_id, origin, single_class_id, source, status, amount, expires_at, terms_version, accepted_at
  )
  values (
    v_person, 'single', p_class_id, 'web', 'pending', v_class.price,
    (v_class.day + v_class.ends_at) at time zone 'America/Lima', p_terms_version, now ()
  );
  return 'ok';
end;
$$;

create or replace function private.check_single_class_absence(p_subscription_id uuid)
returns void
language plpgsql
set search_path = ''
as $$
declare
  v_status text;
  v_started boolean;
  v_cancelled boolean;
begin
  if not private.is_admin () then
    raise exception 'admin role required' using errcode = '42501';
  end if;
  select s.status, (c.day + c.starts_at) at time zone 'America/Lima' <= now (), c.cancelled_at is not null
  into v_status, v_started, v_cancelled
  from public.subscriptions s
  join public.single_classes c on c.id = s.single_class_id
  where s.id = p_subscription_id
  -- The class for share: cancelling or moving it waits for this absence.
  for update of s for share of c;
  if not found then
    raise exception 'no single-class sign-up has this id' using errcode = 'P0002';
  end if;
  if v_status <> 'confirmed' then
    raise exception 'only a confirmed sign-up has attendance' using errcode = '23514';
  end if;
  if v_cancelled then
    raise exception 'the class was cancelled' using errcode = '23514';
  end if;
  if not v_started then
    raise exception 'the class has not started' using errcode = '23514';
  end if;
end;
$$;

create or replace function public.my_single_classes(p_from date, p_to date)
returns table (
  id uuid, name text, genre_name text, day date, starts_at time, ends_at time, places int, signed_up int
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_admin boolean := private.is_admin ();
  v_teacher text;
begin
  if not v_admin then
    select ta.teacher_id into v_teacher from public.teacher_accounts ta where ta.profile_id = auth.uid ();
    if v_teacher is null then
      raise exception 'not allowed to read the single classes' using errcode = '42501';
    end if;
  end if;
  if p_from is null or p_to is null or p_to < p_from or p_to - p_from > 62 then
    raise exception 'the range is at most 62 days' using errcode = '22023';
  end if;
  return query
  select c.id, c.name, g.name, c.day, c.starts_at, c.ends_at, c.places, k.confirmed + k.pending
  from public.single_classes c
  join public.genres g on g.id = c.genre_id
  cross join lateral private.single_class_counts (c.id) k
  where (v_admin or c.teacher_id = v_teacher)
    and c.cancelled_at is null
    and c.day between p_from and p_to
  order by c.day, c.starts_at, c.id;
end;
$$;

-- admin_taught_classes (20261223120000_class_change_reasons.sql): a cancelled single
-- class is not taught, and a moved one says its first date, as a moved course class.
create or replace function public.admin_taught_classes(p_from date, p_to date)
returns table (
  kind text,
  course_id uuid,
  single_class_id uuid,
  class_name text,
  teacher_id text,
  titular_id text,
  replacement_note text,
  class_date date,
  starts_at time,
  ends_at time,
  original_date date,
  replacement_reason_party text,
  replacement_reason_label text
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not private.is_admin () then
    raise exception 'only an admin reads the taught classes' using errcode = '42501';
  end if;
  if p_from is null or p_to is null or p_to < p_from or p_to - p_from > 62 then
    raise exception 'the range is at most 62 days' using errcode = '22023';
  end if;
  return query
  -- private.class_occurrences keys a moved class by its original date and start, as
  -- class_replacements and private.class_ended do.
  select
    'course'::text,
    s.course_id,
    null::uuid,
    null::text,
    coalesce(r.teacher_id, c.teacher_id),
    case when r.teacher_id <> c.teacher_id then c.teacher_id end,
    n.note,
    coalesce(s.new_date, s.class_date),
    coalesce(s.new_starts_at, s.starts_at),
    coalesce(s.new_ends_at, s.ends_at),
    case when s.new_date is not null then s.class_date end,
    w.party,
    w.label
  from private.class_occurrences (p_from, p_to) s
  join public.courses c on c.id = s.course_id
  left join public.class_replacements r
    on r.course_id = s.course_id and r.date = s.class_date and r.starts_at = s.starts_at
  left join public.class_replacement_notes n on n.replacement_id = r.id
  left join public.class_change_reasons w on w.id = n.reason_id
  where coalesce(r.teacher_id, c.teacher_id) is not null
    and private.class_ended (s.course_id, s.class_date, s.starts_at, s.ends_at, now ())
  union all
  select
    'single'::text,
    null::uuid,
    sc.id,
    sc.name,
    sc.teacher_id,
    null::text,
    null::text,
    sc.day,
    sc.starts_at,
    sc.ends_at,
    o.old_day,
    null::text,
    null::text
  from public.single_classes sc
  left join private.single_class_origins o on o.single_class_id = sc.id
  where sc.cancelled_at is null
    and sc.day between p_from and p_to
    and private.class_ended (sc.day, sc.ends_at, now ())
  order by 8, 9;
end;
$$;

-- ------------------------------------------------------------
-- 6. What a visitor sees. A class cancelled before its end keeps a page that says
-- so; the schedule and the room read the offers, where it is no longer.
-- ------------------------------------------------------------
create or replace view public.single_class_offers
with (security_barrier = true) as
select s.id, s.name, s.genre_id, s.teacher_id, s.day, s.starts_at, s.ends_at, s.price, s.places,
  greatest(
    s.places - (
      select count(*)::integer from private.live_single_signups x where x.single_class_id = s.id
    ),
    0
  ) as places_left,
  o.old_day as moved_from_day, o.old_starts_at as moved_from_starts_at, o.old_ends_at as moved_from_ends_at
from public.single_classes s
left join private.single_class_origins o on o.single_class_id = s.id
where (s.day + s.ends_at) at time zone 'America/Lima' > now ()
  and s.cancelled_at is null;

create view public.cancelled_single_classes
with (security_barrier = true) as
select s.id, s.name, s.day, s.starts_at, s.ends_at
from public.single_classes s
where (s.day + s.ends_at) at time zone 'America/Lima' > now ()
  and s.cancelled_at is not null;

revoke all on public.cancelled_single_classes from public, anon, authenticated;
grant select on public.cancelled_single_classes to anon, authenticated;
