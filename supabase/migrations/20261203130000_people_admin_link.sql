-- People: the admin confirms the link (odd/tasks/business-model-d3-people,
-- correction to T3a; S2 as the owner decided on 2026-12-01: "El admin confirma
-- el vínculo (Recomendado)" -- "Al confirmarse una cuenta con un correo que ya
-- tiene una ficha, el admin ve "Posible coincidencia: vincular" y lo confirma
-- él; hasta entonces la cuenta tiene su propia ficha y no ve nada de la otra.").
-- Changes 20261203120000_people.sql; everything not named here stays as it is
-- (the gates, normalization, marketing, duplicates, deletion). Proven by
-- supabase/tests/database/people.test.sql.
--
-- - No automatic link. An account that enters the directory (consent and a
--   confirmed email) always gets a new person of its own, whatever the emails
--   say, so an account never reads a person the admin registered.
-- - A possible match: the person of an account not linked yet (its own row)
--   and a person without an account whose email equals the account's
--   confirmed email. The directory row says whether a person has one
--   (has_match); admin_list_person_matches lists them.
-- - admin_link_person links them once the admin confirms. The registered
--   person survives, linked to the account (linked_at dates it); the
--   account's own row goes away after its records move onto the survivor
--   (private.move_person_records, which T3b fills in). Once the account has a
--   linked person, other people with its email are no longer a match: joining
--   two registered people is the merge of delivery 5, not this.

alter table public.people
  add column linked_at timestamptz,
  add constraint people_linked_account check (linked_at is null or profile_id is not null);

-- ------------------------------------------------------------
-- An account's person: always its own new row now (was: take over the one
-- registered person with its email). Still never raises, still safe to run
-- any number of times; the sign-up's marketing box is recorded as before.
-- ------------------------------------------------------------
create or replace function private.ensure_account_person(p_profile_id uuid)
returns void
language plpgsql
set search_path = ''
as $$
declare
  v_marketing boolean;
  v_person uuid;
begin
  select coalesce(
    u.raw_app_meta_data ->> 'provider' = 'email'
    and u.raw_user_meta_data -> 'marketing_consent' = 'true'::jsonb,
    false
  )
  into v_marketing
  from auth.users u
  join public.profiles p on p.id = u.id
  where u.id = p_profile_id
    and p.consent_at is not null
    and u.email_confirmed_at is not null;

  if not found then
    return;
  end if;

  insert into public.people (profile_id)
  values (p_profile_id)
  on conflict (profile_id) do nothing
  returning id into v_person;

  if v_person is not null and v_marketing then
    perform private.set_marketing (v_person, true, 'self');
  end if;
end;
$$;

-- ------------------------------------------------------------
-- The possible matches, the one definition the directory, the list and the
-- link all read: an account in the directory whose person was not linked yet,
-- and each person without an account with the account's confirmed email.
-- ------------------------------------------------------------
create function private.person_matches()
returns table (person_id uuid, account_person_id uuid, email text)
language sql
stable
set search_path = ''
as $$
  select g.id, a.id, g.email
  from public.people a
  join public.profiles pr on pr.id = a.profile_id
  join auth.users u on u.id = a.profile_id
  join public.people g on g.profile_id is null and g.email = lower(btrim(u.email))
  where a.linked_at is null
    and pr.consent_at is not null
    and u.email_confirmed_at is not null;
$$;

revoke execute on function private.person_matches () from public, anon, authenticated;

-- ------------------------------------------------------------
-- What a link moves from the account's own row onto the registered person
-- before the account's row is deleted. Nothing refers to a person yet; T3b
-- replaces this (create or replace) to move subscriptions and payments.
-- ------------------------------------------------------------
create function private.move_person_records(p_from uuid, p_to uuid)
returns void
language plpgsql
set search_path = ''
as $$
begin
end;
$$;

revoke execute on function private.move_person_records (uuid, uuid) from public, anon, authenticated;

-- ------------------------------------------------------------
-- The directory row gains has_match. A new column changes the functions'
-- result types, so the three are dropped and created again (same bodies,
-- same grants, plus the column).
-- ------------------------------------------------------------
drop function public.admin_search_people (text, int);
drop function public.admin_get_person (uuid);
drop function private.people_directory ();

create function private.people_directory()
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
  has_match boolean
)
language sql
stable
set search_path = ''
as $$
  with m as (
    select * from private.person_matches ()
  )
  select
    pe.id,
    pe.profile_id,
    coalesce(pr.full_name, pe.first_name || ' ' || pe.last_name),
    pe.first_name,
    pe.last_name,
    coalesce(u.email::text, pe.email),
    pe.phone,
    pe.dni,
    pe.marketing_granted_at,
    pe.marketing_granted_by,
    pe.marketing_withdrawn_at,
    pp.paid_until,
    coalesce(pp.is_active, false),
    exists (select 1 from m where m.person_id = pe.id or m.account_person_id = pe.id)
  from public.people pe
  left join public.profiles pr on pr.id = pe.profile_id
  left join auth.users u on u.id = pe.profile_id
  left join lateral (
    select
      max(x.ends_on) as paid_until,
      bool_or(x.starts_on <= private.lima_today () and x.ends_on >= private.lima_today ()) as is_active
    from public.paid_periods x
    where x.member_id = pe.profile_id
  ) pp on true
  where pe.profile_id is null
    or (pr.consent_at is not null and u.email_confirmed_at is not null);
$$;

revoke execute on function private.people_directory () from public, anon, authenticated;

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
  has_match boolean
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
  select d.*
  from private.people_directory () d
  where position(v_q in lower(d.full_name)) > 0
    or position(v_q in lower(coalesce(d.email, ''))) > 0
    or (v_digits <> '' and position(v_digits in coalesce(d.phone, '')) > 0)
  order by d.full_name, d.id
  limit lim;
end;
$$;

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
  has_match boolean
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
  select d.*
  from private.people_directory () d
  where d.id = p_id;
end;
$$;

-- ------------------------------------------------------------
-- The possible matches for the admin ("Posible coincidencia: vincular"):
-- every one, or those where p_id is either side.
-- ------------------------------------------------------------
create function public.admin_list_person_matches(p_id uuid default null)
returns table (
  person_id uuid,
  person_full_name text,
  account_person_id uuid,
  account_id uuid,
  account_full_name text,
  email text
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
  select m.person_id, g.first_name || ' ' || g.last_name, m.account_person_id, a.profile_id, pr.full_name, m.email
  from private.person_matches () m
  join public.people g on g.id = m.person_id
  join public.people a on a.id = m.account_person_id
  join public.profiles pr on pr.id = a.profile_id
  where p_id is null
    or p_id in (m.person_id, m.account_person_id)
  order by m.email, g.last_name, g.first_name, m.person_id;
end;
$$;

-- ------------------------------------------------------------
-- The link the admin confirms: p_person_id (registered, without an account)
-- becomes the person of the account whose own row is p_account_person_id.
-- The survivor keeps its id, phone and DNI (the account's own row fills only
-- what it lacks) and the more recent marketing decision of the two (so a
-- withdrawal is never lost); its name and email give way to the account's.
-- Refusals: 42501 not admin; P0002 either row gone, or the account side not
-- an account's person; 23505 the registered person already has an account;
-- 23514 the emails no longer match (or the account's email is not confirmed,
-- or the account already has a linked person).
-- ------------------------------------------------------------
create function public.admin_link_person(p_person_id uuid, p_account_person_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_person public.people%rowtype;
  v_account public.people%rowtype;
begin
  if not private.is_admin () then
    raise exception 'admin role required' using errcode = '42501';
  end if;

  -- Both rows locked in one order: two links, or a link and an edit or a
  -- deletion, wait for each other instead of acting on a stale row.
  perform 1 from public.people pe where pe.id in (p_person_id, p_account_person_id) order by pe.id for update;

  select * into v_person from public.people pe where pe.id = p_person_id;
  if not found then
    raise exception 'no person has this id' using errcode = 'P0002';
  end if;
  select * into v_account from public.people pe where pe.id = p_account_person_id and pe.profile_id is not null;
  if not found then
    raise exception 'no person of an account has this id' using errcode = 'P0002';
  end if;
  if v_person.profile_id is not null then
    raise exception 'this person already has an account' using errcode = '23505';
  end if;
  if not exists (
    select 1
    from private.person_matches () m
    where m.person_id = p_person_id and m.account_person_id = p_account_person_id
  ) then
    raise exception 'the person''s email is not the account''s confirmed email' using errcode = '23514';
  end if;

  if coalesce(greatest(v_account.marketing_granted_at, v_account.marketing_withdrawn_at), '-infinity')
    > coalesce(greatest(v_person.marketing_granted_at, v_person.marketing_withdrawn_at), '-infinity') then
    v_person.marketing_granted_at := v_account.marketing_granted_at;
    v_person.marketing_granted_by := v_account.marketing_granted_by;
    v_person.marketing_withdrawn_at := v_account.marketing_withdrawn_at;
  end if;

  perform private.move_person_records (p_account_person_id, p_person_id);

  delete from public.people pe where pe.id = p_account_person_id;

  update public.people pe
  set
    profile_id = v_account.profile_id,
    first_name = null,
    last_name = null,
    email = null,
    phone = coalesce(v_person.phone, v_account.phone),
    dni = coalesce(v_person.dni, v_account.dni),
    marketing_granted_at = v_person.marketing_granted_at,
    marketing_granted_by = v_person.marketing_granted_by,
    marketing_withdrawn_at = v_person.marketing_withdrawn_at,
    linked_at = now()
  where pe.id = p_person_id;

  return p_person_id;
end;
$$;

revoke execute on function public.admin_search_people (text, int) from public, anon, authenticated;
revoke execute on function public.admin_get_person (uuid) from public, anon, authenticated;
revoke execute on function public.admin_list_person_matches (uuid) from public, anon, authenticated;
revoke execute on function public.admin_link_person (uuid, uuid) from public, anon, authenticated;

grant execute on function public.admin_search_people (text, int) to authenticated;
grant execute on function public.admin_get_person (uuid) to authenticated;
grant execute on function public.admin_list_person_matches (uuid) to authenticated;
grant execute on function public.admin_link_person (uuid, uuid) to authenticated;

-- ------------------------------------------------------------
-- Contract for the adapters and the pages (T5 onward). Replaces the one at
-- the end of 20261203120000_people.sql where they differ.
--
-- Table public.people (members read their own row, the admin every row):
--   id uuid, profile_id uuid null (the account; null = without an account),
--   first_name text null, last_name text null (only without an account),
--   phone text null (E.164), dni text null (8 digits), email text null (lower
--   case; only without an account), marketing_granted_at timestamptz null,
--   marketing_granted_by text null ('self' | 'admin'),
--   marketing_withdrawn_at timestamptz null, created_at timestamptz,
--   linked_at timestamptz null (when the admin linked this registered person
--   to the account). Marketing is granted when marketing_granted_at is not
--   null and marketing_withdrawn_at is null.
--
-- Directory row (admin_search_people, admin_get_person): id uuid (the person),
--   account_id uuid null, full_name text, first_name text null, last_name
--   text null, email text null, phone text null, dni text null,
--   marketing_granted_at timestamptz null, marketing_granted_by text null,
--   marketing_withdrawn_at timestamptz null, paid_until date null,
--   is_active boolean (the pase libre), has_match boolean ("Posible
--   coincidencia: vincular").
--
-- Functions (EXECUTE for authenticated):
--   admin_search_people(q text, lim int default 50) returns setof directory
--     row, ordered by full_name, id. 42501 not admin; 22023 lim outside 1..200.
--   admin_get_person(p_id uuid) returns setof directory row (0 or 1).
--     42501 not admin.
--   admin_list_person_matches(p_id uuid default null) returns setof
--     (person_id uuid, person_full_name text, account_person_id uuid,
--     account_id uuid, account_full_name text, email text): every possible
--     match, or those with p_id on either side. 42501 not admin.
--   admin_link_person(p_person_id uuid, p_account_person_id uuid) returns uuid
--     (p_person_id, now the account's person). 42501 not admin; P0002 either
--     row gone or the account side is not an account's person; 23505 the
--     registered person already has an account; 23514 no longer a match.
--   admin_find_duplicate_people, admin_save_person, admin_delete_person,
--     set_my_phone, set_my_marketing: unchanged (see 20261203120000_people.sql).
--
-- For T3b: every table that refers to a person (subscriptions, payments) must
-- add to private.move_person_records(p_from uuid, p_to uuid), with create or
-- replace, the update that moves its rows from p_from to p_to; admin_link_person
-- calls it before it deletes the account's own row. A foreign key to
-- public.people that sets null on delete would otherwise anonymize them there.
-- ------------------------------------------------------------
