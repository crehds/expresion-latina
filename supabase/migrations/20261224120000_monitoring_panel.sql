-- The monitoring panel (odd/tasks/monitoring-panel S1, S2): the admin reads the
-- figures the screen cannot compute from an existing read. Aggregates only; the
-- one list of people is the one the screen shows.

-- What waits for the admin: web requests still to confirm (an expired one is no
-- longer pending, as in Inscripciones) with the Lima day of the oldest, and the
-- people flagged as possible duplicates, with one name to show.
create function public.admin_panel_pending()
returns table (enrollments integer, oldest_day date, duplicates integer, duplicate_name text)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not private.is_admin () then
    raise exception 'only an admin reads the panel' using errcode = '42501';
  end if;
  return query
  select e.total, e.oldest, d.total, d.name
  from (
    select count(*)::integer as total,
      (min(s.created_at) at time zone 'America/Lima')::date as oldest
    from public.subscriptions s
    where s.status = 'pending' and (s.expires_at is null or s.expires_at > now ())
  ) e
  cross join (
    select count(*)::integer as total, min(p.full_name) as name
    from private.people_directory () p
    where p.id in (select private.possible_duplicates ())
  ) d;
end;
$$;

-- One month (its first day) of the academy's money, by the day it moved: what
-- students paid (paid_on), what agreements gave back (refunded_on), and the
-- other agreements recorded in the month (created_at, in Lima).
create function public.admin_panel_money(p_month date)
returns table (
  student_payments integer,
  student_total numeric,
  refunds integer,
  refund_total numeric,
  makeups integer,
  compensations integer,
  discounts integer,
  discount_total numeric
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_next date;
begin
  if not private.is_admin () then
    raise exception 'only an admin reads the panel' using errcode = '42501';
  end if;
  if p_month is null or extract(day from p_month) <> 1 then
    raise exception 'a month is its first day' using errcode = '22023';
  end if;
  v_next := (p_month + interval '1 month')::date;
  return query
  select s.total, s.amount, a.refunds, a.refund_total, a.makeups, a.compensations, a.discounts, a.discount_total
  from (
    select count(*)::integer as total, coalesce(sum(x.amount), 0)::numeric as amount
    from public.subscription_payments x
    where x.paid_on >= p_month and x.paid_on < v_next
  ) s
  cross join (
    select
      count(*) filter (where k.refunded)::integer as refunds,
      coalesce(sum(k.amount) filter (where k.refunded), 0)::numeric as refund_total,
      count(*) filter (where k.kind = 'makeup' and k.recorded)::integer as makeups,
      count(*) filter (where k.kind = 'compensation' and k.recorded)::integer as compensations,
      count(*) filter (where k.kind = 'discount' and k.recorded)::integer as discounts,
      coalesce(sum(k.amount) filter (where k.kind = 'discount' and k.recorded), 0)::numeric as discount_total
    from (
      select g.kind, g.amount,
        coalesce(g.kind = 'refund' and g.refunded_on >= p_month and g.refunded_on < v_next, false) as refunded,
        (g.created_at at time zone 'America/Lima')::date >= p_month
          and (g.created_at at time zone 'America/Lima')::date < v_next as recorded
      from public.cancellation_agreements g
    ) k
  ) a;
end;
$$;

-- Students with 3 absences or more among their classes that ended in the range
-- (at most 62 days), one row per course of each. A plan's classes are those
-- class_summaries counts: holidays, cancellations and moves included.
create function public.admin_panel_absences(p_from date, p_to date)
returns table (person_id uuid, full_name text, course_id uuid, absences integer, classes integer)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not private.is_admin () then
    raise exception 'only an admin reads the panel' using errcode = '42501';
  end if;
  if p_from is null or p_to is null or p_to < p_from or p_to - p_from > 62 then
    raise exception 'the range is at most 62 days' using errcode = '22023';
  end if;
  return query
  with taken as (
    select s.person_id as person, p.course_id as course,
      count(a.plan_id)::integer as missed, count(*)::integer as had
    from private.class_occurrences (p_from, p_to) o
    join public.subscription_plans p on p.course_id = o.course_id
    join public.subscriptions s on s.id = p.subscription_id and s.status = 'confirmed'
    left join public.class_absences a
      on a.plan_id = p.id and a.class_date = o.class_date and a.starts_at = o.starts_at
    where s.person_id is not null
      and private.class_ended (o.course_id, o.class_date, o.starts_at, o.ends_at, now ())
      and private.plan_has_class (p.id, o.class_date, o.starts_at)
    group by s.person_id, p.course_id
  ),
  often as (
    select t.person from taken t group by t.person having sum(t.missed) >= 3
  )
  select t.person, d.full_name, t.course, t.missed, t.had
  from taken t
  join often f on f.person = t.person
  join private.people_directory () d on d.id = t.person
  order by d.full_name, t.person, t.missed desc;
end;
$$;

revoke execute on function public.admin_panel_pending () from public, anon;
revoke execute on function public.admin_panel_money (date) from public, anon;
revoke execute on function public.admin_panel_absences (date, date) from public, anon;
grant execute on function public.admin_panel_pending () to authenticated;
grant execute on function public.admin_panel_money (date) to authenticated;
grant execute on function public.admin_panel_absences (date, date) to authenticated;
