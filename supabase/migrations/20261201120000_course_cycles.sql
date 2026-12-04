-- Course cycles (odd/tasks/course-cycles S1, S2, S5, S6, S8): the weekly
-- schedule moves from the course to its cycles, a cycle may be open (no end)
-- and carries the monthly price; the course keeps only the full-course price.
-- Proven by supabase/tests/database/course_cycles.test.sql.
--
-- Database Security Contract for this file:
-- - Prices stay readable as in catalog_base: anon and authenticated SELECT
--   whole tables, course_cycles and cycle_slots included.
-- - Writes keep the catalog_base pattern: `<table>_admin_*` policies on
--   private.is_admin(), full-table INSERT/UPDATE/DELETE grants.

-- ------------------------------------------------------------
-- Schema
-- ------------------------------------------------------------
-- An open cycle has no end: daterange(starts_on, null, '[]') is unbounded,
-- so the existing exclusion constraint already rejects any later cycle of
-- the same course.
alter table public.course_cycles alter column ends_on drop not null;
alter table public.course_cycles drop constraint course_cycles_ordered;
alter table public.course_cycles add constraint course_cycles_ordered
  check (ends_on is null or ends_on >= starts_on);
alter table public.course_cycles add column monthly_price numeric(10, 2)
  check (monthly_price >= 0);

alter table public.courses add column course_price numeric(10, 2)
  check (course_price >= 0);

create table public.cycle_slots (
  id uuid primary key default gen_random_uuid (),
  cycle_id uuid not null references public.course_cycles (id) on delete cascade,
  weekday smallint not null check (weekday between 0 and 6),
  starts_at time not null,
  ends_at time not null,
  constraint cycle_slots_ordered check (ends_at > starts_at),
  constraint cycle_slots_unique unique (cycle_id, weekday, starts_at)
);

-- ------------------------------------------------------------
-- Convert existing rows (production holds owner test data), in order
-- ------------------------------------------------------------
insert into public.course_cycles (course_id, starts_on, ends_on)
select c.id, c.starts_on, c.ends_on
from public.courses c
where not exists (select 1 from public.course_cycles cc where cc.course_id = c.id);

update public.course_cycles cc
set monthly_price = c.monthly_price
from public.courses c
where c.id = cc.course_id;

insert into public.cycle_slots (cycle_id, weekday, starts_at, ends_at)
select cc.id, s.weekday, s.starts_at, s.ends_at
from public.course_slots s
join public.course_cycles cc on cc.course_id = s.course_id;

drop table public.course_slots;
alter table public.courses drop column monthly_price;

-- ------------------------------------------------------------
-- Privileges and policies
-- ------------------------------------------------------------
alter table public.cycle_slots enable row level security;
revoke all on public.cycle_slots from public, anon, authenticated;
grant select on public.cycle_slots to anon, authenticated;
grant insert, update, delete on public.cycle_slots to authenticated;

grant select on public.course_cycles to anon;

drop policy course_cycles_admin_select on public.course_cycles;
create policy course_cycles_select on public.course_cycles for select to anon, authenticated using (true);
create policy cycle_slots_select on public.cycle_slots for select to anon, authenticated using (true);

create policy cycle_slots_admin_insert on public.cycle_slots for insert to authenticated
with check ((select private.is_admin ()));
create policy cycle_slots_admin_update on public.cycle_slots for update to authenticated
using ((select private.is_admin ())) with check ((select private.is_admin ()));
create policy cycle_slots_admin_delete on public.cycle_slots for delete to authenticated
using ((select private.is_admin ()));
