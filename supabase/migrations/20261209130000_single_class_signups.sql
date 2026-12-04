-- Sign-ups to the academy's single classes (business model delivery 5,
-- odd/tasks/business-model-d5-single-classes S2 S3 S4 S5 S6 S10 S11 S12,
-- D3-D6 D8): a single-class sign-up is a subscription with origin 'single'
-- (no plan rows), places taken, the web and member sign-ups, the possible
-- duplicate, the admin's list of a class's sign-ups, attendance, the roster
-- and the teacher's classes. Proven by
-- supabase/tests/database/single_class_signups.test.sql.
--
-- Database Security Contract for this file:
-- - web_sign_up_single_class is EXECUTE for service_role only (the Edge
--   Function that checks the bot challenge calls it): anon and members cannot
--   write an unverified public sign-up.
-- - request_single_class, my_single_class_signups: authenticated; they act on
--   the caller's own person only.
-- - admin_* functions refuse anyone but private.is_admin () with 42501.
-- - single_class_roster and my_single_classes: the admin, or the teacher
--   account of the class's teacher; the roster returns names and the absent
--   flag only (no contact, payment or status).
-- - terms_versions and single_class_absences: RLS on, every client privilege
--   revoked; written and read through the functions only.
-- - The public view single_class_offers shows places left, never who signed up.

-- ------------------------------------------------------------
-- 1. Terms versions and the subscription columns.
-- ------------------------------------------------------------
create table public.terms_versions (
  version text primary key,
  published_at timestamptz not null default now ()
);
alter table public.terms_versions enable row level security;
revoke all on public.terms_versions from public, anon, authenticated;
insert into public.terms_versions (version) values ('2026-12-04');

-- The new privacy notice version; its text comes with the public pages.
insert into public.privacy_notice_versions (version) values ('2026-12-04');

alter table public.subscriptions drop constraint subscriptions_origin_check;
alter table public.subscriptions
  add constraint subscriptions_origin_check check (origin in ('course', 'package', 'custom', 'single')),
  add column single_class_id uuid references public.single_classes (id) on delete restrict,
  add column privacy_version text references public.privacy_notice_versions (version),
  add column terms_version text references public.terms_versions (version),
  add column accepted_at timestamptz,
  add constraint subscriptions_single_origin check ((origin = 'single') = (single_class_id is not null));

create index subscriptions_single_class_id_idx on public.subscriptions (single_class_id);
-- One live sign-up per person per class. An expired pending one cannot clash:
-- its class has ended, so nobody signs up again.
create unique index subscriptions_one_live_single on public.subscriptions (person_id, single_class_id)
where single_class_id is not null and status in ('pending', 'confirmed');

-- ------------------------------------------------------------
-- 2. Places. A sign-up takes a place while confirmed, or pending and not
-- expired; rejected, cancelled and expired ones free it.
-- ------------------------------------------------------------
-- The one definition of a sign-up that takes a place ("live"): confirmed, or
-- pending and not expired (the rule of private.subscription_expired, written
-- inline because the public view reads this one too and a function in a view is
-- checked against the caller). The counts, the view, the dedupe and the roster
-- all read it.
create view private.live_single_signups as
select s.id, s.person_id, s.single_class_id, s.status
from public.subscriptions s
where s.single_class_id is not null
  and (s.status = 'confirmed' or (s.status = 'pending' and s.expires_at > now ()));

revoke all on private.live_single_signups from public, anon, authenticated;

create function private.single_class_counts(p_class_id uuid)
returns table (confirmed integer, pending integer)
language sql
stable
set search_path = ''
as $$
  select
    (count(*) filter (where l.status = 'confirmed'))::integer,
    (count(*) filter (where l.status = 'pending'))::integer
  from private.live_single_signups l
  where l.single_class_id = p_class_id;
$$;

revoke execute on function private.single_class_counts (uuid) from public, anon, authenticated;

-- One normalization of an email for every comparison (the people table keeps
-- guests' emails lowercase, an account's email is whatever auth holds).
create function private.email_key(p_email text)
returns text
language sql
immutable
set search_path = ''
as $$
  select lower(btrim(p_email));
$$;

revoke execute on function private.email_key (text) from public, anon, authenticated;

-- Guests whose normalized email or phone equals another person's (a guest's or
-- an account's): computed, never stored (D5). p_ids limits it to those people
-- (null = everyone).
create function private.possible_duplicates(p_ids uuid[] default null)
returns setof uuid
language sql
stable
set search_path = ''
as $$
  select g.id
  from public.people g
  where g.profile_id is null
    and (p_ids is null or g.id = any (p_ids))
    and exists (
      select 1
      from public.people o
      left join auth.users u on u.id = o.profile_id
      where o.id <> g.id
        and (
          (g.email is not null and g.email = private.email_key (coalesce(u.email::text, o.email)))
          or (g.phone is not null and g.phone = o.phone)
        )
    );
$$;

revoke execute on function private.possible_duplicates (uuid[]) from public, anon, authenticated;

-- The view: places_left = places - taken, never below zero, from the same
-- live sign-ups as every other count.
create or replace view public.single_class_offers
with (security_barrier = true) as
select s.id, s.name, s.genre_id, s.teacher_id, s.day, s.starts_at, s.ends_at, s.price, s.places,
  greatest(
    s.places - (
      select count(*)::integer from private.live_single_signups x where x.single_class_id = s.id
    ),
    0
  ) as places_left
from public.single_classes s
where (s.day + s.ends_at) at time zone 'America/Lima' > now ();

-- ------------------------------------------------------------
-- 3. The admin's class RPCs: places cannot go below what is taken, a moved
-- class moves its sign-ups' expiry, and reads count the sign-ups.
-- ------------------------------------------------------------
create or replace function public.admin_save_single_class(
  p_id uuid default null,
  p_name text default null,
  p_genre_id text default null,
  p_teacher_id text default null,
  p_day date default null,
  p_starts_at time default null,
  p_ends_at time default null,
  p_price numeric default null,
  p_places int default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_name text := private.trim_text (coalesce(p_name, ''));
  v_id uuid;
  v_ended boolean;
begin
  if not private.is_admin () then
    raise exception 'admin role required' using errcode = '42501';
  end if;
  if char_length(v_name) not between 1 and 120 then
    raise exception 'the name must be between 1 and 120 characters' using errcode = '22023';
  end if;
  if p_day is null or p_starts_at is null or p_ends_at is null then
    raise exception 'the day and the hours are required' using errcode = '22023';
  end if;
  if p_ends_at <= p_starts_at then
    raise exception 'a class must end after it starts' using errcode = '22023';
  end if;
  if p_price is null or p_price <= 0 then
    raise exception 'the price must be above zero' using errcode = '22023';
  end if;
  if p_places is null or p_places < 1 then
    raise exception 'a class has at least one place' using errcode = '22023';
  end if;
  if not exists (select 1 from public.genres g where g.id = p_genre_id) then
    raise exception 'no genre has this id' using errcode = '22023';
  end if;
  if not exists (select 1 from public.teachers t where t.id = p_teacher_id) then
    raise exception 'no teacher has this id' using errcode = '22023';
  end if;

  if p_id is null then
    insert into public.single_classes (name, genre_id, teacher_id, day, starts_at, ends_at, price, places, created_by)
    values (v_name, p_genre_id, p_teacher_id, p_day, p_starts_at, p_ends_at, p_price, p_places, auth.uid ())
    returning single_classes.id into v_id;
  else
    select (s.day + s.ends_at) at time zone 'America/Lima' <= now ()
    into v_ended
    from public.single_classes s
    where s.id = p_id
    for update;
    if not found then
      raise exception 'no single class has this id' using errcode = 'P0002';
    end if;
    if v_ended then
      raise exception 'an ended class cannot be edited' using errcode = '23514';
    end if;
    if p_places < (select c.confirmed + c.pending from private.single_class_counts (p_id) c) then
      raise exception 'the places cannot go below the sign-ups taken' using errcode = '23514';
    end if;
    update public.single_classes s
    set name = v_name, genre_id = p_genre_id, teacher_id = p_teacher_id, day = p_day,
      starts_at = p_starts_at, ends_at = p_ends_at, price = p_price, places = p_places
    where s.id = p_id;
    -- A sign-up expires when its class ends.
    update public.subscriptions x
    set expires_at = (p_day + p_ends_at) at time zone 'America/Lima'
    where x.single_class_id = p_id;
    v_id := p_id;
  end if;
  return v_id;
end;
$$;

drop function public.admin_list_single_classes (text);
drop function public.admin_get_single_class (uuid);

create function public.admin_list_single_classes(p_view text)
returns table (
  id uuid, name text, genre_name text, teacher_name text, day date,
  starts_at time, ends_at time, price numeric, places int,
  taken int, confirmed int, pending int,
  genre_id text, teacher_id text, attended int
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
  select s.id, s.name, g.name, t.name, s.day, s.starts_at, s.ends_at, s.price, s.places,
    k.confirmed + k.pending, k.confirmed, k.pending,
    s.genre_id, s.teacher_id,
    k.confirmed - (
      select count(*)::int
      from public.single_class_absences a
      join public.subscriptions x on x.id = a.subscription_id
      where x.single_class_id = s.id and x.status = 'confirmed'
    )
  from public.single_classes s
  join public.genres g on g.id = s.genre_id
  join public.teachers t on t.id = s.teacher_id
  cross join lateral private.single_class_counts (s.id) k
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
  genre_id text, teacher_id text, attended int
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
  select s.id, s.name, g.name, t.name, s.day, s.starts_at, s.ends_at, s.price, s.places,
    k.confirmed + k.pending, k.confirmed, k.pending,
    s.genre_id, s.teacher_id,
    k.confirmed - (
      select count(*)::int
      from public.single_class_absences a
      join public.subscriptions x on x.id = a.subscription_id
      where x.single_class_id = s.id and x.status = 'confirmed'
    )
  from public.single_classes s
  join public.genres g on g.id = s.genre_id
  join public.teachers t on t.id = s.teacher_id
  cross join lateral private.single_class_counts (s.id) k
  where s.id = p_id;
  if not found then
    raise exception 'no single class has this id' using errcode = 'P0002';
  end if;
end;
$$;

revoke execute on function public.admin_list_single_classes (text) from public, anon;
revoke execute on function public.admin_get_single_class (uuid) from public, anon;
grant execute on function public.admin_list_single_classes (text) to authenticated;
grant execute on function public.admin_get_single_class (uuid) to authenticated;

-- ------------------------------------------------------------
-- 4. The admin's lists gain the single class and the possible duplicate.
-- New return columns change the result type: dropped and created again, every
-- old column kept in name and order, the new ones last.
-- ------------------------------------------------------------
drop function public.admin_list_subscriptions (text, uuid);

create function public.admin_list_subscriptions(p_status text default null, p_person_id uuid default null)
returns table (
  id uuid,
  person_id uuid,
  person_full_name text,
  origin text,
  package_id uuid,
  package_name text,
  source text,
  status text,
  amount numeric,
  paid_total numeric,
  created_at timestamptz,
  decided_at timestamptz,
  rejection_reason text,
  single_class_name text,
  single_class_day date,
  single_class_starts_at time,
  single_class_ends_at time,
  possible_duplicate boolean,
  has_account boolean
)
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.is_admin () then
    raise exception 'admin role required' using errcode = '42501';
  end if;
  return query
  select
    s.id,
    s.person_id,
    d.full_name,
    s.origin,
    s.package_id,
    pk.name,
    s.source,
    s.status,
    s.amount::numeric,
    coalesce((select sum(x.amount) from public.subscription_payments x where x.subscription_id = s.id), 0)::numeric,
    s.created_at,
    s.decided_at,
    s.rejection_reason,
    sc.name,
    sc.day,
    sc.starts_at,
    sc.ends_at,
    s.person_id in (select private.possible_duplicates ()),
    d.account_id is not null
  from public.subscriptions s
  left join private.people_directory () d on d.id = s.person_id
  left join public.packages pk on pk.id = s.package_id
  left join public.single_classes sc on sc.id = s.single_class_id
  where (p_status is null or s.status = p_status)
    and (p_person_id is null or s.person_id = p_person_id)
  order by s.created_at desc, s.id;
end;
$$;

revoke execute on function public.admin_list_subscriptions (text, uuid) from public, anon;
grant execute on function public.admin_list_subscriptions (text, uuid) to authenticated;

drop function public.admin_search_people (text, int);

create function public.admin_search_people(q text, lim int default 50)
returns table (
  id uuid,
  account_id uuid,
  full_name text,
  first_name text,
  last_name text,
  email text,
  phone text,
  dni text,
  marketing_granted_at timestamptz,
  marketing_granted_by text,
  marketing_withdrawn_at timestamptz,
  paid_until date,
  is_active boolean,
  has_match boolean,
  possible_duplicate boolean
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_q text;
  v_digits text;
begin
  if not private.is_admin () then
    raise exception 'admin role required' using errcode = '42501';
  end if;
  if lim is null or lim < 1 or lim > 200 then
    raise exception 'lim must be between 1 and 200' using errcode = '22023';
  end if;

  v_q := lower(coalesce(btrim(q), ''));
  v_digits := case when v_q ~ '^[0-9 +().-]+$' then regexp_replace(v_q, '[^0-9]', '', 'g') end;

  return query
  select d.*, d.id in (select private.possible_duplicates ())
  from private.people_directory () d
  where position(v_q in lower(d.full_name)) > 0
    or position(v_q in lower(coalesce(d.email, ''))) > 0
    or (v_digits <> '' and position(v_digits in coalesce(d.phone, '')) > 0)
  order by d.full_name, d.id
  limit lim;
end;
$$;

revoke execute on function public.admin_search_people (text, int) from public, anon;
grant execute on function public.admin_search_people (text, int) to authenticated;

-- The directory row is the same for the person's own read.
drop function public.admin_get_person (uuid);

create function public.admin_get_person(p_id uuid)
returns table (
  id uuid,
  account_id uuid,
  full_name text,
  first_name text,
  last_name text,
  email text,
  phone text,
  dni text,
  marketing_granted_at timestamptz,
  marketing_granted_by text,
  marketing_withdrawn_at timestamptz,
  paid_until date,
  is_active boolean,
  has_match boolean,
  possible_duplicate boolean
)
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.is_admin () then
    raise exception 'admin role required' using errcode = '42501';
  end if;

  return query
  select d.*, d.id in (select private.possible_duplicates (array[p_id]))
  from private.people_directory () d
  where d.id = p_id;
end;
$$;

revoke execute on function public.admin_get_person (uuid) from public, anon;
grant execute on function public.admin_get_person (uuid) to authenticated;

-- ------------------------------------------------------------
-- 5. The sign-ups.
-- web_sign_up_single_class returns 'ok', 'full', 'not_found' (missing or
-- ended) or 'rate_limited' (10 guest web sign-ups to the class in the last
-- minute already; a member's own sign-up is not counted); 22023 for bad input.
-- The checks run in this order: not_found, rate_limited, full, then a live
-- sign-up of a person with the same email or phone answers 'ok' and writes
-- nothing. The answer never depends on whether the contact was already there
-- (S11 layer 3).
-- ------------------------------------------------------------
create function public.web_sign_up_single_class(
  p_class_id uuid,
  p_first_name text,
  p_last_name text,
  p_phone text,
  p_email text,
  p_marketing boolean,
  p_privacy_version text,
  p_terms_version text
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_first text := private.trim_text (coalesce(p_first_name, ''));
  v_last text := private.trim_text (coalesce(p_last_name, ''));
  v_phone text;
  v_email text;
  v_class public.single_classes;
  v_person uuid;
begin
  if char_length(v_first) not between 1 and 60 or char_length(v_last) not between 1 and 60 then
    raise exception 'first and last name must be between 1 and 60 characters' using errcode = '22023';
  end if;
  v_phone := private.normalize_phone (p_phone);
  v_email := private.normalize_email (p_email);
  if v_phone is null and v_email is null then
    raise exception 'a phone or an email is required' using errcode = '22023';
  end if;
  if not exists (select 1 from public.privacy_notice_versions v where v.version = p_privacy_version)
    or not exists (select 1 from public.terms_versions v where v.version = p_terms_version) then
    raise exception 'unknown privacy notice or terms version' using errcode = '22023';
  end if;

  -- The class row is the lock: sign-ups to one class count places in turn.
  select * into v_class from public.single_classes c where c.id = p_class_id for update;
  if not found or (v_class.day + v_class.ends_at) at time zone 'America/Lima' <= now () then
    return 'not_found';
  end if;

  -- The answer must not depend on whether this email or phone is already
  -- signed up: the checks that do not look at the contact come first.
  if (
    select count(*) from public.subscriptions s
    where s.single_class_id = p_class_id and s.source = 'web' and s.privacy_version is not null
      and s.created_at > now () - interval '1 minute'
  ) >= 10 then
    return 'rate_limited';
  end if;

  if (select c.confirmed + c.pending from private.single_class_counts (p_class_id) c) >= v_class.places then
    return 'full';
  end if;

  -- Only this class's own live sign-ups are compared.
  if exists (
    select 1
    from private.live_single_signups l
    join public.people pe on pe.id = l.person_id
    left join auth.users u on u.id = pe.profile_id
    where l.single_class_id = p_class_id
      and (
        (v_email is not null and private.email_key (coalesce(u.email::text, pe.email)) = v_email)
        or (v_phone is not null and pe.phone = v_phone)
      )
  ) then
    return 'ok';
  end if;

  insert into public.people (first_name, last_name, phone, email)
  values (v_first, v_last, v_phone, v_email)
  returning people.id into v_person;
  if coalesce(p_marketing, false) then
    perform private.set_marketing (v_person, true, 'self');
  end if;
  insert into public.subscriptions (
    person_id, origin, single_class_id, source, status, amount, expires_at,
    privacy_version, terms_version, accepted_at
  )
  values (
    v_person, 'single', p_class_id, 'web', 'pending', v_class.price,
    (v_class.day + v_class.ends_at) at time zone 'America/Lima', p_privacy_version, p_terms_version, now ()
  );
  return 'ok';
end;
$$;

-- A signed-in person signs up as themselves: the same answers, no rate limit.
create function public.request_single_class(p_class_id uuid, p_terms_version text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_person uuid := private.my_person_for_request ();
  v_class public.single_classes;
begin
  if not exists (select 1 from public.terms_versions v where v.version = p_terms_version) then
    raise exception 'unknown terms version' using errcode = '22023';
  end if;
  select * into v_class from public.single_classes c where c.id = p_class_id for update;
  if not found or (v_class.day + v_class.ends_at) at time zone 'America/Lima' <= now () then
    return 'not_found';
  end if;
  if exists (
    select 1 from private.live_single_signups l
    where l.single_class_id = p_class_id and l.person_id = v_person
  ) then
    return 'ok';
  end if;
  if (select c.confirmed + c.pending from private.single_class_counts (p_class_id) c) >= v_class.places then
    return 'full';
  end if;
  insert into public.subscriptions (
    person_id, origin, single_class_id, source, status, amount, expires_at, terms_version, accepted_at
  )
  values (
    v_person, 'single', p_class_id, 'web', 'pending', v_class.price,
    (v_class.day + v_class.ends_at) at time zone 'America/Lima', p_terms_version, now ()
  );
  return 'ok';
end;
$$;

revoke execute on function public.web_sign_up_single_class (uuid, text, text, text, text, boolean, text, text)
from public, anon, authenticated;
grant execute on function public.web_sign_up_single_class (uuid, text, text, text, text, boolean, text, text)
to service_role;
revoke execute on function public.request_single_class (uuid, text) from public, anon;
grant execute on function public.request_single_class (uuid, text) to authenticated;

-- A member's own single-class sign-ups (a member cannot read single_classes).
create function public.my_single_class_signups()
returns table (
  subscription_id uuid, single_class_id uuid, name text, day date, starts_at time, ends_at time,
  teacher_name text, status text, amount numeric, expires_at timestamptz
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
  select s.id, c.id, c.name, c.day, c.starts_at, c.ends_at, t.name, s.status, s.amount::numeric, s.expires_at
  from public.subscriptions s
  join public.people pe on pe.id = s.person_id and pe.profile_id = auth.uid ()
  join public.single_classes c on c.id = s.single_class_id
  join public.teachers t on t.id = c.teacher_id
  order by c.day desc, c.starts_at desc, s.id;
end;
$$;

revoke execute on function public.my_single_class_signups () from public, anon;
grant execute on function public.my_single_class_signups () to authenticated;

-- ------------------------------------------------------------
-- 6. The admin's sign-ups of one class, with who they are, how to reach them,
-- the derived state ('expired' for a pending one past its end), the possible
-- duplicate and whether they did not come.
-- ------------------------------------------------------------
create table public.single_class_absences (
  subscription_id uuid primary key references public.subscriptions (id) on delete cascade,
  created_at timestamptz not null default now (),
  created_by uuid references public.profiles (id) on delete set null
);
alter table public.single_class_absences enable row level security;
revoke all on public.single_class_absences from public, anon, authenticated;

create function public.admin_single_class_signups(p_class_id uuid)
returns table (
  subscription_id uuid, person_id uuid, full_name text, has_account boolean, contact text, kind text,
  status text, possible_duplicate boolean, absent boolean,
  amount numeric, created_at timestamptz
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
    s.created_at
  from public.subscriptions s
  left join private.people_directory () d on d.id = s.person_id
  where s.single_class_id = p_class_id
  order by s.created_at, s.id;
end;
$$;

-- Absences: 42501 not admin; P0002 no single-class sign-up; 23514 not
-- confirmed, or the class has not started. Idempotent.
create function private.check_single_class_absence(p_subscription_id uuid)
returns void
language plpgsql
set search_path = ''
as $$
declare
  v_status text;
  v_started boolean;
begin
  if not private.is_admin () then
    raise exception 'admin role required' using errcode = '42501';
  end if;
  select s.status, (c.day + c.starts_at) at time zone 'America/Lima' <= now ()
  into v_status, v_started
  from public.subscriptions s
  join public.single_classes c on c.id = s.single_class_id
  where s.id = p_subscription_id
  for update of s;
  if not found then
    raise exception 'no single-class sign-up has this id' using errcode = 'P0002';
  end if;
  if v_status <> 'confirmed' then
    raise exception 'only a confirmed sign-up has attendance' using errcode = '23514';
  end if;
  if not v_started then
    raise exception 'the class has not started' using errcode = '23514';
  end if;
end;
$$;

revoke execute on function private.check_single_class_absence (uuid) from public, anon, authenticated;

create function public.admin_mark_single_class_absence(p_subscription_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.check_single_class_absence (p_subscription_id);
  insert into public.single_class_absences (subscription_id, created_by)
  values (p_subscription_id, auth.uid ())
  on conflict do nothing;
end;
$$;

create function public.admin_clear_single_class_absence(p_subscription_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.check_single_class_absence (p_subscription_id);
  delete from public.single_class_absences a where a.subscription_id = p_subscription_id;
end;
$$;

-- The roster: names of the live (pending or confirmed, not expired) sign-ups
-- and whether they did not come; for the admin or the class's teacher.
create function public.single_class_roster(p_class_id uuid)
returns table (display_name text, absent boolean)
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
    join public.single_classes c on c.teacher_id = ta.teacher_id
    where ta.profile_id = auth.uid () and c.id = p_class_id
  ) then
    raise exception 'not allowed to read this roster' using errcode = '42501';
  end if;
  return query
  with d as (select x.id, x.full_name from private.people_directory () x)
  select
    private.roster_name (v_admin, d.full_name, pe.profile_id, pe.first_name, pe.last_name, pr.full_name),
    exists (select 1 from public.single_class_absences a where a.subscription_id = s.id)
  from public.subscriptions s
  left join d on d.id = s.person_id
  left join public.people pe on pe.id = s.person_id
  left join public.profiles pr on pr.id = pe.profile_id
  where s.single_class_id = p_class_id
    and exists (select 1 from private.live_single_signups l where l.id = s.id)
  order by 1;
end;
$$;

-- A teacher's (or the admin's) single classes in a range of at most 62 days.
create function public.my_single_classes(p_from date, p_to date)
returns table (
  id uuid, name text, genre_name text, day date, starts_at time, ends_at time, places int, signed_up int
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
      raise exception 'not allowed to read the single classes' using errcode = '42501';
    end if;
  end if;
  if p_from is null or p_to is null or p_to < p_from or p_to - p_from > 62 then
    raise exception 'the range is at most 62 days' using errcode = '22023';
  end if;
  return query
  select c.id, c.name, g.name, c.day, c.starts_at, c.ends_at, c.places, k.confirmed + k.pending
  from public.single_classes c
  join public.genres g on g.id = c.genre_id
  cross join lateral private.single_class_counts (c.id) k
  where (v_admin or c.teacher_id = v_teacher)
    and c.day between p_from and p_to
  order by c.day, c.starts_at, c.id;
end;
$$;

revoke execute on function public.admin_single_class_signups (uuid) from public, anon;
revoke execute on function public.admin_mark_single_class_absence (uuid) from public, anon;
revoke execute on function public.admin_clear_single_class_absence (uuid) from public, anon;
revoke execute on function public.single_class_roster (uuid) from public, anon;
revoke execute on function public.my_single_classes (date, date) from public, anon;
grant execute on function public.admin_single_class_signups (uuid) to authenticated;
grant execute on function public.admin_mark_single_class_absence (uuid) to authenticated;
grant execute on function public.admin_clear_single_class_absence (uuid) to authenticated;
grant execute on function public.single_class_roster (uuid) to authenticated;
grant execute on function public.my_single_classes (date, date) to authenticated;

-- ------------------------------------------------------------
-- 7. Retention. purge_dormant_people deletes a guest whose last activity is
-- over two years old. A guest who signed up to a class more than two years
-- ahead would qualify while the sign-up is live, so the class's end counts as
-- activity for a single-class sign-up. Everything else is as before.
-- ------------------------------------------------------------
create or replace function private.person_subscription_activity(p_person_id uuid)
returns timestamptz
language sql
stable
set search_path = ''
as $$
  select greatest(
    (
      select max(greatest(
        s.created_at, s.decided_at, x.paid_on::timestamptz, x.created_at,
        case when s.origin = 'single' then s.expires_at end
      ))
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
