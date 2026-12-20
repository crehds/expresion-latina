-- Cancellation discounts (odd/tasks/cancellation-agreements T5, D5): a discount
-- agreement is open while discount_used_by is null. After the admin registers
-- the person's next subscription to the course (with the amount already
-- lowered by the screen), admin_use_discount marks the discount as used.
-- Errors: 42501 not admin; P0002 unknown agreement or subscription; 22023 the
-- agreement is not a discount, the subscription is not confirmed or is the one the
-- discount came from; 23505 the discount was already used; 23514 the subscription
-- is of another person (or either has none); 23503 it has no plan of the agreement's
-- course. Only a confirmed subscription takes a discount: the screens call this
-- after creating or confirming it.

create function public.admin_use_discount(p_agreement_id uuid, p_subscription_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_kind text;
  v_used uuid;
  v_person uuid;
  v_course uuid;
  v_sub_person uuid;
  v_sub_status text;
  v_origin uuid;
begin
  if not private.is_admin () then
    raise exception 'admin role required' using errcode = '42501';
  end if;
  select a.kind, a.discount_used_by, s.person_id, p.course_id, s.id
  into v_kind, v_used, v_person, v_course, v_origin
  from public.cancellation_agreements a
  join public.subscription_plans p on p.id = a.plan_id
  join public.subscriptions s on s.id = p.subscription_id
  where a.id = p_agreement_id
  for update of a;
  if not found then
    raise exception 'no agreement has this id' using errcode = 'P0002';
  end if;
  select s.person_id, s.status into v_sub_person, v_sub_status from public.subscriptions s where s.id = p_subscription_id;
  if not found then
    raise exception 'no subscription has this id' using errcode = 'P0002';
  end if;
  if v_kind <> 'discount' then
    raise exception 'only a discount can be used' using errcode = '22023';
  end if;
  if v_used is not null then
    raise exception 'the discount was already used' using errcode = '23505';
  end if;
  if v_person is null or v_sub_person is distinct from v_person then
    raise exception 'the subscription is of another person' using errcode = '23514';
  end if;
  if v_sub_status <> 'confirmed' then
    raise exception 'only a confirmed subscription takes a discount' using errcode = '22023';
  end if;
  if p_subscription_id = v_origin then
    raise exception 'the discount cannot go to the subscription it came from' using errcode = '22023';
  end if;
  if not exists (
    select 1 from public.subscription_plans p where p.subscription_id = p_subscription_id and p.course_id = v_course
  ) then
    raise exception 'the subscription has no plan of the course' using errcode = '23503';
  end if;
  update public.cancellation_agreements a set discount_used_by = p_subscription_id where a.id = p_agreement_id;
end;
$$;

revoke execute on function public.admin_use_discount (uuid, uuid) from public, anon, authenticated;
grant execute on function public.admin_use_discount (uuid, uuid) to authenticated;
