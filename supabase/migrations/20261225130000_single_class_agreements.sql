-- What the academy agrees with each person of a cancelled or postponed single class
-- (odd/tasks/single-class-rental-changes S1-S3, L4 L5): the four agreements of a
-- course class, for a sign-up. Proven by
-- supabase/tests/database/single_class_agreements.test.sql.
--
-- - One agreement per sign-up, whatever the cause; recording again replaces it.
-- - A sign-up with an agreement no longer takes a place: it leaves the counts, the
--   roster and the attendance. Removing the agreement brings it back, even over the
--   places of the class when somebody took the free one meanwhile.
-- - Owed: in a cancelled class, whoever is confirmed with money paid and has no
--   agreement. In a postponed one nobody is owed one; the admin records it for who
--   cannot go.
-- - private.record_agreement also takes a replaced class, whose public function
--   comes in 20261225150000_replacement_agreements.sql.
--
-- Database Security Contract for this file:
-- - admin_record_single_class_agreement refuses anyone but private.is_admin ().
-- - A member reads what was agreed for their own sign-ups through
--   my_single_class_signups, never the internal note nor the reason of the change;
--   the policy of cancellation_agreements shows them no row of a sign-up.
-- - The code in production keeps working: admin_record_agreement,
--   admin_record_postponement_agreement, admin_remove_agreement and
--   admin_use_discount keep their signature and what they do; the reads keep their
--   columns, in order, and gain new ones at the end.
-- Errors: 42501 not admin; P0002 no single-class sign-up; 22023 not confirmed, a
-- class neither cancelled nor postponed, or an argument that does not fit the kind;
-- 23503 the compensation it would delete was already used.

-- ------------------------------------------------------------
-- 1. Recording. private.record_agreement
-- (20261221120000_class_postponements.sql) takes the cause by name: p_id is the
-- cancellation, the postponement, the replacement, or the sign-up (with no plan).
-- ------------------------------------------------------------
drop function private.record_agreement (boolean, uuid, uuid, text, jsonb, numeric, text, date, text);

create function private.record_agreement(
  p_cause text,
  p_id uuid,
  p_plan_id uuid,
  p_kind text,
  p_compensation jsonb,
  p_amount numeric,
  p_method text,
  p_refunded_on date,
  p_note text
)
returns uuid
language plpgsql
set search_path = ''
as $$
declare
  v_course uuid;
  v_date date;
  v_starts time;
  v_plan_course uuid;
  v_cycle uuid;
  v_first date;
  v_status text;
  v_person uuid;
  v_old uuid;
  v_start date;
  v_end date;
  v_last date;
  v_signup boolean := p_cause = 'signup';
  v_note text := nullif(private.trim_text (p_note), '');
  v_sub uuid;
  v_changed boolean;
  v_id uuid;
begin
  if not private.is_admin () then
    raise exception 'admin role required' using errcode = '42501';
  end if;
  -- For share: the class cannot be restored, moved or lose its record meanwhile.
  if p_cause = 'postponement' then
    select m.course_id, m.date into v_course, v_date
    from public.class_postponements m where m.id = p_id
    for share;
  elsif p_cause = 'cancellation' then
    select cc.course_id, cc.date into v_course, v_date
    from public.class_cancellations cc where cc.id = p_id
    for share;
  elsif p_cause = 'replacement' then
    select r.course_id, r.date, r.starts_at into v_course, v_date, v_starts
    from public.class_replacements r where r.id = p_id
    for share;
  else
    select c.cancelled_at is not null
        or exists (select 1 from public.single_class_postponements x where x.single_class_id = c.id)
    into v_changed
    from public.single_classes c
    where c.id = (select s.single_class_id from public.subscriptions s where s.id = p_id)
    for share;
  end if;
  if not found then
    raise exception 'no % has this id', p_cause using errcode = 'P0002';
  end if;
  if v_signup then
    select s.status, s.person_id into v_status, v_person
    from public.subscriptions s where s.id = p_id
    for update;
  else
    select p.course_id, p.cycle_id, p.first_class, s.status, s.person_id
    into v_plan_course, v_cycle, v_first, v_status, v_person
    from public.subscription_plans p
    join public.subscriptions s on s.id = p.subscription_id
    where p.id = p_plan_id
    for update of p;
    if not found then
      raise exception 'no plan has this id' using errcode = 'P0002';
    end if;
  end if;
  if v_status <> 'confirmed' then
    raise exception 'only a confirmed subscription has agreements' using errcode = '22023';
  end if;
  if v_signup and not v_changed then
    raise exception 'the class was neither cancelled nor postponed' using errcode = '22023';
  end if;
  if v_plan_course <> v_course then
    raise exception 'the plan is not of the % class''s course',
        case p_cause when 'postponement' then 'postponed' when 'cancellation' then 'cancelled' else 'replaced' end
      using errcode = '22023';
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
  where case p_cause
      when 'signup' then a.signup_id = p_id
      when 'postponement' then a.postponement_id = p_id and a.plan_id = p_plan_id
      when 'replacement' then a.replacement_id = p_id and a.plan_id = p_plan_id
      else a.cancellation_id = p_id and a.plan_id = p_plan_id
    end
  returning a.compensation_id into v_old;
  if v_old is not null then
    perform private.delete_compensation (v_old);
  end if;

  if p_cause = 'cancellation' then
    -- D2: the class is in the plan's cycle, from the plan's first class (the
    -- cycle start for a full plan) to the last class the plan has.
    select cy.starts_on, cy.ends_on into v_start, v_end from public.course_cycles cy where cy.id = v_cycle;
    select max(c.class_date) into v_last from private.plan_classes_of (p_plan_id) c;
    if v_start is null or v_date not between v_start and v_end
       or v_date < coalesce(v_first, v_start) or v_last is null or v_date > v_last then
      raise exception 'the plan is not affected by this cancellation' using errcode = '22023';
    end if;
  elsif p_cause = 'postponement' and not exists (
    select 1 from public.postponement_misses x
    where x.postponement_id = p_id and x.plan_id = p_plan_id
  ) then
    raise exception 'the plan is not affected by this postponement' using errcode = '22023';
  elsif p_cause = 'replacement' and not private.plan_has_class (p_plan_id, v_date, v_starts) then
    raise exception 'the plan does not have the replaced class' using errcode = '22023';
  end if;

  if p_kind in ('makeup', 'compensation') then
    insert into public.subscriptions (person_id, origin, source, status, amount, decided_at, decided_by)
    values (v_person, 'compensation', 'admin', 'confirmed', 0, now(), auth.uid ())
    returning id into v_sub;
    perform private.insert_plans (v_sub, jsonb_build_array(p_compensation));
  end if;

  insert into public.cancellation_agreements (
    cancellation_id, postponement_id, replacement_id, signup_id,
    plan_id, kind, compensation_id, amount, method, refunded_on, created_by
  ) values (
    case when p_cause = 'cancellation' then p_id end, case when p_cause = 'postponement' then p_id end,
    case when p_cause = 'replacement' then p_id end, case when v_signup then p_id end,
    p_plan_id, p_kind, v_sub, p_amount, p_method, p_refunded_on, auth.uid ()
  ) returning id into v_id;
  if v_note is not null then
    insert into public.cancellation_agreement_notes (agreement_id, note) values (v_id, v_note);
  end if;
  return v_id;
end;
$$;

revoke execute on function private.record_agreement (text, uuid, uuid, text, jsonb, numeric, text, date, text)
  from public, anon, authenticated;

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
language sql
security definer
set search_path = ''
as $$
  select private.record_agreement (
    'cancellation', p_cancellation_id, p_plan_id, p_kind, p_compensation, p_amount, p_method, p_refunded_on, p_note
  );
$$;

create or replace function public.admin_record_postponement_agreement(
  p_postponement_id uuid,
  p_plan_id uuid,
  p_kind text,
  p_compensation jsonb default null,
  p_amount numeric default null,
  p_method text default null,
  p_refunded_on date default null,
  p_note text default null
)
returns uuid
language sql
security definer
set search_path = ''
as $$
  select private.record_agreement (
    'postponement', p_postponement_id, p_plan_id, p_kind, p_compensation, p_amount, p_method, p_refunded_on, p_note
  );
$$;

create function public.admin_record_single_class_agreement(
  p_subscription_id uuid,
  p_kind text,
  p_compensation jsonb default null,
  p_amount numeric default null,
  p_method text default null,
  p_refunded_on date default null,
  p_note text default null
)
returns uuid
language sql
security definer
set search_path = ''
as $$
  select private.record_agreement (
    'signup', p_subscription_id, null, p_kind, p_compensation, p_amount, p_method, p_refunded_on, p_note
  );
$$;

revoke execute on function public.admin_record_single_class_agreement (uuid, text, jsonb, numeric, text, date, text)
  from public, anon;
grant execute on function public.admin_record_single_class_agreement (uuid, text, jsonb, numeric, text, date, text)
  to authenticated;

-- admin_use_discount (20261219130000_cancellation_discounts.sql): a sign-up has no
-- course, so its discount goes to the person's next subscription to any course.
create or replace function public.admin_use_discount(p_agreement_id uuid, p_subscription_id uuid)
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
  left join public.subscription_plans p on p.id = a.plan_id
  join public.subscriptions s on s.id = coalesce(p.subscription_id, a.signup_id)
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
    select 1 from public.subscription_plans p
    where p.subscription_id = p_subscription_id and p.course_id = coalesce(v_course, p.course_id)
  ) then
    raise exception 'the subscription has no plan of the course' using errcode = '23503';
  end if;
  update public.cancellation_agreements a set discount_used_by = p_subscription_id where a.id = p_agreement_id;
end;
$$;

-- ------------------------------------------------------------
-- 2. Places: a sign-up with an agreement is out (every count, the roster, the web's
-- places left and the duplicate check read this view).
-- ------------------------------------------------------------
create or replace view private.live_single_signups as
select s.id, s.person_id, s.single_class_id, s.status
from public.subscriptions s
where s.single_class_id is not null
  and (s.status = 'confirmed' or (s.status = 'pending' and s.expires_at > now ()))
  and not exists (select 1 from public.cancellation_agreements a where a.signup_id = s.id);

-- ------------------------------------------------------------
-- 3. The admin's reads. The list and the detail return the same row, defined once.
-- ------------------------------------------------------------
create function private.paid_total(p_subscription_id uuid)
returns numeric
language sql
stable
set search_path = ''
as $$
  select coalesce(sum(p.amount), 0)::numeric
  from public.subscription_payments p
  where p.subscription_id = p_subscription_id;
$$;

revoke execute on function private.paid_total (uuid) from public, anon, authenticated;

create view private.single_class_rows as
select s.id, s.name, g.name as genre_name, t.name as teacher_name, s.day, s.starts_at, s.ends_at,
  s.price::numeric as price, s.places,
  k.confirmed + k.pending as taken, k.confirmed, k.pending, s.genre_id, s.teacher_id,
  k.confirmed - (
    select count(*)::int
    from public.single_class_absences a
    join private.live_single_signups x on x.id = a.subscription_id
    where x.single_class_id = s.id and x.status = 'confirmed'
  ) as attended,
  s.cancelled_at,
  case when s.cancelled_at is not null then
    (select jsonb_build_object('party', r.party, 'label', r.label, 'detail', s.cancel_detail)
     from public.class_change_reasons r where r.id = s.cancel_reason_id)
  end as cancel_reason,
  -- Oldest first: the first one is where the class was at the start.
  coalesce((
    select jsonb_agg(jsonb_build_object(
      'day', p.old_day, 'starts_at', p.old_starts_at, 'ends_at', p.old_ends_at,
      'reason', jsonb_build_object('party', r.party, 'label', r.label, 'detail', p.detail)
    ) order by p.created_at, p.id)
    from public.single_class_postponements p
    join public.class_change_reasons r on r.id = p.reason_id
    where p.single_class_id = s.id
  ), '[]'::jsonb) as postponements,
  case when s.cancelled_at is null then 0 else (
    select count(*)::int
    from private.live_single_signups x
    where x.single_class_id = s.id and x.status = 'confirmed' and private.paid_total (x.id) > 0
  ) end as owed
from public.single_classes s
join public.genres g on g.id = s.genre_id
join public.teachers t on t.id = s.teacher_id
cross join lateral private.single_class_counts (s.id) k;

revoke all on private.single_class_rows from public, anon, authenticated;

drop function public.admin_list_single_classes (text);
drop function public.admin_get_single_class (uuid);
drop function public.admin_single_class_signups (uuid);

create function public.admin_list_single_classes(p_view text)
returns table (
  id uuid, name text, genre_name text, teacher_name text, day date,
  starts_at time, ends_at time, price numeric, places int,
  taken int, confirmed int, pending int,
  genre_id text, teacher_id text, attended int,
  cancelled_at timestamptz, cancel_reason jsonb, postponements jsonb, owed int
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not private.is_admin () then
    raise exception 'admin role required' using errcode = '42501';
  end if;
  if p_view not in ('upcoming', 'past') or p_view is null then
    raise exception 'the view must be upcoming or past' using errcode = '22023';
  end if;
  return query
  select s.*
  from private.single_class_rows s
  where ((s.day + s.ends_at) at time zone 'America/Lima' <= now ()) = (p_view = 'past')
  order by
    case when p_view = 'upcoming' then s.day end asc, case when p_view = 'upcoming' then s.starts_at end asc,
    case when p_view = 'past' then s.day end desc, case when p_view = 'past' then s.starts_at end desc;
end;
$$;

create function public.admin_get_single_class(p_id uuid)
returns table (
  id uuid, name text, genre_name text, teacher_name text, day date,
  starts_at time, ends_at time, price numeric, places int,
  taken int, confirmed int, pending int,
  genre_id text, teacher_id text, attended int,
  cancelled_at timestamptz, cancel_reason jsonb, postponements jsonb, owed int
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not private.is_admin () then
    raise exception 'admin role required' using errcode = '42501';
  end if;
  return query
  select s.*
  from private.single_class_rows s
  where s.id = p_id;
  if not found then
    raise exception 'no single class has this id' using errcode = 'P0002';
  end if;
end;
$$;

-- With what each one paid.
create function public.admin_single_class_signups(p_class_id uuid)
returns table (
  subscription_id uuid, person_id uuid, full_name text, has_account boolean, contact text, kind text,
  status text, possible_duplicate boolean, absent boolean,
  amount numeric, created_at timestamptz, paid numeric
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not private.is_admin () then
    raise exception 'admin role required' using errcode = '42501';
  end if;
  if not exists (select 1 from public.single_classes c where c.id = p_class_id) then
    raise exception 'no single class has this id' using errcode = 'P0002';
  end if;
  return query
  select
    s.id,
    s.person_id,
    d.full_name,
    d.account_id is not null,
    coalesce(d.email, d.phone),
    case when d.email is not null then 'email' when d.phone is not null then 'phone' end,
    case when s.status = 'pending' and s.expires_at <= now () then 'expired' else s.status end,
    s.person_id in (
      select private.possible_duplicates (
        array(select x.person_id from public.subscriptions x where x.single_class_id = p_class_id)
      )
    ),
    exists (select 1 from public.single_class_absences a where a.subscription_id = s.id),
    s.amount::numeric,
    s.created_at,
    private.paid_total (s.id)
  from public.subscriptions s
  left join private.people_directory () d on d.id = s.person_id
  where s.single_class_id = p_class_id
  order by s.created_at, s.id;
end;
$$;

revoke execute on function public.admin_list_single_classes (text) from public, anon;
revoke execute on function public.admin_get_single_class (uuid) from public, anon;
revoke execute on function public.admin_single_class_signups (uuid) from public, anon;
grant execute on function public.admin_list_single_classes (text) to authenticated;
grant execute on function public.admin_get_single_class (uuid) to authenticated;
grant execute on function public.admin_single_class_signups (uuid) to authenticated;

-- ------------------------------------------------------------
-- 4. A member's own sign-ups, with what changed and what was agreed.
-- ------------------------------------------------------------
drop function public.my_single_class_signups ();

create function public.my_single_class_signups()
returns table (
  subscription_id uuid, single_class_id uuid, name text, day date, starts_at time, ends_at time,
  teacher_name text, status text, amount numeric, expires_at timestamptz,
  cancelled boolean, moved_from_day date, moved_from_starts_at time, moved_from_ends_at time, paid numeric,
  agreement_kind text, agreement_amount numeric, agreement_method text, agreement_refunded_on date
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if auth.uid () is null then
    raise exception 'no authenticated user' using errcode = '42501';
  end if;
  return query
  select s.id, c.id, c.name, c.day, c.starts_at, c.ends_at, t.name, s.status, s.amount::numeric, s.expires_at,
    c.cancelled_at is not null, o.old_day, o.old_starts_at, o.old_ends_at, private.paid_total (s.id),
    a.kind, a.amount::numeric, a.method, a.refunded_on
  from public.subscriptions s
  join public.people pe on pe.id = s.person_id and pe.profile_id = auth.uid ()
  join public.single_classes c on c.id = s.single_class_id
  join public.teachers t on t.id = c.teacher_id
  left join private.single_class_origins o on o.single_class_id = c.id
  left join public.cancellation_agreements a on a.signup_id = s.id
  order by c.day desc, c.starts_at desc, s.id;
end;
$$;

revoke execute on function public.my_single_class_signups () from public, anon;
grant execute on function public.my_single_class_signups () to authenticated;
