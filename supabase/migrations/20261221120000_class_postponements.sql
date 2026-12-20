-- Postponing a class of a course (odd/tasks/class-postponements T2, S2-S8,
-- D1-D8). Proven by supabase/tests/database/class_postponements.test.sql.
--
-- - class_postponements moves one class (course, date, start: the class's key,
--   which stays everywhere: plans, absences, replacements, the class page) to
--   another date and hours in the course's room. Public like the
--   cancellations, because the schedule shows it; only the admin writes it.
--   Its optional reason (S5) is admin only, in class_postponement_reasons.
-- - Postponing again is an update (S6); undoing it is a delete. Both are
--   refused once the class has marks (an absence or a "Por la postergación"
--   mark). Cancelling a postponed class drops the postponement, so that
--   cancellation is refused too once the class has marks.
-- - The room: the original slot is free and the new one is taken (D3).
-- - postponement_misses is the mark "Por la postergación" (S7, D5): not an
--   absence, never one of the 2 make-ups, and a plan has either an absence or
--   a mark for a class, never both. Written only by the RPCs below.
-- - cancellation_agreements also holds the agreements of a postponement (D6),
--   only for a plan with a mark, through admin_record_postponement_agreement.
-- - A moved class happens at its new date and hours (D7): the end the marks
--   wait for, class_summaries and the week of the class.
-- Errors as in the files these functions come from; new ones: 23503 changing
-- or undoing a postponement whose class has marks, or clearing a mark with an
-- agreement; 23514 an absence and a mark on the same class; 22023 marking a
-- class that is not postponed; P0002 no such postponement or mark.

-- ------------------------------------------------------------
-- Tables
-- ------------------------------------------------------------
create table public.class_postponements (
  id uuid primary key default gen_random_uuid (),
  course_id uuid not null references public.courses (id) on delete cascade,
  date date not null,
  starts_at time not null,
  new_date date not null,
  new_starts_at time not null,
  new_ends_at time not null,
  created_at timestamptz not null default now (),
  constraint class_postponements_unique unique (course_id, date, starts_at),
  constraint class_postponements_ordered check (new_ends_at > new_starts_at),
  constraint class_postponements_moves check ((new_date, new_starts_at) <> (date, starts_at))
);

create table public.class_postponement_reasons (
  postponement_id uuid primary key references public.class_postponements (id) on delete cascade,
  reason text not null check (char_length(reason) between 1 and 500)
);

create table public.postponement_misses (
  id uuid primary key default gen_random_uuid (),
  postponement_id uuid not null references public.class_postponements (id) on delete restrict,
  plan_id uuid not null references public.subscription_plans (id) on delete restrict,
  created_at timestamptz not null default now (),
  created_by uuid references public.profiles (id) on delete set null,
  constraint postponement_misses_pair unique (postponement_id, plan_id)
);

create index postponement_misses_plan_id_idx on public.postponement_misses (plan_id);

-- D6: an agreement is for a cancellation or for a postponement. A
-- postponement's agreement needs the plan's mark, which it then keeps.
alter table public.cancellation_agreements
  alter column cancellation_id drop not null,
  add column postponement_id uuid references public.class_postponements (id) on delete restrict,
  add constraint cancellation_agreements_one_class check (num_nonnulls(cancellation_id, postponement_id) = 1),
  add constraint cancellation_agreements_postponement_pair unique (postponement_id, plan_id),
  add constraint cancellation_agreements_postponement_miss foreign key (postponement_id, plan_id)
    references public.postponement_misses (postponement_id, plan_id);

-- ------------------------------------------------------------
-- Triggers on class_postponements
-- ------------------------------------------------------------
-- The class must exist and not be cancelled: the same checks a replacement
-- runs, which read only course_id, date and starts_at.
create trigger class_postponements_name_an_occurrence
before insert or update of course_id, date, starts_at on public.class_postponements
for each row execute function private.check_class_cancellation ();

create trigger class_postponements_not_cancelled
before insert or update of course_id, date, starts_at on public.class_postponements
for each row execute function private.check_class_replacement ();

-- Once the class has marks, the postponement stays as it is: the marks were
-- made for the class at its new date. SECURITY DEFINER so it sees every mark.
create function private.keep_marked_postponement()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if exists (select 1 from public.postponement_misses x where x.postponement_id = old.id)
     or exists (
       select 1
       from public.class_absences a
       join public.subscription_plans p on p.id = a.plan_id
       where p.course_id = old.course_id and a.class_date = old.date and a.starts_at = old.starts_at
     ) then
    raise exception 'the postponed class has marks: clear them first' using errcode = '23503';
  end if;
  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$$;

revoke execute on function private.keep_marked_postponement () from public, anon, authenticated;

create trigger class_postponements_keep_marked
before update or delete on public.class_postponements
for each row execute function private.keep_marked_postponement ();

-- Cancelling a postponed class drops its postponement (and its reason).
create function private.drop_postponement_of_cancelled_class()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.class_postponements m
  where m.course_id = new.course_id
    and m.date = new.date
    and m.starts_at = new.starts_at;
  return null;
end;
$$;

revoke execute on function private.drop_postponement_of_cancelled_class () from public, anon, authenticated;

create trigger class_cancellations_drop_postponement
after insert or update of course_id, date, starts_at on public.class_cancellations
for each row execute function private.drop_postponement_of_cancelled_class ();

-- ------------------------------------------------------------
-- D3: the room clash (20261209120000_single_classes.sql), with moved classes.
-- A postponed class frees its slot like a cancelled one, in (a) and (e), and
-- occupies its course's room at its new date and hours: (a') against an
-- active rental, (e') against a single class, (i) against an occurrence of a
-- repeating rental. A moved class against another course's class stays
-- unchecked, as course against course is. Rules (b)-(d) and (f)-(h) are
-- unchanged.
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
  where not exists (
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
  where not exists (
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

create trigger class_postponements_check_room_clashes
after insert or delete or update of course_id, date, starts_at, new_date, new_starts_at, new_ends_at
on public.class_postponements
for each statement execute function private.check_room_clashes ();

-- What would clash in the room that day (20261209120000_single_classes.sql):
-- a postponed class leaves its date and shows, as a course class, at its new
-- one. p_exclude also skips a postponement, so re-postponing a class does not
-- clash with itself.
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
    where s.room_id = 'sala-1' and s.day = p_day and s.id is distinct from p_exclude
  ) u
  where u.starts_at < p_ends_at and p_starts_at < u.ends_at
  order by u.starts_at, u.kind;
end;
$$;

-- ------------------------------------------------------------
-- D7: whether a class of a course has ended at p_now, at its new date and
-- end when it was postponed.
-- ------------------------------------------------------------
create function private.class_ended(
  p_course_id uuid, p_class_date date, p_starts_at time, p_ends_at time, p_now timestamptz
)
returns boolean
language sql
stable
set search_path = ''
as $$
  select coalesce(
    (
      select private.class_ended (m.new_date, m.new_ends_at, p_now)
      from public.class_postponements m
      where m.course_id = p_course_id and m.date = p_class_date and m.starts_at = p_starts_at
    ),
    private.class_ended (p_class_date, p_ends_at, p_now)
  );
$$;

revoke execute on function private.class_ended (uuid, date, time, time, timestamptz) from public, anon, authenticated;

-- ------------------------------------------------------------
-- admin_mark_absence (20261219120000_cancellation_agreements.sql): a moved
-- class must have ended at its new date, and a class with the plan's mark
-- "Por la postergación" takes no absence (23514).
-- ------------------------------------------------------------
create or replace function public.admin_mark_absence(p_plan_id uuid, p_class_date date, p_starts_at time)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_status text;
  v_cycle uuid;
  v_course uuid;
  v_ends time;
begin
  if not private.is_admin () then
    raise exception 'admin role required' using errcode = '42501';
  end if;
  select s.status, p.cycle_id, p.course_id into v_status, v_cycle, v_course
  from public.subscription_plans p
  join public.subscriptions s on s.id = p.subscription_id
  where p.id = p_plan_id
  for update of p;
  if not found then
    raise exception 'no plan has this id' using errcode = 'P0002';
  end if;
  if v_status <> 'confirmed' then
    raise exception 'only a confirmed subscription has absences' using errcode = '23514';
  end if;
  select c.ends_at into v_ends
  from private.plan_classes_of (p_plan_id) c
  where c.class_date = p_class_date and c.starts_at = p_starts_at;
  if v_cycle is null or not found then
    raise exception 'this is not a class of the plan' using errcode = '22023';
  end if;
  if private.class_cancelled (v_course, p_class_date, p_starts_at) then
    raise exception 'the class was cancelled' using errcode = '22023';
  end if;
  -- Lock the class's postponement: moving or undoing it waits for this absence, and an
  -- earlier move commits before the end below is read.
  perform 1 from public.class_postponements m
  where m.course_id = v_course and m.date = p_class_date and m.starts_at = p_starts_at
  for share;
  if not private.class_ended (v_course, p_class_date, p_starts_at, v_ends, now()) then
    raise exception 'the class has not ended' using errcode = '23514';
  end if;
  if exists (
    select 1
    from public.postponement_misses x
    join public.class_postponements m on m.id = x.postponement_id
    where x.plan_id = p_plan_id and m.date = p_class_date and m.starts_at = p_starts_at
  ) then
    raise exception 'the class is marked as missed for the postponement' using errcode = '23514';
  end if;
  insert into public.class_absences (plan_id, class_date, starts_at, created_by)
  values (p_plan_id, p_class_date, p_starts_at, auth.uid ())
  on conflict do nothing;
end;
$$;

-- ------------------------------------------------------------
-- D5: the mark "Por la postergación". admin_mark_postponement_miss: 42501 not
-- admin; P0002 no plan; 23514 the subscription is not confirmed, the moved
-- class has not ended, or the plan has an absence for the class; 22023 not a
-- class of the plan, or not postponed. Idempotent.
-- ------------------------------------------------------------
create function public.admin_mark_postponement_miss(p_plan_id uuid, p_class_date date, p_starts_at time)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_status text;
  v_cycle uuid;
  v_course uuid;
  v_ends time;
  v_postponement uuid;
begin
  if not private.is_admin () then
    raise exception 'admin role required' using errcode = '42501';
  end if;
  -- The plan row lock also serializes this with admin_mark_absence.
  select s.status, p.cycle_id, p.course_id into v_status, v_cycle, v_course
  from public.subscription_plans p
  join public.subscriptions s on s.id = p.subscription_id
  where p.id = p_plan_id
  for update of p;
  if not found then
    raise exception 'no plan has this id' using errcode = 'P0002';
  end if;
  if v_status <> 'confirmed' then
    raise exception 'only a confirmed subscription has marks' using errcode = '23514';
  end if;
  select c.ends_at into v_ends
  from private.plan_classes_of (p_plan_id) c
  where c.class_date = p_class_date and c.starts_at = p_starts_at;
  if v_cycle is null or not found then
    raise exception 'this is not a class of the plan' using errcode = '22023';
  end if;
  -- For share, as admin_mark_absence: moving or undoing it waits for this mark.
  select m.id into v_postponement
  from public.class_postponements m
  where m.course_id = v_course and m.date = p_class_date and m.starts_at = p_starts_at
  for share;
  if not found then
    raise exception 'the class was not postponed' using errcode = '22023';
  end if;
  if not private.class_ended (v_course, p_class_date, p_starts_at, v_ends, now()) then
    raise exception 'the class has not ended' using errcode = '23514';
  end if;
  if exists (
    select 1 from public.class_absences a
    where a.plan_id = p_plan_id and a.class_date = p_class_date and a.starts_at = p_starts_at
  ) then
    raise exception 'the plan has an absence for this class' using errcode = '23514';
  end if;
  insert into public.postponement_misses (postponement_id, plan_id, created_by)
  values (v_postponement, p_plan_id, auth.uid ())
  on conflict do nothing;
end;
$$;

-- admin_clear_postponement_miss: 42501 not admin; 23503 the mark has an
-- agreement; P0002 no such mark.
create function public.admin_clear_postponement_miss(p_plan_id uuid, p_class_date date, p_starts_at time)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_postponement uuid;
begin
  if not private.is_admin () then
    raise exception 'admin role required' using errcode = '42501';
  end if;
  select m.id into v_postponement
  from public.class_postponements m
  join public.subscription_plans p on p.course_id = m.course_id
  where p.id = p_plan_id and m.date = p_class_date and m.starts_at = p_starts_at;
  if exists (
    select 1 from public.cancellation_agreements a
    where a.postponement_id = v_postponement and a.plan_id = p_plan_id
  ) then
    raise exception 'the mark has an agreement' using errcode = '23503';
  end if;
  delete from public.postponement_misses x
  where x.postponement_id = v_postponement and x.plan_id = p_plan_id;
  if not found then
    raise exception 'no mark for this class' using errcode = 'P0002';
  end if;
end;
$$;

-- ------------------------------------------------------------
-- D6: agreements. The compensation history guard
-- (20261220120000_compensation_history_guard.sql) also counts the marks.
-- ------------------------------------------------------------
create function private.delete_compensation(p_subscription_id uuid)
returns void
language plpgsql
set search_path = ''
as $$
begin
  -- Lock its plans first, so an absence or make-up recorded meanwhile waits for this check.
  perform 1 from public.subscription_plans p where p.subscription_id = p_subscription_id for update;
  if exists (
    select 1 from public.subscription_plans p
    where p.subscription_id = p_subscription_id
      and (exists (select 1 from public.class_absences x where x.plan_id = p.id)
        or exists (select 1 from public.makeups x where x.plan_id = p.id)
        or exists (select 1 from public.postponement_misses x where x.plan_id = p.id)
        or exists (select 1 from public.cancellation_agreements x where x.plan_id = p.id))
  ) then
    raise exception 'the compensation has absences, make-ups or agreements: remove them first'
      using errcode = '23503';
  end if;
  delete from public.subscriptions s where s.id = p_subscription_id;
end;
$$;

-- One agreement for (cancellation or postponement, plan), as
-- admin_record_agreement always recorded it for a cancellation: p_id is the
-- cancellation's, or the postponement's when p_postponed. A plan is affected
-- by a postponement when it has the mark "Por la postergación".
create function private.record_agreement(
  p_postponed boolean,
  p_id uuid,
  p_plan_id uuid,
  p_kind text,
  p_compensation jsonb,
  p_amount numeric,
  p_method text,
  p_refunded_on date,
  p_note text
)
returns uuid
language plpgsql
set search_path = ''
as $$
declare
  v_course uuid;
  v_date date;
  v_plan_course uuid;
  v_cycle uuid;
  v_first date;
  v_status text;
  v_person uuid;
  v_old uuid;
  v_start date;
  v_end date;
  v_last date;
  v_note text := nullif(private.trim_text (p_note), '');
  v_sub uuid;
  v_id uuid;
begin
  if not private.is_admin () then
    raise exception 'admin role required' using errcode = '42501';
  end if;
  if p_postponed then
    select m.course_id, m.date into v_course, v_date
    from public.class_postponements m where m.id = p_id
    for share;
  else
    select cc.course_id, cc.date into v_course, v_date
    from public.class_cancellations cc where cc.id = p_id
    for share;
  end if;
  if not found then
    raise exception 'no % has this id', case when p_postponed then 'postponement' else 'cancellation' end
      using errcode = 'P0002';
  end if;
  select p.course_id, p.cycle_id, p.first_class, s.status, s.person_id
  into v_plan_course, v_cycle, v_first, v_status, v_person
  from public.subscription_plans p
  join public.subscriptions s on s.id = p.subscription_id
  where p.id = p_plan_id
  for update of p;
  if not found then
    raise exception 'no plan has this id' using errcode = 'P0002';
  end if;
  if v_status <> 'confirmed' then
    raise exception 'only a confirmed subscription has agreements' using errcode = '22023';
  end if;
  if v_plan_course <> v_course then
    raise exception 'the plan is not of the % class''s course', case when p_postponed then 'postponed' else 'cancelled' end
      using errcode = '22023';
  end if;
  if p_kind is null or p_kind not in ('makeup', 'compensation', 'discount', 'refund') then
    raise exception 'an agreement is a make-up, a compensation, a discount or a refund' using errcode = '22023';
  end if;
  if (p_compensation is not null) <> (p_kind in ('makeup', 'compensation'))
     or (p_amount is not null) <> (p_kind in ('discount', 'refund'))
     or (p_method is not null) <> (p_kind = 'refund')
     or (p_refunded_on is not null) <> (p_kind = 'refund') then
    raise exception 'an argument does not belong to this kind of agreement' using errcode = '22023';
  end if;
  if p_amount <= 0 then
    raise exception 'an amount is more than zero' using errcode = '22023';
  end if;
  if p_method is not null and p_method not in ('cash', 'qr', 'transfer', 'card') then
    raise exception 'the method is cash, qr, transfer or card' using errcode = '22023';
  end if;
  if p_compensation is not null and jsonb_typeof(p_compensation) <> 'object' then
    raise exception 'the compensation is one plan' using errcode = '22023';
  end if;
  if p_kind = 'makeup' and (
       p_compensation ->> 'first_class' is null or p_compensation ->> 'class_count' is distinct from '1'
     ) then
    raise exception 'a make-up is one class' using errcode = '22023';
  end if;
  if char_length(v_note) > 500 then
    raise exception 'a note has at most 500 characters' using errcode = '22023';
  end if;

  -- Replace: the old agreement for the pair goes first, so the shift is read without it.
  delete from public.cancellation_agreements a
  where a.plan_id = p_plan_id
    and case when p_postponed then a.postponement_id = p_id else a.cancellation_id = p_id end
  returning a.compensation_id into v_old;
  if v_old is not null then
    perform private.delete_compensation (v_old);
  end if;

  if not p_postponed then
    -- D2: the class is in the plan's cycle, from the plan's first class (the
    -- cycle start for a full plan) to the last class the plan has.
    select cy.starts_on, cy.ends_on into v_start, v_end from public.course_cycles cy where cy.id = v_cycle;
    select max(c.class_date) into v_last from private.plan_classes_of (p_plan_id) c;
    if v_start is null or v_date not between v_start and v_end
       or v_date < coalesce(v_first, v_start) or v_last is null or v_date > v_last then
      raise exception 'the plan is not affected by this cancellation' using errcode = '22023';
    end if;
  elsif not exists (
    select 1 from public.postponement_misses x
    where x.postponement_id = p_id and x.plan_id = p_plan_id
  ) then
    raise exception 'the plan is not affected by this postponement' using errcode = '22023';
  end if;

  if p_kind in ('makeup', 'compensation') then
    insert into public.subscriptions (person_id, origin, source, status, amount, decided_at, decided_by)
    values (v_person, 'compensation', 'admin', 'confirmed', 0, now(), auth.uid ())
    returning id into v_sub;
    perform private.insert_plans (v_sub, jsonb_build_array(p_compensation));
  end if;

  insert into public.cancellation_agreements (
    cancellation_id, postponement_id, plan_id, kind, compensation_id, amount, method, refunded_on, created_by
  ) values (
    case when not p_postponed then p_id end, case when p_postponed then p_id end,
    p_plan_id, p_kind, v_sub, p_amount, p_method, p_refunded_on, auth.uid ()
  ) returning id into v_id;
  if v_note is not null then
    insert into public.cancellation_agreement_notes (agreement_id, note) values (v_id, v_note);
  end if;
  return v_id;
end;
$$;

revoke execute on function private.delete_compensation (uuid) from public, anon, authenticated;
revoke execute on function private.record_agreement (boolean, uuid, uuid, text, jsonb, numeric, text, date, text)
  from public, anon, authenticated;

create or replace function public.admin_record_agreement(
  p_cancellation_id uuid,
  p_plan_id uuid,
  p_kind text,
  p_compensation jsonb default null,
  p_amount numeric default null,
  p_method text default null,
  p_refunded_on date default null,
  p_note text default null
)
returns uuid
language sql
security definer
set search_path = ''
as $$
  select private.record_agreement (
    false, p_cancellation_id, p_plan_id, p_kind, p_compensation, p_amount, p_method, p_refunded_on, p_note
  );
$$;

create function public.admin_record_postponement_agreement(
  p_postponement_id uuid,
  p_plan_id uuid,
  p_kind text,
  p_compensation jsonb default null,
  p_amount numeric default null,
  p_method text default null,
  p_refunded_on date default null,
  p_note text default null
)
returns uuid
language sql
security definer
set search_path = ''
as $$
  select private.record_agreement (
    true, p_postponement_id, p_plan_id, p_kind, p_compensation, p_amount, p_method, p_refunded_on, p_note
  );
$$;

-- admin_remove_agreement: 42501 not admin; P0002 no such agreement. Deletes the
-- agreement, then its compensation subscription.
create or replace function public.admin_remove_agreement(p_agreement_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_comp uuid;
begin
  if not private.is_admin () then
    raise exception 'admin role required' using errcode = '42501';
  end if;
  delete from public.cancellation_agreements a where a.id = p_agreement_id
  returning a.compensation_id into v_comp;
  if not found then
    raise exception 'no agreement has this id' using errcode = 'P0002';
  end if;
  if v_comp is not null then
    perform private.delete_compensation (v_comp);
  end if;
end;
$$;

-- ------------------------------------------------------------
-- D7: class_roster (20261209150000_class_roster_costs.sql) gains
-- postponement_miss, the mark "Por la postergación" of an enrolled plan.
-- Where and when a moved class happens comes from class_postponements (public)
-- or class_summaries.
-- ------------------------------------------------------------
drop function public.class_roster (uuid, date, time);

create function public.class_roster(p_course_id uuid, p_class_date date, p_starts_at time)
returns table (
  kind text,
  plan_id uuid,
  person_id uuid,
  display_name text,
  plan_kind text,
  plan_class_count integer,
  absent boolean,
  missed_date date,
  missed_starts_at time,
  postponement_miss boolean
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_admin boolean := private.is_admin ();
begin
  if not v_admin and not exists (
    select 1
    from public.teacher_accounts ta
    join public.courses c on c.teacher_id = ta.teacher_id
    where ta.profile_id = auth.uid () and c.id = p_course_id
  ) then
    raise exception 'not allowed to read this roster' using errcode = '42501';
  end if;
  if private.class_cancelled (p_course_id, p_class_date, p_starts_at) then
    return;
  end if;
  return query
  select r.*
  from (
    select
      'enrolled'::text,
      case when v_admin then p.id end,
      case when v_admin then s.person_id end,
      private.roster_name (v_admin,
      case
        when pe.profile_id is null then pe.first_name || ' ' || pe.last_name
        when pr.consent_at is not null and u.email_confirmed_at is not null
          then coalesce(nullif(private.trim_text (pr.full_name), ''), u.email::text)
      end, pe.profile_id, pe.first_name, pe.last_name, pr.full_name),
      case when v_admin then case when p.first_class is null then 'full' else 'partial' end end,
      case when v_admin then p.class_count end,
      exists (
        select 1 from public.class_absences a
        where a.plan_id = p.id and a.class_date = p_class_date and a.starts_at = p_starts_at
      ),
      null::date,
      null::time,
      exists (
        select 1
        from public.postponement_misses x
        join public.class_postponements m on m.id = x.postponement_id
        where x.plan_id = p.id and m.course_id = p_course_id and m.date = p_class_date and m.starts_at = p_starts_at
      )
    from public.subscription_plans p
    join public.subscriptions s on s.id = p.subscription_id and s.status = 'confirmed'
    join public.course_cycles cy on cy.id = p.cycle_id and p_class_date between cy.starts_on and cy.ends_on
    left join public.people pe on pe.id = s.person_id
    left join public.profiles pr on pr.id = pe.profile_id
    left join auth.users u on u.id = pe.profile_id
    where p.course_id = p_course_id and private.plan_has_class (p.id, p_class_date, p_starts_at)
    union all
    select
      'makeup'::text,
      case when v_admin then p.id end,
      case when v_admin then s.person_id end,
      private.roster_name (v_admin,
      case
        when pe.profile_id is null then pe.first_name || ' ' || pe.last_name
        when pr.consent_at is not null and u.email_confirmed_at is not null
          then coalesce(nullif(private.trim_text (pr.full_name), ''), u.email::text)
      end, pe.profile_id, pe.first_name, pe.last_name, pr.full_name),
      case when v_admin then 'partial' end,
      case when v_admin then p.class_count end,
      false,
      m.missed_date,
      m.missed_starts_at,
      false
    from public.makeups m
    join public.subscription_plans p on p.id = m.plan_id
    join public.subscriptions s on s.id = p.subscription_id and s.status = 'confirmed'
    left join public.people pe on pe.id = s.person_id
    left join public.profiles pr on pr.id = pe.profile_id
    left join auth.users u on u.id = pe.profile_id
    where p.course_id = p_course_id and m.makeup_date = p_class_date and m.makeup_starts_at = p_starts_at
  ) as r (
    kind, plan_id, person_id, display_name, plan_kind, plan_class_count, absent, missed_date, missed_starts_at,
    postponement_miss
  )
  order by r.kind, r.display_name, r.person_id;
end;
$$;

-- ------------------------------------------------------------
-- D7: class_summaries (20261209150000_class_roster_costs.sql) lists a moved
-- class when its new date is in the range, never at its original date. Its
-- key (class_date, starts_at, ends_at) stays the original one, for the class
-- page; new_date, new_starts_at and new_ends_at say where it moved (null when
-- it did not). Ordered by when the class happens.
-- ------------------------------------------------------------
drop function public.class_summaries (date, date);

create function public.class_summaries(p_from date, p_to date)
returns table (
  course_id uuid,
  class_date date,
  starts_at time,
  ends_at time,
  enrolled integer,
  absences integer,
  makeups integer,
  new_date date,
  new_starts_at time,
  new_ends_at time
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
      raise exception 'not allowed to read the summaries' using errcode = '42501';
    end if;
  end if;
  if p_from is null or p_to is null or p_to < p_from or p_to - p_from > 62 then
    raise exception 'the range is at most 62 days' using errcode = '22023';
  end if;
  return query
  with o as (
    select c.id as course, k.class_date as day, k.starts_at as starts, k.ends_at as ends
    from public.courses c
    join public.course_cycles cc on cc.course_id = c.id and cc.starts_on <= p_to and cc.ends_on >= p_from
    cross join lateral private.cycle_classes (cc.id) k
    where (v_admin or c.teacher_id = v_teacher)
      and k.class_date between p_from and p_to
    union
    -- a class moved into the range from a date outside it
    select c.id, k.class_date, k.starts_at, k.ends_at
    from public.class_postponements x
    join public.courses c on c.id = x.course_id
    join public.course_cycles cc on cc.course_id = c.id and x.date between cc.starts_on and cc.ends_on
    cross join lateral private.cycle_classes (cc.id) k
    where (v_admin or c.teacher_id = v_teacher)
      and x.new_date between p_from and p_to
      and k.class_date = x.date and k.starts_at = x.starts_at
  )
  select
    o.course,
    o.day,
    o.starts,
    o.ends,
    (
      select count(*)::integer
      from public.subscription_plans p
      join public.subscriptions s on s.id = p.subscription_id and s.status = 'confirmed'
      where p.course_id = o.course and private.plan_has_class (p.id, o.day, o.starts)
    ),
    (
      select count(*)::integer
      from public.class_absences a
      join public.subscription_plans p on p.id = a.plan_id
      join public.subscriptions s on s.id = p.subscription_id and s.status = 'confirmed'
      where p.course_id = o.course and a.class_date = o.day and a.starts_at = o.starts
    ),
    (
      select count(*)::integer
      from public.makeups mk
      join public.subscription_plans p on p.id = mk.plan_id
      join public.subscriptions s on s.id = p.subscription_id and s.status = 'confirmed'
      where p.course_id = o.course and mk.makeup_date = o.day and mk.makeup_starts_at = o.starts
    ),
    m.new_date,
    m.new_starts_at,
    m.new_ends_at
  from o
  left join public.class_postponements m on m.course_id = o.course and m.date = o.day and m.starts_at = o.starts
  where coalesce(m.new_date, o.day) between p_from and p_to
    and not private.class_cancelled (o.course, o.day, o.starts)
  order by coalesce(m.new_date, o.day), coalesce(m.new_starts_at, o.starts), o.course;
end;
$$;

-- ------------------------------------------------------------
-- Privileges and policies
-- ------------------------------------------------------------
alter table public.class_postponements enable row level security;
alter table public.class_postponement_reasons enable row level security;
alter table public.postponement_misses enable row level security;

revoke all on public.class_postponements from public, anon, authenticated;
revoke all on public.class_postponement_reasons from public, anon, authenticated;
revoke all on public.postponement_misses from public, anon, authenticated;
grant select on public.class_postponements to anon, authenticated;
grant insert, update, delete on public.class_postponements to authenticated;
grant select, insert, update, delete on public.class_postponement_reasons to authenticated;
grant select on public.postponement_misses to authenticated;

create policy class_postponements_select on public.class_postponements for select to anon, authenticated
using (true);
create policy class_postponements_admin_insert on public.class_postponements for insert to authenticated
with check ((select private.is_admin ()));
create policy class_postponements_admin_update on public.class_postponements for update to authenticated
using ((select private.is_admin ())) with check ((select private.is_admin ()));
create policy class_postponements_admin_delete on public.class_postponements for delete to authenticated
using ((select private.is_admin ()));

create policy class_postponement_reasons_admin_select on public.class_postponement_reasons for select to authenticated
using ((select private.is_admin ()));
create policy class_postponement_reasons_admin_insert on public.class_postponement_reasons for insert to authenticated
with check ((select private.is_admin ()));
create policy class_postponement_reasons_admin_update on public.class_postponement_reasons for update to authenticated
using ((select private.is_admin ())) with check ((select private.is_admin ()));
create policy class_postponement_reasons_admin_delete on public.class_postponement_reasons for delete to authenticated
using ((select private.is_admin ()));

create policy postponement_misses_select on public.postponement_misses for select to authenticated
using (
  (select private.is_admin ())
  or plan_id in (
    select p.id from public.subscription_plans p
    join public.subscriptions s on s.id = p.subscription_id
    join public.people pe on pe.id = s.person_id
    where pe.profile_id = (select auth.uid ())
  )
);

revoke execute on function public.admin_mark_postponement_miss (uuid, date, time) from public, anon, authenticated;
revoke execute on function public.admin_clear_postponement_miss (uuid, date, time) from public, anon, authenticated;
revoke execute on function public.admin_record_postponement_agreement (uuid, uuid, text, jsonb, numeric, text, date, text)
  from public, anon, authenticated;
revoke execute on function public.class_roster (uuid, date, time) from public, anon, authenticated;
revoke execute on function public.class_summaries (date, date) from public, anon, authenticated;
grant execute on function public.admin_mark_postponement_miss (uuid, date, time) to authenticated;
grant execute on function public.admin_clear_postponement_miss (uuid, date, time) to authenticated;
grant execute on function public.admin_record_postponement_agreement (uuid, uuid, text, jsonb, numeric, text, date, text)
  to authenticated;
grant execute on function public.class_roster (uuid, date, time) to authenticated;
grant execute on function public.class_summaries (date, date) to authenticated;
