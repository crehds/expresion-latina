-- People: fixes from the independent verification and the native review of
-- 20261203120000_people.sql and 20261203130000_people_admin_link.sql
-- (odd/tasks/business-model-d3-people, T3a). Everything not named here stays
-- as those two migrations left it. Proven by
-- supabase/tests/database/people.test.sql.
--
-- 1. admin_link_person takes its locks in the order an account's deletion
--    takes them: the account's profile first, then the people rows. Before, it
--    locked the people rows first and the profile last (the foreign key check
--    of its final update), so a link and a deletion of the same account could
--    deadlock (seen with two sessions).
-- 2. The admin edits the phone, DNI and marketing of any person, an account's
--    included; the name and email of an account's person stay the account's.
-- 3. Trimming removes every kind of whitespace (tabs, line breaks), not only
--    spaces: names, DNI and email.
-- 4. An account with a blank name is shown in the directory (and in the
--    possible matches) under its email.

-- ------------------------------------------------------------
-- 3. Trimming.
-- ------------------------------------------------------------
create function private.trim_text(p_text text)
returns text
language sql
immutable
set search_path = ''
as $$
  select regexp_replace(p_text, '^[[:space:]]+|[[:space:]]+$', '', 'g');
$$;

revoke execute on function private.trim_text (text) from public, anon, authenticated;

alter table public.people
  drop constraint people_first_name_check,
  drop constraint people_last_name_check,
  add constraint people_first_name_check check (
    first_name !~ '^[[:space:]]|[[:space:]]$' and char_length(first_name) between 1 and 60
  ),
  add constraint people_last_name_check check (
    last_name !~ '^[[:space:]]|[[:space:]]$' and char_length(last_name) between 1 and 60
  );

create or replace function private.normalize_email(p_email text)
returns text
language plpgsql
immutable
set search_path = ''
as $$
declare
  v text := lower(coalesce(private.trim_text (p_email), ''));
begin
  if v = '' then
    return null;
  end if;
  if char_length(v) > 254 or v !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' then
    raise exception 'invalid email' using errcode = '22023';
  end if;
  return v;
end;
$$;

-- ------------------------------------------------------------
-- 2 and 3. admin_save_person: registers (p_id null) or edits any person.
-- A person without an account: every field. The person of an account: phone,
-- DNI and marketing; its name and email are the account's, so p_first_name,
-- p_last_name and p_email must be blank (22023 otherwise).
-- ------------------------------------------------------------
create or replace function public.admin_save_person(
  p_id uuid,
  p_first_name text,
  p_last_name text,
  p_phone text,
  p_dni text,
  p_email text,
  p_marketing boolean
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_first_name text := coalesce(private.trim_text (p_first_name), '');
  v_last_name text := coalesce(private.trim_text (p_last_name), '');
  v_dni text := nullif(private.trim_text (p_dni), '');
  v_phone text;
  v_email text;
  v_id uuid;
  v_account uuid;
begin
  if not private.is_admin () then
    raise exception 'admin role required' using errcode = '42501';
  end if;
  if v_dni !~ '^[0-9]{8}$' then
    raise exception 'a DNI has eight digits' using errcode = '22023';
  end if;
  if p_marketing is null then
    raise exception 'marketing must be true or false' using errcode = '22023';
  end if;
  v_phone := private.normalize_phone (p_phone);
  v_email := private.normalize_email (p_email);

  if p_id is not null then
    select pe.id, pe.profile_id into v_id, v_account from public.people pe where pe.id = p_id for update;
    if v_id is null then
      raise exception 'no person has this id' using errcode = 'P0002';
    end if;
  end if;

  if v_account is not null then
    if v_first_name <> '' or v_last_name <> '' or v_email is not null then
      raise exception 'the name and email of an account''s person are the account''s' using errcode = '22023';
    end if;
    update public.people pe
    set phone = v_phone, dni = v_dni
    where pe.id = v_id;
  else
    if char_length(v_first_name) not between 1 and 60 or char_length(v_last_name) not between 1 and 60 then
      raise exception 'first and last name must be between 1 and 60 characters' using errcode = '22023';
    end if;
    if v_id is null then
      insert into public.people (first_name, last_name, phone, dni, email)
      values (v_first_name, v_last_name, v_phone, v_dni, v_email)
      returning id into v_id;
    else
      update public.people pe
      set first_name = v_first_name, last_name = v_last_name, phone = v_phone, dni = v_dni, email = v_email
      where pe.id = v_id;
    end if;
  end if;

  perform private.set_marketing (v_id, p_marketing, 'admin');
  return v_id;
end;
$$;

-- ------------------------------------------------------------
-- 4. A blank account name falls back to the account's email.
-- ------------------------------------------------------------
create or replace function private.people_directory()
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
    case
      when pe.profile_id is null then pe.first_name || ' ' || pe.last_name
      else coalesce(nullif(private.trim_text (pr.full_name), ''), u.email::text)
    end,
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

create or replace function public.admin_list_person_matches(p_id uuid default null)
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
  select
    m.person_id,
    g.first_name || ' ' || g.last_name,
    m.account_person_id,
    a.profile_id,
    coalesce(nullif(private.trim_text (pr.full_name), ''), m.email),
    m.email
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
-- 1. admin_link_person, locking like an account's deletion: auth.users, then
-- the profile, then (by cascade) the people rows. The link never locks
-- auth.users (it only reads it), so taking the profile before the people rows
-- is enough: whichever of the two arrives second waits for the first.
-- ------------------------------------------------------------
create or replace function public.admin_link_person(p_person_id uuid, p_account_person_id uuid)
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

  -- The account's profile first (the final update's foreign key check takes
  -- the same lock, too late), then both people rows in one order. Every check
  -- below reads the rows after the locks.
  perform 1
  from public.profiles pr
  where pr.id = (select pe.profile_id from public.people pe where pe.id = p_account_person_id)
  for key share of pr;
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

-- ------------------------------------------------------------
-- Contract changes for the adapters and the pages (T5 onward); the rest of
-- the contract is at the end of 20261203130000_people_admin_link.sql.
--
--   admin_save_person(p_id uuid, p_first_name text, p_last_name text,
--     p_phone text, p_dni text, p_email text, p_marketing boolean) returns uuid.
--     p_id null registers a person without an account; p_id given edits ANY
--     person: without an account every field, the person of an account (linked
--     or not) only phone, DNI and marketing, with p_first_name, p_last_name and
--     p_email blank. 42501 not admin; 22023 a blank or too long name (without
--     an account), a name or email given for an account's person, a DNI that is
--     not 8 digits, an invalid phone or email, a null marketing; P0002 p_id is
--     nobody.
--   Directory row full_name and admin_list_person_matches account_full_name:
--     an account with a blank name shows its email.
--   Trimming: whitespace of any kind (spaces, tabs, line breaks) around names,
--     DNI and email is removed; a name made only of whitespace is blank.
-- ------------------------------------------------------------
