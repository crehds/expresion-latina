-- Agreements after a teacher replacement (odd/tasks/single-class-rental-changes S5, L7).
--
-- admin_record_replacement_agreement records what the academy agrees with one
-- person of a replaced class who does not accept the replacement: the same
-- table, the same four kinds and the same checks as a cancelled class
-- (private.record_agreement, 20261225130000_single_class_agreements.sql). Nobody
-- is owed one. The agreement does not change the person's attendance.
--
-- Database Security Contract for this file:
-- - It refuses anyone but private.is_admin ().
-- - A member reads the agreements of their own plans, as before, never the
--   internal note.
-- - replacement_id is `on delete restrict`: removing the replacement, or
--   cancelling the class (which drops it), is refused while it has agreements.
-- - Only adds a function: the code in production keeps working.
-- Errors: 42501 not admin; P0002 no replacement or no plan; 22023 a plan that is
-- not confirmed or does not have the class, or an argument that does not fit the
-- kind; 23503 the compensation it would delete was already used.
create function public.admin_record_replacement_agreement(
  p_replacement_id uuid,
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
    'replacement', p_replacement_id, p_plan_id, p_kind, p_compensation, p_amount, p_method, p_refunded_on, p_note
  );
$$;

revoke execute on function
  public.admin_record_replacement_agreement (uuid, uuid, text, jsonb, numeric, text, date, text)
  from public, anon;
grant execute on function
  public.admin_record_replacement_agreement (uuid, uuid, text, jsonb, numeric, text, date, text)
  to authenticated;
