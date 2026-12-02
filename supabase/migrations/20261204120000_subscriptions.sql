-- Subscriptions (business model delivery 3, odd/tasks/business-model-d3-people
-- T3b: S4-S9, S11 and the payments side of S12): packages, subscriptions with
-- one plan per course, their payments, the web request, the member's cancel,
-- the admin's confirm and reject, and the lock of cycles and courses that
-- have subscriptions. Proven by supabase/tests/database/subscriptions.test.sql
-- and course_cycles.test.sql (the lock).
--
-- Design:
-- - A subscription belongs to a person (people.id; a deleted person leaves it
--   with no person, its payments included: S12, "persona eliminada"). Its
--   origin is a course, a package or a "Paquete personalizado" ('custom');
--   delivery 6 adds 'compensation' by widening one CHECK. Its source is the
--   web or the admin. Its state is pending, confirmed, rejected or cancelled;
--   "expired" is never stored: a pending one whose cycle is over shows as
--   expired (T4's subscriptionState).
-- - One plan per course: its cycle, and for a partial plan its first class
--   and number of classes. The classes are computed, never stored: the
--   cycle's slot days from its start to its end (or the course's end, if
--   earlier) with no holiday among them, in date and time order, as
--   cycleSessions does. A partial's first class must be a class of the
--   cycle; it takes that many classes from there, skipping holidays.
-- - The amount is what was agreed: for full plans of a course its cycle's
--   monthly price, of a package the package's monthly price; otherwise the
--   amount the admin types. Payments (amount, method, date, who recorded
--   them) add up to it, several or one.
-- - The web offers a course's first cycle whose first class has not started
--   (Lima time), the cycle in course or the next one; an open cycle (no end)
--   is never offered nor sold. A package is offered in the first month where
--   each of its courses has such a cycle starting in that month (as T4's
--   offeredPackageMonth). The database picks the cycle itself, so a started
--   one cannot be requested.
-- - The lock (S9): a cycle with a pending or confirmed subscription keeps its
--   dates, price, course and slots and cannot be deleted; rejected and
--   cancelled ones do not lock it, and deleting such a cycle leaves their
--   plans with their course and no cycle. A course with any subscription
--   cannot be deleted (its history keeps the course). Refusals: 23503.
--
-- Database Security Contract for this file:
-- - packages, package_courses: anyone reads (the public page shows them and
--   their prices); no client writes; the admin writes through functions.
-- - subscriptions, subscription_plans, subscription_payments: RLS; SELECT for
--   authenticated, filtered to the caller's own person's rows, or every row
--   for the admin; no client writes. Every write goes through the functions
--   below, which check private.is_admin () (42501) or write only the caller's
--   own rows.
-- - Every function revokes EXECUTE from public, anon and authenticated and
--   grants it to authenticated only where a client calls it; every SECURITY
--   DEFINER function sets search_path = ''.

-- ------------------------------------------------------------
-- Tables
-- ------------------------------------------------------------
create table public.packages (
  id uuid primary key default gen_random_uuid (),
  name text not null check (name !~ '^[[:space:]]|[[:space:]]$' and char_length(name) between 1 and 80),
  monthly_price numeric(10, 2) not null check (monthly_price >= 0),
  created_at timestamptz not null default now ()
);

-- A course in a package cannot be deleted (23503) until the admin takes it out.
create table public.package_courses (
  package_id uuid not null references public.packages (id) on delete cascade,
  course_id uuid not null references public.courses (id) on delete restrict,
  primary key (package_id, course_id)
);

create table public.subscriptions (
  id uuid primary key default gen_random_uuid (),
  person_id uuid references public.people (id) on delete set null,
  origin text not null check (origin in ('course', 'package', 'custom')),
  package_id uuid references public.packages (id) on delete restrict,
  source text not null check (source in ('web', 'admin')),
  status text not null check (status in ('pending', 'confirmed', 'rejected', 'cancelled')),
  amount numeric(10, 2) not null check (amount >= 0),
  created_at timestamptz not null default now (),
  decided_at timestamptz,
  decided_by uuid references public.profiles (id) on delete set null,
  rejection_reason text check (
    rejection_reason !~ '^[[:space:]]|[[:space:]]$' and char_length(rejection_reason) between 1 and 500
  ),
  constraint subscriptions_package_origin check ((origin = 'package') = (package_id is not null)),
  constraint subscriptions_decided check ((status = 'pending') = (decided_at is null)),
  constraint subscriptions_rejection_reason check (rejection_reason is null or status = 'rejected')
);

-- A plan names its cycle and that cycle's course; one plan per course. The
-- pair is checked against course_cycles (the unique pair below makes that
-- possible). Deleting a cycle (allowed only when its subscriptions are all
-- rejected or cancelled) keeps the plan with its course and no cycle.
alter table public.course_cycles add constraint course_cycles_id_course_id_key unique (id, course_id);

create table public.subscription_plans (
  id uuid primary key default gen_random_uuid (),
  subscription_id uuid not null references public.subscriptions (id) on delete cascade,
  course_id uuid not null references public.courses (id) on delete restrict,
  cycle_id uuid,
  first_class date,
  class_count integer check (class_count >= 1),
  constraint subscription_plans_cycle foreign key (cycle_id, course_id)
    references public.course_cycles (id, course_id) on delete set null (cycle_id),
  constraint subscription_plans_one_per_course unique (subscription_id, course_id),
  constraint subscription_plans_partial check ((first_class is null) = (class_count is null))
);

create index subscription_plans_cycle_id_idx on public.subscription_plans (cycle_id);

create table public.subscription_payments (
  id uuid primary key default gen_random_uuid (),
  subscription_id uuid not null references public.subscriptions (id) on delete restrict,
  amount numeric(10, 2) not null check (amount > 0),
  method text not null check (method in ('cash', 'qr', 'transfer', 'card')),
  paid_on date not null,
  recorded_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now ()
);

create index subscriptions_person_id_idx on public.subscriptions (person_id);
create index subscription_payments_subscription_id_idx on public.subscription_payments (subscription_id);

-- ------------------------------------------------------------
-- Privileges and policies
-- ------------------------------------------------------------
alter table public.packages enable row level security;
alter table public.package_courses enable row level security;
alter table public.subscriptions enable row level security;
alter table public.subscription_plans enable row level security;
alter table public.subscription_payments enable row level security;

revoke all on public.packages, public.package_courses, public.subscriptions, public.subscription_plans,
  public.subscription_payments from public, anon, authenticated;

grant select on public.packages, public.package_courses to anon, authenticated;
grant select on public.subscriptions, public.subscription_plans, public.subscription_payments to authenticated;

create policy packages_select on public.packages for select to anon, authenticated using (true);
create policy package_courses_select on public.package_courses for select to anon, authenticated using (true);

create policy subscriptions_select on public.subscriptions for select to authenticated using (
  (select private.is_admin ())
  or person_id in (select pe.id from public.people pe where pe.profile_id = (select auth.uid ()))
);
create policy subscription_plans_select on public.subscription_plans for select to authenticated using (
  (select private.is_admin ())
  or subscription_id in (
    select s.id from public.subscriptions s
    join public.people pe on pe.id = s.person_id
    where pe.profile_id = (select auth.uid ())
  )
);
create policy subscription_payments_select on public.subscription_payments for select to authenticated using (
  (select private.is_admin ())
  or subscription_id in (
    select s.id from public.subscriptions s
    join public.people pe on pe.id = s.person_id
    where pe.profile_id = (select auth.uid ())
  )
);

-- ------------------------------------------------------------
-- The classes of a cycle and of a plan (S4). Not SECURITY DEFINER: called
-- from inside the definer functions below, as postgres.
-- ------------------------------------------------------------
create function private.cycle_classes(p_cycle_id uuid)
returns table (class_date date, starts_at time, ends_at time)
language sql
stable
set search_path = ''
as $$
  select d.day, s.starts_at, s.ends_at
  from public.course_cycles cc
  join public.courses c on c.id = cc.course_id
  cross join lateral (
    select g::date as day
    from generate_series(cc.starts_on::timestamp, least(cc.ends_on, c.ends_on)::timestamp, interval '1 day') g
  ) d
  join public.cycle_slots s on s.cycle_id = cc.id and s.weekday = extract(dow from d.day)
  where cc.id = p_cycle_id
    and cc.ends_on is not null
    and not exists (select 1 from public.holidays h where h.day = d.day)
  order by d.day, s.starts_at;
$$;

-- A full plan (p_first_class null) has every class of its cycle; a partial
-- one p_class_count classes from the first class on p_first_class.
create function private.plan_classes(p_cycle_id uuid, p_first_class date, p_class_count integer)
returns table (class_date date, starts_at time, ends_at time)
language sql
stable
set search_path = ''
as $$
  select c.class_date, c.starts_at, c.ends_at
  from private.cycle_classes (p_cycle_id) c
  where p_first_class is null or c.class_date >= p_first_class
  order by c.class_date, c.starts_at
  limit case when p_first_class is null then null else p_class_count end;
$$;

-- Whether a cycle can be offered at p_now: it has an end and a first class
-- that has not started yet (Lima time). A cycle with no class is never offered.
create function private.cycle_offerable(p_cycle_id uuid, p_now timestamptz)
returns boolean
language sql
stable
set search_path = ''
as $$
  select coalesce(
    (
      select (c.class_date + c.starts_at) at time zone 'America/Lima' > p_now
      from private.cycle_classes (p_cycle_id) c
      order by c.class_date, c.starts_at
      limit 1
    ),
    false
  );
$$;

-- The cycle of a course the web offers at p_now: the earliest offerable one.
create function private.offered_cycle(p_course_id uuid, p_now timestamptz)
returns uuid
language sql
stable
set search_path = ''
as $$
  select cc.id
  from public.course_cycles cc
  where cc.course_id = p_course_id
    and private.cycle_offerable (cc.id, p_now)
  order by cc.starts_on
  limit 1;
$$;

-- The cycles a package is offered with at p_now: the first month in which
-- each of its courses has an offerable cycle starting in that month, and for
-- each course its earliest such cycle. No row when there is no such month.
create function private.offered_package_cycles(p_package_id uuid, p_now timestamptz)
returns table (course_id uuid, cycle_id uuid)
language sql
stable
set search_path = ''
as $$
  with candidates as (
    select cc.course_id, cc.id, cc.starts_on, date_trunc('month', cc.starts_on) as month
    from public.package_courses pc
    join public.course_cycles cc on cc.course_id = pc.course_id
    where pc.package_id = p_package_id
      and private.cycle_offerable (cc.id, p_now)
  ),
  first_month as (
    select c.month
    from candidates c
    group by c.month
    having count(distinct c.course_id) = (select count(*) from public.package_courses pc where pc.package_id = p_package_id)
    order by c.month
    limit 1
  )
  select distinct on (c.course_id) c.course_id, c.id
  from candidates c
  join first_month m on m.month = c.month
  order by c.course_id, c.starts_on;
$$;

-- Checks one plan and returns its course. P0002 no such cycle; 23514 an open
-- cycle, a first class that is not a class of the cycle, fewer than one class
-- or more than the cycle has left from the first class; 22023 a partial with
-- only one of its two values.
create function private.check_plan(p_cycle_id uuid, p_first_class date, p_class_count integer)
returns uuid
language plpgsql
stable
set search_path = ''
as $$
declare
  v_course uuid;
  v_ends_on date;
  v_left integer;
  v_is_class boolean;
begin
  select cc.course_id, cc.ends_on into v_course, v_ends_on from public.course_cycles cc where cc.id = p_cycle_id;
  if not found then
    raise exception 'no cycle has this id' using errcode = 'P0002';
  end if;
  if v_ends_on is null then
    raise exception 'an open cycle cannot be sold' using errcode = '23514';
  end if;
  if (p_first_class is null) <> (p_class_count is null) then
    raise exception 'a partial plan needs its first class and its number of classes' using errcode = '22023';
  end if;
  if p_first_class is not null then
    if p_class_count < 1 then
      raise exception 'a partial plan has at least one class' using errcode = '23514';
    end if;
    select count(*) filter (where c.class_date >= p_first_class), bool_or(c.class_date = p_first_class)
    into v_left, v_is_class
    from private.cycle_classes (p_cycle_id) c;
    if not coalesce(v_is_class, false) then
      raise exception 'the first class is not a class of the cycle' using errcode = '23514';
    end if;
    if p_class_count > v_left then
      raise exception 'the cycle has % classes left from the first class', v_left using errcode = '23514';
    end if;
  end if;
  return v_course;
end;
$$;

-- The amount the subscription's plans cost by themselves: every plan full, of
-- a course its cycle's monthly price, of a package the package's monthly
-- price; otherwise none (the admin types it).
create function private.default_amount(p_subscription_id uuid)
returns numeric
language sql
stable
set search_path = ''
as $$
  select case
    when exists (
      select 1 from public.subscription_plans p where p.subscription_id = s.id and p.first_class is not null
    ) then null
    when s.origin = 'course' then (
      select cc.monthly_price
      from public.subscription_plans p
      join public.course_cycles cc on cc.id = p.cycle_id
      where p.subscription_id = s.id
    )
    when s.origin = 'package' then (select pk.monthly_price from public.packages pk where pk.id = s.package_id)
  end
  from public.subscriptions s
  where s.id = p_subscription_id;
$$;

-- Writes the plans of a new subscription from a JSON array of
-- {"cycle_id", "first_class", "class_count"} (the last two null or absent for
-- a full plan). 22023 an empty or malformed list; 23505 two plans of one course.
create function private.insert_plans(p_subscription_id uuid, p_plans jsonb)
returns void
language plpgsql
set search_path = ''
as $$
declare
  r record;
  v_course uuid;
begin
  if p_plans is null or jsonb_typeof(p_plans) <> 'array' or jsonb_array_length(p_plans) = 0 then
    raise exception 'a subscription needs at least one plan' using errcode = '22023';
  end if;
  for r in select * from jsonb_to_recordset(p_plans) as x (cycle_id uuid, first_class date, class_count integer)
  loop
    v_course := private.check_plan (r.cycle_id, r.first_class, r.class_count);
    insert into public.subscription_plans (subscription_id, course_id, cycle_id, first_class, class_count)
    values (p_subscription_id, v_course, r.cycle_id, r.first_class, r.class_count);
  end loop;
end;
$$;

-- Records one payment. 22023 a missing value, an amount of zero or less, or
-- a method other than cash, QR, transfer or card.
create function private.insert_payment(p_subscription_id uuid, p_amount numeric, p_method text, p_paid_on date)
returns uuid
language plpgsql
set search_path = ''
as $$
declare
  v_id uuid;
begin
  if p_amount is null or p_amount <= 0 or p_paid_on is null or p_method is null
    or p_method not in ('cash', 'qr', 'transfer', 'card') then
    raise exception 'a payment needs an amount over zero, a method (cash, qr, transfer, card) and a date'
      using errcode = '22023';
  end if;
  insert into public.subscription_payments (subscription_id, amount, method, paid_on, recorded_by)
  values (p_subscription_id, p_amount, p_method, p_paid_on, auth.uid ())
  returning id into v_id;
  return v_id;
end;
$$;

-- One web request at a time per person, so the duplicate check below and the
-- insert that follows it cannot interleave with another request.
create function private.lock_person_requests(p_person_id uuid)
returns void
language sql
set search_path = ''
as $$
  select pg_advisory_xact_lock(hashtextextended('public.subscriptions request ' || p_person_id::text, 0));
$$;

-- Whether the person already has a pending or confirmed subscription on any
-- of the cycles.
create function private.holds_any_cycle(p_person_id uuid, p_cycle_ids uuid[])
returns boolean
language sql
stable
set search_path = ''
as $$
  select exists (
    select 1
    from public.subscription_plans p
    join public.subscriptions s on s.id = p.subscription_id
    where s.person_id = p_person_id
      and s.status in ('pending', 'confirmed')
      and p.cycle_id = any (p_cycle_ids)
  );
$$;

revoke execute on function private.cycle_classes (uuid) from public, anon, authenticated;
revoke execute on function private.plan_classes (uuid, date, integer) from public, anon, authenticated;
revoke execute on function private.cycle_offerable (uuid, timestamptz) from public, anon, authenticated;
revoke execute on function private.offered_cycle (uuid, timestamptz) from public, anon, authenticated;
revoke execute on function private.offered_package_cycles (uuid, timestamptz) from public, anon, authenticated;
revoke execute on function private.check_plan (uuid, date, integer) from public, anon, authenticated;
revoke execute on function private.default_amount (uuid) from public, anon, authenticated;
revoke execute on function private.insert_plans (uuid, jsonb) from public, anon, authenticated;
revoke execute on function private.insert_payment (uuid, numeric, text, date) from public, anon, authenticated;
revoke execute on function private.lock_person_requests (uuid) from public, anon, authenticated;
revoke execute on function private.holds_any_cycle (uuid, uuid[]) from public, anon, authenticated;

-- ------------------------------------------------------------
-- Packages (S6): the admin's writes.
-- ------------------------------------------------------------

-- Creates (p_id null) or edits a package with its courses. Editing changes no
-- subscription: each keeps the plans and the amount it was made with.
create function public.admin_save_package(p_id uuid, p_name text, p_monthly_price numeric, p_course_ids uuid[])
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_name text := coalesce(private.trim_text (p_name), '');
  v_id uuid;
begin
  if not private.is_admin () then
    raise exception 'admin role required' using errcode = '42501';
  end if;
  if char_length(v_name) not between 1 and 80 then
    raise exception 'a package name has 1 to 80 characters' using errcode = '22023';
  end if;
  if p_monthly_price is null or p_monthly_price < 0 then
    raise exception 'a package has a monthly price of zero or more' using errcode = '22023';
  end if;
  if (select count(distinct c) from unnest(p_course_ids) c where c is not null) < 2 then
    raise exception 'a package has two or more courses' using errcode = '22023';
  end if;

  if p_id is null then
    insert into public.packages (name, monthly_price) values (v_name, p_monthly_price) returning id into v_id;
  else
    update public.packages pk set name = v_name, monthly_price = p_monthly_price
    where pk.id = p_id
    returning pk.id into v_id;
    if v_id is null then
      raise exception 'no package has this id' using errcode = 'P0002';
    end if;
    delete from public.package_courses pc where pc.package_id = v_id;
  end if;

  insert into public.package_courses (package_id, course_id)
  select distinct v_id, c from unnest(p_course_ids) c where c is not null;
  return v_id;
end;
$$;

-- 23503 when a subscription refers to it.
create function public.admin_delete_package(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.is_admin () then
    raise exception 'admin role required' using errcode = '42501';
  end if;
  delete from public.packages pk where pk.id = p_id;
  if not found then
    raise exception 'no package has this id' using errcode = 'P0002';
  end if;
end;
$$;

-- ------------------------------------------------------------
-- The admin's subscription (S5, S6): confirmed at once, with its plans and an
-- optional first payment, in one transaction.
-- ------------------------------------------------------------
create function public.admin_create_subscription(
  p_person_id uuid,
  p_origin text,
  p_package_id uuid,
  p_plans jsonb,
  p_amount numeric default null,
  p_payment_amount numeric default null,
  p_payment_method text default null,
  p_paid_on date default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
  v_amount numeric;
  v_plan_count integer;
begin
  if not private.is_admin () then
    raise exception 'admin role required' using errcode = '42501';
  end if;
  if p_origin is null or p_origin not in ('course', 'package', 'custom') then
    raise exception 'the origin is a course, a package or a custom package' using errcode = '22023';
  end if;
  if (p_origin = 'package') <> (p_package_id is not null) then
    raise exception 'a package subscription, and only one, names its package' using errcode = '22023';
  end if;
  v_plan_count := case when jsonb_typeof(p_plans) = 'array' then jsonb_array_length(p_plans) else 0 end;
  if (p_origin = 'course' and v_plan_count <> 1) or (p_origin = 'custom' and v_plan_count < 2) then
    raise exception 'a course subscription has one plan, a custom package two or more' using errcode = '22023';
  end if;
  if p_amount < 0 then
    raise exception 'an amount is zero or more' using errcode = '22023';
  end if;
  if num_nonnulls (p_payment_amount, p_payment_method, p_paid_on) not in (0, 3) then
    raise exception 'a payment needs its amount, method and date together' using errcode = '22023';
  end if;
  if not exists (select 1 from public.people pe where pe.id = p_person_id) then
    raise exception 'no person has this id' using errcode = 'P0002';
  end if;
  if p_origin = 'package' and not exists (select 1 from public.packages pk where pk.id = p_package_id) then
    raise exception 'no package has this id' using errcode = 'P0002';
  end if;

  -- The amount is set below, once the plans say what they cost by themselves.
  insert into public.subscriptions (person_id, origin, package_id, source, status, amount, decided_at, decided_by)
  values (p_person_id, p_origin, p_package_id, 'admin', 'confirmed', coalesce(p_amount, 0), now(), auth.uid ())
  returning id into v_id;

  perform private.insert_plans (v_id, p_plans);

  if p_origin = 'package' and exists (
    (select pc.course_id from public.package_courses pc where pc.package_id = p_package_id
     except select p.course_id from public.subscription_plans p where p.subscription_id = v_id)
    union all
    (select p.course_id from public.subscription_plans p where p.subscription_id = v_id
     except select pc.course_id from public.package_courses pc where pc.package_id = p_package_id)
  ) then
    raise exception 'a package subscription has one plan for each course of the package' using errcode = '22023';
  end if;

  v_amount := coalesce(p_amount, private.default_amount (v_id));
  if v_amount is null then
    raise exception 'the amount agreed is required' using errcode = '22023';
  end if;
  update public.subscriptions s set amount = v_amount where s.id = v_id;

  if p_payment_amount is not null then
    perform private.insert_payment (v_id, p_payment_amount, p_payment_method, p_paid_on);
  end if;
  return v_id;
end;
$$;

-- ------------------------------------------------------------
-- The web request (S7): the member's own person asks for the full cycle the
-- web offers of a course, or the full month of a package, at its price now.
-- Pending until the admin confirms it. 42501 no signed-in caller; P0002 the
-- caller has no person, or nothing is offered (an unknown course or package,
-- a started cycle with no next one, an open cycle); 23514 the cycle has no
-- price; 23505 the person already has a pending or confirmed subscription on
-- that cycle (one of them, for a package).
-- ------------------------------------------------------------
create function private.my_person_for_request()
returns uuid
language plpgsql
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid ();
  v_person uuid;
begin
  if v_uid is null then
    raise exception 'no authenticated user' using errcode = '42501';
  end if;
  select pe.id into v_person from public.people pe where pe.profile_id = v_uid;
  if v_person is null then
    raise exception 'no person for the current user' using errcode = 'P0002';
  end if;
  perform private.lock_person_requests (v_person);
  return v_person;
end;
$$;

revoke execute on function private.my_person_for_request () from public, anon, authenticated;

create function public.request_course_subscription(p_course_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_person uuid := private.my_person_for_request ();
  v_cycle uuid;
  v_price numeric;
  v_id uuid;
begin
  v_cycle := private.offered_cycle (p_course_id, now());
  if v_cycle is null then
    raise exception 'no cycle of this course is offered' using errcode = 'P0002';
  end if;
  select cc.monthly_price into v_price from public.course_cycles cc where cc.id = v_cycle;
  if v_price is null then
    raise exception 'the cycle has no price' using errcode = '23514';
  end if;
  if private.holds_any_cycle (v_person, array[v_cycle]) then
    raise exception 'the person already has this cycle' using errcode = '23505';
  end if;

  insert into public.subscriptions (person_id, origin, source, status, amount)
  values (v_person, 'course', 'web', 'pending', v_price)
  returning id into v_id;
  insert into public.subscription_plans (subscription_id, course_id, cycle_id)
  values (v_id, p_course_id, v_cycle);
  return v_id;
end;
$$;

create function public.request_package_subscription(p_package_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_person uuid := private.my_person_for_request ();
  v_price numeric;
  v_cycles uuid[];
  v_id uuid;
begin
  select pk.monthly_price into v_price from public.packages pk where pk.id = p_package_id;
  if not found then
    raise exception 'no package has this id' using errcode = 'P0002';
  end if;
  select array_agg(o.cycle_id) into v_cycles from private.offered_package_cycles (p_package_id, now()) o;
  if v_cycles is null then
    raise exception 'no month of this package is offered' using errcode = 'P0002';
  end if;
  if private.holds_any_cycle (v_person, v_cycles) then
    raise exception 'the person already has one of these cycles' using errcode = '23505';
  end if;

  insert into public.subscriptions (person_id, origin, package_id, source, status, amount)
  values (v_person, 'package', p_package_id, 'web', 'pending', v_price)
  returning id into v_id;
  insert into public.subscription_plans (subscription_id, course_id, cycle_id)
  select v_id, o.course_id, o.cycle_id from private.offered_package_cycles (p_package_id, now()) o;
  return v_id;
end;
$$;

-- ------------------------------------------------------------
-- The member's cancel (S8): their own pending request, nothing else.
-- 42501 no signed-in caller; P0002 no subscription of theirs has this id;
-- 23514 it is no longer pending.
-- ------------------------------------------------------------
create function public.cancel_my_subscription(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid ();
  v_status text;
begin
  if v_uid is null then
    raise exception 'no authenticated user' using errcode = '42501';
  end if;
  select s.status into v_status
  from public.subscriptions s
  join public.people pe on pe.id = s.person_id
  where s.id = p_id and pe.profile_id = v_uid
  for update of s;
  if not found then
    raise exception 'no subscription of the current user has this id' using errcode = 'P0002';
  end if;
  if v_status <> 'pending' then
    raise exception 'only a pending request can be cancelled' using errcode = '23514';
  end if;
  update public.subscriptions s
  set status = 'cancelled', decided_at = now(), decided_by = v_uid
  where s.id = p_id;
end;
$$;

-- ------------------------------------------------------------
-- The admin's confirm and reject (S7, S8): pending requests only. Confirm
-- records the first payment and may adjust plans ({"cycle_id",
-- "first_class", "class_count"} for plans the request already has) and the
-- amount; a plan made partial needs the amount agreed (22023 without it).
-- ------------------------------------------------------------
create function public.admin_confirm_subscription(
  p_id uuid,
  p_payment_amount numeric,
  p_payment_method text,
  p_paid_on date,
  p_amount numeric default null,
  p_plans jsonb default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_status text;
  v_amount numeric;
  r record;
begin
  if not private.is_admin () then
    raise exception 'admin role required' using errcode = '42501';
  end if;
  select s.status, s.amount into v_status, v_amount from public.subscriptions s where s.id = p_id for update;
  if not found then
    raise exception 'no subscription has this id' using errcode = 'P0002';
  end if;
  if v_status <> 'pending' then
    raise exception 'only a pending request can be confirmed' using errcode = '23514';
  end if;
  if p_amount < 0 then
    raise exception 'an amount is zero or more' using errcode = '22023';
  end if;

  if p_plans is not null then
    if jsonb_typeof(p_plans) <> 'array' then
      raise exception 'plans are a list' using errcode = '22023';
    end if;
    for r in select * from jsonb_to_recordset(p_plans) as x (cycle_id uuid, first_class date, class_count integer)
    loop
      perform private.check_plan (r.cycle_id, r.first_class, r.class_count);
      update public.subscription_plans p
      set first_class = r.first_class, class_count = r.class_count
      where p.subscription_id = p_id and p.cycle_id = r.cycle_id;
      if not found then
        raise exception 'the request has no plan on this cycle' using errcode = '22023';
      end if;
    end loop;
    v_amount := coalesce(p_amount, private.default_amount (p_id));
  else
    v_amount := coalesce(p_amount, v_amount);
  end if;
  if v_amount is null then
    raise exception 'the amount agreed is required' using errcode = '22023';
  end if;

  update public.subscriptions s
  set status = 'confirmed', amount = v_amount, decided_at = now(), decided_by = auth.uid ()
  where s.id = p_id;
  perform private.insert_payment (p_id, p_payment_amount, p_payment_method, p_paid_on);
end;
$$;

-- p_reason is optional (trimmed; blank is none; at most 500 characters).
create function public.admin_reject_subscription(p_id uuid, p_reason text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_status text;
  v_reason text := nullif(private.trim_text (p_reason), '');
begin
  if not private.is_admin () then
    raise exception 'admin role required' using errcode = '42501';
  end if;
  if char_length(v_reason) > 500 then
    raise exception 'a reason has at most 500 characters' using errcode = '22023';
  end if;
  select s.status into v_status from public.subscriptions s where s.id = p_id for update;
  if not found then
    raise exception 'no subscription has this id' using errcode = 'P0002';
  end if;
  if v_status <> 'pending' then
    raise exception 'only a pending request can be rejected' using errcode = '23514';
  end if;
  update public.subscriptions s
  set status = 'rejected', rejection_reason = v_reason, decided_at = now(), decided_by = auth.uid ()
  where s.id = p_id;
end;
$$;

-- Another payment of a confirmed subscription (several add up to the amount).
create function public.admin_record_payment(p_subscription_id uuid, p_amount numeric, p_method text, p_paid_on date)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_status text;
begin
  if not private.is_admin () then
    raise exception 'admin role required' using errcode = '42501';
  end if;
  select s.status into v_status from public.subscriptions s where s.id = p_subscription_id;
  if not found then
    raise exception 'no subscription has this id' using errcode = 'P0002';
  end if;
  if v_status <> 'confirmed' then
    raise exception 'only a confirmed subscription takes payments' using errcode = '23514';
  end if;
  return private.insert_payment (p_subscription_id, p_amount, p_method, p_paid_on);
end;
$$;

-- The admin's list: every subscription, or those of one state and/or person,
-- newest first, with the person's name (none once the person was deleted),
-- the package's name and what was paid. Plans and payments are read from
-- their tables.
create function public.admin_list_subscriptions(p_status text default null, p_person_id uuid default null)
returns table (
  id uuid,
  person_id uuid,
  person_full_name text,
  origin text,
  package_id uuid,
  package_name text,
  source text,
  status text,
  amount numeric,
  paid_total numeric,
  created_at timestamptz,
  decided_at timestamptz,
  rejection_reason text
)
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.is_admin () then
    raise exception 'admin role required' using errcode = '42501';
  end if;
  return query
  select
    s.id,
    s.person_id,
    d.full_name,
    s.origin,
    s.package_id,
    pk.name,
    s.source,
    s.status,
    s.amount::numeric,
    coalesce((select sum(x.amount) from public.subscription_payments x where x.subscription_id = s.id), 0)::numeric,
    s.created_at,
    s.decided_at,
    s.rejection_reason
  from public.subscriptions s
  left join private.people_directory () d on d.id = s.person_id
  left join public.packages pk on pk.id = s.package_id
  where (p_status is null or s.status = p_status)
    and (p_person_id is null or s.person_id = p_person_id)
  order by s.created_at desc, s.id;
end;
$$;

-- ------------------------------------------------------------
-- The link (from T3a): the account's own row's subscriptions (and with them
-- their plans and payments) move to the surviving person.
-- ------------------------------------------------------------
create or replace function private.move_person_records(p_from uuid, p_to uuid)
returns void
language plpgsql
set search_path = ''
as $$
begin
  update public.subscriptions s set person_id = p_to where s.person_id = p_from;
end;
$$;

-- ------------------------------------------------------------
-- The lock (S9). SECURITY DEFINER: the admin's writes to the catalog read
-- every subscription, whatever the caller may read. 23503 with a message that
-- counts them and a DETAIL in JSON ({"confirmed": n, "pending": m}).
-- ------------------------------------------------------------
create function private.refuse_if_cycle_sold(p_cycle_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_confirmed integer;
  v_pending integer;
begin
  select count(*) filter (where s.status = 'confirmed'), count(*) filter (where s.status = 'pending')
  into v_confirmed, v_pending
  from public.subscription_plans p
  join public.subscriptions s on s.id = p.subscription_id
  where p.cycle_id = p_cycle_id
    and s.status in ('pending', 'confirmed');
  if v_confirmed + v_pending > 0 then
    raise exception 'the cycle has % confirmed and % pending subscriptions', v_confirmed, v_pending
      using errcode = '23503',
        detail = json_build_object('confirmed', v_confirmed, 'pending', v_pending)::text;
  end if;
end;
$$;

create function private.lock_sold_cycle()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'DELETE'
    or (old.course_id, old.starts_on, old.ends_on, old.monthly_price)
      is distinct from (new.course_id, new.starts_on, new.ends_on, new.monthly_price) then
    perform private.refuse_if_cycle_sold (old.id);
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end;
$$;

create function private.lock_sold_cycle_slots()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op in ('UPDATE', 'DELETE') then
    perform private.refuse_if_cycle_sold (old.cycle_id);
  end if;
  if tg_op in ('INSERT', 'UPDATE') then
    perform private.refuse_if_cycle_sold (new.cycle_id);
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end;
$$;

create function private.lock_subscribed_course()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_count integer;
begin
  select count(distinct p.subscription_id) into v_count from public.subscription_plans p where p.course_id = old.id;
  if v_count > 0 then
    raise exception 'the course has % subscriptions', v_count
      using errcode = '23503', detail = json_build_object('subscriptions', v_count)::text;
  end if;
  return old;
end;
$$;

revoke execute on function private.refuse_if_cycle_sold (uuid) from public, anon, authenticated;
revoke execute on function private.lock_sold_cycle () from public, anon, authenticated;
revoke execute on function private.lock_sold_cycle_slots () from public, anon, authenticated;
revoke execute on function private.lock_subscribed_course () from public, anon, authenticated;

create trigger course_cycles_lock_sold
before update or delete on public.course_cycles
for each row execute function private.lock_sold_cycle ();

create trigger cycle_slots_lock_sold
before insert or update or delete on public.cycle_slots
for each row execute function private.lock_sold_cycle_slots ();

create trigger courses_lock_subscribed
before delete on public.courses
for each row execute function private.lock_subscribed_course ();

-- ------------------------------------------------------------
-- Grants of the public functions.
-- ------------------------------------------------------------
revoke execute on function public.admin_save_package (uuid, text, numeric, uuid[]) from public, anon, authenticated;
revoke execute on function public.admin_delete_package (uuid) from public, anon, authenticated;
revoke execute on function public.admin_create_subscription (uuid, text, uuid, jsonb, numeric, numeric, text, date)
  from public, anon, authenticated;
revoke execute on function public.request_course_subscription (uuid) from public, anon, authenticated;
revoke execute on function public.request_package_subscription (uuid) from public, anon, authenticated;
revoke execute on function public.cancel_my_subscription (uuid) from public, anon, authenticated;
revoke execute on function public.admin_confirm_subscription (uuid, numeric, text, date, numeric, jsonb)
  from public, anon, authenticated;
revoke execute on function public.admin_reject_subscription (uuid, text) from public, anon, authenticated;
revoke execute on function public.admin_record_payment (uuid, numeric, text, date) from public, anon, authenticated;
revoke execute on function public.admin_list_subscriptions (text, uuid) from public, anon, authenticated;

grant execute on function public.admin_save_package (uuid, text, numeric, uuid[]) to authenticated;
grant execute on function public.admin_delete_package (uuid) to authenticated;
grant execute on function public.admin_create_subscription (uuid, text, uuid, jsonb, numeric, numeric, text, date)
  to authenticated;
grant execute on function public.request_course_subscription (uuid) to authenticated;
grant execute on function public.request_package_subscription (uuid) to authenticated;
grant execute on function public.cancel_my_subscription (uuid) to authenticated;
grant execute on function public.admin_confirm_subscription (uuid, numeric, text, date, numeric, jsonb) to authenticated;
grant execute on function public.admin_reject_subscription (uuid, text) to authenticated;
grant execute on function public.admin_record_payment (uuid, numeric, text, date) to authenticated;
grant execute on function public.admin_list_subscriptions (text, uuid) to authenticated;

-- ------------------------------------------------------------
-- Contract for the adapters and the pages (T5 onward).
--
-- Tables (read with select; nobody writes them directly):
--   packages (anon, authenticated): id uuid, name text, monthly_price
--     numeric(10,2), created_at timestamptz.
--   package_courses (anon, authenticated): package_id uuid, course_id uuid.
--   subscriptions (a member their own person's, the admin all): id uuid,
--     person_id uuid null (null = "persona eliminada"), origin text
--     ('course' | 'package' | 'custom'), package_id uuid null, source text
--     ('web' | 'admin'), status text ('pending' | 'confirmed' | 'rejected' |
--     'cancelled'; "expired" is computed), amount numeric(10,2) (agreed),
--     created_at timestamptz, decided_at timestamptz null, decided_by uuid
--     null (the profile who confirmed, rejected or cancelled), rejection_reason
--     text null.
--   subscription_plans (same readers): id uuid, subscription_id uuid,
--     course_id uuid, cycle_id uuid null (null only once a cycle whose
--     subscriptions were all rejected or cancelled is deleted), first_class
--     date null, class_count integer null (both null = full plan).
--   subscription_payments (same readers): id uuid, subscription_id uuid,
--     amount numeric(10,2), method text ('cash' | 'qr' | 'transfer' | 'card'),
--     paid_on date, recorded_by uuid null, created_at timestamptz.
--
-- Plans in JSON (p_plans): an array of {"cycle_id": uuid, "first_class":
--   "YYYY-MM-DD" | null, "class_count": integer | null}.
--
-- Functions (EXECUTE for authenticated):
--   admin_save_package(p_id uuid, p_name text, p_monthly_price numeric,
--     p_course_ids uuid[]) returns uuid (p_id null creates). 42501; 22023 a
--     name not 1..80, a price null or negative, fewer than two courses; P0002
--     p_id unknown; 23503 an unknown course.
--   admin_delete_package(p_id uuid) returns void. 42501; P0002; 23503 it has
--     subscriptions.
--   admin_create_subscription(p_person_id uuid, p_origin text, p_package_id
--     uuid, p_plans jsonb, p_amount numeric default null, p_payment_amount
--     numeric default null, p_payment_method text default null, p_paid_on date
--     default null) returns uuid: confirmed, source 'admin'. p_amount null
--     takes the full plans' price (course: the cycle's; package: the
--     package's). 42501; 22023 an unknown origin, a package missing or given
--     where it does not belong, a course with other than one plan, a custom
--     package with fewer than two, a package whose plans are not its courses,
--     a partial with one of its two values, an amount needed and not given or
--     negative, a payment incomplete or invalid; P0002 an unknown person,
--     package or cycle; 23514 an open cycle, a first class that is not a class,
--     fewer than one class, more classes than are left; 23505 two plans of one
--     course; 22P02 a malformed id in p_plans.
--   request_course_subscription(p_course_id uuid) returns uuid;
--   request_package_subscription(p_package_id uuid) returns uuid: pending,
--     source 'web', full plans, the price now. 42501 not signed in; P0002 the
--     caller has no person, the course or package is unknown or has nothing
--     offered; 23514 the cycle has no price; 23505 a pending or confirmed
--     subscription of the caller already holds the cycle.
--   cancel_my_subscription(p_id uuid) returns void. 42501; P0002 not the
--     caller's; 23514 not pending.
--   admin_confirm_subscription(p_id uuid, p_payment_amount numeric,
--     p_payment_method text, p_paid_on date, p_amount numeric default null,
--     p_plans jsonb default null) returns void. 42501; P0002; 23514 not
--     pending, or a plan rule above; 22023 a payment incomplete or invalid, a
--     plan the request does not have, a partial without the amount agreed.
--   admin_reject_subscription(p_id uuid, p_reason text default null) returns
--     void. 42501; P0002; 23514 not pending; 22023 a reason over 500.
--   admin_record_payment(p_subscription_id uuid, p_amount numeric, p_method
--     text, p_paid_on date) returns uuid. 42501; P0002; 23514 not confirmed;
--     22023 an invalid payment.
--   admin_list_subscriptions(p_status text default null, p_person_id uuid
--     default null) returns setof (id, person_id, person_full_name,
--     origin, package_id, package_name, source, status, amount, paid_total,
--     created_at, decided_at, rejection_reason). 42501.
--
-- The lock: an UPDATE of a cycle's course, dates or price, a DELETE of a
-- cycle, and any write to its slots answer 23503 while the cycle has a
-- pending or confirmed subscription ("the cycle has N confirmed and M
-- pending subscriptions"; DETAIL {"confirmed": N, "pending": M}); a DELETE of
-- a course with any subscription answers 23503 ("the course has N
-- subscriptions"; DETAIL {"subscriptions": N}); a course in a package answers
-- 23503 too until it is taken out of the package.
-- ------------------------------------------------------------
