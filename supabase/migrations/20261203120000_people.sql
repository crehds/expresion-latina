-- People (business model delivery 3, odd/tasks/business-model-d3-people T3a:
-- S2, S3 and the people side of S12): one record for a person with or without
-- an account, the link between a registered person and an account by confirmed
-- email, the marketing consent, the admin's directory of people and the
-- possible duplicates. Proven by supabase/tests/database/people.test.sql.
--
-- What a person is:
-- - A person without an account is registered by the admin with a first and a
--   last name; phone, DNI and email are optional.
-- - A person with an account is the same kind of row, linked to the account
--   (profile_id, unique: an account has at most one person). Its name is the
--   account's profiles.full_name and its email the account's auth email: the
--   row holds neither, so the two can never drift apart. Phone, DNI and the
--   marketing consent live on the row whatever the kind.
--
-- How an account gets its person: when it enters the directory, that is when
-- it has both the recorded consent and a confirmed email (the two gates of
-- admin_search_members). An email sign-up enters when its email is confirmed;
-- a Google sign-up when it accepts the privacy notice; an account created with
-- both at once (the seed) when it is created. At that moment, if exactly one
-- person without an account has the account's email, that person becomes the
-- account's person (its names and email are cleared: the account's are used
-- from then on; its phone, DNI and consent stay); otherwise a new row is made.
-- Never by name, never for an unconfirmed email (only the owner of the inbox,
-- or Google, can confirm one), never for an account its owner has not finished
-- (an account the purges remove before it confirms or consents never takes a
-- registered person with it), and never later on: a person registered after
-- the account entered the directory stays a row of their own, which the
-- duplicate warning shows. Two registered people sharing the email are
-- ambiguous, so neither is taken. An account that never enters the directory
-- has no person. Existing accounts get theirs from the backfill at the end.
--
-- The marketing consent (S3, one box for WhatsApp or email): when it was last
-- granted, by whom ('self': the person through their account; 'admin'), and
-- when it was withdrawn. Ticking a box that is already ticked keeps the grant as
-- it was; unticking dates the withdrawal and keeps the grant it withdraws;
-- ticking again dates a new grant. The email sign-up carries the box as
-- `marketing_consent: true` in its metadata, next to `full_name` and
-- `consent_version`; GoTrue keeps that metadata in auth.users, and the person
-- created when the account enters the directory records it as granted by
-- 'self' (private.handle_new_user does not change: at sign-up the account has
-- no person yet). Only the email provider's flag counts: a Google account
-- ticks the box later, from Mi cuenta.
--
-- Database Security Contract for this file:
-- - public.people: RLS; SELECT for authenticated, filtered to the caller's own
--   row, or every row for the admin; no INSERT, UPDATE or DELETE grant for any
--   client. Every write goes through the functions below.
-- - The admin's functions check private.is_admin() first (42501). The
--   member's functions write only the caller's own row (no id parameter).
-- - Every function revokes EXECUTE from public, anon and authenticated, then
--   grants it to authenticated only where a client calls it; every SECURITY
--   DEFINER function is owned by postgres and sets search_path = ''. The
--   private helpers are called only from inside those, as postgres.

-- ------------------------------------------------------------
-- The table.
-- ------------------------------------------------------------
create table public.people (
  id uuid primary key default gen_random_uuid (),
  profile_id uuid unique references public.profiles (id) on delete cascade,
  first_name text check (first_name = btrim(first_name) and char_length(first_name) between 1 and 60),
  last_name text check (last_name = btrim(last_name) and char_length(last_name) between 1 and 60),
  -- E.164: + and 8 to 15 digits (see private.normalize_phone for what is accepted).
  phone text check (phone ~ '^\+[1-9][0-9]{7,14}$'),
  -- Eight digits, as the approved form says ("El DNI debe tener 8 números.").
  dni text check (dni ~ '^[0-9]{8}$'),
  email text check (
    email = lower(btrim(email))
    and char_length(email) <= 254
    and email ~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$'
  ),
  marketing_granted_at timestamptz,
  marketing_granted_by text check (marketing_granted_by in ('self', 'admin')),
  marketing_withdrawn_at timestamptz,
  created_at timestamptz not null default now (),
  -- A person without an account has a name; the person of an account takes
  -- the account's name and email and holds none of its own.
  constraint people_guest_or_account check (
    (profile_id is null and first_name is not null and last_name is not null)
    or (profile_id is not null and first_name is null and last_name is null and email is null)
  ),
  constraint people_marketing_grant check ((marketing_granted_at is null) = (marketing_granted_by is null)),
  constraint people_marketing_withdrawal check (marketing_withdrawn_at is null or marketing_granted_at is not null)
);

alter table public.people enable row level security;

revoke all on public.people from public, anon, authenticated;
grant select on public.people to authenticated;

create policy people_select on public.people for select to authenticated using (
  profile_id = (select auth.uid ())
  or (select private.is_admin ())
);

-- ------------------------------------------------------------
-- Normalization. Both raise 22023 for what they cannot accept and return null
-- for a blank value.
-- ------------------------------------------------------------

-- A Peruvian mobile (nine digits starting with 9) may be typed with or without
-- 51 or +51 and becomes +51 and its nine digits. Any other number must be typed
-- in international form: a Peruvian landline as +51 and its eight digits
-- (+51 1 ... for Lima), a foreign number as + and its country code. Spaces,
-- dashes, dots and parentheses are dropped. A landline typed without +51 is
-- refused rather than guessed.
create function private.normalize_phone(p_phone text)
returns text
language plpgsql
immutable
set search_path = ''
as $$
declare
  v text := regexp_replace(coalesce(p_phone, ''), '[[:space:]().-]', '', 'g');
begin
  if v = '' then
    return null;
  end if;
  if v ~ '^(\+?51)?9[0-9]{8}$' then
    return '+51' || right(v, 9);
  end if;
  if v ~ '^\+51[1-8][0-9]{7}$' or (v ~ '^\+[1-9][0-9]{7,14}$' and v !~ '^\+51') then
    return v;
  end if;
  raise exception 'invalid phone number' using errcode = '22023';
end;
$$;

create function private.normalize_email(p_email text)
returns text
language plpgsql
immutable
set search_path = ''
as $$
declare
  v text := lower(btrim(coalesce(p_email, '')));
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

revoke execute on function private.normalize_phone (text) from public, anon, authenticated;
revoke execute on function private.normalize_email (text) from public, anon, authenticated;

-- ------------------------------------------------------------
-- The marketing consent: the one place it changes.
-- ------------------------------------------------------------
create function private.set_marketing(p_person_id uuid, p_granted boolean, p_by text)
returns void
language plpgsql
set search_path = ''
as $$
begin
  if p_granted then
    update public.people pe
    set marketing_granted_at = now(), marketing_granted_by = p_by, marketing_withdrawn_at = null
    where pe.id = p_person_id
      and (pe.marketing_granted_at is null or pe.marketing_withdrawn_at is not null);
  else
    update public.people pe
    set marketing_withdrawn_at = now()
    where pe.id = p_person_id
      and pe.marketing_granted_at is not null
      and pe.marketing_withdrawn_at is null;
  end if;
end;
$$;

revoke execute on function private.set_marketing (uuid, boolean, text) from public, anon, authenticated;

-- ------------------------------------------------------------
-- An account's person (see the header). Does nothing for an account outside
-- the directory or one that already has its person, so it is safe to run any
-- number of times. It runs inside GoTrue's own write (the email confirmation)
-- and inside sign-up and record_consent, so it never raises: the link checks
-- again that the person is still without an account, and a concurrent
-- creation is absorbed by `on conflict do nothing`.
-- ------------------------------------------------------------
create function private.ensure_account_person(p_profile_id uuid)
returns void
language plpgsql
set search_path = ''
as $$
declare
  v_email text;
  v_marketing boolean;
  v_person uuid;
  v_matches integer;
begin
  select
    lower(btrim(u.email)),
    coalesce(
      u.raw_app_meta_data ->> 'provider' = 'email'
      and u.raw_user_meta_data -> 'marketing_consent' = 'true'::jsonb,
      false
    )
  into v_email, v_marketing
  from auth.users u
  join public.profiles p on p.id = u.id
  where u.id = p_profile_id
    and p.consent_at is not null
    and u.email_confirmed_at is not null;

  if not found or exists (select 1 from public.people pe where pe.profile_id = p_profile_id) then
    return;
  end if;

  select (array_agg(pe.id))[1], count(*)
  into v_person, v_matches
  from public.people pe
  where pe.profile_id is null
    and pe.email = v_email;

  if v_matches = 1 then
    update public.people pe
    set profile_id = p_profile_id, first_name = null, last_name = null, email = null
    where pe.id = v_person
      and pe.profile_id is null
    returning pe.id into v_person;
  else
    v_person := null;
  end if;

  if v_person is null then
    insert into public.people (profile_id)
    values (p_profile_id)
    on conflict (profile_id) do nothing
    returning id into v_person;
  end if;

  if v_person is not null and v_marketing then
    perform private.set_marketing (v_person, true, 'self');
  end if;
end;
$$;

revoke execute on function private.ensure_account_person (uuid) from public, anon, authenticated;

-- The two moments an account can enter the directory. SECURITY DEFINER: the
-- confirmation is written by GoTrue's own role, and record_consent by the
-- member; neither may touch public.people by itself. A trigger's own call
-- needs no EXECUTE grant.
create function private.give_account_its_person()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.ensure_account_person (new.id);
  return null;
end;
$$;

revoke execute on function private.give_account_its_person () from public, anon, authenticated;

-- Consent recorded (an email sign-up at creation, a Google one through
-- record_consent, a re-consent).
create trigger profiles_give_account_its_person
after insert or update of consent_at on public.profiles
for each row execute function private.give_account_its_person ();

-- Email confirmed. A WHEN clause, not `update of`, so it fires whatever
-- columns GoTrue lists in its UPDATE.
create trigger on_auth_user_email_confirmed
after update on auth.users
for each row
when (old.email_confirmed_at is null and new.email_confirmed_at is not null)
execute function private.give_account_its_person ();

-- ------------------------------------------------------------
-- The directory: every person without an account, and every account with
-- consent and a confirmed email (the gates of admin_search_members, checked
-- here again rather than trusted to the person's existence), with the pase
-- libre as admin_search_members computes it. Called only from the admin's
-- SECURITY DEFINER functions below, as postgres.
-- ------------------------------------------------------------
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
  is_active boolean
)
language sql
stable
set search_path = ''
as $$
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
    coalesce(pp.is_active, false)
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

-- The directory search: q matches the name or the email (case-insensitive,
-- position(), so % and _ are plain characters, as in admin_search_members),
-- and, when it is made only of phone characters, the digits of the phone.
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
  is_active boolean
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

-- One person of the directory; no row for an id the directory does not list.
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
  is_active boolean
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

-- Possible duplicates (S2): the people of the directory with the same email or
-- phone, once normalized, other than p_exclude (the person being edited).
-- Nothing merges; the admin decides.
create function public.admin_find_duplicate_people(p_email text, p_phone text, p_exclude uuid default null)
returns table (
  id uuid,
  account_id uuid,
  full_name text,
  email_matches boolean,
  phone_matches boolean
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_email text;
  v_phone text;
begin
  if not private.is_admin () then
    raise exception 'admin role required' using errcode = '42501';
  end if;

  v_email := private.normalize_email (p_email);
  v_phone := private.normalize_phone (p_phone);

  return query
  select d.id, d.account_id, d.full_name,
    coalesce(lower(d.email) = v_email, false),
    coalesce(d.phone = v_phone, false)
  from private.people_directory () d
  where (lower(d.email) = v_email or d.phone = v_phone)
    and d.id is distinct from p_exclude
  order by d.full_name, d.id;
end;
$$;

-- ------------------------------------------------------------
-- The admin's writes: people without an account only. The person of an
-- account is the account's: an id that is not a person without an account
-- answers P0002, like an id that is nobody.
-- ------------------------------------------------------------

-- Registers (p_id null) or edits (p_id given) a person without an account,
-- with every field of the form, and sets the marketing box as the admin left
-- it. Returns the person's id.
create function public.admin_save_person(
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
  v_first_name text := btrim(coalesce(p_first_name, ''));
  v_last_name text := btrim(coalesce(p_last_name, ''));
  v_dni text := nullif(btrim(coalesce(p_dni, '')), '');
  v_phone text;
  v_email text;
  v_id uuid;
begin
  if not private.is_admin () then
    raise exception 'admin role required' using errcode = '42501';
  end if;
  if char_length(v_first_name) not between 1 and 60 or char_length(v_last_name) not between 1 and 60 then
    raise exception 'first and last name must be between 1 and 60 characters' using errcode = '22023';
  end if;
  if v_dni !~ '^[0-9]{8}$' then
    raise exception 'a DNI has eight digits' using errcode = '22023';
  end if;
  if p_marketing is null then
    raise exception 'marketing must be true or false' using errcode = '22023';
  end if;
  v_phone := private.normalize_phone (p_phone);
  v_email := private.normalize_email (p_email);

  if p_id is null then
    insert into public.people (first_name, last_name, phone, dni, email)
    values (v_first_name, v_last_name, v_phone, v_dni, v_email)
    returning people.id into v_id;
  else
    update public.people pe
    set first_name = v_first_name, last_name = v_last_name, phone = v_phone, dni = v_dni, email = v_email
    where pe.id = p_id
      and pe.profile_id is null
    returning pe.id into v_id;
    if v_id is null then
      raise exception 'no person without an account has this id' using errcode = 'P0002';
    end if;
  end if;

  perform private.set_marketing (v_id, p_marketing, 'admin');
  return v_id;
end;
$$;

create function public.admin_delete_person(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.is_admin () then
    raise exception 'admin role required' using errcode = '42501';
  end if;

  delete from public.people pe
  where pe.id = p_id
    and pe.profile_id is null;

  if not found then
    raise exception 'no person without an account has this id' using errcode = 'P0002';
  end if;
end;
$$;

-- ------------------------------------------------------------
-- A member's own writes (Mi cuenta): their phone and their marketing box.
-- 42501 without a signed-in caller; P0002 for an account without a person
-- (one outside the directory).
-- ------------------------------------------------------------
create function public.set_my_phone(p_phone text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid ();
begin
  if v_uid is null then
    raise exception 'no authenticated user' using errcode = '42501';
  end if;

  update public.people pe
  set phone = private.normalize_phone (p_phone)
  where pe.profile_id = v_uid;

  if not found then
    raise exception 'no person for the current user' using errcode = 'P0002';
  end if;
end;
$$;

create function public.set_my_marketing(p_granted boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid ();
  v_id uuid;
begin
  if v_uid is null then
    raise exception 'no authenticated user' using errcode = '42501';
  end if;
  if p_granted is null then
    raise exception 'marketing must be true or false' using errcode = '22023';
  end if;

  select pe.id into v_id from public.people pe where pe.profile_id = v_uid;
  if v_id is null then
    raise exception 'no person for the current user' using errcode = 'P0002';
  end if;

  perform private.set_marketing (v_id, p_granted, 'self');
end;
$$;

revoke execute on function public.admin_search_people (text, int) from public, anon, authenticated;
revoke execute on function public.admin_get_person (uuid) from public, anon, authenticated;
revoke execute on function public.admin_find_duplicate_people (text, text, uuid) from public, anon, authenticated;
revoke execute on function public.admin_save_person (uuid, text, text, text, text, text, boolean) from public, anon, authenticated;
revoke execute on function public.admin_delete_person (uuid) from public, anon, authenticated;
revoke execute on function public.set_my_phone (text) from public, anon, authenticated;
revoke execute on function public.set_my_marketing (boolean) from public, anon, authenticated;

grant execute on function public.admin_search_people (text, int) to authenticated;
grant execute on function public.admin_get_person (uuid) to authenticated;
grant execute on function public.admin_find_duplicate_people (text, text, uuid) to authenticated;
grant execute on function public.admin_save_person (uuid, text, text, text, text, text, boolean) to authenticated;
grant execute on function public.admin_delete_person (uuid) to authenticated;
grant execute on function public.set_my_phone (text) to authenticated;
grant execute on function public.set_my_marketing (boolean) to authenticated;

-- ------------------------------------------------------------
-- Backfill: every existing account in the directory gets its person. No
-- person without an account exists yet, so none is linked here.
-- ------------------------------------------------------------
select private.ensure_account_person (p.id) from public.profiles p;

-- ------------------------------------------------------------
-- Contract for the adapters and the pages (T5 onward).
--
-- Table public.people (members read their own row, the admin every row):
--   id uuid, profile_id uuid null (the account; null = without an account),
--   first_name text null, last_name text null (only without an account),
--   phone text null (E.164), dni text null (8 digits), email text null (lower
--   case; only without an account), marketing_granted_at timestamptz null,
--   marketing_granted_by text null ('self' | 'admin'),
--   marketing_withdrawn_at timestamptz null, created_at timestamptz.
--   Marketing is granted when marketing_granted_at is not null and
--   marketing_withdrawn_at is null.
--
-- Directory row (admin_search_people, admin_get_person):
--   id uuid (the person), account_id uuid null, full_name text (the account's
--   name, or first and last name), first_name text null, last_name text null,
--   email text null (the account's, or the person's), phone text null,
--   dni text null, marketing_granted_at timestamptz null,
--   marketing_granted_by text null, marketing_withdrawn_at timestamptz null,
--   paid_until date null, is_active boolean (the pase libre).
--
-- Functions (EXECUTE for authenticated):
--   admin_search_people(q text, lim int default 50) returns setof directory row,
--     ordered by full_name, id. 42501 not admin; 22023 lim outside 1..200.
--   admin_get_person(p_id uuid) returns setof directory row (0 or 1 row).
--     42501 not admin.
--   admin_find_duplicate_people(p_email text, p_phone text, p_exclude uuid default null)
--     returns setof (id uuid, account_id uuid, full_name text,
--     email_matches boolean, phone_matches boolean). 42501 not admin;
--     22023 an invalid email or phone.
--   admin_save_person(p_id uuid, p_first_name text, p_last_name text,
--     p_phone text, p_dni text, p_email text, p_marketing boolean) returns uuid
--     (p_id null registers, else edits a person without an account). 42501 not
--     admin; 22023 a blank or too long name (1..60), a DNI that is not 8
--     digits, an invalid phone or email, a null marketing; P0002 no person
--     without an account has p_id.
--   admin_delete_person(p_id uuid) returns void. 42501 not admin; P0002 no
--     person without an account has p_id.
--   set_my_phone(p_phone text) returns void (blank removes it).
--     42501 not signed in; 22023 an invalid phone; P0002 the caller has no person.
--   set_my_marketing(p_granted boolean) returns void. 42501 not signed in;
--     22023 null; P0002 the caller has no person.
--
-- The email sign-up's metadata may carry `marketing_consent: true`.
-- Phone input: a Peruvian mobile with or without 51/+51; anything else in
-- international form (+ and country code).
-- ------------------------------------------------------------
