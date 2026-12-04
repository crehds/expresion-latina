-- Merge two people (business model delivery 5, odd/tasks/
-- business-model-d5-single-classes S11, D7): the admin joins a guest record
-- that is the same person as another record. Proven by
-- supabase/tests/database/merge_people.test.sql.
--
-- Database Security Contract for this file:
-- - admin_merge_people is SECURITY DEFINER, search_path empty, refuses anyone
--   but private.is_admin () with 42501; EXECUTE for authenticated only.
-- - Nothing is cancelled, rejected or deleted except the dropped person's own
--   row; sign-ups, payments, absences and make-ups follow their subscription.
--
-- Rules: both people must exist (P0002) and differ (22023); two people with
-- accounts are refused (23514); when the dropped one has the account and the
-- kept one is a guest they swap, so the account side always survives. Every
-- subscription moves to the survivor, unless that would give the survivor two
-- live sign-ups to one single class or two live subscriptions on one cycle
-- (23505, nothing moves: the admin rejects one first). A surviving guest takes
-- the dropped person's email, phone and DNI where it has none, and a marketing
-- grant that was never withdrawn where it has no grant; an account person takes
-- a missing phone and DNI only (its email is its sign-in; the approved screen:
-- "Si la otra ficha tuviera un dato que ella no tiene, se lo suma").

create function public.admin_merge_people(p_keep uuid, p_drop uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_keep public.people;
  v_drop public.people;
  v_swap public.people;
begin
  if not private.is_admin () then
    raise exception 'admin role required' using errcode = '42501';
  end if;
  if p_keep is null or p_drop is null or p_keep = p_drop then
    raise exception 'merge two different people' using errcode = '22023';
  end if;

  -- One order for every lock: two merges, or a merge and a web request, wait
  -- for each other instead of acting on a stale row.
  perform private.lock_person_requests (x.id) from (select unnest(array[p_keep, p_drop]) as id order by 1) x;
  perform 1 from public.people pe where pe.id in (p_keep, p_drop) order by pe.id for update;

  select * into v_keep from public.people pe where pe.id = p_keep;
  if not found then
    raise exception 'no person has the id to keep' using errcode = 'P0002';
  end if;
  select * into v_drop from public.people pe where pe.id = p_drop;
  if not found then
    raise exception 'no person has the id to drop' using errcode = 'P0002';
  end if;
  if v_keep.profile_id is not null and v_drop.profile_id is not null then
    raise exception 'two people with accounts cannot be merged' using errcode = '23514';
  end if;
  if v_drop.profile_id is not null then
    v_swap := v_keep;
    v_keep := v_drop;
    v_drop := v_swap;
  end if;

  if exists (
    select 1
    from public.subscriptions a
    join public.subscriptions b on b.single_class_id = a.single_class_id
    where a.person_id = v_keep.id and b.person_id = v_drop.id
      and a.status in ('pending', 'confirmed') and b.status in ('pending', 'confirmed')
  ) then
    raise exception 'both people have a sign-up still pending or confirmed for the same single class: reject one first'
      using errcode = '23505';
  end if;
  if private.holds_any_cycle (
    v_keep.id,
    array(
      select p.cycle_id
      from public.subscription_plans p
      join public.subscriptions s on s.id = p.subscription_id
      where s.person_id = v_drop.id and s.status in ('pending', 'confirmed') and p.cycle_id is not null
    )
  ) then
    raise exception 'both people have a live subscription on the same cycle: reject one first'
      using errcode = '23505';
  end if;

  perform private.move_person_records (v_drop.id, v_keep.id);
  delete from public.people pe where pe.id = v_drop.id;

  -- Across both records the latest marketing decision wins: a withdrawal on the
  -- dropped record later than the survivor's latest decision withdraws the
  -- survivor too, account or guest (a withdrawal only protects the person).
  -- A phone or DNI the survivor lacks is taken whoever survives; an email and a
  -- marketing grant only by a guest (an account's email is its sign-in).
  update public.people pe
  set phone = coalesce(pe.phone, v_drop.phone),
    dni = coalesce(pe.dni, v_drop.dni),
    email = case when pe.profile_id is null then coalesce(pe.email, v_drop.email) else pe.email end,
    marketing_withdrawn_at = case
      when pe.marketing_granted_at is not null
        and v_drop.marketing_withdrawn_at > greatest(pe.marketing_granted_at, coalesce(pe.marketing_withdrawn_at, '-infinity'))
        then v_drop.marketing_withdrawn_at else pe.marketing_withdrawn_at end,
    marketing_granted_at = case
      when pe.profile_id is null and pe.marketing_granted_at is null and v_drop.marketing_withdrawn_at is null
        then v_drop.marketing_granted_at else pe.marketing_granted_at end,
    marketing_granted_by = case
      when pe.profile_id is null and pe.marketing_granted_at is null and v_drop.marketing_withdrawn_at is null
        then v_drop.marketing_granted_by else pe.marketing_granted_by end
  where pe.id = v_keep.id;
  return v_keep.id;
end;
$$;

revoke execute on function public.admin_merge_people (uuid, uuid) from public, anon;
grant execute on function public.admin_merge_people (uuid, uuid) to authenticated;
