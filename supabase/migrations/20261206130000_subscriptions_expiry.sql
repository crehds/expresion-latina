-- Subscriptions: a stored expiry, and two privacy fixes (odd/tasks/
-- business-model-d3-people, T3c correction). Everything not named here stays
-- as the earlier migrations left it. Proven by
-- supabase/tests/database/subscriptions.test.sql, course_cycles.test.sql and
-- account_lifecycle.test.sql.
--
-- 1. Expiry is stored, not derived from a cycle that can change or vanish.
--    private.subscription_expired used to read the plan's cycle: once an
--    expired request's cycle was deleted (its cycle_id set null) or its end
--    moved into the future, the request read as pending again (S8: "Si el
--    ciclo termina sin confirmación, queda como "Vencida" sola."), and the
--    cascade that deletes the cycle's slots refused the delete. Now
--    subscriptions.expires_at holds the end of the last class of its plans'
--    cycles in Lima time (the latest over a package's), by the rule of T4's
--    subscriptionState: the end of the cycle's last class, or for a cycle
--    with no class the start of the day after its end. It is set when each
--    plan is inserted (requests, the admin's creation: every row, confirmed
--    ones included, so the column always means the same thing) and never
--    moves after: while a request is live its cycle is locked, and once it
--    expired nothing may revive it. A subscription is expired when it is
--    pending and expires_at <= now.
-- 2. Deleting a person (with their account, by the admin, by a purge) also
--    clears the rejection reason of their subscriptions: it is the admin's
--    free text about them, and the notice promises that nothing that
--    identifies them stays.
-- 3. A payment cannot be dated after today in Lima (22023): it would also keep
--    a person alive for the retention purges.

-- ------------------------------------------------------------
-- 1. The stored expiry.
-- ------------------------------------------------------------
alter table public.subscriptions add column expires_at timestamptz;

-- When a cycle is over, in Lima time: the end of its last class, or for a
-- cycle with no class the start of the day after its end.
create function private.cycle_expiry(p_cycle_id uuid)
returns timestamptz
language sql
stable
set search_path = ''
as $$
  select coalesce(
    (
      select (c.class_date + c.ends_at) at time zone 'America/Lima'
      from private.cycle_classes (p_cycle_id) c
      order by c.class_date desc, c.starts_at desc
      limit 1
    ),
    ((cc.ends_on + 1)::timestamp at time zone 'America/Lima')
  )
  from public.course_cycles cc
  where cc.id = p_cycle_id;
$$;

revoke execute on function private.cycle_expiry (uuid) from public, anon, authenticated;

-- Every plan inserted pushes its subscription's expiry to its cycle's end, if
-- later. SECURITY DEFINER: it writes subscriptions whoever inserted the plan.
create function private.set_subscription_expiry()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.subscriptions s
  set expires_at = greatest(s.expires_at, private.cycle_expiry (new.cycle_id))
  where s.id = new.subscription_id;
  return null;
end;
$$;

revoke execute on function private.set_subscription_expiry () from public, anon, authenticated;

create trigger subscription_plans_set_expiry
after insert on public.subscription_plans
for each row execute function private.set_subscription_expiry ();

update public.subscriptions s
set expires_at = (
  select max(private.cycle_expiry (p.cycle_id)) from public.subscription_plans p where p.subscription_id = s.id
);

create or replace function private.subscription_expired(p_subscription_id uuid, p_now timestamptz)
returns boolean
language sql
stable
set search_path = ''
as $$
  select coalesce(
    (select s.status = 'pending' and s.expires_at <= p_now from public.subscriptions s where s.id = p_subscription_id),
    false
  );
$$;

-- ------------------------------------------------------------
-- 2. A deleted person's subscriptions keep nothing about them. The foreign key
-- sets person_id null (ON DELETE SET NULL); this clears the reason with it.
-- ------------------------------------------------------------
create function private.anonymize_subscription()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.rejection_reason := null;
  return new;
end;
$$;

revoke execute on function private.anonymize_subscription () from public, anon, authenticated;

create trigger subscriptions_anonymize
before update of person_id on public.subscriptions
for each row
when (old.person_id is not null and new.person_id is null)
execute function private.anonymize_subscription ();

-- ------------------------------------------------------------
-- 3. No payment dated after today in Lima.
-- ------------------------------------------------------------
create or replace function private.insert_payment(p_subscription_id uuid, p_amount numeric, p_method text, p_paid_on date)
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
  if p_paid_on > private.lima_today () then
    raise exception 'a payment cannot be dated after today' using errcode = '22023';
  end if;
  insert into public.subscription_payments (subscription_id, amount, method, paid_on, recorded_by)
  values (p_subscription_id, p_amount, p_method, p_paid_on, auth.uid ())
  returning id into v_id;
  return v_id;
end;
$$;

-- ------------------------------------------------------------
-- Contract changes:
--   subscriptions.expires_at timestamptz (null only for a subscription with
--     no plan): when its cycles are over, in Lima time, fixed when its plans
--     were made. A subscription shows as expired ("Vencida") when it is
--     pending and expires_at <= now; screens read this column instead of
--     computing it from the cycle (T4's subscriptionState should take it).
--   A deleted person's subscriptions lose their rejection_reason too.
--   admin_create_subscription, admin_confirm_subscription,
--     admin_record_payment: 22023 for a payment dated after today in Lima.
-- ------------------------------------------------------------
