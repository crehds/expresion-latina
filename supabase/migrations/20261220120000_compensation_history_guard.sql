-- Compensation history guard (odd/tasks/agreements-followups T1, S2): an
-- agreement's compensation subscription is only deleted when it has no
-- absences, make-ups or agreements of its own on any of its plans; otherwise
-- admin_record_agreement (replace) and admin_remove_agreement fail whole with
-- 23503. A plan with agreements can no longer be deleted (on delete restrict).
-- ------------------------------------------------------------
alter table public.cancellation_agreements
  drop constraint cancellation_agreements_plan_id_fkey,
  add constraint cancellation_agreements_plan_id_fkey
    foreign key (plan_id) references public.subscription_plans (id) on delete restrict;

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
language plpgsql
security definer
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
  select cc.course_id, cc.date into v_course, v_date
  from public.class_cancellations cc where cc.id = p_cancellation_id
  for share;
  if not found then
    raise exception 'no cancellation has this id' using errcode = 'P0002';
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
    raise exception 'the plan is not of the cancelled class''s course' using errcode = '22023';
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
  where a.cancellation_id = p_cancellation_id and a.plan_id = p_plan_id
  returning a.compensation_id into v_old;
  if v_old is not null then
    -- Lock its plans first, so an absence or make-up recorded meanwhile waits for this check.
    perform 1 from public.subscription_plans p where p.subscription_id = v_old for update;
    if exists (
      select 1 from public.subscription_plans p
      where p.subscription_id = v_old
        and (exists (select 1 from public.class_absences x where x.plan_id = p.id)
          or exists (select 1 from public.makeups x where x.plan_id = p.id)
          or exists (select 1 from public.cancellation_agreements x where x.plan_id = p.id))
    ) then
      raise exception 'the compensation has absences, make-ups or agreements: remove them first'
        using errcode = '23503';
    end if;
    delete from public.subscriptions s where s.id = v_old;
  end if;

  -- D2: the class is in the plan's cycle, from the plan's first class (the
  -- cycle start for a full plan) to the last class the plan has.
  select cy.starts_on, cy.ends_on into v_start, v_end from public.course_cycles cy where cy.id = v_cycle;
  select max(c.class_date) into v_last from private.plan_classes_of (p_plan_id) c;
  if v_start is null or v_date not between v_start and v_end
     or v_date < coalesce(v_first, v_start) or v_last is null or v_date > v_last then
    raise exception 'the plan is not affected by this cancellation' using errcode = '22023';
  end if;

  if p_kind in ('makeup', 'compensation') then
    insert into public.subscriptions (person_id, origin, source, status, amount, decided_at, decided_by)
    values (v_person, 'compensation', 'admin', 'confirmed', 0, now(), auth.uid ())
    returning id into v_sub;
    perform private.insert_plans (v_sub, jsonb_build_array(p_compensation));
  end if;

  insert into public.cancellation_agreements (
    cancellation_id, plan_id, kind, compensation_id, amount, method, refunded_on, created_by
  ) values (
    p_cancellation_id, p_plan_id, p_kind, v_sub, p_amount, p_method, p_refunded_on, auth.uid ()
  ) returning id into v_id;
  if v_note is not null then
    insert into public.cancellation_agreement_notes (agreement_id, note) values (v_id, v_note);
  end if;
  return v_id;
end;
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
    -- Lock its plans first, so an absence or make-up recorded meanwhile waits for this check.
    perform 1 from public.subscription_plans p where p.subscription_id = v_comp for update;
    if exists (
      select 1 from public.subscription_plans p
      where p.subscription_id = v_comp
        and (exists (select 1 from public.class_absences x where x.plan_id = p.id)
          or exists (select 1 from public.makeups x where x.plan_id = p.id)
          or exists (select 1 from public.cancellation_agreements x where x.plan_id = p.id))
    ) then
      raise exception 'the compensation has absences, make-ups or agreements: remove them first'
        using errcode = '23503';
    end if;
    delete from public.subscriptions s where s.id = v_comp;
  end if;
end;
$$;

