-- Attendance by course and make-ups (business model delivery 4,
-- odd/tasks/business-model-d4-attendance T2, S2 S3 S5 S6 S8). Proven by
-- supabase/tests/database/course_attendance.test.sql.
--
-- A class is a (date, start) of a plan's course: a cycle may hold two slots on
-- one weekday. The admin marks a confirmed plan's absences once a class has
-- ended (Lima time) and records up to two make-ups of a partial plan (a full
-- plan has none). Members read their own rows; the
-- admin and a course's linked teacher read the roster and the summaries.
-- Nothing is written by a client directly.

-- ------------------------------------------------------------
-- Tables. The make-up's FK to the absence is NO ACTION (never RESTRICT), so
-- deleting a plan or a subscription cascades through both tables in one
-- statement.
-- ------------------------------------------------------------
create table public.class_absences (
  id uuid primary key default gen_random_uuid (),
  plan_id uuid not null references public.subscription_plans (id) on delete cascade,
  class_date date not null,
  starts_at time not null,
  created_at timestamptz not null default now (),
  created_by uuid references public.profiles (id) on delete set null,
  constraint class_absences_unique unique (plan_id, class_date, starts_at)
);

create table public.makeups (
  id uuid primary key default gen_random_uuid (),
  plan_id uuid not null references public.subscription_plans (id) on delete cascade,
  missed_date date not null,
  missed_starts_at time not null,
  makeup_date date not null,
  makeup_starts_at time not null,
  created_at timestamptz not null default now (),
  created_by uuid references public.profiles (id) on delete set null,
  constraint makeups_absence foreign key (plan_id, missed_date, missed_starts_at)
    references public.class_absences (plan_id, class_date, starts_at),
  constraint makeups_one_per_absence unique (plan_id, missed_date, missed_starts_at),
  constraint makeups_one_per_class unique (plan_id, makeup_date, makeup_starts_at)
);

alter table public.class_absences enable row level security;
alter table public.makeups enable row level security;

revoke all on public.class_absences, public.makeups from public, anon, authenticated;
grant select on public.class_absences, public.makeups to authenticated;

create policy class_absences_select on public.class_absences for select to authenticated using (
  (select private.is_admin ())
  or plan_id in (
    select p.id from public.subscription_plans p
    join public.subscriptions s on s.id = p.subscription_id
    join public.people pe on pe.id = s.person_id
    where pe.profile_id = (select auth.uid ())
  )
);
create policy makeups_select on public.makeups for select to authenticated using (
  (select private.is_admin ())
  or plan_id in (
    select p.id from public.subscription_plans p
    join public.subscriptions s on s.id = p.subscription_id
    join public.people pe on pe.id = s.person_id
    where pe.profile_id = (select auth.uid ())
  )
);

-- A linked teacher reads their own link (the admin policy stays).
create policy teacher_accounts_own_select on public.teacher_accounts for select to authenticated
using (profile_id = (select auth.uid ()));

-- ------------------------------------------------------------
-- Private helpers. Not SECURITY DEFINER, as cycle_classes is.
-- ------------------------------------------------------------
create function private.plan_has_class(p_plan_id uuid, p_class_date date, p_starts_at time)
returns boolean
language sql
stable
set search_path = ''
as $$
  select exists (
    select 1
    from public.subscription_plans p
    cross join lateral private.plan_classes (p.cycle_id, p.first_class, p.class_count) c
    where p.id = p_plan_id and c.class_date = p_class_date and c.starts_at = p_starts_at
  );
$$;

create function private.class_cancelled(p_course_id uuid, p_class_date date, p_starts_at time)
returns boolean
language sql
stable
set search_path = ''
as $$
  select exists (
    select 1 from public.class_cancellations cc
    where cc.course_id = p_course_id and cc.date = p_class_date and cc.starts_at = p_starts_at
  );
$$;

-- Whether a class has ended at p_now, in Lima time.
create function private.class_ended(p_class_date date, p_ends_at time, p_now timestamptz)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select (p_class_date + p_ends_at) at time zone 'America/Lima' <= p_now;
$$;

-- The admin sees the directory name; a teacher never gets the email the
-- directory falls back to: an account's trimmed profile name, a guest's own
-- name, else null.
create function private.roster_name(
  p_admin boolean, p_directory_name text, p_profile_id uuid, p_first text, p_last text, p_profile_name text
)
returns text
language sql
immutable
set search_path = ''
as $$
  select case
    when p_admin then p_directory_name
    when p_profile_id is null then p_first || ' ' || p_last
    else nullif(private.trim_text (p_profile_name), '')
  end;
$$;

revoke execute on function private.roster_name (boolean, text, uuid, text, text, text) from public, anon, authenticated;
revoke execute on function private.plan_has_class (uuid, date, time) from public, anon, authenticated;
revoke execute on function private.class_cancelled (uuid, date, time) from public, anon, authenticated;
revoke execute on function private.class_ended (date, time, timestamptz) from public, anon, authenticated;

-- ------------------------------------------------------------
-- admin_mark_absence: 42501 not admin; P0002 no plan; 23514 the subscription
-- is not confirmed, or the class has not ended; 22023 not a class of the plan
-- (or the plan has no cycle), or cancelled. Idempotent.
-- ------------------------------------------------------------
create function public.admin_mark_absence(p_plan_id uuid, p_class_date date, p_starts_at time)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_status text;
  v_cycle uuid;
  v_course uuid;
  v_ends time;
begin
  if not private.is_admin () then
    raise exception 'admin role required' using errcode = '42501';
  end if;
  select s.status, p.cycle_id, p.course_id into v_status, v_cycle, v_course
  from public.subscription_plans p
  join public.subscriptions s on s.id = p.subscription_id
  where p.id = p_plan_id
  for update of p;
  if not found then
    raise exception 'no plan has this id' using errcode = 'P0002';
  end if;
  if v_status <> 'confirmed' then
    raise exception 'only a confirmed subscription has absences' using errcode = '23514';
  end if;
  select c.ends_at into v_ends
  from public.subscription_plans p
  cross join lateral private.plan_classes (p.cycle_id, p.first_class, p.class_count) c
  where p.id = p_plan_id and c.class_date = p_class_date and c.starts_at = p_starts_at;
  if v_cycle is null or not found then
    raise exception 'this is not a class of the plan' using errcode = '22023';
  end if;
  if private.class_cancelled (v_course, p_class_date, p_starts_at) then
    raise exception 'the class was cancelled' using errcode = '22023';
  end if;
  if not private.class_ended (p_class_date, v_ends, now()) then
    raise exception 'the class has not ended' using errcode = '23514';
  end if;
  insert into public.class_absences (plan_id, class_date, starts_at, created_by)
  values (p_plan_id, p_class_date, p_starts_at, auth.uid ())
  on conflict do nothing;
end;
$$;

-- admin_clear_absence: 42501 not admin; 23503 the absence has a make-up;
-- P0002 no such absence.
create function public.admin_clear_absence(p_plan_id uuid, p_class_date date, p_starts_at time)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.is_admin () then
    raise exception 'admin role required' using errcode = '42501';
  end if;
  if exists (
    select 1 from public.makeups m
    where m.plan_id = p_plan_id and m.missed_date = p_class_date and m.missed_starts_at = p_starts_at
  ) then
    raise exception 'the absence has a make-up' using errcode = '23503';
  end if;
  delete from public.class_absences a
  where a.plan_id = p_plan_id and a.class_date = p_class_date and a.starts_at = p_starts_at;
  if not found then
    raise exception 'no absence for this class' using errcode = 'P0002';
  end if;
end;
$$;

-- admin_record_makeup: 42501 not admin; P0002 no plan; 23514 not confirmed,
-- a full plan, or the plan already has 2 make-ups; 22023 no absence for the
-- missed class, or the make-up class is not another class of the plan's cycle
-- (or is cancelled); 23505 the absence already has a make-up, or the make-up
-- class is already used by this plan. A future make-up date is allowed.
create function public.admin_record_makeup(
  p_plan_id uuid,
  p_missed_date date,
  p_missed_starts_at time,
  p_makeup_date date,
  p_makeup_starts_at time
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_status text;
  v_cycle uuid;
  v_course uuid;
  v_first date;
  v_id uuid;
begin
  if not private.is_admin () then
    raise exception 'admin role required' using errcode = '42501';
  end if;
  select s.status, p.cycle_id, p.course_id, p.first_class into v_status, v_cycle, v_course, v_first
  from public.subscription_plans p
  join public.subscriptions s on s.id = p.subscription_id
  where p.id = p_plan_id
  for update of p;
  if not found then
    raise exception 'no plan has this id' using errcode = 'P0002';
  end if;
  if v_status <> 'confirmed' then
    raise exception 'only a confirmed subscription has make-ups' using errcode = '23514';
  end if;
  if v_first is null then
    raise exception 'a full plan has no make-ups' using errcode = '23514';
  end if;
  if not exists (
    select 1 from public.class_absences a
    where a.plan_id = p_plan_id and a.class_date = p_missed_date and a.starts_at = p_missed_starts_at
  ) then
    raise exception 'the missed class has no absence' using errcode = '22023';
  end if;
  if exists (
    select 1 from public.makeups m
    where m.plan_id = p_plan_id and m.missed_date = p_missed_date and m.missed_starts_at = p_missed_starts_at
  ) then
    raise exception 'the absence already has a make-up' using errcode = '23505';
  end if;
  if (select count(*) from public.makeups m where m.plan_id = p_plan_id) >= 2 then
    raise exception 'a plan has at most 2 make-ups' using errcode = '23514';
  end if;
  if not exists (
       select 1 from private.cycle_classes (v_cycle) c
       where c.class_date = p_makeup_date and c.starts_at = p_makeup_starts_at
     )
     or private.plan_has_class (p_plan_id, p_makeup_date, p_makeup_starts_at)
     or private.class_cancelled (v_course, p_makeup_date, p_makeup_starts_at) then
    raise exception 'the make-up must be another class of the cycle, not cancelled' using errcode = '22023';
  end if;
  if exists (
    select 1 from public.makeups m
    where m.plan_id = p_plan_id and m.makeup_date = p_makeup_date and m.makeup_starts_at = p_makeup_starts_at
  ) then
    raise exception 'the plan already uses this class as a make-up' using errcode = '23505';
  end if;
  insert into public.makeups (plan_id, missed_date, missed_starts_at, makeup_date, makeup_starts_at, created_by)
  values (p_plan_id, p_missed_date, p_missed_starts_at, p_makeup_date, p_makeup_starts_at, auth.uid ())
  returning id into v_id;
  return v_id;
end;
$$;

-- admin_remove_makeup: 42501 not admin; P0002 no such make-up. The plan row is
-- locked first, as admin_record_makeup does, so the two serialize. No rule is
-- re-checked: a make-up whose class later became a holiday or was cancelled
-- can still be removed.
create function public.admin_remove_makeup(p_makeup_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_plan uuid;
begin
  if not private.is_admin () then
    raise exception 'admin role required' using errcode = '42501';
  end if;
  select m.plan_id into v_plan from public.makeups m where m.id = p_makeup_id;
  if not found then
    raise exception 'no make-up has this id' using errcode = 'P0002';
  end if;
  perform 1 from public.subscription_plans p where p.id = v_plan for update;
  delete from public.makeups m where m.id = p_makeup_id;
  if not found then
    raise exception 'no make-up has this id' using errcode = 'P0002';
  end if;
end;
$$;

-- ------------------------------------------------------------
-- Reads for the admin and a course's linked teacher. Names only: person_id
-- is the admin's alone. The name is private.people_directory's full_name, as
-- the admin's people screens show it.
-- ------------------------------------------------------------
create function public.class_roster(p_course_id uuid, p_class_date date, p_starts_at time)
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
  return query
  with d as (select x.id, x.full_name from private.people_directory () x)
  select r.*
  from (
    select
      'enrolled'::text,
      case when v_admin then p.id end,
      case when v_admin then s.person_id end,
      private.roster_name (v_admin, d.full_name, pe.profile_id, pe.first_name, pe.last_name, pr.full_name),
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
    left join d on d.id = s.person_id
    left join public.people pe on pe.id = s.person_id
    left join public.profiles pr on pr.id = pe.profile_id
    where p.course_id = p_course_id and private.plan_has_class (p.id, p_class_date, p_starts_at)
    union all
    select
      'makeup'::text,
      case when v_admin then p.id end,
      case when v_admin then s.person_id end,
      private.roster_name (v_admin, d.full_name, pe.profile_id, pe.first_name, pe.last_name, pr.full_name),
      case when v_admin then 'partial' end,
      case when v_admin then p.class_count end,
      false,
      m.missed_date,
      m.missed_starts_at
    from public.makeups m
    join public.subscription_plans p on p.id = m.plan_id
    join public.subscriptions s on s.id = p.subscription_id and s.status = 'confirmed'
    left join d on d.id = s.person_id
    left join public.people pe on pe.id = s.person_id
    left join public.profiles pr on pr.id = pe.profile_id
    where p.course_id = p_course_id and m.makeup_date = p_class_date and m.makeup_starts_at = p_starts_at
  ) as r (kind, plan_id, person_id, display_name, plan_kind, plan_class_count, absent, missed_date, missed_starts_at)
  order by r.kind, r.display_name, r.person_id;
end;
$$;

create function public.class_summaries(p_from date, p_to date)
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
  join public.course_cycles cc on cc.course_id = c.id
  cross join lateral private.cycle_classes (cc.id) k
  where (v_admin or c.teacher_id = v_teacher)
    and k.class_date between p_from and p_to
    and not private.class_cancelled (c.id, k.class_date, k.starts_at)
  order by k.class_date, k.starts_at, c.id;
end;
$$;

revoke execute on function public.admin_mark_absence (uuid, date, time) from public, anon, authenticated;
revoke execute on function public.admin_clear_absence (uuid, date, time) from public, anon, authenticated;
revoke execute on function public.admin_record_makeup (uuid, date, time, date, time) from public, anon, authenticated;
revoke execute on function public.admin_remove_makeup (uuid) from public, anon, authenticated;
revoke execute on function public.class_roster (uuid, date, time) from public, anon, authenticated;
revoke execute on function public.class_summaries (date, date) from public, anon, authenticated;
grant execute on function public.admin_mark_absence (uuid, date, time) to authenticated;
grant execute on function public.admin_clear_absence (uuid, date, time) to authenticated;
grant execute on function public.admin_record_makeup (uuid, date, time, date, time) to authenticated;
grant execute on function public.admin_remove_makeup (uuid) to authenticated;
grant execute on function public.class_roster (uuid, date, time) to authenticated;
grant execute on function public.class_summaries (date, date) to authenticated;

-- ------------------------------------------------------------
-- Retention. A person's absences and make-ups count as their activity, and a
-- linked teacher's account is never dormant.
-- ------------------------------------------------------------
create or replace function private.person_subscription_activity(p_person_id uuid)
returns timestamptz
language sql
stable
set search_path = ''
as $$
  select greatest(
    (
      select max(greatest(s.created_at, s.decided_at, x.paid_on::timestamptz, x.created_at))
      from public.subscriptions s
      left join public.subscription_payments x on x.subscription_id = s.id
      where s.person_id = p_person_id
    ),
    (
      select max(a.created_at)
      from public.class_absences a
      join public.subscription_plans p on p.id = a.plan_id
      join public.subscriptions s on s.id = p.subscription_id
      where s.person_id = p_person_id
    ),
    (
      select max(m.created_at)
      from public.makeups m
      join public.subscription_plans p on p.id = m.plan_id
      join public.subscriptions s on s.id = p.subscription_id
      where s.person_id = p_person_id
    )
  );
$$;

create or replace function private.purge_dormant_accounts()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
  v_count integer := 0;
begin
  for v_id in
    select u.id
    from auth.users u
    left join auth.sessions s on s.user_id = u.id
    left join public.paid_periods pp on pp.member_id = u.id
    where not exists (select 1 from public.teacher_accounts ta where ta.profile_id = u.id)
    group by u.id, u.created_at, u.last_sign_in_at
    having greatest(
      u.created_at,
      u.last_sign_in_at,
      max(s.refreshed_at)::timestamptz,
      max(pp.ends_on)::timestamptz,
      max(pp.created_at),
      private.person_subscription_activity ((select pe.id from public.people pe where pe.profile_id = u.id))
    ) < now() - interval '2 years'
  loop
    v_count := v_count + private.delete_account (v_id);
  end loop;

  raise log 'purge_dormant_accounts deleted % account(s)', v_count;

  return v_count;
end;
$$;

-- ------------------------------------------------------------
-- Contract:
--   class_absences(plan_id, class_date, starts_at, created_at, created_by) and
--   makeups(plan_id, missed_*, makeup_*, created_at, created_by): read by the
--     admin and the plan's member; written only by the RPCs below.
--   public.admin_mark_absence (p_plan_id uuid, p_class_date date, p_starts_at time) void
--   public.admin_clear_absence (same arguments) void
--   public.admin_record_makeup (p_plan_id uuid, p_missed_date date,
--     p_missed_starts_at time, p_makeup_date date, p_makeup_starts_at time) uuid
--   public.admin_remove_makeup (p_makeup_id uuid) void
--   public.class_roster (p_course_id uuid, p_class_date date, p_starts_at time)
--     returns kind, plan_id, person_id, display_name, plan_kind, plan_class_count,
--     absent, missed_date, missed_starts_at; plan_id, person_id, plan_kind and
--     plan_class_count are the admin's alone (null for a teacher)
--   public.class_summaries (p_from date, p_to date)
--   teacher_accounts: a linked teacher reads their own row.
--   private.purge_dormant_accounts skips a teacher's account;
--   private.person_subscription_activity counts absences and make-ups.
-- ------------------------------------------------------------
