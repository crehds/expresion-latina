-- ------------------------------------------------------------
-- class_roster and class_summaries, cheaper and stricter. No result changes
-- for a class that is not cancelled.
--   * class_roster returned the people of a class even when it was cancelled;
--     it now returns no rows (the screens reach classes only through
--     class_summaries, which already leaves cancelled ones out).
--   * class_roster read the whole people directory and every plan of the
--     course. It now takes each name from the people it lists (with the
--     directory's own rule: a guest's name; an account's profile name or
--     email, only with consent and a confirmed email, else no name) and
--     looks only at plans whose cycle holds the class date.
--   * class_summaries expanded the classes of every cycle of every course and
--     then filtered by range. It now expands only the cycles that overlap
--     the asked range.
-- Signatures, columns, security settings and grants are unchanged.
-- ------------------------------------------------------------
create or replace function public.class_roster(p_course_id uuid, p_class_date date, p_starts_at time)
returns table (
  kind text,
  plan_id uuid,
  person_id uuid,
  display_name text,
  plan_kind text,
  plan_class_count integer,
  absent boolean,
  missed_date date,
  missed_starts_at time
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
      null::time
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
      m.missed_starts_at
    from public.makeups m
    join public.subscription_plans p on p.id = m.plan_id
    join public.subscriptions s on s.id = p.subscription_id and s.status = 'confirmed'
    left join public.people pe on pe.id = s.person_id
    left join public.profiles pr on pr.id = pe.profile_id
    left join auth.users u on u.id = pe.profile_id
    where p.course_id = p_course_id and m.makeup_date = p_class_date and m.makeup_starts_at = p_starts_at
  ) as r (kind, plan_id, person_id, display_name, plan_kind, plan_class_count, absent, missed_date, missed_starts_at)
  order by r.kind, r.display_name, r.person_id;
end;
$$;

create or replace function public.class_summaries(p_from date, p_to date)
returns table (
  course_id uuid,
  class_date date,
  starts_at time,
  ends_at time,
  enrolled integer,
  absences integer,
  makeups integer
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
  select
    c.id,
    k.class_date,
    k.starts_at,
    k.ends_at,
    (
      select count(*)::integer
      from public.subscription_plans p
      join public.subscriptions s on s.id = p.subscription_id and s.status = 'confirmed'
      where p.course_id = c.id and private.plan_has_class (p.id, k.class_date, k.starts_at)
    ),
    (
      select count(*)::integer
      from public.class_absences a
      join public.subscription_plans p on p.id = a.plan_id
      join public.subscriptions s on s.id = p.subscription_id and s.status = 'confirmed'
      where p.course_id = c.id and a.class_date = k.class_date and a.starts_at = k.starts_at
    ),
    (
      select count(*)::integer
      from public.makeups m
      join public.subscription_plans p on p.id = m.plan_id
      join public.subscriptions s on s.id = p.subscription_id and s.status = 'confirmed'
      where p.course_id = c.id and m.makeup_date = k.class_date and m.makeup_starts_at = k.starts_at
    )
  from public.courses c
  join public.course_cycles cc on cc.course_id = c.id and cc.starts_on <= p_to and cc.ends_on >= p_from
  cross join lateral private.cycle_classes (cc.id) k
  where (v_admin or c.teacher_id = v_teacher)
    and k.class_date between p_from and p_to
    and not private.class_cancelled (c.id, k.class_date, k.starts_at)
  order by k.class_date, k.starts_at, c.id;
end;
$$;
