-- Catalog base (business model delivery 1, odd/tasks/business-model-d1-base
-- S2-S9): the academy's rooms, genres, teachers, holidays and courses move
-- from the published workbook (src/data/academy.json) into the database.
-- Proven by supabase/tests/database/catalog_base.test.sql.
--
-- This supersedes Design D2's "the database never stores the schedule"
-- (owner decision 2026-11-28: everything moves to the database). The
-- attendance_confirmations snapshot columns stay as they are: the pase libre
-- flow still sends genre_id and room_key, and the ids below keep the same
-- slugs the workbook produced, so those values keep matching.
--
-- Database Security Contract for this file:
-- - The public site reads the catalog with no session, so rooms, genres,
--   teachers, teacher_genres, holidays, courses and course_slots get SELECT
--   for anon and authenticated, with a `using (true)` policy. The only
--   personal data is each teacher's public profile (name, bio, birth date,
--   social links), which the site already publishes today from the
--   workbook. A course's monthly price is readable too.
-- - teacher_accounts (which account belongs to a teacher) and course_cycles
--   are admin-only for now: SELECT for authenticated, filtered by an
--   is_admin policy, and nothing at all for anon.
-- - Only an admin writes, through `<table>_admin_insert|update|delete`
--   policies built on private.is_admin(), as paid_periods does. Unlike
--   paid_periods, INSERT and UPDATE are granted on whole tables: no column
--   here is off limits to the admin (created_at is informational only).
-- Every table revokes first: Supabase's default privileges grant anon and
-- authenticated on any new public table (see
-- 20260924130000_profiles_and_consent.sql).
--
-- CHECK constraints use literals and regular expressions only, never a
-- project function: Postgres checks EXECUTE on any function a CHECK calls,
-- for every role that writes the table (catalog_privileges check 9).

-- ------------------------------------------------------------
-- rooms (S8): one room today; a second room or site later is a new row.
-- ------------------------------------------------------------
create table public.rooms (
  id text primary key check (id ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  name text not null check (char_length(name) between 1 and 120)
);

insert into public.rooms (id, name) values ('sala-1', 'Sala 1');

-- ------------------------------------------------------------
-- genres: same fields as academy.schema.json. video_ids point at the
-- bundled videos, which stay in the workbook until delivery 8.
-- ------------------------------------------------------------
create table public.genres (
  id text primary key check (id ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  name text not null check (char_length(name) between 1 and 120),
  kind text not null default 'class' check (kind in ('class', 'rehearsal')),
  description text not null default '' check (char_length(description) <= 2000),
  accent_color text check (char_length(accent_color) between 1 and 32),
  video_ids text[] not null default '{}',
  -- Display order: the workbook's row order, which the public pages keep.
  position int not null default 0
);

-- ------------------------------------------------------------
-- teachers: the public profile. image_key names a bundled photo
-- (src/assets/images/teachers) until delivery 8 moves photos to Storage.
-- ------------------------------------------------------------
create table public.teachers (
  id text primary key check (id ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  name text not null check (char_length(name) between 1 and 120),
  short_name text not null default '' check (char_length(short_name) <= 60),
  image_key text check (char_length(image_key) between 1 and 200),
  bio text not null default '' check (char_length(bio) <= 4000),
  facebook_url text check (char_length(facebook_url) <= 500),
  instagram_url text check (char_length(instagram_url) <= 500),
  tiktok_url text check (char_length(tiktok_url) <= 500),
  -- A year alone or a full date, as the workbook allows (academy.schema.json).
  birth_date text check (birth_date ~ '^[0-9]{4}(-[0-9]{2}-[0-9]{2})?$'),
  -- [{ "title": text, "year": int | null }], validated by the admin screen.
  achievements jsonb not null default '[]' check (jsonb_typeof(achievements) = 'array'),
  video_ids text[] not null default '{}',
  position int not null default 0
);

create table public.teacher_genres (
  teacher_id text not null references public.teachers (id) on delete cascade,
  genre_id text not null references public.genres (id) on delete cascade,
  position int not null default 0,
  primary key (teacher_id, genre_id)
);

-- ------------------------------------------------------------
-- teacher_accounts (S9): links a teacher to the account they sign in with.
-- What a linked teacher can see arrives in delivery 4; until then only an
-- admin reads or writes these rows. Deleting the account removes the link,
-- never the teacher.
-- ------------------------------------------------------------
create table public.teacher_accounts (
  teacher_id text primary key references public.teachers (id) on delete cascade,
  profile_id uuid not null unique references public.profiles (id) on delete cascade
);

-- ------------------------------------------------------------
-- holidays (S7): the admin's list of days with no classes.
-- ------------------------------------------------------------
create table public.holidays (
  day date primary key,
  name text not null check (char_length(name) between 1 and 120)
);

-- ------------------------------------------------------------
-- courses (S3, S6): a course belongs to one genre, one room and (except a
-- rehearsal or a still-unassigned course) one titular teacher. It starts
-- on any date and may end. Its class count is never stored (S5): it is
-- computed from course_slots, the cycle and the holidays.
-- ------------------------------------------------------------
create table public.courses (
  id uuid primary key default gen_random_uuid (),
  genre_id text not null references public.genres (id) on delete restrict,
  teacher_id text references public.teachers (id) on delete restrict,
  room_id text not null references public.rooms (id) on delete restrict,
  level text check (char_length(level) between 1 and 60),
  note text check (char_length(note) between 1 and 200),
  monthly_price numeric(10, 2) check (monthly_price >= 0),
  starts_on date not null,
  ends_on date,
  created_at timestamptz not null default now (),
  constraint courses_ordered check (ends_on is null or ends_on >= starts_on)
);

-- A course meets 1, 2 or 3 times a week (S3), possibly at different times.
-- weekday follows academy.json days: 0 = Sunday ... 6 = Saturday.
create table public.course_slots (
  id uuid primary key default gen_random_uuid (),
  course_id uuid not null references public.courses (id) on delete cascade,
  weekday smallint not null check (weekday between 0 and 6),
  starts_at time not null,
  ends_at time not null,
  constraint course_slots_ordered check (ends_at > starts_at),
  constraint course_slots_unique unique (course_id, weekday, starts_at)
);

-- ------------------------------------------------------------
-- course_cycles (S4): explicit date ranges, a calendar month by default
-- (proposed by the admin screen), whose start the admin can move earlier.
-- Two cycles of one course never overlap. Admin-only until students buy
-- plans in delivery 3.
-- ------------------------------------------------------------
create table public.course_cycles (
  id uuid primary key default gen_random_uuid (),
  course_id uuid not null references public.courses (id) on delete cascade,
  starts_on date not null,
  ends_on date not null,
  constraint course_cycles_ordered check (ends_on >= starts_on),
  constraint course_cycles_no_overlap exclude using gist (
    course_id with =,
    daterange (starts_on, ends_on, '[]') with &&
  )
);

-- ------------------------------------------------------------
-- Privileges and policies
-- ------------------------------------------------------------
alter table public.rooms enable row level security;
alter table public.genres enable row level security;
alter table public.teachers enable row level security;
alter table public.teacher_genres enable row level security;
alter table public.teacher_accounts enable row level security;
alter table public.holidays enable row level security;
alter table public.courses enable row level security;
alter table public.course_slots enable row level security;
alter table public.course_cycles enable row level security;

revoke all on public.rooms from public, anon, authenticated;
revoke all on public.genres from public, anon, authenticated;
revoke all on public.teachers from public, anon, authenticated;
revoke all on public.teacher_genres from public, anon, authenticated;
revoke all on public.teacher_accounts from public, anon, authenticated;
revoke all on public.holidays from public, anon, authenticated;
revoke all on public.courses from public, anon, authenticated;
revoke all on public.course_slots from public, anon, authenticated;
revoke all on public.course_cycles from public, anon, authenticated;

-- Public catalog: anyone reads; the grants alone never let a client write,
-- only the admin policies below do. rooms has no admin write: one room is
-- data the migration ships.
grant select on public.rooms to anon, authenticated;
grant select on public.genres, public.teachers, public.teacher_genres, public.holidays,
  public.courses, public.course_slots to anon, authenticated;
grant insert, update, delete on public.genres, public.teachers, public.teacher_genres,
  public.holidays, public.courses, public.course_slots to authenticated;

-- Admin-only tables.
grant select, insert, update, delete on public.course_cycles to authenticated;
grant select, insert, delete on public.teacher_accounts to authenticated;

create policy rooms_select on public.rooms for select to anon, authenticated using (true);
create policy genres_select on public.genres for select to anon, authenticated using (true);
create policy teachers_select on public.teachers for select to anon, authenticated using (true);
create policy teacher_genres_select on public.teacher_genres for select to anon, authenticated using (true);
create policy holidays_select on public.holidays for select to anon, authenticated using (true);
create policy courses_select on public.courses for select to anon, authenticated using (true);
create policy course_slots_select on public.course_slots for select to anon, authenticated using (true);

create policy genres_admin_insert on public.genres for insert to authenticated
with check ((select private.is_admin ()));
create policy genres_admin_update on public.genres for update to authenticated
using ((select private.is_admin ())) with check ((select private.is_admin ()));
create policy genres_admin_delete on public.genres for delete to authenticated
using ((select private.is_admin ()));

create policy teachers_admin_insert on public.teachers for insert to authenticated
with check ((select private.is_admin ()));
create policy teachers_admin_update on public.teachers for update to authenticated
using ((select private.is_admin ())) with check ((select private.is_admin ()));
create policy teachers_admin_delete on public.teachers for delete to authenticated
using ((select private.is_admin ()));

create policy teacher_genres_admin_insert on public.teacher_genres for insert to authenticated
with check ((select private.is_admin ()));
create policy teacher_genres_admin_update on public.teacher_genres for update to authenticated
using ((select private.is_admin ())) with check ((select private.is_admin ()));
create policy teacher_genres_admin_delete on public.teacher_genres for delete to authenticated
using ((select private.is_admin ()));

create policy holidays_admin_insert on public.holidays for insert to authenticated
with check ((select private.is_admin ()));
create policy holidays_admin_update on public.holidays for update to authenticated
using ((select private.is_admin ())) with check ((select private.is_admin ()));
create policy holidays_admin_delete on public.holidays for delete to authenticated
using ((select private.is_admin ()));

create policy courses_admin_insert on public.courses for insert to authenticated
with check ((select private.is_admin ()));
create policy courses_admin_update on public.courses for update to authenticated
using ((select private.is_admin ())) with check ((select private.is_admin ()));
create policy courses_admin_delete on public.courses for delete to authenticated
using ((select private.is_admin ()));

create policy course_slots_admin_insert on public.course_slots for insert to authenticated
with check ((select private.is_admin ()));
create policy course_slots_admin_update on public.course_slots for update to authenticated
using ((select private.is_admin ())) with check ((select private.is_admin ()));
create policy course_slots_admin_delete on public.course_slots for delete to authenticated
using ((select private.is_admin ()));

create policy course_cycles_admin_select on public.course_cycles for select to authenticated
using ((select private.is_admin ()));
create policy course_cycles_admin_insert on public.course_cycles for insert to authenticated
with check ((select private.is_admin ()));
create policy course_cycles_admin_update on public.course_cycles for update to authenticated
using ((select private.is_admin ())) with check ((select private.is_admin ()));
create policy course_cycles_admin_delete on public.course_cycles for delete to authenticated
using ((select private.is_admin ()));

create policy teacher_accounts_admin_select on public.teacher_accounts for select to authenticated
using ((select private.is_admin ()));
-- Same rule as paid_periods_admin_insert: only an account that accepted the
-- privacy notice and confirmed its email can be linked, so the link never
-- points at an account a purge is about to delete. Both helpers depend on
-- the row, so they are evaluated per row, not wrapped in an InitPlan.
create policy teacher_accounts_admin_insert on public.teacher_accounts for insert to authenticated
with check (
  (select private.is_admin ())
  and private.has_consent (profile_id)
  and private.has_confirmed_email (profile_id)
);
create policy teacher_accounts_admin_delete on public.teacher_accounts for delete to authenticated
using ((select private.is_admin ()));
