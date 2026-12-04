-- Packages: a cycle counts in the catalog's month (odd/tasks/business-model-
-- d3-people, a package offer correction; the owner chose "Regla del catálogo
-- (Recomendado)"). A package was offered only in a month where every one of
-- its courses had a cycle STARTING in that month, so a course whose next cycle
-- starts on 28 December and one whose next starts in January were never
-- offered together. Now a cycle's month is the catalog's (monthRows.js, the
-- S4 fold): a first stretch shorter than 7 days counts with the next month, so
-- the cycle from 28 December counts as January. Everything else of the offer
-- (closed cycles with classes whose first class has not started in Lima time,
-- each course's earliest such cycle in the month, the first such month) and
-- every lock and code stay as they were. Proven by
-- supabase/tests/database/subscriptions.test.sql.

-- The first day of the month a cycle counts in: the label of its first month
-- row after the fold of monthRows.js (FOLD_BELOW_DAYS = 7). A first stretch
-- shorter than 7 days joins the next month, except when the cycle spans two
-- months and both stretches are short: then the one with more days names it
-- (the later one on a tie). An open cycle (no end) counts in its first month.
create function private.cycle_month(p_starts_on date, p_ends_on date)
returns date
language sql
immutable
set search_path = ''
as $$
  with m as (
    select
      date_trunc('month', p_starts_on)::date as first_month,
      (date_trunc('month', p_starts_on) + interval '1 month')::date as second_month,
      (extract(year from p_ends_on) - extract(year from p_starts_on)) * 12
        + extract(month from p_ends_on) - extract(month from p_starts_on) + 1 as months,
      least(p_ends_on, (date_trunc('month', p_starts_on) + interval '1 month')::date - 1) - p_starts_on + 1
        as first_days,
      p_ends_on - date_trunc('month', p_ends_on)::date + 1 as last_days
  )
  select case
    when m.months >= 2
      and m.first_days < 7
      and not (m.months = 2 and m.last_days < 7 and m.first_days > m.last_days)
      then m.second_month
    else m.first_month
  end
  from m;
$$;

revoke execute on function private.cycle_month (date, date) from public, anon, authenticated;

create or replace function private.offered_package_cycles(p_package_id uuid, p_now timestamptz)
returns table (course_id uuid, cycle_id uuid)
language sql
stable
set search_path = ''
as $$
  with candidates as (
    select cc.course_id, cc.id, cc.starts_on, private.cycle_month (cc.starts_on, cc.ends_on) as month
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
