-- Confirming a request whose agreed amount is 0 (a discount covers the whole price) needs no payment
-- (odd/tasks/agreements-followups S3). Any other missing payment keeps the same error.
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
  if v_amount = 0 and p_payment_amount is null and p_payment_method is null and p_paid_on is null then
    return;
  end if;
  perform private.insert_payment (p_id, p_payment_amount, p_payment_method, p_paid_on);
end;
$$;
