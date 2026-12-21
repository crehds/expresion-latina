-- Payments to teachers (odd/tasks/teacher-payments S3-S7): the admin records
-- what the academy paid each teacher and reads, next to it, the classes each
-- one taught. No pay is calculated and no agreement is stored.
--
-- teacher_payments is admin only, shaped like rent_payments: the month it pays
-- (its first day) and the day it was paid. A teacher with payments cannot be
-- deleted.
--
-- admin_taught_classes lists the course classes and single classes of a range
-- that already ended and were not cancelled, at most 62 days. Course classes
-- come from private.class_occurrences, which class_summaries reads too, so
-- holidays, cancellations and postponements follow the schedule. A replaced class counts for the
-- replacement, with the titular in titular_id. A class with no teacher is left
-- out. Rentals are not classes.
-- shortcut: a course keeps only its current titular (courses.teacher_id), so
-- changing it also moves the course's past classes; store the teacher per
-- cycle if titulars start changing.

create table public.teacher_payments (
  id uuid primary key default gen_random_uuid (),
  teacher_id text not null references public.teachers (id) on delete restrict,
  month date not null,
  amount numeric(10, 2) not null check (amount > 0),
  method text not null check (method in ('cash', 'qr', 'transfer', 'card')),
  paid_on date not null,
  note text check (char_length(note) between 1 and 500),
  created_at timestamptz not null default now (),
  constraint teacher_payments_month_start check (extract(day from month) = 1)
);

-- ------------------------------------------------------------
-- The class listing of class_summaries (20261221120000_class_postponements.sql),
-- without its people counts, so admin_taught_classes does not pay for them:
-- the classes that happen in the range and are not cancelled, keyed by their
-- original date and start. p_teacher_id null means every course.
-- ------------------------------------------------------------
create function private.class_occurrences(p_from date, p_to date, p_teacher_id text default null)
returns table (
  course_id uuid,
  class_date date,
  starts_at time,
  ends_at time,
  new_date date,
  new_starts_at time,
  new_ends_at time
)
language sql
stable
set search_path = ''
as $$
  with o as (
    select c.id as course, k.class_date as day, k.starts_at as starts, k.ends_at as ends
    from public.courses c
    join public.course_cycles cc on cc.course_id = c.id and cc.starts_on <= p_to and cc.ends_on >= p_from
    cross join lateral private.cycle_classes (cc.id) k
    where (p_teacher_id is null or c.teacher_id = p_teacher_id)
      and k.class_date between p_from and p_to
    union
    -- a class moved into the range from a date outside it
    select c.id, k.class_date, k.starts_at, k.ends_at
    from public.class_postponements x
    join public.courses c on c.id = x.course_id
    join public.course_cycles cc on cc.course_id = c.id and x.date between cc.starts_on and cc.ends_on
    cross join lateral private.cycle_classes (cc.id) k
    where (p_teacher_id is null or c.teacher_id = p_teacher_id)
      and x.new_date between p_from and p_to
      and k.class_date = x.date and k.starts_at = x.starts_at
  )
  select o.course, o.day, o.starts, o.ends, m.new_date, m.new_starts_at, m.new_ends_at
  from o
  left join public.class_postponements m on m.course_id = o.course and m.date = o.day and m.starts_at = o.starts
  where coalesce(m.new_date, o.day) between p_from and p_to
    and not private.class_cancelled (o.course, o.day, o.starts);
$$;

revoke execute on function private.class_occurrences (date, date, text) from public, anon, authenticated;

-- class_summaries, unchanged but for reading its classes from the listing above.
create or replace function public.class_summaries(p_from date, p_to date)
returns table (
  course_id uuid,
  class_date date,
  starts_at time,
  ends_at time,
  enrolled integer,
  absences integer,
  makeups integer,
  new_date date,
  new_starts_at time,
  new_ends_at time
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
    o.course,
    o.day,
    o.starts,
    o.ends,
    (
      select count(*)::integer
      from public.subscription_plans p
      join public.subscriptions s on s.id = p.subscription_id and s.status = 'confirmed'
      where p.course_id = o.course and private.plan_has_class (p.id, o.day, o.starts)
    ),
    (
      select count(*)::integer
      from public.class_absences a
      join public.subscription_plans p on p.id = a.plan_id
      join public.subscriptions s on s.id = p.subscription_id and s.status = 'confirmed'
      where p.course_id = o.course and a.class_date = o.day and a.starts_at = o.starts
    ),
    (
      select count(*)::integer
      from public.makeups mk
      join public.subscription_plans p on p.id = mk.plan_id
      join public.subscriptions s on s.id = p.subscription_id and s.status = 'confirmed'
      where p.course_id = o.course and mk.makeup_date = o.day and mk.makeup_starts_at = o.starts
    ),
    o.new_date,
    o.new_starts_at,
    o.new_ends_at
  from (
    select k.course_id as course, k.class_date as day, k.starts_at as starts, k.ends_at as ends,
      k.new_date, k.new_starts_at, k.new_ends_at
    from private.class_occurrences (p_from, p_to, v_teacher) k
  ) o
  order by coalesce(o.new_date, o.day), coalesce(o.new_starts_at, o.starts), o.course;
end;
$$;

create function public.admin_taught_classes(p_from date, p_to date)
returns table (
  kind text,
  course_id uuid,
  single_class_id uuid,
  class_name text,
  teacher_id text,
  titular_id text,
  replacement_note text,
  class_date date,
  starts_at time,
  ends_at time,
  original_date date
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not private.is_admin () then
    raise exception 'only an admin reads the taught classes' using errcode = '42501';
  end if;
  if p_from is null or p_to is null or p_to < p_from or p_to - p_from > 62 then
    raise exception 'the range is at most 62 days' using errcode = '22023';
  end if;
  return query
  -- private.class_occurrences keys a moved class by its original date and start, as
  -- class_replacements and private.class_ended do.
  select
    'course'::text,
    s.course_id,
    null::uuid,
    null::text,
    coalesce(r.teacher_id, c.teacher_id),
    case when r.teacher_id <> c.teacher_id then c.teacher_id end,
    n.note,
    coalesce(s.new_date, s.class_date),
    coalesce(s.new_starts_at, s.starts_at),
    coalesce(s.new_ends_at, s.ends_at),
    case when s.new_date is not null then s.class_date end
  from private.class_occurrences (p_from, p_to) s
  join public.courses c on c.id = s.course_id
  left join public.class_replacements r
    on r.course_id = s.course_id and r.date = s.class_date and r.starts_at = s.starts_at
  left join public.class_replacement_notes n on n.replacement_id = r.id
  where coalesce(r.teacher_id, c.teacher_id) is not null
    and private.class_ended (s.course_id, s.class_date, s.starts_at, s.ends_at, now ())
  union all
  select
    'single'::text,
    null::uuid,
    sc.id,
    sc.name,
    sc.teacher_id,
    null::text,
    null::text,
    sc.day,
    sc.starts_at,
    sc.ends_at,
    null::date
  from public.single_classes sc
  where sc.day between p_from and p_to
    and private.class_ended (sc.day, sc.ends_at, now ())
  order by 8, 9;
end;
$$;

-- ------------------------------------------------------------
-- Privileges and policies
-- ------------------------------------------------------------
alter table public.teacher_payments enable row level security;

revoke all on public.teacher_payments from public, anon, authenticated;
grant select, insert, update, delete on public.teacher_payments to authenticated;

create policy teacher_payments_admin_select on public.teacher_payments for select to authenticated
using ((select private.is_admin ()));
create policy teacher_payments_admin_insert on public.teacher_payments for insert to authenticated
with check ((select private.is_admin ()));
create policy teacher_payments_admin_update on public.teacher_payments for update to authenticated
using ((select private.is_admin ())) with check ((select private.is_admin ()));
create policy teacher_payments_admin_delete on public.teacher_payments for delete to authenticated
using ((select private.is_admin ()));

revoke execute on function public.admin_taught_classes (date, date) from public, anon;
grant execute on function public.admin_taught_classes (date, date) to authenticated;
