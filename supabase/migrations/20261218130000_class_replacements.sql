-- Teacher replacements (odd/tasks/teacher-replacements S3 S4): another teacher
-- gives one class of a course. The course keeps its titular teacher everywhere;
-- the class adds the note "Esta clase la dicta <replacement> en reemplazo."
--
-- class_replacements is public like class_cancellations, because the schedule
-- shows that note to anyone: course, date, start time and the replacement.
-- Its optional internal note is admin only, so it lives in
-- class_replacement_notes. Only the admin writes either.
--
-- A replacement names a real occurrence, past ones included (the same check a
-- cancellation runs). A cancelled class has no replacement: recording one on a
-- cancelled class is refused, and cancelling a class drops its replacement.
-- The replacement teacher is restricted, so a teacher who replaced a class
-- cannot be deleted while the record exists (delivery 7 counts these classes).

create table public.class_replacements (
  id uuid primary key default gen_random_uuid (),
  course_id uuid not null references public.courses (id) on delete cascade,
  date date not null,
  starts_at time not null,
  teacher_id text not null references public.teachers (id) on delete restrict,
  created_at timestamptz not null default now (),
  constraint class_replacements_unique unique (course_id, date, starts_at)
);

create table public.class_replacement_notes (
  replacement_id uuid primary key references public.class_replacements (id) on delete cascade,
  note text not null check (char_length(note) between 1 and 500)
);

-- The occurrence must exist: the cancellation's check reads only course_id,
-- date and starts_at, which this table names the same way.
create trigger class_replacements_name_an_occurrence
before insert or update of course_id, date, starts_at on public.class_replacements
for each row execute function private.check_class_cancellation ();

-- ------------------------------------------------------------
-- A cancelled class cannot be replaced. SECURITY DEFINER so it sees every
-- cancellation whatever the caller may read.
-- shortcut: a replacement and a cancellation of the same class saved at the
-- same instant in two transactions both pass; one admin writes, so add a lock
-- if several people ever manage the schedule.
-- ------------------------------------------------------------
create function private.check_class_replacement()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if exists (
    select 1
    from public.class_cancellations x
    where x.course_id = new.course_id
      and x.date = new.date
      and x.starts_at = new.starts_at
  ) then
    raise exception 'course % is cancelled on % at %', new.course_id, new.date, new.starts_at
      using errcode = '23514';
  end if;
  return new;
end;
$$;

revoke execute on function private.check_class_replacement () from public, anon, authenticated;

create trigger class_replacements_not_cancelled
before insert or update of course_id, date, starts_at on public.class_replacements
for each row execute function private.check_class_replacement ();

-- ------------------------------------------------------------
-- Cancelling a class drops its replacement (and, by cascade, its note).
-- SECURITY DEFINER so the delete does not depend on the caller's policies.
-- ------------------------------------------------------------
create function private.drop_replacement_of_cancelled_class()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.class_replacements r
  where r.course_id = new.course_id
    and r.date = new.date
    and r.starts_at = new.starts_at;
  return null;
end;
$$;

revoke execute on function private.drop_replacement_of_cancelled_class () from public, anon, authenticated;

create trigger class_cancellations_drop_replacement
after insert or update of course_id, date, starts_at on public.class_cancellations
for each row execute function private.drop_replacement_of_cancelled_class ();

-- ------------------------------------------------------------
-- Privileges and policies
-- ------------------------------------------------------------
alter table public.class_replacements enable row level security;
alter table public.class_replacement_notes enable row level security;

revoke all on public.class_replacements from public, anon, authenticated;
revoke all on public.class_replacement_notes from public, anon, authenticated;
grant select on public.class_replacements to anon, authenticated;
grant insert, update, delete on public.class_replacements to authenticated;
grant select, insert, update, delete on public.class_replacement_notes to authenticated;

create policy class_replacements_select on public.class_replacements for select to anon, authenticated
using (true);
create policy class_replacements_admin_insert on public.class_replacements for insert to authenticated
with check ((select private.is_admin ()));
create policy class_replacements_admin_update on public.class_replacements for update to authenticated
using ((select private.is_admin ())) with check ((select private.is_admin ()));
create policy class_replacements_admin_delete on public.class_replacements for delete to authenticated
using ((select private.is_admin ()));

create policy class_replacement_notes_admin_select on public.class_replacement_notes for select to authenticated
using ((select private.is_admin ()));
create policy class_replacement_notes_admin_insert on public.class_replacement_notes for insert to authenticated
with check ((select private.is_admin ()));
create policy class_replacement_notes_admin_update on public.class_replacement_notes for update to authenticated
using ((select private.is_admin ())) with check ((select private.is_admin ()));
create policy class_replacement_notes_admin_delete on public.class_replacement_notes for delete to authenticated
using ((select private.is_admin ()));
