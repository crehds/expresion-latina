-- Subscriptions: fixes from the independent verification of
-- 20261204120000_subscriptions.sql (odd/tasks/business-model-d3-people, T3b
-- correction). Everything not named here stays as that migration left it.
-- Proven by supabase/tests/database/subscriptions.test.sql and
-- course_cycles.test.sql, and for the concurrency by a two-session script
-- (the T3b correction's report).
--
-- 1. The lock held only against writes that came after a sale had committed.
--    A sale's foreign key check takes KEY SHARE on the cycle row, which an
--    UPDATE of the price or dates does not wait for, and a slot write never
--    touched the cycle row: a catalog edit and a sale running at the same time
--    both committed (a cycle repriced with a request at the old price; a
--    sold cycle with a new slot). Now every path that writes a plan (the two
--    requests, the admin's creation, a confirm that changes plans) locks the
--    plan's cycle rows FOR SHARE first, and a slot write locks its cycle row
--    FOR NO KEY UPDATE first. Whichever comes second waits for the first:
--    an edit after a sale then answers 23503; a sale after an edit sees the
--    edited cycle (its new price, or that it is no longer offered).
-- 2. An expired request ("Vencida": pending, its cycle over) is not pending
--    any more: the admin's confirm and reject and the member's cancel answer
--    23514 "the request expired: its cycle is over". The rule is T4's
--    subscriptionState: the end of the last class of the cycle has passed
--    (Lima time); a cycle with no class is over once its end date has passed.
--    For a package, every cycle of the request must be over.
-- 3. Deleting a course that belongs to a package answers 23503 "the course is
--    in N packages" (DETAIL {"packages": N}) instead of a raw foreign key
--    error.

-- ------------------------------------------------------------
-- 1. Locks.
-- ------------------------------------------------------------
create function private.lock_cycles_for_sale(p_cycle_ids uuid[])
returns void
language plpgsql
set search_path = ''
as $$
begin
  perform 1 from public.course_cycles cc where cc.id = any (p_cycle_ids) order by cc.id for share of cc;
end;
$$;

revoke execute on function private.lock_cycles_for_sale (uuid[]) from public, anon, authenticated;

-- check_plan serves the admin's creation and a confirm that changes plans: it
-- locks the cycle before it reads it. No longer STABLE: it takes a lock.
create or replace function private.check_plan(p_cycle_id uuid, p_first_class date, p_class_count integer)
returns uuid
language plpgsql
volatile
set search_path = ''
as $$
declare
  v_course uuid;
  v_ends_on date;
  v_left integer;
  v_is_class boolean;
begin
  perform private.lock_cycles_for_sale (array[p_cycle_id]);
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

-- The requests pick the offered cycle, lock it, then read it again: an edit
-- that committed while they waited may have changed its price or made it
-- unoffered (then P0002, as when nothing is offered).
create or replace function public.request_course_subscription(p_course_id uuid)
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
  perform private.lock_cycles_for_sale (array[v_cycle]);
  if not private.cycle_offerable (v_cycle, now()) then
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

create or replace function public.request_package_subscription(p_package_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_person uuid := private.my_person_for_request ();
  v_price numeric;
  v_courses uuid[];
  v_cycles uuid[];
  v_id uuid;
begin
  select pk.monthly_price into v_price from public.packages pk where pk.id = p_package_id;
  if not found then
    raise exception 'no package has this id' using errcode = 'P0002';
  end if;
  select array_agg(o.course_id order by o.course_id), array_agg(o.cycle_id order by o.course_id)
  into v_courses, v_cycles
  from private.offered_package_cycles (p_package_id, now()) o;
  if v_cycles is null then
    raise exception 'no month of this package is offered' using errcode = 'P0002';
  end if;
  perform private.lock_cycles_for_sale (v_cycles);
  if exists (select 1 from unnest(v_cycles) c where not private.cycle_offerable (c, now())) then
    raise exception 'no month of this package is offered' using errcode = 'P0002';
  end if;
  if private.holds_any_cycle (v_person, v_cycles) then
    raise exception 'the person already has one of these cycles' using errcode = '23505';
  end if;

  insert into public.subscriptions (person_id, origin, package_id, source, status, amount)
  values (v_person, 'package', p_package_id, 'web', 'pending', v_price)
  returning id into v_id;
  insert into public.subscription_plans (subscription_id, course_id, cycle_id)
  select v_id, c.course_id, c.cycle_id from unnest(v_courses, v_cycles) as c (course_id, cycle_id);
  return v_id;
end;
$$;

-- A slot write locks its cycle rows (both, in one order, when a slot moves)
-- before it counts their subscriptions, so it waits for a sale in progress.
create or replace function private.lock_sold_cycle_slots()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_cycles uuid[];
  v_cycle uuid;
begin
  v_cycles := case tg_op
    when 'INSERT' then array[new.cycle_id]
    when 'DELETE' then array[old.cycle_id]
    else array[old.cycle_id, new.cycle_id]
  end;
  perform 1 from public.course_cycles cc where cc.id = any (v_cycles) order by cc.id for no key update of cc;
  foreach v_cycle in array v_cycles loop
    perform private.refuse_if_cycle_sold (v_cycle);
  end loop;
  return case when tg_op = 'DELETE' then old else new end;
end;
$$;

-- ------------------------------------------------------------
-- 2. An expired request.
-- ------------------------------------------------------------
create function private.subscription_expired(p_subscription_id uuid, p_now timestamptz)
returns boolean
language sql
stable
set search_path = ''
as $$
  select coalesce(
    bool_and(
      coalesce(
        (
          select (c.class_date + c.ends_at) at time zone 'America/Lima' <= p_now
          from private.cycle_classes (p.cycle_id) c
          order by c.class_date desc, c.starts_at desc
          limit 1
        ),
        (p_now at time zone 'America/Lima')::date > cc.ends_on
      )
    ),
    false
  )
  from public.subscription_plans p
  join public.course_cycles cc on cc.id = p.cycle_id
  where p.subscription_id = p_subscription_id;
$$;

revoke execute on function private.subscription_expired (uuid, timestamptz) from public, anon, authenticated;

create or replace function public.cancel_my_subscription(p_id uuid)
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
  if private.subscription_expired (p_id, now()) then
    raise exception 'the request expired: its cycle is over' using errcode = '23514';
  end if;
  update public.subscriptions s
  set status = 'cancelled', decided_at = now(), decided_by = v_uid
  where s.id = p_id;
end;
$$;

create or replace function public.admin_confirm_subscription(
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
  if private.subscription_expired (p_id, now()) then
    raise exception 'the request expired: its cycle is over' using errcode = '23514';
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

create or replace function public.admin_reject_subscription(p_id uuid, p_reason text default null)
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
  if private.subscription_expired (p_id, now()) then
    raise exception 'the request expired: its cycle is over' using errcode = '23514';
  end if;
  update public.subscriptions s
  set status = 'rejected', rejection_reason = v_reason, decided_at = now(), decided_by = auth.uid ()
  where s.id = p_id;
end;
$$;

-- ------------------------------------------------------------
-- 3. A course in a package.
-- ------------------------------------------------------------
create or replace function private.lock_subscribed_course()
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
  select count(*) into v_count from public.package_courses pc where pc.course_id = old.id;
  if v_count > 0 then
    raise exception 'the course is in % packages', v_count
      using errcode = '23503', detail = json_build_object('packages', v_count)::text;
  end if;
  return old;
end;
$$;

-- ------------------------------------------------------------
-- Contract changes (the rest is at the end of 20261204120000_subscriptions.sql):
--   admin_confirm_subscription, admin_reject_subscription,
--     cancel_my_subscription: 23514 "the request expired: its cycle is over"
--     for a pending request whose cycle is over ("Vencida").
--   request_course_subscription, request_package_subscription: may wait for
--     a catalog edit of the cycle in progress; then sell at the edited price,
--     or answer P0002 if the cycle is no longer offered.
--   Catalog writes (a cycle's course, dates or price; its slots): may wait
--     for a sale in progress; then 23503 as for any sold cycle.
--   DELETE of a course in a package: 23503 "the course is in N packages",
--     DETAIL {"packages": N} (after the subscriptions check, which comes first).
-- ------------------------------------------------------------
