-- Retention of people and subscriptions, and the new privacy notice
-- (business model delivery 3, odd/tasks/business-model-d3-people T3c, S12:
-- "Vamos con lo que propones para el manejo de los datos de las personas sin
-- cuenta." -- "Confirmado"). Proven by
-- supabase/tests/database/account_lifecycle.test.sql (Groups K, L, M); the
-- retention figure is tied to src/features/accounts/domain/retentionTerms.js
-- by retentionTerms.test.js.
--
-- 1. A person without an account is deleted after 2 years with no activity.
--    Activity: their creation and their last edit (people.updated_at, dated by
--    a trigger on every update: the admin's edits, the marketing box), the
--    creation and the decision (confirm, reject, cancel) of their
--    subscriptions, and the date and the recording of their payments.
--    Attendance joins in delivery 4. Their subscriptions and payments stay,
--    with no person ("persona eliminada"): subscriptions.person_id is ON
--    DELETE SET NULL. Same pattern as the account purges of
--    20260924160000_account_lifecycle.sql: one SECURITY DEFINER function, one
--    pg_cron job of its own (hourly, at :37), a `raise log` of the count.
-- 2. An account is dormant only if its person's subscriptions and payments
--    are 2 years old too: a member who pays at the desk and never signs in
--    keeps the account. The account's person is people.profile_id = the
--    account's id.
-- 3. The privacy notice changes (people without an account, the marketing
--    consent, subscriptions and payments, this retention), so it gets a new
--    version; CURRENT_NOTICE_VERSION in noticeVersion.js names it.

-- ------------------------------------------------------------
-- A person's last edit.
-- ------------------------------------------------------------
alter table public.people add column updated_at timestamptz;
update public.people set updated_at = created_at;
alter table public.people alter column updated_at set not null, alter column updated_at set default now();

create function private.touch_people_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

revoke execute on function private.touch_people_updated_at () from public, anon, authenticated;

create trigger people_touch_updated_at
before update on public.people
for each row execute function private.touch_people_updated_at ();

-- ------------------------------------------------------------
-- The latest subscription activity of a person: the creation and decision of
-- their subscriptions, and the date and recording of their payments. Null
-- when they have none.
-- ------------------------------------------------------------
create function private.person_subscription_activity(p_person_id uuid)
returns timestamptz
language sql
stable
set search_path = ''
as $$
  select max(greatest(s.created_at, s.decided_at, x.paid_on::timestamptz, x.created_at))
  from public.subscriptions s
  left join public.subscription_payments x on x.subscription_id = s.id
  where s.person_id = p_person_id;
$$;

revoke execute on function private.person_subscription_activity (uuid) from public, anon, authenticated;

-- ------------------------------------------------------------
-- 1. The people purge.
-- ------------------------------------------------------------
create function private.purge_dormant_people()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_count integer;
begin
  delete from public.people pe
  where pe.profile_id is null
    and greatest(pe.created_at, pe.updated_at, private.person_subscription_activity (pe.id))
      < now() - interval '2 years';

  get diagnostics v_count = row_count;

  raise log 'purge_dormant_people deleted % person(s)', v_count;

  return v_count;
end;
$$;

revoke execute on function private.purge_dormant_people () from public, anon, authenticated;

select cron.schedule(
  'purge-dormant-people',
  '37 * * * *',
  $$select private.purge_dormant_people();$$
);

-- ------------------------------------------------------------
-- 2. The dormant account purge, with the person's subscriptions and payments
-- among its signals (the other five are unchanged).
-- ------------------------------------------------------------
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
-- 3. The new privacy notice version.
-- ------------------------------------------------------------
insert into public.privacy_notice_versions (version) values ('2026-12-02');

-- ------------------------------------------------------------
-- Contract:
--   public.people gains updated_at timestamptz (not null; the last change of
--     the row, set by a trigger).
--   private.purge_dormant_people () returns integer (people deleted); pg_cron
--     job 'purge-dormant-people', '37 * * * *'.
--   private.purge_dormant_accounts () also counts the account's person's
--     subscriptions (created, decided) and payments (paid_on, recorded).
--   privacy_notice_versions gains '2026-12-02'.
-- ------------------------------------------------------------
