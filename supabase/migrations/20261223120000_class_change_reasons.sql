-- Reasons of a class change (odd/tasks/class-reasons S1-S3): why a class of a
-- course was cancelled, postponed or given by another teacher, from a list
-- grouped by who is responsible (the teacher, the academy, an external cause or
-- another reason). It helps the admin decide deductions and agreements; no
-- policy is stored.
--
-- The list is data: the owner adds rows from the dashboard, and the API only
-- reads it. The text each record already had becomes the reason's detail.
-- shortcut: the database accepts a text without a reason, because the code
-- before this migration sends only that; the forms demand the reason. Make
-- reason_id not null once no older record lacks it.

create table public.class_change_reasons (
  id text primary key check (id ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  party text not null check (party in ('teacher', 'academy', 'external', 'other')),
  label text not null check (char_length(label) between 1 and 80),
  position integer not null,
  -- 'other' is read by its text, never by its label, so its group has no more reasons.
  constraint class_change_reasons_other check ((id = 'other') = (party = 'other'))
);

insert into public.class_change_reasons (id, party, label, position) values
  ('teacher-emergency', 'teacher', 'Emergencia', 10),
  ('teacher-health', 'teacher', 'Salud', 20),
  ('teacher-personal', 'teacher', 'Personal', 30),
  ('academy-not-opened', 'academy', 'El encargado no abrió', 40),
  ('academy-manager-health', 'academy', 'Salud del encargado', 50),
  ('academy-maintenance', 'academy', 'Mantenimiento del local', 60),
  ('external-holiday', 'external', 'Feriado decretado', 70),
  ('external-strike', 'external', 'Paro', 80),
  ('other', 'other', 'Otro motivo', 90);

alter table public.class_change_reasons enable row level security;

revoke all on public.class_change_reasons from public, anon, authenticated;
grant select on public.class_change_reasons to authenticated;

create policy class_change_reasons_admin_select on public.class_change_reasons for select to authenticated
using ((select private.is_admin ()));

-- ------------------------------------------------------------
-- The reason of each record. 'other' says nothing by itself: it needs the text.
-- ------------------------------------------------------------
alter table public.class_cancellation_reasons
  add column reason_id text references public.class_change_reasons (id) on delete restrict,
  alter column reason drop not null,
  add constraint class_cancellation_reasons_given check (reason is not null or coalesce(reason_id, 'other') <> 'other');

alter table public.class_postponement_reasons
  add column reason_id text references public.class_change_reasons (id) on delete restrict,
  alter column reason drop not null,
  add constraint class_postponement_reasons_given check (reason is not null or coalesce(reason_id, 'other') <> 'other');

alter table public.class_replacement_notes
  add column reason_id text references public.class_change_reasons (id) on delete restrict,
  alter column note drop not null,
  add constraint class_replacement_notes_given check (note is not null or coalesce(reason_id, 'other') <> 'other');

-- ------------------------------------------------------------
-- admin_taught_classes (20261222120000_teacher_payments.sql) also returns the
-- reason of a replacement. Dropped first because its result changes.
-- ------------------------------------------------------------
drop function public.admin_taught_classes (date, date);

create function public.admin_taught_classes(p_from date, p_to date)
returns table (
  kind text,
  course_id uuid,
  single_class_id uuid,
  class_name text,
  teacher_id text,
  titular_id text,
  replacement_note text,
  class_date date,
  starts_at time,
  ends_at time,
  original_date date,
  replacement_reason_party text,
  replacement_reason_label text
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not private.is_admin () then
    raise exception 'only an admin reads the taught classes' using errcode = '42501';
  end if;
  if p_from is null or p_to is null or p_to < p_from or p_to - p_from > 62 then
    raise exception 'the range is at most 62 days' using errcode = '22023';
  end if;
  return query
  -- private.class_occurrences keys a moved class by its original date and start, as
  -- class_replacements and private.class_ended do.
  select
    'course'::text,
    s.course_id,
    null::uuid,
    null::text,
    coalesce(r.teacher_id, c.teacher_id),
    case when r.teacher_id <> c.teacher_id then c.teacher_id end,
    n.note,
    coalesce(s.new_date, s.class_date),
    coalesce(s.new_starts_at, s.starts_at),
    coalesce(s.new_ends_at, s.ends_at),
    case when s.new_date is not null then s.class_date end,
    w.party,
    w.label
  from private.class_occurrences (p_from, p_to) s
  join public.courses c on c.id = s.course_id
  left join public.class_replacements r
    on r.course_id = s.course_id and r.date = s.class_date and r.starts_at = s.starts_at
  left join public.class_replacement_notes n on n.replacement_id = r.id
  left join public.class_change_reasons w on w.id = n.reason_id
  where coalesce(r.teacher_id, c.teacher_id) is not null
    and private.class_ended (s.course_id, s.class_date, s.starts_at, s.ends_at, now ())
  union all
  select
    'single'::text,
    null::uuid,
    sc.id,
    sc.name,
    sc.teacher_id,
    null::text,
    null::text,
    sc.day,
    sc.starts_at,
    sc.ends_at,
    null::date,
    null::text,
    null::text
  from public.single_classes sc
  where sc.day between p_from and p_to
    and private.class_ended (sc.day, sc.ends_at, now ())
  order by 8, 9;
end;
$$;

revoke execute on function public.admin_taught_classes (date, date) from public, anon;
grant execute on function public.admin_taught_classes (date, date) to authenticated;
