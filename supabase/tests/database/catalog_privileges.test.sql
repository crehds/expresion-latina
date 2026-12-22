-- Catalog-wide privilege guard (Design: Database Security Contract, F6).
--
-- Runs unchanged in every later slice, over an explicit allowlist each
-- slice extends. At PR1a the allowlists started empty (no tables and no
-- SECURITY DEFINER functions this project owned yet); PR1b added real
-- objects (`profiles`, `record_consent`, `private.is_admin`,
-- `private.has_consent`), so checks 5, 6 and 8 now hold against a
-- non-empty allowlist (checks 7 and 9 enforce a fixed rule -- owner
-- `postgres`, `search_path` pinned empty; no CHECK constraint calls a
-- function of this project -- and carry no allowlist of their own).
-- Checks 5b, 6b, 7-pos, 7b, 8-pos, 8b and 9b fixture a
-- real case each, assert the guard's own queries classify it correctly,
-- then drop the fixture explicitly (a SAVEPOINT/ROLLBACK here would also
-- roll back pgTAP's own bookkeeping of the test that just ran, which is
-- exactly what a live run confirmed: explicit DROP does not have that
-- problem, and the outer `rollback;` below still guarantees nothing this
-- file creates survives it).
begin;

select plan(16);

-- Shared guard queries, defined ONCE and reused by both the real checks
-- and their fixture checks below, so a fixture runs the very scan its real
-- check runs. Only the scans are shared: the allowlist anti-join around a
-- scan (`where not exists (select 1 from allowlist ...)`) is written out
-- again in every real check and every fixture check, so a fixture proves
-- that its scan flags a violation, not that the anti-join of the real
-- check above it is written right.
--
-- The ACL scans (tables/views, columns, functions) read straight from the
-- catalogs (pg_class.relacl, pg_attribute.attacl, pg_proc.proacl via
-- aclexplode) instead of information_schema, which only lists grants
-- involving roles enabled for the current session and can miss grants
-- made by other grantors. aclexplode's grantee 0 is the PUBLIC
-- pseudo-role. Objects owned by an extension (pg_depend deptype = 'e')
-- are excluded from every scan here, ACL, definer-ownership and CHECK
-- dependency alike: this project's own tables/functions/columns are what
-- the guard polices, not whatever a future extension installs into these
-- schemas.
create function pg_temp.__catalog_table_grants()
returns table (schema_name text, table_name text, grantee text, privilege text)
language sql
stable
as $fn$
  select n.nspname::text, c.relname::text,
         case when a.grantee = 0 then 'PUBLIC' else a.grantee::regrole::text end,
         a.privilege_type::text
  from pg_class c
  join pg_namespace n on n.oid = c.relnamespace
  cross join lateral aclexplode(coalesce(c.relacl, acldefault('r', c.relowner))) as a
  where n.nspname in ('public', 'private')
    and c.relkind in ('r', 'v', 'm', 'p', 'f')
    and (a.grantee = 0 or a.grantee::regrole::text in ('anon', 'authenticated'))
    and not exists (
      select 1 from pg_depend d where d.objid = c.oid and d.deptype = 'e'
    )
$fn$;

-- Column-scoped grants (e.g. `grant update (full_name) ...`) live in
-- pg_attribute.attacl, not pg_class.relacl -- the table-level scan above
-- cannot see them at all. Any column grant to anon, authenticated or
-- PUBLIC must appear in an explicit allowlist too (PR1b review
-- follow-up, Finding 2): `profiles.full_name` UPDATE for `authenticated`
-- is the only entry the Database Security Contract allows.
create function pg_temp.__catalog_column_grants()
returns table (schema_name text, table_name text, column_name text, grantee text, privilege text)
language sql
stable
as $fn$
  select n.nspname::text, c.relname::text, a.attname::text,
         case when g.grantee = 0 then 'PUBLIC' else g.grantee::regrole::text end,
         g.privilege_type::text
  from pg_attribute a
  join pg_class c on c.oid = a.attrelid
  join pg_namespace n on n.oid = c.relnamespace
  cross join lateral aclexplode(a.attacl) as g
  where n.nspname in ('public', 'private')
    and a.attnum > 0
    and not a.attisdropped
    and a.attacl is not null
    and (g.grantee = 0 or g.grantee::regrole::text in ('anon', 'authenticated'))
    and not exists (
      select 1 from pg_depend d where d.objid = c.oid and d.deptype = 'e'
    )
$fn$;

-- Function EXECUTE grants held by anon or authenticated, for every
-- function this project creates in `public` or `private`, must appear in
-- an explicit allowlist. PUBLIC is covered implicitly: an EXECUTE grant
-- to PUBLIC makes has_function_privilege true for every non-superuser
-- role, including anon and authenticated, so it is caught here too.
create function pg_temp.__catalog_function_grants()
returns table (schema_name text, function_name text, grantee text)
language sql
stable
as $fn$
  select n.nspname::text, p.proname::text, roles.rolename::text
  from pg_proc p
  join pg_namespace n on n.oid = p.pronamespace
  cross join (values ('anon'), ('authenticated')) as roles(rolename)
  where n.nspname in ('public', 'private')
    and has_function_privilege(roles.rolename, p.oid, 'EXECUTE')
    and not exists (
      select 1 from pg_depend d where d.objid = p.oid and d.deptype = 'e'
    )
$fn$;

-- SECURITY DEFINER functions must be owned by `postgres` and pin
-- search_path to empty (Design F3), so a caller-controlled search_path
-- can never redirect an unqualified name inside them to an attacker's
-- object. Postgres stores `set search_path = ''` as the proconfig entry
-- `search_path=""` (search_path is a GUC_LIST_QUOTE setting, quoted even
-- when the list is empty) -- verified against this local database, and
-- asserted on below by the "correctly pinned" fixture.
create function pg_temp.__catalog_definer_violations()
returns table (schema_name text, function_name text)
language sql
stable
as $fn$
  select n.nspname::text, p.proname::text
  from pg_proc p
  join pg_namespace n on n.oid = p.pronamespace
  join pg_roles o on o.oid = p.proowner
  where n.nspname in ('public', 'private')
    and p.prosecdef
    and not exists (
      select 1 from pg_depend d where d.objid = p.oid and d.deptype = 'e'
    )
    and (
      o.rolname <> 'postgres'
      or not exists (
        select 1
        from unnest(coalesce(p.proconfig, '{}'::text[])) as cfg
        where cfg = 'search_path=""'
      )
    )
$fn$;

-- CHECK constraints that depend on a function this project owns in `public`
-- or `private`. Postgres checks EXECUTE on every function a CHECK calls, for
-- whichever role performs the INSERT or UPDATE, so one that a writer may not
-- execute breaks every write by that role -- service_role included, which
-- keeps the table's default privileges: the bug fixed in the profiles CHECK
-- (PR1b3, see profiles_consent.test.sql), which is why the CHECKs of
-- profiles and paid_periods hold a literal instead of a named function. The
-- scan walks pg_depend from the constraint to the function. The functions
-- Postgres ships are pinned and never appear in pg_depend at all, so a CHECK
-- that only calls char_length() and the like is not seen here;
-- extension-owned functions are skipped like everywhere else in this file.
create function pg_temp.__catalog_check_function_dependencies()
returns table (schema_name text, constraint_name text, function_name text)
language sql
stable
as $fn$
  select n.nspname::text, con.conname::text, p.proname::text
  from pg_constraint con
  join pg_depend d
    on d.classid = 'pg_constraint'::regclass
   and d.objid = con.oid
   and d.refclassid = 'pg_proc'::regclass
  join pg_proc p on p.oid = d.refobjid
  join pg_namespace n on n.oid = p.pronamespace
  where con.contype = 'c'
    and n.nspname in ('public', 'private')
    and not exists (
      select 1 from pg_depend e where e.objid = p.oid and e.deptype = 'e'
    )
$fn$;

-- 1. The private schema exists at all.
select has_schema('private', 'the private schema exists');

-- 2-4. `private` stays unreachable through the Data API regardless
-- (config.toml `api.schemas` lists only `public` and `graphql_public`),
-- but PUBLIC and anon must never gain USAGE even if a future config
-- change adds `private` to the exposed schemas by mistake. `authenticated`
-- is the one explicit, allowlisted exception (from PR1b onward): the RLS
-- policies on `public.profiles` call `private.is_admin()` and
-- `private.has_consent()` as the invoking role, which needs USAGE on the
-- schema to resolve those calls at all -- the functions themselves stay
-- unreachable on their own, since EXECUTE is granted only per function
-- (check 6), never at the schema level.
select is(
  has_schema_privilege('public', 'private', 'USAGE'),
  false,
  'PUBLIC has no USAGE on the private schema'
);

select is(
  has_schema_privilege('anon', 'private', 'USAGE'),
  false,
  'anon has no USAGE on the private schema'
);

select is(
  has_schema_privilege('authenticated', 'private', 'USAGE'),
  true,
  'authenticated has USAGE on the private schema (needed to call the RLS policy helpers)'
);

-- 5. Table/view privileges granted to anon, authenticated or PUBLIC, for
-- every table this project creates in `public` or `private`, must appear
-- in an explicit allowlist. Each slice extends it with exactly the grants
-- its own Database Security Contract row requires. `profiles` UPDATE is
-- column-scoped (`full_name` only, PR1b) and never appears here: column
-- grants live in pg_attribute.attacl, which this table-level ACL scan
-- does not read -- check 8 below reads those separately.
select is(
  (
    with allowlist(schema_name, table_name, grantee, privilege) as (
      values
        ('public', 'profiles', 'authenticated', 'SELECT'),
        ('public', 'paid_periods', 'authenticated', 'SELECT'),
        ('public', 'paid_periods', 'authenticated', 'DELETE'),
        ('public', 'attendance_confirmations', 'authenticated', 'SELECT'),
        ('public', 'attendance_confirmations', 'authenticated', 'DELETE'),
        ('public', 'ops_heartbeat', 'authenticated', 'SELECT'),
        -- Catalog base (20261128120000_catalog_base.sql): the public site
        -- reads the catalog as anon; only admin policies let a client write.
        ('public', 'rooms', 'anon', 'SELECT'),
        ('public', 'rooms', 'authenticated', 'SELECT'),
        ('public', 'genres', 'anon', 'SELECT'),
        ('public', 'genres', 'authenticated', 'SELECT'),
        ('public', 'genres', 'authenticated', 'INSERT'),
        ('public', 'genres', 'authenticated', 'UPDATE'),
        ('public', 'genres', 'authenticated', 'DELETE'),
        ('public', 'teachers', 'anon', 'SELECT'),
        ('public', 'teachers', 'authenticated', 'SELECT'),
        ('public', 'teachers', 'authenticated', 'INSERT'),
        ('public', 'teachers', 'authenticated', 'UPDATE'),
        ('public', 'teachers', 'authenticated', 'DELETE'),
        ('public', 'teacher_genres', 'anon', 'SELECT'),
        ('public', 'teacher_genres', 'authenticated', 'SELECT'),
        ('public', 'teacher_genres', 'authenticated', 'INSERT'),
        ('public', 'teacher_genres', 'authenticated', 'UPDATE'),
        ('public', 'teacher_genres', 'authenticated', 'DELETE'),
        ('public', 'holidays', 'anon', 'SELECT'),
        ('public', 'holidays', 'authenticated', 'SELECT'),
        ('public', 'holidays', 'authenticated', 'INSERT'),
        ('public', 'holidays', 'authenticated', 'UPDATE'),
        ('public', 'holidays', 'authenticated', 'DELETE'),
        ('public', 'courses', 'anon', 'SELECT'),
        ('public', 'courses', 'authenticated', 'SELECT'),
        ('public', 'courses', 'authenticated', 'INSERT'),
        ('public', 'courses', 'authenticated', 'UPDATE'),
        ('public', 'courses', 'authenticated', 'DELETE'),
        ('public', 'cycle_slots', 'anon', 'SELECT'),
        ('public', 'cycle_slots', 'authenticated', 'SELECT'),
        ('public', 'cycle_slots', 'authenticated', 'INSERT'),
        ('public', 'cycle_slots', 'authenticated', 'UPDATE'),
        ('public', 'cycle_slots', 'authenticated', 'DELETE'),
        ('public', 'course_cycles', 'anon', 'SELECT'),
        ('public', 'course_cycles', 'authenticated', 'SELECT'),
        ('public', 'course_cycles', 'authenticated', 'INSERT'),
        ('public', 'course_cycles', 'authenticated', 'UPDATE'),
        ('public', 'course_cycles', 'authenticated', 'DELETE'),
        ('public', 'teacher_accounts', 'authenticated', 'SELECT'),
        ('public', 'teacher_accounts', 'authenticated', 'INSERT'),
        ('public', 'teacher_accounts', 'authenticated', 'DELETE'),
        -- Rentals (20261202120000_rentals.sql): rates and cancelled class dates are
        -- public; every other new table is admin only through its policies.
        ('public', 'room_rates', 'anon', 'SELECT'),
        ('public', 'room_rates', 'authenticated', 'SELECT'),
        ('public', 'room_rates', 'authenticated', 'INSERT'),
        ('public', 'room_rates', 'authenticated', 'UPDATE'),
        ('public', 'room_rates', 'authenticated', 'DELETE'),
        ('public', 'renters', 'authenticated', 'SELECT'),
        ('public', 'renters', 'authenticated', 'INSERT'),
        ('public', 'renters', 'authenticated', 'UPDATE'),
        ('public', 'renters', 'authenticated', 'DELETE'),
        ('public', 'rentals', 'authenticated', 'SELECT'),
        ('public', 'rentals', 'authenticated', 'INSERT'),
        ('public', 'rentals', 'authenticated', 'UPDATE'),
        ('public', 'rentals', 'authenticated', 'DELETE'),
        ('public', 'rent_payments', 'authenticated', 'SELECT'),
        ('public', 'rent_payments', 'authenticated', 'INSERT'),
        ('public', 'rent_payments', 'authenticated', 'UPDATE'),
        ('public', 'rent_payments', 'authenticated', 'DELETE'),
        ('public', 'class_cancellations', 'anon', 'SELECT'),
        ('public', 'class_cancellations', 'authenticated', 'SELECT'),
        ('public', 'class_cancellations', 'authenticated', 'INSERT'),
        ('public', 'class_cancellations', 'authenticated', 'UPDATE'),
        ('public', 'class_cancellations', 'authenticated', 'DELETE'),
        ('public', 'recurring_rentals', 'authenticated', 'SELECT'),
        ('public', 'recurring_rentals', 'authenticated', 'INSERT'),
        ('public', 'recurring_rentals', 'authenticated', 'UPDATE'),
        ('public', 'recurring_rentals', 'authenticated', 'DELETE'),
        ('public', 'recurring_rental_cancellations', 'authenticated', 'SELECT'),
        ('public', 'recurring_rental_cancellations', 'authenticated', 'INSERT'),
        ('public', 'recurring_rental_cancellations', 'authenticated', 'UPDATE'),
        ('public', 'recurring_rental_cancellations', 'authenticated', 'DELETE'),
        -- The only public door to rentals: five columns, no row of a cancelled
        -- rental or date, a window of days (see the view's comment).
        ('public', 'rental_blocks', 'anon', 'SELECT'),
        ('public', 'rental_blocks', 'authenticated', 'SELECT'),
        -- Single classes (20261209120000_single_classes.sql): the public door is
        -- this view only, with no row of an ended class and nothing about sign-ups.
        ('public', 'single_class_offers', 'anon', 'SELECT'),
        ('public', 'single_class_offers', 'authenticated', 'SELECT'),
        -- Which single classes were cancelled (20261225120000_single_class_changes.sql):
        -- name, day and hours, never the reason.
        ('public', 'cancelled_single_classes', 'anon', 'SELECT'),
        ('public', 'cancelled_single_classes', 'authenticated', 'SELECT'),
        -- Novedades (20261218120000_news.sql): RLS shows visitors only the posters
        -- visible today; only the admin writes.
        ('public', 'news', 'anon', 'SELECT'),
        ('public', 'news', 'authenticated', 'SELECT'),
        ('public', 'news', 'authenticated', 'INSERT'),
        ('public', 'news', 'authenticated', 'UPDATE'),
        ('public', 'news', 'authenticated', 'DELETE'),
        -- Site content (20261226120000_site_content.sql): anyone reads, only the admin
        -- writes; nobody adds or deletes the studio's row, and what a video lets the
        -- admin write is by column (check 8).
        ('public', 'studio', 'anon', 'SELECT'),
        ('public', 'studio', 'authenticated', 'SELECT'),
        ('public', 'studio', 'authenticated', 'UPDATE'),
        ('public', 'videos', 'anon', 'SELECT'),
        ('public', 'videos', 'authenticated', 'SELECT'),
        ('public', 'videos', 'authenticated', 'DELETE'),
        ('public', 'reviews', 'anon', 'SELECT'),
        ('public', 'reviews', 'authenticated', 'SELECT'),
        ('public', 'reviews', 'authenticated', 'INSERT'),
        ('public', 'reviews', 'authenticated', 'UPDATE'),
        ('public', 'reviews', 'authenticated', 'DELETE'),
        -- Teacher replacements (20261218130000_class_replacements.sql): public like
        -- the cancellations, the schedule names the replacement; only the admin
        -- writes, and only the admin reads or writes the internal notes.
        ('public', 'class_replacements', 'anon', 'SELECT'),
        ('public', 'class_replacements', 'authenticated', 'SELECT'),
        ('public', 'class_replacements', 'authenticated', 'INSERT'),
        ('public', 'class_replacements', 'authenticated', 'UPDATE'),
        ('public', 'class_replacements', 'authenticated', 'DELETE'),
        ('public', 'class_replacement_notes', 'authenticated', 'SELECT'),
        ('public', 'class_replacement_notes', 'authenticated', 'INSERT'),
        ('public', 'class_replacement_notes', 'authenticated', 'UPDATE'),
        ('public', 'class_replacement_notes', 'authenticated', 'DELETE'),
        -- Cancellation agreements (20261219120000_cancellation_agreements.sql): read
        -- only (admin, or a member for their own plans; notes admin only); writes go
        -- through admin_record_agreement and admin_remove_agreement.
        ('public', 'cancellation_agreements', 'authenticated', 'SELECT'),
        ('public', 'cancellation_agreement_notes', 'authenticated', 'SELECT'),
        ('public', 'class_cancellation_reasons', 'authenticated', 'SELECT'),
        ('public', 'class_cancellation_reasons', 'authenticated', 'INSERT'),
        ('public', 'class_cancellation_reasons', 'authenticated', 'UPDATE'),
        ('public', 'class_cancellation_reasons', 'authenticated', 'DELETE'),
        -- Reasons of a class change (20261223120000_class_change_reasons.sql): admin only, read only.
        ('public', 'class_change_reasons', 'authenticated', 'SELECT'),
        -- Rental changes (20261225140000_rental_changes.sql): admin only; the old
        -- dates are written through admin_postpone_rental.
        ('public', 'rental_postponements', 'authenticated', 'SELECT'),
        ('public', 'rental_agreements', 'authenticated', 'SELECT'),
        ('public', 'rental_agreements', 'authenticated', 'INSERT'),
        ('public', 'rental_agreements', 'authenticated', 'DELETE'),
        -- Teacher payments (20261222120000_teacher_payments.sql): admin only.
        ('public', 'teacher_payments', 'authenticated', 'SELECT'),
        ('public', 'teacher_payments', 'authenticated', 'INSERT'),
        ('public', 'teacher_payments', 'authenticated', 'UPDATE'),
        ('public', 'teacher_payments', 'authenticated', 'DELETE'),
        -- Class postponements (20261221120000_class_postponements.sql): public like
        -- the cancellations, only the admin writes; the reason is admin only; the
        -- marks are read only (admin, or a member for their own plans) and written
        -- through admin_mark_postponement_miss and admin_clear_postponement_miss.
        ('public', 'class_postponements', 'anon', 'SELECT'),
        ('public', 'class_postponements', 'authenticated', 'SELECT'),
        ('public', 'class_postponements', 'authenticated', 'INSERT'),
        ('public', 'class_postponements', 'authenticated', 'UPDATE'),
        ('public', 'class_postponements', 'authenticated', 'DELETE'),
        ('public', 'class_postponement_reasons', 'authenticated', 'SELECT'),
        ('public', 'class_postponement_reasons', 'authenticated', 'INSERT'),
        ('public', 'class_postponement_reasons', 'authenticated', 'UPDATE'),
        ('public', 'class_postponement_reasons', 'authenticated', 'DELETE'),
        ('public', 'postponement_misses', 'authenticated', 'SELECT'),
        -- People (20261203120000_people.sql): read only, filtered by RLS to the
        -- caller's own row or, for the admin, every row; writes go through functions.
        ('public', 'people', 'authenticated', 'SELECT'),
        -- Subscriptions (20261204120000_subscriptions.sql): packages are public;
        -- subscriptions, plans and payments are read only, filtered by RLS to the
        -- caller's own person or, for the admin, every row; writes go through functions.
        ('public', 'packages', 'anon', 'SELECT'),
        ('public', 'packages', 'authenticated', 'SELECT'),
        ('public', 'package_courses', 'anon', 'SELECT'),
        ('public', 'package_courses', 'authenticated', 'SELECT'),
        ('public', 'subscriptions', 'authenticated', 'SELECT'),
        ('public', 'subscription_plans', 'authenticated', 'SELECT'),
        ('public', 'subscription_payments', 'authenticated', 'SELECT'),
        -- Attendance (20261208120000_course_attendance.sql): read only, filtered by RLS.
        ('public', 'class_absences', 'authenticated', 'SELECT'),
        ('public', 'makeups', 'authenticated', 'SELECT')
    )
    select count(*)::int
    from pg_temp.__catalog_table_grants() g
    where not exists (
      select 1 from allowlist a
      where a.schema_name = g.schema_name
        and a.table_name = g.table_name
        and a.grantee = g.grantee
        and a.privilege = g.privilege
    )
  ),
  0,
  'no table/view grant to anon, authenticated or PUBLIC falls outside the explicit allowlist'
);

-- 5b. Triangulation for check 5: an empty allowlist and zero violations
-- look identical unless the guard's own query can actually tell a real
-- violation apart. A scratch table is created and checked; Supabase's
-- default privileges already grant anon/authenticated on any new `public`
-- table, so the explicit `grant select ... to anon` below only documents
-- intent -- the table would be flagged either way. The assertion is
-- filtered to this fixture's own name, so it proves what its label says
-- instead of also passing on some unrelated violation.
create table public.__catalog_guard_fixture (id int);
grant select on public.__catalog_guard_fixture to anon;

select is(
  (
    with allowlist(schema_name, table_name, grantee, privilege) as (
      values (null::text, null::text, null::text, null::text)
      limit 0
    )
    select count(*)::int
    from pg_temp.__catalog_table_grants() g
    where g.table_name = '__catalog_guard_fixture'
      and not exists (
        select 1 from allowlist a
        where a.schema_name = g.schema_name
          and a.table_name = g.table_name
          and a.grantee = g.grantee
          and a.privilege = g.privilege
      )
  ) > 0,
  true,
  'the guard flags a table grant to anon that is outside the allowlist'
);

drop table public.__catalog_guard_fixture;

-- 6. EXECUTE privileges on functions in `public` or `private`, held by
-- anon or authenticated, must appear in the same kind of explicit
-- allowlist. Reads through the shared pg_temp function above, which
-- excludes extension-owned functions (pg_depend deptype = 'e') the same
-- way check 5 does (PR1b review follow-up: an earlier revision of this
-- file claimed the inline query already excluded them, which was false --
-- it never read pg_depend at all). 6b fixtures a real violation the way
-- 5b does.
select is(
  (
    with allowlist(schema_name, function_name, grantee) as (
      values
        ('public', 'record_consent', 'authenticated'),
        ('public', 'admin_search_members', 'authenticated'),
        ('public', 'admin_get_member', 'authenticated'),
        ('public', 'delete_my_account', 'authenticated'),
        ('private', 'is_admin', 'authenticated'),
        ('private', 'has_consent', 'authenticated'),
        ('private', 'can_confirm', 'authenticated'),
        ('private', 'has_confirmed_email', 'authenticated'),
        ('public', 'keepalive', 'anon'),
        -- People (20261203120000_people.sql): the admin's directory and writes
        -- (each checks private.is_admin ()) and a member's own phone and consent.
        ('public', 'admin_search_people', 'authenticated'),
        ('public', 'admin_get_person', 'authenticated'),
        ('public', 'admin_find_duplicate_people', 'authenticated'),
        ('public', 'admin_save_person', 'authenticated'),
        ('public', 'admin_delete_person', 'authenticated'),
        ('public', 'set_my_phone', 'authenticated'),
        ('public', 'set_my_marketing', 'authenticated'),
        -- Single classes (20261209120000_single_classes.sql): the admin's writes
        -- and reads, each checks private.is_admin ().
        ('public', 'admin_save_single_class', 'authenticated'),
        ('public', 'admin_list_single_classes', 'authenticated'),
        ('public', 'admin_get_single_class', 'authenticated'),
        ('public', 'admin_single_class_clashes', 'authenticated'),
        ('public', 'admin_cancel_single_class', 'authenticated'),
        ('public', 'admin_restore_single_class', 'authenticated'),
        ('public', 'admin_postpone_single_class', 'authenticated'),
        ('public', 'admin_record_single_class_agreement', 'authenticated'),
        -- Single-class sign-ups (20261209130000_single_class_signups.sql): the
        -- admin's reads and attendance, a member's own sign-up and list, and the
        -- teacher's roster and classes (each checks who calls). The web sign-up
        -- is service_role only and is not listed.
        ('public', 'admin_single_class_signups', 'authenticated'),
        ('public', 'admin_mark_single_class_absence', 'authenticated'),
        ('public', 'admin_clear_single_class_absence', 'authenticated'),
        ('public', 'single_class_roster', 'authenticated'),
        ('public', 'my_single_classes', 'authenticated'),
        ('public', 'my_single_class_signups', 'authenticated'),
        ('public', 'request_single_class', 'authenticated'),
        -- Merging two people (20261209140000_merge_people.sql): the admin's write.
        ('public', 'admin_merge_people', 'authenticated'),
        -- The link the admin confirms (20261203130000_people_admin_link.sql).
        ('public', 'admin_list_person_matches', 'authenticated'),
        ('public', 'admin_link_person', 'authenticated'),
        -- Subscriptions (20261204120000_subscriptions.sql): the admin's functions
        -- check private.is_admin (); a member's request and cancel act on their own person.
        ('public', 'admin_save_package', 'authenticated'),
        ('public', 'admin_delete_package', 'authenticated'),
        ('public', 'admin_create_subscription', 'authenticated'),
        ('public', 'admin_confirm_subscription', 'authenticated'),
        ('public', 'admin_reject_subscription', 'authenticated'),
        ('public', 'admin_record_payment', 'authenticated'),
        ('public', 'admin_list_subscriptions', 'authenticated'),
        ('public', 'request_course_subscription', 'authenticated'),
        ('public', 'request_package_subscription', 'authenticated'),
        ('public', 'cancel_my_subscription', 'authenticated'),
        -- Attendance (20261208120000_course_attendance.sql): the admin's writes
        -- check private.is_admin (); the roster and summaries also admit a linked teacher.
        ('public', 'admin_mark_absence', 'authenticated'),
        ('public', 'admin_clear_absence', 'authenticated'),
        ('public', 'admin_record_makeup', 'authenticated'),
        ('public', 'admin_remove_makeup', 'authenticated'),
        ('public', 'class_roster', 'authenticated'),
        ('public', 'class_summaries', 'authenticated'),
        -- Cancellation agreements: all check private.is_admin ().
        ('public', 'admin_record_agreement', 'authenticated'),
        ('public', 'admin_remove_agreement', 'authenticated'),
        -- Class postponements: all check private.is_admin ().
        ('public', 'admin_mark_postponement_miss', 'authenticated'),
        ('public', 'admin_clear_postponement_miss', 'authenticated'),
        ('public', 'admin_record_postponement_agreement', 'authenticated'),
        ('public', 'admin_record_replacement_agreement', 'authenticated'),
        ('public', 'admin_use_discount', 'authenticated'),
        -- Teacher payments: checks private.is_admin ().
        ('public', 'admin_taught_classes', 'authenticated'),
        -- The monitoring panel (20261224120000_monitoring_panel.sql): each
        -- checks private.is_admin ().
        ('public', 'admin_panel_pending', 'authenticated'),
        ('public', 'admin_panel_money', 'authenticated'),
        -- Rental changes (20261225140000_rental_changes.sql).
        ('public', 'admin_postpone_rental', 'authenticated'),
        ('public', 'admin_panel_absences', 'authenticated')
    )
    select count(*)::int
    from pg_temp.__catalog_function_grants() g
    where not exists (
      select 1 from allowlist a
      where a.schema_name = g.schema_name
        and a.function_name = g.function_name
        and a.grantee = g.grantee
    )
  ),
  0,
  'no function EXECUTE grant to anon or authenticated falls outside the explicit allowlist'
);

-- 6b. Negative triangulation for check 6: a function granted EXECUTE
-- outside the allowlist must be flagged.
create function public.__catalog_guard_fixture_fn()
returns void
language sql
as $fn$
  select null::void;
$fn$;
grant execute on function public.__catalog_guard_fixture_fn () to anon;

select is(
  (
    with allowlist(schema_name, function_name, grantee) as (
      values (null::text, null::text, null::text)
      limit 0
    )
    select count(*)::int
    from pg_temp.__catalog_function_grants() g
    where g.function_name = '__catalog_guard_fixture_fn'
      and not exists (
        select 1 from allowlist a
        where a.schema_name = g.schema_name
          and a.function_name = g.function_name
          and a.grantee = g.grantee
      )
  ) > 0,
  true,
  'the guard flags a function EXECUTE grant that falls outside the allowlist'
);

drop function public.__catalog_guard_fixture_fn ();

-- 7. Every SECURITY DEFINER function in `public` or `private` must be
-- owned by postgres and pin search_path to empty (fixed rule, no
-- allowlist: see the shared query above).
select is(
  (select count(*)::int from pg_temp.__catalog_definer_violations()),
  0,
  'every SECURITY DEFINER function in public/private is owned by postgres and pins search_path to empty'
);

-- 7-pos. Positive triangulation for check 7: a SECURITY DEFINER function
-- owned by postgres with `set search_path = ''` -- the CORRECT shape
-- every later slice's definers use -- must NOT be counted as a violation.
-- Without this, the guard's own query drifting back to matching the
-- literal `search_path=` (instead of the actual stored `search_path=""`)
-- would silently flag every correctly-configured definer added later.
create function private.__catalog_guard_good_definer()
returns void
language plpgsql
security definer
set search_path = ''
as $fn$
begin
end;
$fn$;

select is(
  (
    select count(*)::int
    from pg_temp.__catalog_definer_violations()
    where function_name = '__catalog_guard_good_definer'
  ),
  0,
  'the guard does not flag a correctly-owned SECURITY DEFINER function that pins search_path to empty'
);

drop function private.__catalog_guard_good_definer();

-- 7b. Negative triangulation for check 7: create a SECURITY DEFINER
-- function that intentionally omits `set search_path = ''`, prove the
-- guard's own ownership/search_path scan flags it, then explicitly drop
-- it.
create function private.__catalog_guard_bad_definer()
returns void
language plpgsql
security definer
as $fn$
begin
end;
$fn$;

select is(
  (
    select count(*)::int
    from pg_temp.__catalog_definer_violations()
    where function_name = '__catalog_guard_bad_definer'
  ) > 0,
  true,
  'the guard flags a SECURITY DEFINER function that does not pin search_path to empty'
);

drop function private.__catalog_guard_bad_definer();

-- 8. Column-level grants (pg_attribute.attacl), for every table this
-- project creates in `public` or `private`, must appear in an explicit
-- allowlist too. Check 5 only reads pg_class.relacl and cannot see these
-- (PR1b review follow-up, Finding 2).
select is(
  (
    with allowlist(schema_name, table_name, column_name, grantee, privilege) as (
      values
        ('public', 'profiles', 'full_name', 'authenticated', 'UPDATE'),
        ('public', 'paid_periods', 'member_id', 'authenticated', 'INSERT'),
        ('public', 'paid_periods', 'starts_on', 'authenticated', 'INSERT'),
        ('public', 'paid_periods', 'ends_on', 'authenticated', 'INSERT'),
        ('public', 'paid_periods', 'starts_on', 'authenticated', 'UPDATE'),
        ('public', 'paid_periods', 'ends_on', 'authenticated', 'UPDATE'),
        -- Videos: asset_key is written by migrations only.
        ('public', 'videos', 'id', 'authenticated', 'INSERT'),
        ('public', 'videos', 'title', 'authenticated', 'INSERT'),
        ('public', 'videos', 'youtube_id', 'authenticated', 'INSERT'),
        ('public', 'videos', 'genre_id', 'authenticated', 'INSERT'),
        ('public', 'videos', 'teacher_id', 'authenticated', 'INSERT'),
        ('public', 'videos', 'position', 'authenticated', 'INSERT'),
        ('public', 'videos', 'title', 'authenticated', 'UPDATE'),
        ('public', 'videos', 'youtube_id', 'authenticated', 'UPDATE'),
        ('public', 'videos', 'genre_id', 'authenticated', 'UPDATE'),
        ('public', 'videos', 'teacher_id', 'authenticated', 'UPDATE'),
        ('public', 'videos', 'position', 'authenticated', 'UPDATE'),
        ('public', 'attendance_confirmations', 'class_date', 'authenticated', 'INSERT'),
        ('public', 'attendance_confirmations', 'start_time', 'authenticated', 'INSERT'),
        ('public', 'attendance_confirmations', 'end_time', 'authenticated', 'INSERT'),
        ('public', 'attendance_confirmations', 'genre_id', 'authenticated', 'INSERT'),
        ('public', 'attendance_confirmations', 'room_key', 'authenticated', 'INSERT'),
        ('public', 'attendance_confirmations', 'genre_name', 'authenticated', 'INSERT'),
        ('public', 'attendance_confirmations', 'room_label', 'authenticated', 'INSERT')
    )
    select count(*)::int
    from pg_temp.__catalog_column_grants() g
    where not exists (
      select 1 from allowlist a
      where a.schema_name = g.schema_name
        and a.table_name = g.table_name
        and a.column_name = g.column_name
        and a.grantee = g.grantee
        and a.privilege = g.privilege
    )
  ),
  0,
  'no column-level grant to anon, authenticated or PUBLIC falls outside the explicit allowlist'
);

-- 8-pos. Positive triangulation for check 8: a column grant that matches
-- its own allowlist entry exactly must NOT be flagged.
create table public.__catalog_guard_column_fixture_pos (id int, secret text);
grant update (secret) on public.__catalog_guard_column_fixture_pos to authenticated;

select is(
  (
    with allowlist(schema_name, table_name, column_name, grantee, privilege) as (
      values ('public', '__catalog_guard_column_fixture_pos', 'secret', 'authenticated', 'UPDATE')
    )
    select count(*)::int
    from pg_temp.__catalog_column_grants() g
    where g.table_name = '__catalog_guard_column_fixture_pos'
      and not exists (
        select 1 from allowlist a
        where a.schema_name = g.schema_name
          and a.table_name = g.table_name
          and a.column_name = g.column_name
          and a.grantee = g.grantee
          and a.privilege = g.privilege
      )
  ),
  0,
  'the guard does not flag a column grant that matches its own allowlist entry'
);

drop table public.__catalog_guard_column_fixture_pos;

-- 8b. Negative triangulation for check 8: a widened column grant that is
-- NOT in the allowlist must be flagged.
create table public.__catalog_guard_column_fixture_neg (id int, secret text);
grant update (secret) on public.__catalog_guard_column_fixture_neg to anon;

select is(
  (
    with allowlist(schema_name, table_name, column_name, grantee, privilege) as (
      values (null::text, null::text, null::text, null::text, null::text)
      limit 0
    )
    select count(*)::int
    from pg_temp.__catalog_column_grants() g
    where g.table_name = '__catalog_guard_column_fixture_neg'
      and not exists (
        select 1 from allowlist a
        where a.schema_name = g.schema_name
          and a.table_name = g.table_name
          and a.column_name = g.column_name
          and a.grantee = g.grantee
          and a.privilege = g.privilege
      )
  ) > 0,
  true,
  'the guard flags a column grant that falls outside the allowlist'
);

drop table public.__catalog_guard_column_fixture_neg;

-- 9. No CHECK constraint depends on a function this project owns in
-- `public` or `private` (fixed rule, no allowlist: see the shared query
-- above). The fixture of 9b comes after this check on purpose: the table
-- and the function it creates would be flagged by checks 5 and 6 too.
select is(
  (select count(*)::int from pg_temp.__catalog_check_function_dependencies()),
  0,
  'no CHECK constraint depends on a function that this project defines in public or private'
);

-- 9b. Negative triangulation for check 9: an empty scan and zero violations
-- look identical unless the scan can tell a real one apart. A CHECK that
-- calls a function of this project is created and scanned, filtered to the
-- fixture's own function so it proves what its label says, then both are
-- dropped explicitly (the table first: its constraint depends on the
-- function).
create function public.__catalog_guard_check_fn(p text)
returns boolean
language sql
immutable
as $fn$
  select p is not null;
$fn$;
create table public.__catalog_guard_check_fixture (
  name text,
  constraint __catalog_guard_check_fixture_name_check check (public.__catalog_guard_check_fn (name))
);

select is(
  (
    select count(*)::int
    from pg_temp.__catalog_check_function_dependencies()
    where function_name = '__catalog_guard_check_fn'
  ) > 0,
  true,
  'the guard flags a CHECK constraint that calls a function of this project'
);

drop table public.__catalog_guard_check_fixture;
drop function public.__catalog_guard_check_fn (text);

select * from finish();

rollback;
