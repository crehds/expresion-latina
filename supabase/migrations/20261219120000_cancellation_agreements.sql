-- Cancellation agreements (odd/tasks/cancellation-agreements T2, S3 S4 S6 D1-D4).
-- When the academy cancels a class of a course:
-- - A partial plan that has room shifts by itself (D1): it skips the cancelled
--   class and ends one class later. private.plan_classes_of(plan) is "this
--   plan's classes" from now on; plan_has_class and admin_mark_absence use it.
--   private.plan_classes (the raw rule) stays: plan validation at creation
--   (check_plan) is about the cycle, never about cancellations.
-- - Every other affected plan gets one agreement the admin records (D3): a
--   make-up (one class, any course), a S/ 0 compensation, a discount, or a
--   refund. A make-up and a compensation are subscriptions of origin
--   'compensation' (amount 0, confirmed, source admin). An agreement for a pair
--   (cancellation, plan) also stops the shift of that class.
-- - Writes go only through the RPCs. The admin reads agreements and notes; a
--   member reads the agreements of their own plans (to compute D1), no notes.
-- Errors: 42501 not admin; P0002 unknown cancellation, plan or agreement;
-- 22023 the plan is not affected, its subscription is not confirmed, its course
-- is not the cancellation's, or an argument does not fit the kind; 23503
-- restoring a cancelled class that has agreements.

-- ------------------------------------------------------------
-- Tables
-- ------------------------------------------------------------
alter table public.subscriptions drop constraint subscriptions_origin_check;
alter table public.subscriptions
  add constraint subscriptions_origin_check check (origin in ('course', 'package', 'custom', 'single', 'compensation'));

create table public.cancellation_agreements (
  id uuid primary key default gen_random_uuid (),
  cancellation_id uuid not null references public.class_cancellations (id) on delete restrict,
  plan_id uuid not null references public.subscription_plans (id) on delete cascade,
  kind text not null check (kind in ('makeup', 'compensation', 'discount', 'refund')),
  compensation_id uuid references public.subscriptions (id) on delete restrict,
  amount numeric(10, 2) check (amount > 0),
  method text check (method in ('cash', 'qr', 'transfer', 'card')),
  refunded_on date,
  discount_used_by uuid references public.subscriptions (id) on delete set null,
  created_at timestamptz not null default now (),
  created_by uuid references public.profiles (id) on delete set null,
  constraint cancellation_agreements_pair unique (cancellation_id, plan_id),
  constraint cancellation_agreements_kind check (
    (kind in ('makeup', 'compensation')
      and compensation_id is not null and amount is null and method is null and refunded_on is null
      and discount_used_by is null)
    or (kind = 'discount'
      and amount is not null and compensation_id is null and method is null and refunded_on is null)
    or (kind = 'refund'
      and amount is not null and method is not null and refunded_on is not null and compensation_id is null
      and discount_used_by is null)
  )
);

create index cancellation_agreements_plan_id_idx on public.cancellation_agreements (plan_id);
create index cancellation_agreements_compensation_id_idx on public.cancellation_agreements (compensation_id);
create index cancellation_agreements_discount_used_by_idx on public.cancellation_agreements (discount_used_by);

create table public.cancellation_agreement_notes (
  agreement_id uuid primary key references public.cancellation_agreements (id) on delete cascade,
  note text not null check (char_length(note) between 1 and 500)
);

-- ------------------------------------------------------------
-- Privileges and policies: reads only; writes go through the RPCs.
-- ------------------------------------------------------------
alter table public.cancellation_agreements enable row level security;
alter table public.cancellation_agreement_notes enable row level security;

revoke all on public.cancellation_agreements from public, anon, authenticated;
revoke all on public.cancellation_agreement_notes from public, anon, authenticated;
grant select on public.cancellation_agreements to authenticated;
grant select on public.cancellation_agreement_notes to authenticated;

create policy cancellation_agreements_select on public.cancellation_agreements for select to authenticated
using (
  (select private.is_admin ())
  or plan_id in (
    select p.id from public.subscription_plans p
    join public.subscriptions s on s.id = p.subscription_id
    join public.people pe on pe.id = s.person_id
    where pe.profile_id = (select auth.uid ())
  )
);
create policy cancellation_agreement_notes_admin_select on public.cancellation_agreement_notes for select to authenticated
using ((select private.is_admin ()));

-- ------------------------------------------------------------
-- D1: the classes of one plan, with the shift. A full plan has every class of
-- its cycle. A partial plan walks the cycle from its first class; room = the
-- classes from there minus its class_count; a class of its course that is
-- cancelled, with no agreement for this plan, is skipped while room is left
-- (each skip spends one); it stops at class_count. The earlier date shifts
-- first when two cancellations compete for the room.
-- ------------------------------------------------------------
create function private.plan_classes_of(p_plan_id uuid)
returns table (class_date date, starts_at time, ends_at time)
language sql
stable
set search_path = ''
as $$
  with k as (
    select
      c.class_date, c.starts_at, c.ends_at, p.first_class, p.class_count,
      p.first_class is not null and exists (
        select 1 from public.class_cancellations cc
        where cc.course_id = p.course_id and cc.date = c.class_date and cc.starts_at = c.starts_at
          and not exists (
            select 1 from public.cancellation_agreements ag
            where ag.cancellation_id = cc.id and ag.plan_id = p.id
          )
      ) as skippable
    from public.subscription_plans p
    cross join lateral private.cycle_classes (p.cycle_id) c
    where p.id = p_plan_id and (p.first_class is null or c.class_date >= p.first_class)
  ),
  r as (
    select
      k.*,
      count(*) filter (where k.skippable) over (order by k.class_date, k.starts_at) as skips,
      count(*) over () - k.class_count as room
    from k
  ),
  kept as (
    select r.*, row_number() over (order by r.class_date, r.starts_at) as n
    from r
    where not (r.skippable and r.skips <= r.room)
  )
  select kept.class_date, kept.starts_at, kept.ends_at
  from kept
  where kept.first_class is null or kept.n <= kept.class_count
  order by kept.class_date, kept.starts_at;
$$;

revoke execute on function private.plan_classes_of (uuid) from public, anon, authenticated;

-- "This plan's classes" now means plan_classes_of, same signature.
create or replace function private.plan_has_class(p_plan_id uuid, p_class_date date, p_starts_at time)
returns boolean
language sql
stable
set search_path = ''
as $$
  select exists (
    select 1
    from private.plan_classes_of (p_plan_id) c
    where c.class_date = p_class_date and c.starts_at = p_starts_at
  );
$$;

-- admin_mark_absence: as before (20261208120000), but the class must be one of
-- plan_classes_of.
create or replace function public.admin_mark_absence(p_plan_id uuid, p_class_date date, p_starts_at time)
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
  from private.plan_classes_of (p_plan_id) c
  where c.class_date = p_class_date and c.starts_at = p_starts_at;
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

-- ------------------------------------------------------------
-- admin_record_agreement: one agreement for (cancellation, plan), replacing an
-- earlier one (and deleting its compensation subscription). p_compensation is
-- one plan as private.insert_plans reads it ({cycle_id, first_class,
-- class_count}); a make-up is a partial plan of exactly one class.
-- ------------------------------------------------------------
create function public.admin_record_agreement(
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
create function public.admin_remove_agreement(p_agreement_id uuid)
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
    delete from public.subscriptions s where s.id = v_comp;
  end if;
end;
$$;

revoke execute on function public.admin_mark_absence (uuid, date, time) from public, anon, authenticated;
revoke execute on function public.admin_record_agreement (uuid, uuid, text, jsonb, numeric, text, date, text)
  from public, anon, authenticated;
revoke execute on function public.admin_remove_agreement (uuid) from public, anon, authenticated;
grant execute on function public.admin_mark_absence (uuid, date, time) to authenticated;
grant execute on function public.admin_record_agreement (uuid, uuid, text, jsonb, numeric, text, date, text)
  to authenticated;
grant execute on function public.admin_remove_agreement (uuid) to authenticated;
