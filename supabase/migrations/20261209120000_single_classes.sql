-- The academy's single classes (business model delivery 5,
-- odd/tasks/business-model-d5-single-classes S7 S8 S9 S12, D2): one-off classes
-- with their own date, hours, genre, teacher, price and places; the room clash
-- extended to them; admin RPCs; and the public view of what is on offer.
-- Proven by supabase/tests/database/single_classes.test.sql.
--
-- Database Security Contract for this file:
-- - single_classes is admin only through the RPCs below: RLS is on, no policy,
--   and every client privilege is revoked, so neither anon, members nor the
--   admin read or write it directly. created_by never leaves the admin RPCs.
-- - public.single_class_offers is the only public door: a view (owned by the
--   migration role, security_barrier, as rental_blocks) with the columns a
--   visitor needs and nothing about who signed up.
-- - admin_* RPCs are SECURITY DEFINER, search_path empty, and refuse anyone
--   but private.is_admin() with 42501; EXECUTE is granted to authenticated
--   only.
-- - The clash check is the existing private.check_room_clashes(), extended;
--   its rules (a)-(d) are copied unchanged.

create table public.single_classes (
  id uuid primary key default gen_random_uuid (),
  name text not null check (char_length(name) between 1 and 120),
  genre_id text not null references public.genres (id) on delete restrict,
  teacher_id text not null references public.teachers (id) on delete restrict,
  room_id text not null default 'sala-1' references public.rooms (id) on delete restrict,
  day date not null,
  starts_at time not null,
  ends_at time not null,
  price numeric(10, 2) not null check (price > 0),
  places int not null check (places >= 1),
  created_at timestamptz not null default now (),
  created_by uuid references public.profiles (id) on delete set null,
  constraint single_classes_ordered check (ends_at > starts_at),
  constraint single_classes_opening_hours check (starts_at >= '08:00' and ends_at <= '22:30')
);

alter table public.single_classes enable row level security;
revoke all on public.single_classes from public, anon, authenticated;

-- ------------------------------------------------------------
-- The room clash, extended: (e) a single class against a class occurrence,
-- (f) against an active rental, (g) against an occurrence of a repeating
-- rental, (h) two single classes. A cancelled class date or a cancelled date of
-- a repeating rental frees the room, as in (a) and (b); a holiday does not.
-- Rules (a)-(d) are unchanged.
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
  limit 1;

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
  return null;
end;
$$;

revoke execute on function private.check_room_clashes () from public, anon, authenticated;

create trigger single_classes_check_room_clashes
after insert or update of room_id, day, starts_at, ends_at on public.single_classes
for each statement execute function private.check_room_clashes ();

-- ------------------------------------------------------------
-- Admin RPCs. An ended class is one whose end, in America/Lima, has passed
-- (as private.cycle_expiry computes ends).
-- ------------------------------------------------------------
create function public.admin_save_single_class(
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
    select (s.day + s.ends_at) at time zone 'America/Lima' <= now ()
    into v_ended
    from public.single_classes s
    where s.id = p_id
    for update;
    if not found then
      raise exception 'no single class has this id' using errcode = 'P0002';
    end if;
    if v_ended then
      raise exception 'an ended class cannot be edited' using errcode = '23514';
    end if;
    update public.single_classes s
    set name = v_name, genre_id = p_genre_id, teacher_id = p_teacher_id, day = p_day,
      starts_at = p_starts_at, ends_at = p_ends_at, price = p_price, places = p_places
    where s.id = p_id;
    v_id := p_id;
  end if;
  return v_id;
end;
$$;

create function public.admin_list_single_classes(p_view text)
returns table (
  id uuid, name text, genre_name text, teacher_name text, day date,
  starts_at time, ends_at time, price numeric, places int
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not private.is_admin () then
    raise exception 'admin role required' using errcode = '42501';
  end if;
  if p_view not in ('upcoming', 'past') or p_view is null then
    raise exception 'the view must be upcoming or past' using errcode = '22023';
  end if;
  return query
  select s.id, s.name, g.name, t.name, s.day, s.starts_at, s.ends_at, s.price, s.places
  from public.single_classes s
  join public.genres g on g.id = s.genre_id
  join public.teachers t on t.id = s.teacher_id
  where ((s.day + s.ends_at) at time zone 'America/Lima' <= now ()) = (p_view = 'past')
  order by
    case when p_view = 'upcoming' then s.day end asc, case when p_view = 'upcoming' then s.starts_at end asc,
    case when p_view = 'past' then s.day end desc, case when p_view = 'past' then s.starts_at end desc;
end;
$$;

create function public.admin_get_single_class(p_id uuid)
returns table (
  id uuid, name text, genre_name text, teacher_name text, day date,
  starts_at time, ends_at time, price numeric, places int
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not private.is_admin () then
    raise exception 'admin role required' using errcode = '42501';
  end if;
  return query
  select s.id, s.name, g.name, t.name, s.day, s.starts_at, s.ends_at, s.price, s.places
  from public.single_classes s
  join public.genres g on g.id = s.genre_id
  join public.teachers t on t.id = s.teacher_id
  where s.id = p_id;
  if not found then
    raise exception 'no single class has this id' using errcode = 'P0002';
  end if;
end;
$$;

-- What would clash in the room that day, for the create panel. Same rules as
-- the trigger: a cancelled class date or repeating-rental date frees the room.
-- Rentals carry a neutral label, never who rents.
create function public.admin_single_class_clashes(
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

revoke execute on function public.admin_save_single_class (uuid, text, text, text, date, time, time, numeric, int)
from public, anon;
revoke execute on function public.admin_list_single_classes (text) from public, anon;
revoke execute on function public.admin_get_single_class (uuid) from public, anon;
revoke execute on function public.admin_single_class_clashes (date, time, time, uuid) from public, anon;
grant execute on function public.admin_save_single_class (uuid, text, text, text, date, time, time, numeric, int)
to authenticated;
grant execute on function public.admin_list_single_classes (text) to authenticated;
grant execute on function public.admin_get_single_class (uuid) to authenticated;
grant execute on function public.admin_single_class_clashes (date, time, time, uuid) to authenticated;

-- ------------------------------------------------------------
-- single_class_offers: what a visitor may know about a class that has not
-- ended. places_left equals places until sign-ups exist (delivery 5, T3).
-- Not private.* helpers: a function in a view is checked against the caller.
-- ------------------------------------------------------------
create view public.single_class_offers
with (security_barrier = true) as
select s.id, s.name, s.genre_id, s.teacher_id, s.day, s.starts_at, s.ends_at, s.price, s.places,
  s.places as places_left
from public.single_classes s
where (s.day + s.ends_at) at time zone 'America/Lima' > now ();

revoke all on public.single_class_offers from public, anon, authenticated;
grant select on public.single_class_offers to anon, authenticated;
