-- People: an admin edit that sends no marketing value leaves the consent as
-- it is (native review of 44b2304..6e7d0ad, finding 1). admin_save_person
-- used to require p_marketing, so an edit of an account's phone or DNI had to
-- send one, and an adapter's default would have overwritten the member's own
-- decision as the admin's. Now p_marketing null means "no change" (for a new
-- person: nothing granted). Everything else is as
-- 20261203140000_people_review_fixes.sql left it. Proven by
-- supabase/tests/database/people.test.sql.
--
-- Contract change: admin_save_person(p_id, p_first_name, p_last_name, p_phone,
-- p_dni, p_email, p_marketing) -- p_marketing true grants, false withdraws,
-- null leaves the consent unchanged; it no longer answers 22023 for null.
--
-- No backfill of names here (finding 2): 20261203140000 rebuilt the name
-- checks with ALTER TABLE ... ADD CONSTRAINT, which checks every existing row
-- and aborts the whole migration on the first violation, so a name with
-- surrounding whitespace cannot survive it unnoticed; and no database holds
-- people from the two earlier migrations without that one (none is deployed,
-- and the local stacks are rebuilt by `db reset`), so no row could fail it.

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

  if p_marketing is not null then
    perform private.set_marketing (v_id, p_marketing, 'admin');
  end if;
  return v_id;
end;
$$;
