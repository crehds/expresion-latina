-- ------------------------------------------------------------
-- A teacher sees an account's name only with its consent (the owner,
-- 2026-12-09: "Sino dió su consentimiento, no se ve el nombre").
--   * private.roster_name gave a teacher an account's profile name with no
--     consent check. It now gives none when the profile has no consent_at;
--     the teacher's screens show "Participante" and say why.
--   * Both rosters that name people to a teacher call it: class_roster and
--     single_class_roster. The admin's names are unchanged (the directory's
--     rule: consent and a confirmed email), and so are a guest's.
--   * It reads profiles now, so it is stable instead of immutable. The
--     signature and the revoked grants are unchanged.
-- ------------------------------------------------------------
create or replace function private.roster_name(
  p_admin boolean, p_directory_name text, p_profile_id uuid, p_first text, p_last text, p_profile_name text
)
returns text
language sql
stable
set search_path = ''
as $$
  select case
    when p_admin then p_directory_name
    when p_profile_id is null then p_first || ' ' || p_last
    when exists (
      select 1 from public.profiles pr where pr.id = p_profile_id and pr.consent_at is not null
    ) then nullif(private.trim_text (p_profile_name), '')
  end;
$$;
