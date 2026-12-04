-- Subscriptions: two findings of the native review of 0953e1d..82490c7
-- (odd/tasks/business-model-d3-people, T3c's first part). Everything not
-- named here stays as 20261205120000_subscriptions_review_fixes.sql left it.
-- Proven by supabase/tests/database/subscriptions.test.sql and
-- course_cycles.test.sql.
--
-- 1. An expired request (pending, its cycle over: private.subscription_expired)
--    can never leave pending, since confirm, reject and cancel refuse it. It no
--    longer locks its cycle: otherwise that cycle stayed locked for good. A
--    confirmed subscription keeps locking, ended cycle or not.
-- 2. A write with several plans (the admin's creation, a confirm that changes
--    plans) locked each plan's cycle as it checked it, in the order of the
--    JSON, while the slot trigger locks in id order: two such writes could
--    deadlock (40P01). Now all of a write's cycles are locked at once, in id
--    order, before any plan is checked (check_plan's own lock then finds them
--    already held).

create or replace function private.refuse_if_cycle_sold(p_cycle_id uuid)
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
    and (
      s.status = 'confirmed'
      or (s.status = 'pending' and not private.subscription_expired (s.id, now()))
    );
  if v_confirmed + v_pending > 0 then
    raise exception 'the cycle has % confirmed and % pending subscriptions', v_confirmed, v_pending
      using errcode = '23503',
        detail = json_build_object('confirmed', v_confirmed, 'pending', v_pending)::text;
  end if;
end;
$$;

-- The cycle ids of a JSON list of plans, for the lock taken before the checks.
create function private.plan_cycle_ids(p_plans jsonb)
returns uuid[]
language sql
immutable
set search_path = ''
as $$
  select array_agg((x ->> 'cycle_id')::uuid)
  from jsonb_array_elements(case when jsonb_typeof(p_plans) = 'array' then p_plans else '[]'::jsonb end) x;
$$;

revoke execute on function private.plan_cycle_ids (jsonb) from public, anon, authenticated;

create or replace function private.insert_plans(p_subscription_id uuid, p_plans jsonb)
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
  perform private.lock_cycles_for_sale (private.plan_cycle_ids (p_plans));
  for r in select * from jsonb_to_recordset(p_plans) as x (cycle_id uuid, first_class date, class_count integer)
  loop
    v_course := private.check_plan (r.cycle_id, r.first_class, r.class_count);
    insert into public.subscription_plans (subscription_id, course_id, cycle_id, first_class, class_count)
    values (p_subscription_id, v_course, r.cycle_id, r.first_class, r.class_count);
  end loop;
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
    perform private.lock_cycles_for_sale (private.plan_cycle_ids (p_plans));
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
