# Supabase (local stack)

Schema, tests and local dev seed data for the Member Attendance feature.
Nothing here talks to a hosted Supabase project unless someone explicitly
runs `supabase link` and `supabase db push` -- this project's own scripts
never do that (see `RESET_WARNING` in `scripts/db/test-db-lib.mjs`).

The sections below cover local development first (Prerequisites through
"Local auth"), then everything needed to run this against a real, hosted
project ("Production runbook" onward).

## Prerequisites

- Docker running -- the CLI needs it to start the local Postgres, Auth and
  storage stack
- No separate CLI install: everything runs through `npx`, pinned to the
  same version as CI (see the `SUPABASE_CLI` comment in
  `scripts/db/test-db-lib.mjs`)

## Bootstrapping

```bash
npm run test:db
```

This starts the local database (`db start`) if it is not already running (the first run
pulls Docker images and can take a few minutes), resets the local database
from `supabase/migrations/`, loads `supabase/seed.sql`, and runs the pgTAP
suite under `supabase/tests/database/`. `runTestDb` in
`scripts/db/test-db-lib.mjs` documents exactly what each step does, and
`RESET_WARNING` there says why it warns before every reset.

To run the whole stack without resetting or testing -- to use the app
against it, or to browse it in Supabase Studio:

```bash
npx --yes supabase@2.117.0 start -x vector
npx --yes supabase@2.117.0 status
```

`db start`, which `npm run test:db` uses, starts only Postgres: no Auth,
Studio or Mailpit, so the app cannot sign anyone in against it. `-x vector`
skips the log collector, which this project does not need.

`status` prints the Studio URL, the database connection string, and
Mailpit's inbox URL. Mailpit catches every email the local Auth service
sends (confirmation links, password resets), so nothing needs a real SMTP
account to test locally.

The local ports are 343xx, not the CLI's 543xx defaults: API
`http://127.0.0.1:34321`, database 34322, Studio `http://127.0.0.1:34323`,
Mailpit `http://127.0.0.1:34324` (`config.toml` explains why). A local
`VITE_SUPABASE_URL` points at `http://127.0.0.1:34321`.

Stop the stack when done:

```bash
npx --yes supabase@2.117.0 stop
```

Until you do, the containers come back every time Docker starts, for example
after a reboot. `stop --all` stops the stacks of every local project at once.
Neither deletes the data; only `--no-backup` would.

## Seed data

`supabase/seed.sql` is synthetic local-only data. It never contains real
personal data and never runs in production. It runs whenever migrations are
applied to a fresh or reset local database -- `supabase db reset`
(including `npm run test:db`), or `supabase db start` the first time it
initializes a brand new local Docker volume (the path CI relies on, since
it never resets). It holds:

- one privacy notice version and one fake member (`seed-member@example.test`);
- a local admin you can sign in with: `admin@example.test` / `local-admin-pass`
  (consent recorded, email confirmed, `is_admin`). Local only, never production;
- a complete, clearly fictional catalog: 12 genres, 12 teachers with full
  profiles (no photos, the site shows initials), 20 courses in `sala-1` with
  weekly slots and cycles, and Peru's national holidays for 2026 and 2027.
  Course and cycle dates are relative to the reset day, so the data stays
  current. One deliberate room clash (course 12, mambo, and course 18, open
  rehearsal, both on Fridays evening) exercises the clash warning.
- ten fictional members, all signing in with `local-member-pass` (consent
  recorded, email confirmed, so no purge touches them). Paid periods are
  relative to the reset day:
  - paid, covering today: `ana.quispe@`, `bruno.salas@` (ends in 5 days),
    `carla.mendoza@` (started 3 days ago), `dario.huaman@`;
  - period ended last month: `elena.paredes@`, `fabian.rios@`;
  - period starting in 7 days: `gabriela.neyra@`;
  - never paid: `hugo.campos@`, `ines.valdez@`, `joaquin.mejia@`
    (all `@example.test`);
- attendance confirmations for the four paid members: about a third of the
  real occurrences of the seeded schedule from 14 days back to 4 days
  ahead, within their period (inside the 30-day retention window). Each
  matches a cycle slot, genre and `sala-1`, so the admin attendance page
  groups them under the right class. Members without an active period
  have none.
- space rentals: one hourly rate for `sala-1` (40.00 from 08:00 to 22:30),
  three fictional renters, and rentals relative to the reset day on hours
  no seeded class uses: one-off rentals (paid, partly paid, unpaid, one in the
  hours of a cancelled class date of course 1, one cancelled with a reason,
  one past and paid, one in the next days with a public text and one
  without) and three repeating rentals (Thursdays with no end and a public
  text, last month paid and this month half paid; Fridays until the end of
  next month with an agreed monthly rent, unpaid, one upcoming date
  cancelled; Mondays cancelled from last week). Whatever the reset weekday,
  the public week shows a block with a text and one without.
- people, packages and subscriptions (delivery 3), relative to the reset day,
  written the way the guarded functions write them (plans through
  `private.insert_plans`, so the triggers set each expiry; payments through
  `private.insert_payment`):
  - six people without an account: Marisol Tapia, Renzo Aguirre and Mariela
    Ccori have a phone, a DNI and the marketing box ticked; Paola Cusi has only
    an email. "Renzo Aguirre" and "Renso Aguirre" share a phone, so the form
    shows "Posible duplicado". "Elena Paredes" has the confirmed email of the
    account `elena.paredes@`, so Personas shows "Posible coincidencia:
    vincular" for her and for that account;
  - three packages of two courses with a monthly price: Salsa + Bachata
    (courses 1 and 3, S/ 290.00), Ritmos tropicales (5 and 6, S/ 230.00) and
    Parejas suaves (7 and 8, S/ 260.00);
  - eleven subscriptions, on the current cycles unless noted (the eleventh is in
    the attendance bullet below):
    - confirmed: `ana.quispe@`, course 1 in full, paid in full (S/ 160.00);
      Marisol, a partial of 4 classes of course 2 at an agreed S/ 90.00, in two
      payments; `bruno.salas@`, the package Salsa + Bachata, overpaid
      (S/ 300.00 of S/ 290.00); Renzo, course 5, partly paid (S/ 70.00 of
      S/ 120.00); Paola, a custom package of courses 6 and 8 at an agreed
      S/ 280.00, paid in full; `dario.huaman@`, course 7, no payment yet;
    - pending web requests: `ines.valdez@`, for the cycle the web offers of
      course 2 (live; the e2e journey confirms it), and `joaquin.mejia@`, for
      last month's cycle of course 19, which shows as "Vencida";
    - rejected, with a reason: `carla.mendoza@`; cancelled by the member:
      `elena.paredes@`;
  - `hugo.campos@` holds nothing, so he can ask to enroll from Clases.
    Every seeded account, the admin included, records the current notice
    version, so signing in goes straight in with no consent screen.
- attendance by course (delivery 4), relative to the reset day, each piece
  inserted only when its condition holds:
  - a teacher account, `valeria.montoya@example.test` / `local-teacher-pass`,
    linked in `teacher_accounts` to Valeria Montoya Ríos, the teacher of
    course 1; "Mis clases" lists her classes. Always inserted;
  - subscription 11 (confirmed, S/ 90.00): `fabian.rios@`, a partial plan from
    the first class of course 19's previous cycle (the one subscription 8 uses),
    where every class has ended: up to 4 classes, always leaving one for the
    make-up. If that cycle has fewer than 2 classes, the previous cycle of the
    first course that has 2; if none does, course 1's current cycle. Always
    inserted;
  - an absence of `ana.quispe@` on the latest class of her plan that has already
    ended in Lima time. Nothing when no class has ended yet;
  - an absence of `fabian.rios@` on the first class of his plan and his make-up
    on the next class of that cycle that is not in his plan and is not cancelled.
    With a previous cycle both always exist; on the current-cycle fallback they
    exist only once that class has ended.

`npm run test:e2e:subscriptions` walks these pages against the local stack and
this seed (port 3000 must be free). As the admin it searches Personas, opens a
person's file, creates a subscription with a first payment and confirms the
pending request of `ines.valdez@` in Inscripciones. As `hugo.campos@` it follows
"Inscribirme" from Clases to `/enroll`, sends the request and finds it pending
in Mi cuenta. It puts the seed back when it ends.

The catalog schema (rooms, genres, teachers, teacher_genres, teacher_accounts,
holidays, courses, course_cycles) is created by
`20261128120000_catalog_base.sql`, which also ships the single room
(`sala-1`). `20261201120000_course_cycles.sql` moves the weekly schedule
from the course to its cycles: each cycle has its own slots
(`cycle_slots`), an optional end and a monthly price, and the course keeps
an optional full-course price. `20261202120000_rentals.sql` adds space
rentals, kept apart from the academy's courses (a course has no renter and no
rent): renters, hourly room rates, one-off rentals within 08:00-22:30 (with an
optional public text and a cancellation that frees the room), rentals that
repeat every week (`recurring_rentals`, with an optional end, a cancellation
from a date on and cancelled single dates in
`recurring_rental_cancellations`), rent payments (of a rental, or of one month
of a repeating rental) and cancelled class dates. The database refuses any
write that would make two things occupy the same room at the same time (a
class, a rental, a repeating rental; SQLSTATE 23P01): whichever write
arrives second is the one refused, whether it adds, moves, extends or
restores something (un-cancelling a rental, a date or a class). A cancelled
date makes room for a one-off rental, never for something that repeats.
A rental or a repeating rental that has payments cannot be deleted (SQLSTATE
23503, `on delete restrict` on `rent_payments`): cancelling it frees the room
and keeps the payments; without payments it is deleted with its cancelled
dates. An agreed monthly rent is charged for the dates the month keeps (inside
the period and not cancelled) over the dates its weekdays have in the whole
month, rounded to the cent; a month that keeps none charges nothing.
Renters, rentals, repeating rentals, their cancelled dates, payments and
cancellation reasons are admin only; rates and cancelled class dates are
public. The public schedule reads rentals only through the view
`public.rental_blocks` (room, date, start, end and the agreed text, for the
rentals that occupy the room from yesterday to eight days ahead). It is a
view on purpose: the tables behind it hold the renter, the rent and the notes
and are admin only, and a column or row grant cannot tell the admin from a
member (both are `authenticated`), so the view, owned by the migration role,
is what picks the five columns and the rows; it runs with a security barrier
and computes the Lima date inline, because a function called inside a view is
checked against the caller. Deploy order: apply this migration in production
before deploying the code that reads it (the public pages request
`class_cancellations` and `rental_blocks`, so they fail to load against an
older database). Pending: renters' phone and email are personal data of
people without an account, so the privacy notice must cover them before
rentals are used in production. No migration loads the genres, teachers or courses: production starts with an
empty catalog that the admin fills in from the admin panel. The public
pages read the catalog with no session (anon), so the public site depends
on the project being up.

## People

`20261203120000_people.sql` adds `public.people`: one row per person, with or
without an account. A person without an account is registered by the admin
with a first and a last name; phone, DNI (8 digits) and email are optional.
Input is normalized on write: trimmed of any whitespace (spaces, tabs, line
breaks), the email in lower case, the phone in
E.164 (a Peruvian mobile may be typed with or without 51 or +51; any other
number must be typed with + and its country code, a Peruvian landline as +51
and its eight digits). The person of an account is the same kind of row with
`profile_id` set; its name is the account's `profiles.full_name` and its email
the account's, so the row holds neither and they cannot drift apart.

- **How an account gets its person.** When it enters the directory: consent
  recorded and email confirmed, the same gates as `admin_search_members`. For
  an email sign-up that is the email confirmation, for a Google sign-up the
  acceptance of the notice, for an account created with both (the seed) its
  creation. Existing accounts got theirs from the migration's backfill. An
  account that never enters the directory has no person. It is always a new
  row of its own: nothing is linked automatically, so an account never reads
  a person the admin registered.
- **The link the admin confirms** (`20261203130000_people_admin_link.sql`).
  A possible match is an account whose person was not linked yet and a
  person without an account whose email equals the account's confirmed
  email; never by name, never for an unconfirmed email. The admin sees them
  ("Posible coincidencia: vincular") and links one with
  `admin_link_person(person, account's person)`: the registered person
  survives, linked to the account (`linked_at`), keeping their phone and DNI
  (the account's own row fills what they lack) and the more recent of the
  two marketing decisions; their name and email give way to the account's,
  and the account's own row goes away. Once linked, other people with that
  email are no longer a match (joining them is the merge of delivery 5).
  Deleting an account deletes its person, linked or not. The link locks the
  account's profile before the people rows, the order an account's deletion
  takes them, so the two never deadlock
  (`20261203140000_people_review_fixes.sql`).
- **Marketing consent.** One box (WhatsApp or email): `marketing_granted_at`,
  `marketing_granted_by` (`self` or `admin`) and `marketing_withdrawn_at`.
  The email sign-up carries it as `marketing_consent: true` in its metadata,
  recorded as `self` when the account's person is created; a Google account
  grants it from Mi cuenta.
- **The directory.** `admin_search_people(q, lim)` and `admin_get_person(id)`
  list the people without an account and the accounts with consent and a
  confirmed email, each with its pase libre (`paid_until`, `is_active`) and
  whether it has a possible match (`has_match`), and search the name, the
  email and the digits of the phone; an account with a blank name is shown
  under its email. `admin_list_person_matches(id)` lists the possible
  matches. `admin_find_duplicate_people(email, phone, exclude)` lists who
  shares an email or a phone. `admin_save_person` registers a person without
  an account and edits any person: every field of a person without an
  account, only the phone, DNI and marketing of an account's person (its
  name and email are the account's); a null marketing value leaves the
  consent as it is (`20261204100000_people_marketing_unchanged.sql`), so an
  edit of a phone never overwrites the member's own decision.
  `admin_delete_person` deletes a person
  without an account. A member reads their own row and changes only their
  phone (`set_my_phone`) and their box (`set_my_marketing`).
  `admin_search_members` and `admin_get_member` are unchanged.

Pending before production: the privacy notice must cover people without an
account and the marketing consent (T3c bumps its version).

## Subscriptions

`20261204120000_subscriptions.sql` adds what a person buys: a course or a
package, with a full or partial plan, and its payments.

- **Packages** (`packages`, `package_courses`): a name, two or more courses
  and a monthly price; anyone reads them, the admin writes them with
  `admin_save_package` and `admin_delete_package` (refused while a
  subscription refers to one).
- **Subscriptions**: a person (none once the person is deleted: the
  subscription and its payments stay, "persona eliminada"), an origin
  (`course`, `package` or `custom`, the "Paquete personalizado"), the source
  (`web` or `admin`), the state (`pending`, `confirmed`, `rejected`,
  `cancelled`; "Vencida" is computed, never stored), the agreed amount, who
  decided and when, and a rejection reason. One plan per course
  (`subscription_plans`): the cycle, and for a partial plan its first class
  and number of classes. Payments (`subscription_payments`): amount, method
  (cash, QR, transfer, card), date (never after today in Lima) and who
  recorded it; several add up to the amount.
- **Classes are computed**: a cycle's classes are its slot days with no
  holiday among them (`private.cycle_classes`), as the screens'
  `cycleSessions` computes them; a partial plan takes N of them from its
  first class, skipping holidays. Salsa in December 2026 (Monday and
  Wednesday, holidays on the 8th, 9th and 25th) has 8 classes, and a partial
  of 4 from the 2nd is the 2nd, 7th, 14th and 16th. An open cycle (no end) is
  never sold.
- **The amount**: full plans of a course cost the cycle's monthly price, of a
  package the package's; anything else (a partial, a "Paquete
  personalizado") is the amount the admin types.
- **The admin** creates confirmed subscriptions with their plans and an
  optional first payment in one call (`admin_create_subscription`), confirms
  a request with its first payment and possibly a partial plan and a new
  amount (`admin_confirm_subscription`), rejects it with an optional reason
  (`admin_reject_subscription`), records more payments
  (`admin_record_payment`) and lists them (`admin_list_subscriptions`).
- **The web request** (`request_course_subscription`,
  `request_package_subscription`): a signed-in member with a person asks for
  the full cycle the web offers, at its price now, pending. The database
  picks the cycle: the course's first cycle whose first class has not
  started in Lima time, so a started cycle is never sold on the web (Bachata
  started on 1 December 2026 at 19:00: at 20:00 the request gets January);
  for a package, the first month in which every one of its courses has such
  a cycle counting in that month. A cycle counts in the catalog's month
  (`private.cycle_month`, the fold of `monthRows.js`): a first stretch shorter
  than 7 days counts with the next month, so a cycle from 28 December to 31
  January is January (`20261207120000_package_cycle_month.sql`). A second
  pending or confirmed request for a cycle is refused
  (23505). The member cancels their own pending request
  (`cancel_my_subscription`); nothing else. A pending request whose cycle is
  over ("Vencida") can no longer be confirmed, rejected or cancelled (23514),
  and no longer locks its cycle. When it expires is stored with it
  (`subscriptions.expires_at`, `20261206130000_subscriptions_expiry.sql`): the
  end of the last class of its cycles in Lima time, the rule of the screens'
  `subscriptionState`, fixed when its plans are made, so deleting the cycle or
  moving its end never revives it. A subscription is expired when it is
  pending and `expires_at` has passed.
- **The lock**: while a cycle has a pending or confirmed subscription, its
  course, dates, price and slots cannot change and it cannot be deleted
  (23503, "the cycle has N confirmed and M pending subscriptions", with a
  JSON DETAIL of both numbers). Rejected and cancelled ones do not lock it;
  deleting such a cycle keeps their plans with their course. A course with
  any subscription cannot be deleted, nor can a course in a package (23503,
  "the course is in N packages"). A sale locks its cycle rows (`FOR SHARE`)
  and a slot write its cycle row before checking, so an edit and a sale at
  the same time wait for each other: an edit that comes second is refused, a
  sale that comes second sees the edited cycle.
- **Who reads**: a member their own person's subscriptions, plans and
  payments; the admin all of them; anon only packages. Nobody writes these
  tables directly.
- **The link** (`admin_link_person`) moves the account's own subscriptions,
  with their plans and payments, to the surviving person.

The contract (tables, functions, codes) is at the end of the migration.

## Single classes

`20261209120000_single_classes.sql` adds the academy's one-off classes.

- **`single_classes`** holds a class: name, genre, teacher, room (`sala-1`),
  day, hours (inside 08:00-22:30, as rentals), price above zero, places (at
  least one), and who created it. Row level security is on and every client
  privilege is revoked: nobody, the admin included, reads or writes it
  directly.
- **Clash rule**: the room is one room. `private.check_room_clashes()` also
  refuses a single class that overlaps a course class, a rental, an occurrence
  of a repeating rental or another single class, and a rental, repeating
  rental or course slot that overlaps a single class (error `23P01`). A
  cancelled class date or repeating-rental date frees the room; a holiday does
  not.
- **Admin RPCs**: `admin_save_single_class` (creates when `p_id` is null,
  otherwise edits; an ended class cannot be edited), `admin_list_single_classes`
  (`'upcoming'` or `'past'`), `admin_get_single_class` and
  `admin_single_class_clashes` (what would clash that day, for the create
  panel; rentals show only as "Alquiler").
- **Public read**: the view `single_class_offers` (anon and authenticated)
  lists classes that have not ended, with `places_left`, and nothing about who
  signed up.

### Cancelling and postponing a single class

`20261225120000_single_class_changes.sql` gives a class its changes, admin
only and always with a reason of `class_change_reasons`:

- **`admin_cancel_single_class`** frees the room and closes the sign-ups; the
  sign-ups and their payments stay. `admin_restore_single_class` undoes it
  while no agreement was recorded for the cancellation and the room is free.
- **`admin_postpone_single_class`** moves the class and its sign-ups, whose
  expiry follows the new end. The class row always holds the current date;
  `single_class_postponements` (no client reads it) keeps each date it left.
  There is no undo: postpone again.
- Both also work after the class's hour, for a class nobody could open, and
  both are refused once somebody is marked absent.
- **Public read**: `single_class_offers` leaves out cancelled classes and says
  where a moved one was at first (`moved_from_*`); `cancelled_single_classes`
  names the cancelled ones until their end. Neither says the reason.

It also prepares `cancellation_agreements` for the agreements of a sign-up
(`signup_id`) and of a replaced class (`replacement_id`). Deploy order: apply
this migration before the code that reads it; the code before it keeps
working.

### Agreements of a single class

`20261225130000_single_class_agreements.sql` records what the academy agrees
with a person of a cancelled or postponed class, in the same table and with
the same four kinds as a course class:

- **`admin_record_single_class_agreement`** (admin only) takes the sign-up. A
  sign-up has one agreement: recording again replaces it.
  `admin_remove_agreement` and `admin_use_discount` serve it too; its discount
  goes to the person's next subscription to any course.
- **Place**: a sign-up with an agreement leaves the counts, the roster and the
  places taken. Removing the agreement brings it back, even over the places of
  the class when somebody took the free one.
- **`owed`** in `admin_list_single_classes` and `admin_get_single_class`: who
  paid for a cancelled class and has no agreement yet. Both, and
  `my_single_class_signups`, gained columns at the end; a member reads the
  agreement of their own sign-up, never its internal note nor the reason of the
  change.

Deploy order: apply this migration before the code that reads it; the code
before it keeps working.

### Single-class sign-ups

`20261209130000_single_class_signups.sql` makes a sign-up a subscription with
origin `single` (no plan rows), pointing at its class, with the terms version
and acceptance time (a guest also the privacy notice version) and `expires_at`
= the class end in Lima.

- **Places**: pending (not expired) and confirmed sign-ups take a place;
  rejected, cancelled and expired ones free it. `single_class_offers.places_left`
  is places minus taken, never below zero; the admin reads count taken,
  confirmed and pending. Places cannot be edited below what is taken.
- **Sign-up**: `web_sign_up_single_class` (service_role only, called by the
  Edge Function after the bot check) returns `ok`, `full`, `not_found` or
  `rate_limited` (10 guest sign-ups to the class in a minute); a live sign-up
  with the same email or phone answers `ok` and writes nothing.
  `request_single_class` is the signed-in person's own.
- **Possible duplicate**: computed, a guest whose email or phone equals another
  person's; in `admin_search_people`, `admin_get_person`,
  `admin_list_subscriptions` and `admin_single_class_signups`.
- **Attendance**: `admin_mark_single_class_absence` and
  `admin_clear_single_class_absence` (confirmed sign-up of a class that has
  started); `single_class_roster` (admin or the class's teacher: names and the
  absent flag only) and `my_single_classes` (the teacher's classes in a range).
- Confirm and reject are the existing `admin_confirm_subscription` and
  `admin_reject_subscription`. A member reads their own sign-ups with
  `my_single_class_signups`.

### Single-class sign-up form (Edge Function)

The public form of `/single-classes/:classId` does not call the database. It
posts to the Edge Function `supabase/functions/single-class-signup`, which
drops a request whose hidden field is filled (it answers `ok` and writes
nothing), has Cloudflare verify the Turnstile token, and only then calls
`web_sign_up_single_class` with the service role. It answers `{ "result": ... }`
with `ok`, `full`, `not_found`, `rate_limited`, `verification_failed` or
`invalid`; anything unexpected is a 500 with no detail. `verify_jwt` is off in
`config.toml` because a visitor has no account. The input checks and the answer
mapping live in `logic.js` and are tested by Vitest
(`src/features/singleClasses/domain/signUp/edgeFunctionLogic.test.js`).

To run it locally, with the stack up, copy the two Turnstile lines of
`.env.example` into the root `.env` (they are Cloudflare's always-pass test
keys, public and never valid in production) and serve the function:

```sh
npx --yes supabase@2.117.0 functions serve --env-file .env
```

The function is then at `http://127.0.0.1:34321/functions/v1/single-class-signup`
(the site reads the base from `VITE_SUPABASE_URL`). It starts its own
container, so the running stack is not restarted. With the test keys any token
passes; Cloudflare also documents an always-fail pair
(`2x00000000000000000000AB` as the site key,
`2x0000000000000000000000000000000AA` as the secret) to see the
`verification_failed` answer.

### Merging two people

`20261209140000_merge_people.sql` adds `admin_merge_people(p_keep, p_drop)`
(admin only), which returns the surviving person. Two people with accounts are
refused; when the dropped one has the account it is the one kept. Subscriptions
move with their payments, absences and make-ups; the merge is refused (23505,
nothing moves) when the survivor would hold two live sign-ups to one single
class or two live subscriptions on one cycle. The survivor takes a phone or DNI
it lacks, with or without an account; only a surviving guest also takes a
missing email and a marketing grant never withdrawn (an account's email is its
sign-in, and its owner sets marketing in Mi cuenta). The dropped person is
deleted.

## Site content

`20261226120000_site_content.sql` adds what the site used to read from a file
of the repository. Anyone reads the three tables and only the admin writes,
under policies (no RPC: each action is one statement):

- `public.studio` is one row: name, address, contact, networks and map. Only
  `update` is granted, so it is never repeated nor missing.
- `public.videos` holds, for each video, either a file of the site
  (`asset_key`, written by migrations only) or a YouTube id, and at most one
  genre or teacher. With neither it belongs to the whole academy. Genre and
  teacher have no foreign key: a video whose genre or teacher is gone is shown
  nowhere.
- `public.reviews` holds what people said, with an optional link to it.

Links are checked by the tables: https and a site of the allow list (Facebook
and Instagram; for reviews also Google and TikTok; for the map only Google's
embed address). The migration also writes the content the site showed that day.
Deploy order: apply this migration before the code that reads it; without the
tables the whole catalog fails to load.

`20261226130000_teacher_photos.sql` adds `teachers.photo_path` and the public
bucket `teacher-photos` (JPG up to 1 MB, admin writes). The site shows the
uploaded photo, then the one of the repository that `image_key` names, then the
initials. Same deploy order.

## Teacher replacements

`20261218130000_class_replacements.sql` adds `public.class_replacements`:
another teacher gives one class of a course (course, date, start time and
the replacement teacher, once per class). The course keeps its titular
teacher everywhere; the schedule adds the note "Esta clase la dicta
<replacement> en reemplazo.", so the table is public like
`class_cancellations`. Its optional internal note (up to 500 characters)
lives in `class_replacement_notes`, admin only. Only the admin writes
either. A replacement must name a real class of the course, past ones
included; a cancelled class cannot have one, and cancelling a class
deletes its replacement and note. A teacher who replaced a class cannot be
deleted while the record exists, because delivery 7 counts those classes
for the teachers' pay. Deploy order: apply this migration before the code
that reads it (the public pages request `class_replacements`).

`20261225150000_replacement_agreements.sql` adds
**`admin_record_replacement_agreement`** (admin only): what the academy agrees
with one person of a replaced class who does not accept the replacement, in the
same table and with the same four kinds as a cancelled class. Nobody is owed
one, and it does not change the person's attendance. A plan has one agreement
per replacement; the plan must have that class (`22023` otherwise). While a
replacement has agreements it cannot be removed, nor its class cancelled
(`23503`). A member reads the agreements of their own plans, never the note.
Deploy order: apply this migration before the code that calls it; the code
before it keeps working.

## Teacher payments

`20261222120000_teacher_payments.sql` adds `public.teacher_payments`, admin
only: what the academy paid a teacher (the month it pays, stored as its first
day, amount, method, the day it was paid and an optional note). A teacher
with payments cannot be deleted. `admin_taught_classes(from, to)`, admin only
and at most 62 days, lists the course and single classes that already ended:
a cancelled or holiday class is left out, a postponed one counts on its new
date and a replaced one for the replacement. It calculates no pay. Deploy
order: apply this migration before the code that reads it.

## Reasons of a class change

`20261223120000_class_change_reasons.sql` adds `public.class_change_reasons`:
why a class was cancelled, postponed or replaced, grouped by who is
responsible (`teacher`, `academy`, `external`, `other`). Only an admin reads
it, and the API cannot write it: to add a reason, insert a row from the
dashboard under `teacher`, `academy` or `external` (`other` is only the reason
that asks for a text). The cancellation, postponement and replacement of a class keep
theirs in `reason_id`, next to a text that is now its optional detail (`other`
needs it). A record from before has only its text. Deploy order: apply this
migration before the code that reads it.

## Monitoring panel

`20261224120000_monitoring_panel.sql` adds three admin-only reads for the
panel: `admin_panel_pending()` (requests still to confirm with the oldest day,
people flagged as possible duplicates with one name),
`admin_panel_money(month)` (student payments by `paid_on`, refunds by
`refunded_on`, other agreements by the Lima day they were recorded) and
`admin_panel_absences(from, to)` (students with 3 absences or more among their
classes that ended, at most 62 days). No new table. Deploy order: apply this
migration before the code that reads it.

## Rental changes

`20261225140000_rental_changes.sql` adds, both admin only,
`public.rental_postponements` (where a moved rental was: date, hours and an
optional reason) and `public.rental_agreements` (what was agreed for one rental,
or a repeating rental and its month, with an optional refund: amount, method and
date, all or none). `admin_postpone_rental` moves a rental and records its old
date in one transaction; rent and payments stay. It refuses a cancelled rental,
the same slot, a past date, closed hours and a taken room. A rental with
agreements cannot be deleted. A refund is not a negative payment and never
reopens the debt. Proven by `supabase/tests/database/rental_changes.test.sql`.
Deploy order: apply this migration before the code that reads it.

## Retention of people and subscriptions

`20261206120000_retention.sql` (S12) adds the fifth purge and widens one:

- **People without an account** (`private.purge_dormant_people`, its own
  pg_cron job at minute 37, a `raise log` of the count, like the account
  purges): a person the academy registered is deleted after 2 years with no
  activity. Activity is their registration and their last edit
  (`people.updated_at`, which a trigger dates on every change), the
  creation and the decision of their subscriptions, and the date and the
  recording of their payments. Attendance joins in delivery 4. The person of
  an account is never touched by it: accounts have their own purges.
- **Dormant accounts** (`private.purge_dormant_accounts`): besides the five
  signals of delivery 1, the subscriptions and payments of the account's
  person (`people.profile_id`) count, so a member who pays at the desk and
  never signs in keeps the account.
- **What stays**: deleting a person, by this purge, by the admin, or with
  their account, never deletes their subscriptions or payments; they stay
  with no person ("persona eliminada"), and the admin's rejection reason, free
  text about the person, is cleared with them. Deleting an account still deletes its
  delivery 1 paid periods and attendance confirmations (they reference the
  profile, on delete cascade).
- The figure is `DORMANT_PERSON_YEARS` in
  `src/features/accounts/domain/retentionTerms.js`, which a test ties to the
  newest definition of the purge. The migration also adds the privacy notice
  version `2026-12-02` for the new text of the notice.
- Delivery 4 (`20261208120000_course_attendance.sql`) keeps an account linked
  to a teacher (`teacher_accounts`) out of the dormant-account purge while the
  link lasts, and counts a person's absences and make-ups as activity.
  `20261208130000_privacy_notice_teachers.sql` adds the notice version
  `2026-12-03` for that text and for what the academy's teachers see.
- Delivery 4 attendance by course. Tables `class_absences` (a plan's absence
  on a class, which is a date and a start time) and `makeups` (an absence made
  up on another class of the same cycle). Members read their own; nobody
  writes them directly. The admin writes through `admin_mark_absence` (a
  confirmed plan, a class of the plan that has ended in Lima time and is not
  cancelled; idempotent), `admin_clear_absence` (refused while the absence has a
  make-up), `admin_record_makeup` (a partial plan only, at most 2 per plan,
  another class of the cycle that is not in the plan and not cancelled) and
  `admin_remove_makeup`, which removes a make-up even when its class later
  became a holiday or was cancelled, so the absence can be cleared. The reads
  are `class_roster(course, date, start)` and `class_summaries(from, to)`, for
  the admin and for the teacher linked to the course; cancelled classes are
  left out of the summaries. A linked teacher also reads their own
  `teacher_accounts` row. A teacher sees names only: no email, phone or id, and
  no plan kind or class count; the admin also gets the person and plan ids. A
  teacher gets an account's name only when it gave its consent (in both
  rosters, through `private.roster_name`); the screens show "Participante"
  instead and say why.
  The screens: `/admin/attendance` (the week), `/admin/attendance/class/:courseId/:date/:startsAt`
  (one class's list, where the admin marks "Faltó"), the "Asistencia" tab of a
  person's file (`/admin/people/:id`, with "Registrar recuperación" and
  "Quitar recuperación"), `/my-classes` ("Mis clases", read-only, for a
  teacher) and the member's attendance in `/account`.

## Email sign-up requires a consent version

`private.handle_new_user` (the `auth.users` trigger, see
`supabase/migrations/20260924130000_profiles_and_consent.sql`) rejects any
`provider = 'email'` account whose sign-up metadata has no
`consent_version` naming a row in `privacy_notice_versions`. A user
created directly in the Supabase Studio dashboard, or invited by email,
never sets that metadata, so the insert into `auth.users` is rejected and
no account is created. This is intentional and the trigger is not an
exception for it: consent has to be given in the app's own sign-up UI
before an account can exist (Design D5).

This means the **first admin has to sign up through the app** like any
other member -- the sign-up form sends `consent_version` on their behalf
-- and is then promoted with SQL, in the Supabase Studio SQL editor. On a
hosted project that is step 9 of the "Production runbook" below, after the
environment variables and the redeploy:

```sql
update public.profiles set is_admin = true where id = (
  select id from auth.users where email = 'owner@example.com'
);
```

## Local auth

`config.toml` sets the local Auth service up the way the app expects:

- **Confirmations are on.** An email account cannot sign in until it has
  followed the link in its confirmation email. The local stack sends no
  real email: every message lands in Mailpit (the URL `status` prints,
  `http://127.0.0.1:34324` with this project's ports; its API lists them at
  `/api/v1/messages`).
- **Password rule.** At least 8 characters, with a letter and a digit
  (`minimum_password_length` and `password_requirements`). The sign-up
  form checks the same rule before it asks the server, and a test fails
  if the two drift apart. A hosted project keeps these settings, and
  **Confirm email**, in its own dashboard (Authentication): set the same
  values there (step 3 of the "Production runbook").
- **Redirects.** `site_url` and `additional_redirect_urls` allow the Vite
  dev server (`http://localhost:3000`, and `http://127.0.0.1:3000` for the
  callback) to receive a sign-in or an email link.
- **Email templates.** `templates/confirmation.html` and
  `templates/recovery.html`, wired in `config.toml` with their Spanish
  subjects, replace the default emails. Their links point at the app's own
  `/auth/confirm` page, built from `{{ .SiteURL }}` and `{{ .TokenHash }}`
  (never `{{ .ConfirmationURL }}`), so the link works in any browser and
  does not depend on the redirect allowlist. The page verifies the token
  only when the member presses a button, so a mail link scanner cannot spend
  it. They promise a link that lasts 1 hour, the default `otp_expiry`
  (3600 s); a test fails if `config.toml` changes it or the templates drift.
  The stack mounts the files when it starts: restart it after editing one.
  The Auth service also limits how often one address can be sent a
  confirmation or reset email (`max_frequency`, 1 second by default).
- **Google is off** until the stack is given a Google OAuth client; the
  login page hides its button until then. To try it:
  1. In Google Cloud, add the local Auth callback
     (`http://127.0.0.1:34321/auth/v1/callback`) to the client's authorized
     redirect URIs, and `http://localhost:3000` to its JavaScript origins.
     The client from "Google sign-in" below can serve both. Google shows a
     client secret only once; if it is lost, add a new secret to the client
     instead of disabling the old one, which the hosted project still uses.
  2. Put `SUPABASE_AUTH_EXTERNAL_GOOGLE_CLIENT_ID` and
     `SUPABASE_AUTH_EXTERNAL_GOOGLE_SECRET` in the root `.env`, which git
     ignores. The `env(...)` lines of `config.toml` read that file, and Vite
     exposes only `VITE_` variables, so the secret stays out of the bundle.
  3. Set `enabled = true` in `[auth.external.google]`, uncomment its two
     `env(...)` lines, and restart the stack:
     `npx --yes supabase@2.117.0 stop`, then
     `npx --yes supabase@2.117.0 start -x vector`.

  Keep the `config.toml` edit out of commits: `npm run test:e2e:auth`
  expects Google off.

- **Real sign-up and reset journey.** `npm run test:e2e:auth` drives a real
  sign-up through the local stack, in a browser: it builds the site against
  the stack, signs a new `e2e-auth-<time>@example.test` account up on the
  login page, reads the confirmation email from Mailpit, opens its
  `/auth/confirm` link and presses "Confirmar mi correo", checks that the
  member ends on the home page signed in with the consent recorded in the
  database, and signs in again with the password. Then it asks for a
  password reset from the login page, opens the link of the recovery email,
  presses "Continuar", sets a new password, and checks that the new password
  signs in and the old one does not. Then it drives the admin area. Until the
  account is promoted with SQL the menu has no "Admin" and `/admin/members`
  is the not-found page. Once it is, the journey finds the member in the
  directory and opens their page, records a payment (the start typed, the end
  from "+1 mes", the row in the database equal to what the form showed),
  corrects it to end yesterday so the member turns inactive, has the database
  refuse a payment that overlaps (the real `23P01`), corrects and deletes a
  payment that was deleted with SQL behind the page's back (the real answer
  of no row matched), and deletes the last one with its two-step
  confirmation. It also checks the keep-alive notice against the heartbeat:
  one that is four days old shows it, `public.keepalive()` takes it away, and
  an empty table shows nothing. The build is pinned to
  `VITE_KEEPALIVE_ALERT_DAYS=3`, so a local env file cannot change that. As
  an administrator with no payment at all, it then confirms and cancels the
  first class of a day on the public schedule (administrators have free
  access to classes). Before that, as a member, it taps the check with no
  payment (a dialog asks to enrol and nothing is written), with a payment that
  starts later (the dialog says the day), and again on a page that was loaded while
  the payment existed and lost it. Last
  it drives the account page: the menu shows "Mi cuenta" and no "Ingresar",
  the page shows the name, the email and the consent on record, "Cerrar
  sesión" brings "Ingresar" back, a new sign-in reaches the page again, and
  "Eliminar mi cuenta" erases the auth user and its profile (checked in the
  database) so that account can no longer sign in. It deletes the account
  (its payments go with it) and its emails afterwards (if the journey did
  not already), and puts `public.ops_heartbeat` back as it found it, the row
  it had to the microsecond or no row, whether it passes or not. Every date it
  uses comes from one reading of the Lima day when it starts. The steps that
  depend on it check that the day is still the same when they start and again
  if they fail, and a run that crossed Lima midnight then stops and says so: run
  it again. It needs the stack running (see "Bootstrapping") and port 3000
  free, and it is not part of `npm run test:e2e` or of CI, which has no stack.

### Manual checklist (Mailpit)

`npm run test:e2e:auth` is the automated version of the first four steps and
of the last one. Run this by hand after changing an email template, the Auth
settings in `config.toml` or the account pages. Start the stack and the app
(`npm run dev`, with `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY`
pointing at it), and keep Mailpit open (`http://127.0.0.1:34324`).

1. **Sign-up confirmation.** On `/login` press "Crear cuenta", fill the form,
   tick the privacy checkbox (the last field, right above the button) and
   submit. Expect: the message "Te enviamos un
   correo para confirmar tu cuenta." In Mailpit, one email with the subject
   "Confirma tu cuenta de Expresión Latina" whose link starts with
   `http://localhost:3000/auth/confirm?token_hash=`. Open it: the page shows
   "Confirmar correo" and nothing is verified yet (no session is stored). Press
   "Confirmar mi correo": you land on the home page signed in, the menu shows
   "Mi cuenta", and no consent screen appears.
2. **Used or expired link.** Open the same link again and press the button.
   Expect: "El enlace venció o ya se usó." and the form "Reenviar correo de
   confirmación".
3. **Resend.** Sign up with a second address, do not confirm it, then open the
   expired-link page or try to sign in. Press "Reenviar correo de confirmación"
   and expect "Si tu cuenta está pendiente de confirmación, te enviamos un
   nuevo correo." plus a new email in Mailpit. For an address that never
   signed up the message is the same, and no email arrives.
4. **Password reset.** On `/login` press "¿Olvidaste tu contraseña?", type the
   email and press "Enviar enlace". Expect "Si existe una cuenta con ese
   correo, te enviamos un enlace para restablecer tu contraseña." (the same
   text for an unknown address, with no email) and an email with the subject
   "Restablece tu contraseña de Expresión Latina". Open its link, press
   "Continuar", and set a new password twice: "Tu contraseña se actualizó."
   The old password no longer signs in, the new one does. A used or expired
   recovery link shows "El enlace venció o ya se usó." with "Pedir un enlace
   nuevo".
5. **Other devices.** Sign in on two browsers, change the password in one
   from `/account` ("Cambiar contraseña"). Expect "Tu contraseña se
   actualizó." there, and the other browser to be signed out the next time it
   refreshes its session.
6. **Sign out.** On `/account` press "Cerrar sesión": you go to the home page
   and the menu shows "Ingresar". The other browser stays signed in.
7. **Account deletion.** On `/account` press "Eliminar mi cuenta", then "Cancelar"
   (nothing changes), then again "Eliminar mi cuenta" and "Sí, eliminar mi
   cuenta". Expect "Tu cuenta fue eliminada." with a single link "Ir al
   inicio" (not the login page). In the database the `auth.users` row and
   its `public.profiles` row are gone, and signing in with that account
   answers "Correo o contraseña incorrectos."

### Manual checklist (admin area)

The admin leg of `npm run test:e2e:auth` runs all of this against the real
stack. Do it by hand after changing the admin pages, the payments or the
keep-alive notice, or to see them with your own eyes. Start the stack and the
app as above and sign a member up through the app (any address, confirmed
through Mailpit), so there is someone to find. Run the SQL in the SQL editor
of Studio (`http://127.0.0.1:34323`).

1. **Make the member an administrator.** Until then the menu has no "Admin"
   and `/admin/members` shows "No encontramos esta página". Promote the
   account as in "Email sign-up requires a consent version", then reload the
   page (the profile loads once per session): the menu shows "Admin".
2. **Find the member.** "Admin" opens the directory. Type the email, press
   "Buscar" ("1 miembro") and open the name. The page of the member shows
   "Inactivo" and "Sin pagos registrados".
3. **Record a payment.** Press "Registrar pago", type a start a few days ago,
   press "+1 mes" (the end appears, and can still be edited) and "Guardar".
   Expect "Activo" and "Pagado hasta" the end you saw in the form.
4. **Correct it.** Press "Editar" on the payment, move the end to yesterday
   and "Guardar". Expect "Inactivo" and "Último vencimiento" with yesterday.
5. **Overlap.** Record a payment whose dates overlap the first one. Expect
   "Esas fechas se cruzan con otro pago de este miembro. Cambia las fechas e
   inténtalo de nuevo." and nothing new in the list.
6. **A payment that is gone.** Record another payment and delete its row with
   SQL (`delete from public.paid_periods where ...`). The page still shows
   it: press "Editar", change the end and "Guardar" (or "Eliminar" and "Sí,
   eliminar el pago"). Expect "Este pago ya no existe. Mostramos la lista al
   día." and the list without it.
7. **Delete.** "Eliminar" on the last payment asks "¿Eliminar este pago? Esta
   acción no se puede deshacer."; "Cancelar" changes nothing, and "Sí,
   eliminar el pago" removes it. Expect "Todavía no hay pagos registrados."
8. **The keep-alive notice.** The heartbeat is the project's, so note its
   value first (an empty result means the table has no row):

   ```sql
   select last_ping_at from public.ops_heartbeat;
   ```

   Then change it and reload any admin page after each statement:

   ```sql
   -- "El último ping de mantenimiento registrado fue el ..., hace 4 días. ..."
   insert into public.ops_heartbeat (id, last_ping_at)
   values (1, now() - interval '4 days')
   on conflict (id) do update set last_ping_at = excluded.last_ping_at;

   -- no notice
   select public.keepalive();

   -- no notice either: a project with no ping recorded is not told apart from a new one
   delete from public.ops_heartbeat;
   ```

   Put the heartbeat back as you found it: the insert above with the value you
   noted instead of `now() - interval '4 days'`, or nothing more if the table
   was empty. With `VITE_KEEPALIVE_ALERT_DAYS=off` in the environment of the
   app (restart `npm run dev` after changing it) no notice appears, whatever
   the table holds.

9. **Clean up.** Delete the test member
   (`delete from auth.users where email = '...'`): their profile and their
   payments go with it.

### Manual checklist (attendance on the schedule)

The member leg of `npm run test:e2e:auth` runs steps 1 to 9 against the real
stack (step 10 is its admin leg), except two that only unit tests cover
(`src/pages/Schedules/Schedules.attendance.test.jsx`): the signed-out page in
step 1 and the rehearsal in step 2. Do it by hand after changing the attendance
controls, the schedule page
or the `attendance_confirmations` table. Start the stack and the app as above and
sign a member up through the app, and do not make them an administrator before
step 10 (an administrator's policies read everyone's rows, which hides a missing
filter).
Open `/schedules` on a wide window and look at the first class of a weekday that
is not today (in Lima). Run the SQL in the SQL editor of Studio.

1. **No payment.** The membership never blocks anyone (it is not the only way to
   sign up for classes), so the page is the one a visitor sees: no legend, no
   "Confirmar asistencia" button on any class, no message about the membership and
   no dialog, and nothing is written to the database. Signed out, the page is the
   same as ever.
2. **Record a payment** that covers today and the next month, and reload:

   ```sql
   insert into public.paid_periods (member_id, starts_on, ends_on)
   select id, private.lima_today(), private.lima_today() + 30
   from auth.users where email = '...';
   ```

   The legend appears above the schedule, saying "Toca ✓ para confirmar tu
   asistencia y ✕ para cancelarla." with the two icons drawn. The class shows "Próxima clase: ..."
   with its date and, at the right of the card, a light round button with a check
   whose name is "Confirmar asistencia" (it has no visible text; hover it or use a
   screen reader to read it). A rehearsal ("Ensayo Elenco") shows neither a button
   nor a message.

3. **Confirm.** Press the button: it turns into a filled circle with an X, named
   "Cancelar asistencia", and the card says "Vas a esta clase" with a small check.
   In the database there is one row, its times are written with seconds and its
   `starts_at` is in the future:

   ```sql
   select start_time::text, end_time::text, starts_at > now()
   from public.attendance_confirmations;
   ```

4. **Reload.** The class still says "Vas a esta clase", with the X. If it
   offers "Confirmar asistencia" again, the page did not read the 'HH:MM:SS'
   times back.
5. **Cancel.** Press the X: the button goes back to the outline with the check
   ("Confirmar asistencia"), the caption is gone and the table has no row.
6. **A payment deleted behind an open page.** With the page still open on the
   class of step 5, delete the payment in Studio:

   ```sql
   delete from public.paid_periods
   where member_id = (select id from auth.users where email = '...');
   ```

   Press the check without reloading. The database refuses the confirm and
   nothing is written. The page reads the data again, so the checks and the legend
   disappear, with no dialog. Record the payment again (step 2) and reload to go on.

7. **Shorten the payment** to end today and reload:

   ```sql
   update public.paid_periods set ends_on = private.lima_today()
   where member_id = (select id from auth.users where email = '...');
   ```

   A class of another day says "Tu membresía vence el ..." with today, and has
   no button. The member is active today, so nothing else says anything about
   the membership.

8. **Delete the payment** and reload: the checks and the legend are gone, as in
   step 1 (a class that was already confirmed keeps its X, which still cancels).
9. **A payment that starts later.** With no payment that covers today, record one
   that starts in ten days:

   ```sql
   insert into public.paid_periods (member_id, starts_on, ends_on)
   select id, private.lima_today() + 10, private.lima_today() + 40
   from auth.users where email = '...';
   ```

   Reload: there is no check and no legend, as in step 1, until the day the
   payment starts, when they appear. Delete the payment to go on.

10. **Administrator.** Make the member an administrator (step 1 of "Manual
    checklist (admin area)") and reload `/schedules` with still no payment: the
    class shows the "Confirmar asistencia" button, with the legend, and there is no
    dialog when the button is pressed.
    Confirming and cancelling work as in steps 3 to 5, because administrators
    have free access to classes (the `confirm_own` policy lets `private.is_admin()`
    through its last clause). The window of seven days, the start of the class
    and the recorded consent still apply to them. Take the role away
    (`update public.profiles set is_admin = false ...`) and reload: the buttons
    open the dialog again.
11. **Clean up.** Delete the test member
    (`delete from auth.users where email = '...'`): their profile, payments and
    confirmations go with it.

### Manual checklist (admin attendance)

The admin attendance leg of `npm run test:e2e:auth` runs steps 1 to 3 against the
real stack, and the teacher leg runs step 4. Do it by hand after changing the
attendance screens (`src/pages/Admin/AdminAttendance.jsx`,
`src/features/courseAttendance/`), the functions of delivery 4 or the seed. Start
the stack and the app as above and sign in as `admin@example.test` /
`local-admin-pass`.

1. **The week.** "Admin", then "Asistencia" in the sub-navigation. The page says
   "Clases de la semana, del lunes … al domingo …", shows the counters "Clases de
   la semana", "Faltas marcadas" and "Clases que aún no ocurren", and lists the
   classes of each day with "Abrir lista". Confirmations of members for a class
   that is no longer in the schedule are under "Clases que cambiaron: a quién
   avisar", each name a link to the member page. No email shows anywhere.
2. **Mark an absence.** Open the list of a class that has ended with "Abrir lista"
   (a class that has not ended says so and cannot be marked). "Faltó" next to a
   name marks the absence; pressing it again clears it. Unmark it when you are
   done, or the seed keeps it.
3. **Make-ups.** Open the person's file, tab "Asistencia", of a partial plan
   (`fabian.rios@`): "Registrar recuperación" picks one of their absences and
   another class of the cycle; "Quitar recuperación" asks for a confirmation and
   frees the absence again. A full plan has no make-ups.
4. **The teacher.** Sign in as `valeria.montoya@example.test` /
   `local-teacher-pass`: the menu has "Mis clases", which lists the classes of
   course 1 and 2 and the names of the people in one of them, with who missed it
   and who recovers in it. There is no email, phone or button to mark anything.
5. **Stop being an administrator** (`update public.profiles set is_admin = false
where id = (select id from auth.users where email = 'admin@example.test')`) and
   load `/admin/attendance`: the page says "No encontramos esta página" and the
   menu has no "Admin". Set it back to `true` afterwards.

Unit tests cover the rest of the screens (`src/pages/Admin/AdminAttendance*.test.jsx`,
`src/pages/MyClasses/MyClasses.test.jsx`, `src/features/courseAttendance/` and
`src/features/attendance/ui/*.test.jsx`): empty and failed reads, the limit of 2
make-ups, and the degraded state of the schedule comparison.

## Production runbook

Everything below is for when the owner is ready to run this feature
against a real, hosted Supabase project instead of the local stack. None
of it runs automatically -- every step is a manual dashboard action or
an explicitly authorized `supabase link` / `supabase db push`, never
something this repository's own scripts do on their own.

Do the steps in this order. It is the only order that works: the sign-up
page (`/login`) and the pages behind the confirmation email
(`/auth/confirm`, `/auth/callback`) exist only in a build that already has
the Supabase environment variables (step 8), and the confirmation email links
to `{{ .SiteURL }}/auth/confirm` (step 5). So nobody, the owner included, can
sign up before steps 3 to 8 are done.

1. **Decide the values that freeze at the first push** -- "Decide before the
   first push".
2. **Link the project and push the migrations** -- "Link and push the
   migrations".
3. **Auth settings** (Confirm email, password rule) -- "Auth settings".
4. **SMTP and the email rate limit** -- "Email (Gmail SMTP)".
5. **Email templates, Site URL and redirect URLs** -- "Hosted email
   templates" and "Redirect allowlist".
6. **Google sign-in, optional** -- "Google sign-in".
7. **The privacy notice values** and the razón social check -- "Privacy
   notice values".
8. **The Vercel environment variables, then a redeploy** -- "Environment
   variables and repository secrets".
   For the single-class form, also **deploy the Edge Function and its
   secret** (before the redeploy) -- "Single-class sign-up (Cloudflare
   Turnstile)".
9. **The first admin**: sign up in the deployed app, then run the SQL --
   "First admin".
10. **The keep-alive** -- "Keep-alive ping".
11. **Verification** -- "Verification".

"Kill switch", "Checking the scheduled purges" and "Teardown" follow; they
are not steps.

Placeholders used below: `<project-ref>` is the project's reference, the part
of the dashboard URL after `/project/` (the address looks like
`https://supabase.com/dashboard/project/<project-ref>`); `<production-origin>`
is the site's address with no path and no trailing slash, which is
`https://expresion-latina.vercel.app` for this project.

### Fresh project only

Every migration in this folder assumes a **fresh** Supabase project with
no pre-existing `auth.users` rows. The trigger that creates a
`public.profiles` row only ever fires on a NEW `auth.users` insert, so
an auth user created before these migrations existed would have no
profile row at all -- and every policy and RPC in this schema reads that
row (directly, or through the admin/consent checks), so that user would
be treated as having no consent and no admin rights instead of failing
with a clear "no profile" error. There is currently no backfill
migration for this. Before linking this project to a Supabase project
that already has real auth users, back-fill a `profiles` row for each
one first (leave `consent_at` null so the existing consent gate makes
them re-consent).

### Decide before the first push

(Step 1.) Migrations are edited in place only until the first push. A
hosted project records which migration files it has applied, and `db push`
applies only the ones it has not recorded, so after the first push a change
to one of these values is a new migration file, not an edit. Decide these now,
while editing in place is still free:

| Value                                        | Today                                          | Where it lives                                                                                                                                                                                     |
| -------------------------------------------- | ---------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Purge of email sign-ups that never confirmed | 7 days                                         | `migrations/20260924160000_account_lifecycle.sql` and `UNCONFIRMED_EMAIL_DAYS` in `src/features/accounts/domain/retentionTerms.js`                                                                 |
| Purge of accounts with no recorded consent   | 23 hours (hourly job, so gone within 24 hours) | the same migration and `PENDING_CONSENT_PURGE_AFTER_HOURS`                                                                                                                                         |
| Purge of dormant accounts                    | 2 years                                        | the same migration and `DORMANT_ACCOUNT_YEARS`                                                                                                                                                     |
| Purge of attendance confirmations            | 30 days past the class date                    | the same migration and `ATTENDANCE_CONFIRMATION_DAYS`                                                                                                                                              |
| The purge schedules                          | see "Checking the scheduled purges"            | the `cron.schedule(...)` calls in the same migration                                                                                                                                               |
| The privacy notice version                   | `2026-12-03`                                   | the last `insert into public.privacy_notice_versions`, in `migrations/20261208130000_privacy_notice_teachers.sql`, and `CURRENT_NOTICE_VERSION` in `src/features/accounts/domain/noticeVersion.js` |

The privacy notice states the retention figures to members, so they are
written once in `retentionTerms.js`, and
`src/features/accounts/domain/retentionTerms.test.js` reads the migration and
fails if the two stop matching. Change the SQL and the module together, and
bump the notice version if the promise to members changes. The unconfirmed
purge is the one to look at first: the code records that the owner had not
confirmed the 7 days.

The pgTAP fixtures in `supabase/tests/database/account_lifecycle.test.sql`
pin each threshold (for example `now() - interval '7 days'` for the
unconfirmed purge, with a row one minute either side). If you change a
figure, change its fixture in the same edit and run `npm run test:db` --
**on your own machine only**: it resets the local database.

### Link and push the migrations

(Step 2.) Use the same pinned CLI version as the rest of this folder. Nothing
needs installing; `npx` fetches it.

1. Log in (it opens a browser; the CLI keeps the token on this machine):

   ```bash
   npx --yes supabase@2.117.0 login
   ```

2. Link this folder to the hosted project. It asks for the **database
   password** chosen when the project was created (it can be reset in the
   project's database settings in the dashboard if it was lost):

   ```bash
   npx --yes supabase@2.117.0 link --project-ref <project-ref>
   ```

3. Dry run. It prints what would be applied and changes nothing. The list
   must name every file in `supabase/migrations/`, none missing and none
   extra:

   ```bash
   npx --yes supabase@2.117.0 db push --dry-run
   ```

4. Push:

   ```bash
   npx --yes supabase@2.117.0 db push
   ```

The migrations enable `pg_cron` and `btree_gist` themselves
(`create extension if not exists` in `20260924160000_account_lifecycle.sql`
and `20260924140000_paid_periods.sql`), so there is nothing to switch on in
the dashboard first.

### Auth settings

(Step 3.) A hosted project keeps its own Auth settings, and its defaults are
not the ones the local stack uses (`supabase/config.toml`, see "Local auth"
above). Set these to match, in the Supabase Dashboard under
**Authentication**, in the settings of the **Email** sign-in provider (the
section is named **Sign In / Providers** in current dashboards and
**Providers** in older ones; if a field is not on that panel, look in the other
Authentication settings of the project):

- **Confirm email**: ON. With it off, an account signs in without ever
  proving its address, and the unconfirmed-email purge has nothing to do.
- **Minimum password length**: 8.
- **Password requirements**: letters and digits (`password_requirements =
"letters_digits"` locally). The sign-up form checks the same rule before it
  asks the server, and a test keeps the form and `config.toml` together.

Dashboard wording changes from time to time; the values are what matter.

### Email (Gmail SMTP)

(Step 4.) Supabase's own built-in email sending is for testing only -- 2 emails an
hour, and only to the project team's own addresses -- never enough for
real sign-ups. Configure custom SMTP instead:

1. In the Google Account that will send the mail, turn on **2-Step
   Verification**: Google offers App Passwords only to accounts that have it.
   Then create one at `https://myaccount.google.com/apppasswords` (any name,
   for example "Supabase"). Google shows a 16-character password; copy it
   without the spaces. It is not the account's own login password.
2. Supabase Dashboard -> **Authentication -> Emails -> SMTP Settings**:
   enable custom SMTP and fill in:
   - Host `smtp.gmail.com`, port `587`.
   - Username: the full Gmail address.
   - Password: the 16-character App Password, no spaces.
   - Sender email: the same Gmail address.
   - Sender name: the academy's name, which is what members see in their inbox.
3. Supabase shows a **"Check your SMTP provider"** warning for Gmail, because
   it is a personal mailbox provider. It is a warning, not an error, and it is
   acceptable at this scale. The cost is deliverability (confirmation emails
   may land in spam) and the daily cap below.
4. Gmail's own limit for this: **500 recipients a day, 100 per
   message**; going over suspends sending for about 24 hours. That is
   plenty for a small academy, but it is a hard ceiling this project
   cannot raise.
5. Supabase Dashboard -> **Authentication -> Rate Limits**: once custom
   SMTP is configured, set the auth email rate limit to about **30 an
   hour** -- comfortably under Gmail's daily ceiling, generous enough
   for normal sign-up/reset traffic, and small enough to blunt an abuse
   burst. Without custom SMTP this setting stays fixed at Supabase's own
   default of 2/hour.
6. If sign-ups are ever abused (a burst of fake accounts eating into the
   email quota), enable **Authentication -> Bot and Abuse Protection ->
   Enable CAPTCHA protection**, choosing **Cloudflare Turnstile**, with
   a site key and secret key from a Turnstile widget created in the
   Cloudflare dashboard. This is not wired into the sign-up form as of
   this slice -- it is a lever to enable later if abuse ever happens,
   not a default-on control.

A transactional provider such as Resend is not an option for now: it needs a
domain the academy controls to verify, and `vercel.app` cannot be verified.
Moving to a mailbox on the academy's own domain later is a dashboard-only
change (the same SMTP Settings form); no code or migration changes.

### Google sign-in

(Step 6, **optional**.) Skip it and the app still works: the "Continuar con
Google" button is hidden while Google is off in the project, not broken (the
page reads `GET /auth/v1/settings` and draws the button only when Google is
enabled). Turning Google on later needs no redeploy.

1. Google Cloud Console: open **Google Auth Platform**. Under **Branding**,
   set the app name, the support email and the developer contact email. Under
   **Audience**, choose user type **External**. An app that requests only
   `openid`, `email` and `profile` is not limited to test users while its
   publishing status is Testing (source:
   https://support.google.com/cloud/answer/15549945).
2. Create an OAuth 2.0 Client ID, application type **Web application**.
3. **Authorized JavaScript origins**: the production site origin
   (`<production-origin>`), and `http://localhost:<port>` for local testing.
4. **Authorized redirect URIs**: Supabase's own callback URL, shown on
   the Google provider page in the Supabase Dashboard --
   `https://<project-ref>.supabase.co/auth/v1/callback`. This is
   Supabase's callback, not this app's; do not put the app's own
   `/auth/callback` route here.
5. Supabase Dashboard -> **Authentication -> Providers -> Google**:
   paste the Client ID and Client Secret from step 2, then enable the
   provider.

Google's sign-in screen shows the `<project-ref>.supabase.co` domain, not the
academy's, unless the project uses a custom domain. The app has no checkbox
for Google: the button has a line under it saying that continuing with Google
accepts the privacy notice (`GoogleButton.jsx`), and pressing the button is
that acceptance.

### Hosted email templates

(Step 5.) **Required activation step. Do not activate the feature without it.** The
templates in `templates/` only reach the local stack. A hosted project
keeps its own copy, so paste them in by hand, and set the Site URL and the
Redirect URLs, or the account flows break for real members:

- Without the **Reset password** template, Supabase sends its default
  English reset email, whose link lands on `/` with no new-password form.
  The member cannot choose a new password, and the app has no fallback for
  that.
- Without the **Confirm sign up** template, the default confirmation link
  only works in the same browser that started the sign-up, so a member who
  opens the email on a phone, or in another browser, is not confirmed.
- Without the right Site URL and Redirect URLs, the links in the templates
  point to the wrong place or are refused.

1. Supabase Dashboard -> **Authentication -> Emails -> Templates**. For
   **Confirm sign up**, set the subject to
   `Confirma tu cuenta de Expresión Latina` and the body to the contents of
   `templates/confirmation.html`. For **Reset password**, set the subject to
   `Restablece tu contraseña de Expresión Latina` and the body to
   `templates/recovery.html`.
2. Supabase Dashboard -> **Authentication -> URL Configuration**: set the
   **Site URL** to `https://<production-origin>`, with no trailing slash --
   for this project, `https://expresion-latina.vercel.app`. The templates
   build their links from it, so a wrong Site URL sends members to the wrong
   place. Then fill **Redirect URLs** as in "Redirect allowlist" below.
3. Leave the email link lifetime (the email OTP expiration of the Auth
   settings) at its default of 3600 seconds: the templates tell members
   the link lasts 1 hour.

### Redirect allowlist

(Step 5.) Supabase Dashboard -> **Authentication -> URL Configuration ->
Redirect URLs**. This list is Supabase redirecting the browser back to
_this app_ after a sign-in. It is not the Google **Authorized redirect URIs**
of "Google sign-in", which is Google redirecting to Supabase. Add exactly
these entries:

```text
https://<production-origin>/auth/callback
https://<develop-origin>/auth/callback
http://localhost:3000/auth/callback
http://127.0.0.1:3000/auth/callback
```

`<develop-origin>` is the stable address Vercel gives the `develop` branch.
Copy it from Vercel -> Deployments filtered by the branch `develop`: the line
"Branch link for develop" above the list. It has no commit hash and does not
change between pushes. Do not build it by hand: Vercel shortens an address
longer than 63 characters by putting a short hash in place of the branch name
(`expresion-latina-git-<hash>-<team>.vercel.app`). Its previews are the only
ones that receive the Supabase environment variables (see below).

The last two are the local callbacks exactly as `supabase/config.toml` lists
them (`additional_redirect_urls`; the Vite dev server runs on port 3000, and
`127.0.0.1` is another origin for the same server). Leave them out if nobody
will sign in against the hosted project from a local dev server. Nothing
else: no wildcards, no other preview domain. Every other preview builds
without the Supabase environment variables, so it has nothing to redirect back
from. The links inside the emails do not depend on this list; they go to
`{{ .SiteURL }}/auth/confirm`, the production origin, so an account created
on the `develop` preview is confirmed on the production site.

### Privacy notice values

(Step 7.) The notice's controller and contact are no longer placeholders:
`CONTROLLER` and `CONTACT` in `src/features/accounts/domain/privacyContacts.js`
were filled in (commit `cb466f7`). The activation guard is still in force: a
Vercel production build (`VERCEL_ENV=production`, which Vercel sets at build
time while "Automatically expose System Environment Variables" is on) that
has both Supabase variables and finds either value bracketed or blank fails
with a message naming that file. Local, preview and backend-off builds are
not affected.

Because the values are filled, the guard can no longer catch a razón social
that was typed in but is wrong. Two checks are manual, before launch:

1. Confirm `CONTROLLER` against the academy's RUC record: the legal name
   (razón social) must match exactly.
2. Confirm that the data-region sentence of the notice
   (`src/pages/Privacy/Privacy.jsx`, today "servidores de Supabase ubicados en
   Virginia del Norte (Estados Unidos)") matches the region of the hosted
   project (shown in the project's settings in the dashboard). If the project
   is in another region, edit that sentence and bump the notice version.

### Environment variables and repository secrets

(Step 8.)

| Name                            | Value                                                                                                                                | Where                                                                                                   |
| ------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------- |
| `VITE_SUPABASE_URL`             | The project's URL, `https://<project-ref>.supabase.co`                                                                               | Vercel (**Production**, and **Preview** for the `develop` branch only), and a GitHub Actions **secret** |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | The **publishable** key (starts with `sb_publishable_`), never the `sb_secret_` one                                                  | Vercel (**Production**, and **Preview** for the `develop` branch only), and a GitHub Actions **secret** |
| `VITE_KEEPALIVE_ALERT_DAYS`     | Optional. Unset: the admin notice appears after 3 days. `off`: no notice. Anything malformed fails the build (see "Keep-alive ping") | Vercel (**Production** only)                                                                            |
| `KEEPALIVE_STRICT`              | `true`                                                                                                                               | A GitHub Actions **variable**, not a secret (step 10)                                                   |

The URL and the keys are in the Supabase Dashboard, in the project's API
settings: the API keys page lists the publishable key and the secret key, and
the project URL is always `https://<project-ref>.supabase.co`. Dashboard pages
get renamed; look for "API keys".

In Vercel: Project -> Settings -> Environment Variables, ticking
**Production** for each; then add the two `VITE_SUPABASE_` names once more
for **Preview** with the Git branch set to `develop`, so no other preview gets
them. In GitHub: repository Settings -> Secrets and variables
-> Actions, the **Secrets** tab for the two `VITE_` names and the **Variables**
tab for `KEEPALIVE_STRICT`.

- **The browser only ever receives the publishable key.** The project's secret
  API key (`sb_secret_...`), shown on that same page, belongs nowhere in this
  repository, in Vercel's client-side environment variables, or in a GitHub
  Actions secret used by a workflow that only ever sends anonymous,
  client-style requests, such as this one.
- **They are public by design.** Vite inlines every `VITE_` value into the
  public JavaScript bundle, so anyone can read them from the site. Marking
  them "sensitive" in Vercel protects nothing; what protects the data is the
  database's row level security.
- **They are fixed at build time.** Setting or changing them does nothing to
  a deployment that already exists: **redeploy** afterwards (Vercel ->
  Deployments -> the latest Production deployment, and the latest `develop`
  one, -> Redeploy). Only then do `/login`, `/auth/callback` and
  `/auth/confirm` exist, and the public pages show the catalog.
- **The Content-Security-Policy follows by itself.** `vite.config.js` passes
  `VITE_SUPABASE_URL` to the CSP plugin (`src/shared/security/csp.js`), which
  adds that origin to the policy of the built page. There is nothing to
  configure for it.
- **Production and the `develop` previews, nothing else.** The public
  catalog lives in the database, with no static fallback, so a build without
  the variables shows an error on every public page. The `develop` previews
  therefore get the same values: they read and write the production database,
  under the same row level security as production, and the administrator can
  load the catalog there before `main` is published. Every other preview
  builds with the variables unset, shows that error state and never touches
  the database. If Vercel's Deployment Protection is on for previews, the
  `develop` preview asks for a Vercel login first; whoever has to use it needs
  that access. The same two values, as repository secrets, are what
  `.github/workflows/keepalive.yml` uses.

### Single-class sign-up (Cloudflare Turnstile)

The public single-class form needs a Cloudflare Turnstile widget and the Edge
Function that checks it. Nothing here runs by itself and nothing here may be
done against the hosted project without the owner's go-ahead.

1. **Whoever runs the site's IT creates the widget in their Cloudflare
   account** (the free plan is enough; the domain does not have to move to
   Cloudflare): under Turnstile, a widget of its own, shared with no other
   site, for the site's domain (`expresion-latina.vercel.app`, plus the custom
   domain when there is one), in Managed mode. Moving to another Cloudflare
   account later means a new widget: replace both keys together (steps 3 and
   4), or guest sign-ups fail with `verification_failed`. Cloudflare shows a **site key**
   (public) and a **secret key** (private). Add `localhost` to a separate test
   widget if a real widget is wanted locally; the test keys in `.env.example`
   need none.
2. **Deploy the function** (the project is linked, see "Link and push the
   migrations"):
   `npx --yes supabase@2.117.0 functions deploy single-class-signup`.
   `verify_jwt = false` in `config.toml` makes the deploy public, as the form
   needs; the function checks the Turnstile token itself.
3. **Set the secret**:
   `npx --yes supabase@2.117.0 secrets set TURNSTILE_SECRET_KEY=<the secret key>`.
   `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` are provided to the function
   by the platform; do not set them. The secret key never goes in the
   repository, Vercel or GitHub.
   Also pin the site (required in production): `npx --yes supabase@2.117.0 secrets set
TURNSTILE_HOSTNAME=<the site's host, e.g. expresion-latina.vercel.app>`.
   When set, the function accepts a token only if Cloudflare reports that the
   widget ran on exactly that hostname; unset, the check is off. Set it only
   with the real widget (Cloudflare's test keys answer with a dummy hostname,
   so locally it would refuse every sign-up). **In production it must be set**
   to the site's domain: without it a token from a widget on another site is
   accepted.
4. **Add the site key in Vercel**: `VITE_TURNSTILE_SITE_KEY` with the site key,
   for **Production** (and **Preview** for `develop`, as the other `VITE_`
   values), then redeploy: Vite inlines it at build time. The CSP already
   allows `https://challenges.cloudflare.com` for scripts and frames.
5. **Check**: open a single class's page on the live site, tick the boxes, wait
   for the widget to pass and sign up with a second address you can read; the
   admin sees a Pendiente sign-up in "Clases sueltas". A widget that never
   appears means a missing or wrong `VITE_TURNSTILE_SITE_KEY` or a build made
   before it was set.

### First admin

(Step 9.) Do this only after step 8 and its redeploy; before that there is no
sign-up page. The first admin has to **sign up through the deployed app** like
any other member: open `https://<production-origin>/login`, press "Crear
cuenta", fill the form, tick the privacy checkbox, and follow the confirmation
email. An account created from the Supabase dashboard, or by an invitation,
is rejected: `private.handle_new_user` refuses any email account whose
sign-up metadata has no `consent_version` (see "Email sign-up requires a
consent version" above), and only the app's form sends it.

Then promote that account in the Supabase SQL editor:

```sql
update public.profiles set is_admin = true where id = (
  select id from auth.users where email = 'owner@example.com'
);
```

Use the address that signed up. Reload the app: the profile loads once per
session, so the "Admin" menu entry appears after the reload.

### Keep-alive ping

(Step 10.) A free Supabase project pauses after 7 idle days, and this
workflow is what keeps it awake. The owner may deliberately skip it, for
example on a paid plan, or when a pause is acceptable: leave both repository
secrets and `KEEPALIVE_STRICT` unset and every run ends green with a notice
(dormant, see the table below), or disable the workflow. If the project does
pause, the static public pages (home, teachers, dances, schedules, contact)
keep working, but sign-in and the admin pages fail until the project is
restored from the Supabase dashboard.

To turn it on, set the two repository secrets and the `KEEPALIVE_STRICT`
variable of step 8, then run the workflow once by hand (Actions -> Keep-alive
ping -> Run workflow) and check that it is green.

`.github/workflows/keepalive.yml` runs daily (plus manual
`workflow_dispatch`), checking out and running `scripts/ci/keepalive-ping.sh`,
which retries a transient failure automatically and calls
`public.keepalive()` with the publishable key. Two platform facts
explain the schedule and retry margin, and why a scheduled run alone
does not keep the workflow itself alive:

- Supabase pauses a free project after **7 days with no database
  activity** (any PostgREST request counts, and Supabase emails a
  warning first). At the previous twice-a-week schedule, a single
  failed or dropped run could already leave a 7-day gap between
  successful pings -- exactly that pause threshold, with no margin
  left. Daily runs change that: each run also retries a transient
  failure up to 3 times (`curl --retry 3 --retry-all-errors`), so
  several consecutive days of outright failure are needed before a
  7-day gap can open at all.
- GitHub disables a scheduled workflow in a public repository after
  **60 days with no repository activity** -- and a _scheduled_ run does
  not count as that activity; a push does. In other words, this
  workflow keeps Supabase awake, but only real commits to this
  repository keep the _workflow itself_ from eventually being disabled
  (GitHub emails the last editor about 7 days before that happens).

The `KEEPALIVE_STRICT` repository variable and the two repository
secrets combine into one outcome, checked in this order (an invalid
`KEEPALIVE_STRICT` is rejected before the secrets are even looked at):

| `KEEPALIVE_STRICT`                                                  | Secrets         | Result                                                           |
| ------------------------------------------------------------------- | --------------- | ---------------------------------------------------------------- |
| invalid (anything but `true`/`false`/unset/empty, case-insensitive) | any             | Red -- the run fails naming the accepted values                  |
| unset, empty, or `false`                                            | both set        | Pings `public.keepalive()`; red only if the request itself fails |
| unset, empty, or `false`                                            | exactly one set | Red -- a partial setup is always a misconfiguration              |
| unset, empty, or `false`                                            | neither set     | Green with a notice (dormant)                                    |
| `true`                                                              | both set        | Pings `public.keepalive()`; red only if the request itself fails |
| `true`                                                              | exactly one set | Red -- a partial setup is always a misconfiguration              |
| `true`                                                              | neither set     | Red                                                              |

In other words, `KEEPALIVE_STRICT` only changes the neither-secret-set
row, from a quiet dormant no-op to a red failure -- it never changes
the exactly-one-secret-set row, which is always red in either mode,
since that combination can only be a misconfiguration and is never
treated as "both missing". While both repository secrets are unset and
`KEEPALIVE_STRICT` is not `true`, every run prints a notice and exits
successfully (dormant). Once the Supabase project exists and both
secrets are set, also set the **`KEEPALIVE_STRICT` repository variable
to `true`** (repository Settings -> Secrets and variables -> Actions ->
Variables tab), so that a secret going missing again -- a partial
setup, or one secret cleared by mistake -- turns the run red instead of
silently falling back to dormant.

Every row of the table above -- including `KEEPALIVE_STRICT=true` with
both secrets set, the everyday production configuration after go-live,
and a whitespace-padded or otherwise invalid value -- is proven by
`npm run test:ci-scripts` (`scripts/ci/__tests__/keepalive-ping.test.mjs`),
which also runs in CI on any change to the script or either workflow
file (`.github/workflows/keepalive-tests.yml`). Its `configuration
validation` tests exercise every `KEEPALIVE_STRICT` value (unset, empty,
`false`, `true`, an invalid value, a whitespace-padded value) with
neither secret set; an invalid value with exactly one secret set,
proving the `KEEPALIVE_STRICT` check runs before the partial-secret
check; an explicitly empty value with exactly one secret set; and an
invalid or whitespace-padded value with both secrets set -- always
asserting that a rejected configuration never makes a request. The
valid values (unset, `false`, and `true`) with both secrets set are
exercised separately, in the `HTTP outcomes` group below. Its
`HTTP outcomes` tests point the script at a local HTTP stub and
cover a 2xx success, a 401 (wrong key) and a 404 (wrong URL) failing
after exactly one request, a 503 that recovers on retry, four straight
503s exhausting the retry budget, and a refused connection -- the
stub's port is closed before the script runs. That is a refused
connection, not a dropped one: the suite has no way to simulate a
connection that is accepted and then silently drops mid-request.

The real signal that keep-alive is working is the **Actions run
history**, not a database read: a failing run shows red in the Actions
tab, and GitHub emails that failure to the workflow's last editor.
`ops_heartbeat.last_ping_at` is not proof that this workflow ran --
`public.keepalive()` is callable by anyone holding the publishable key
(by design: the workflow calls it with no signed-in session at all), so
a third party, or a stray manual call from anywhere else, can keep that
timestamp fresh independently of whether the scheduled job itself is
succeeding. Reading it is a convenience status check, never
confirmation that the workflow ran:

```sql
select last_ping_at from public.ops_heartbeat;
```

Run the query above as an admin, or as `postgres` in the SQL editor.

An administrator who opens the admin area (`/admin/members` and the pages
under it) also sees a notice above the page when the last ping is old. It
reads `ops_heartbeat.last_ping_at` once, when the area opens, and says the
date of the last one (on the Lima calendar) and how many days ago it was. A
recent ping shows nothing, and so does a heartbeat that cannot be read. So does
a project with no ping ever recorded: the migration inserts no `ops_heartbeat`
row, so until the first ping the banner stays silent (`keepaliveStatus` returns
`unknown` for a null instant), which is what a new project looks like. The notice only reports what is
recorded and points to the run history of the "Keep-alive ping" workflow in
GitHub Actions, which stays the real signal for the reason above: the
timestamp alone does not prove that the workflow ran.

The notice appears when the last ping is more than **3 days** old (the
workflow runs daily). Change that per environment with the build-time
variable `VITE_KEEPALIVE_ALERT_DAYS`, set where the other `VITE_` variables
are set (the Vercel environment of a deployment). It is optional, and it only
matters where the feature is on:

- Unset or empty: 3 days.
- A whole number of days of 1 or more, in digits only (`7`): that many days.
- `off`, in any case and with nothing around it: no notice, and the heartbeat
  is not even read.

Anything else fails `vite build`, whether the backend is on or off, with a
message that names the variable and the accepted forms. That includes `0`, a
sign (`+3`, `-1`), a leading zero (`03`), a decimal (`3.5`), an exponent
(`1e2`), a space before or after the number, a unit (`3d`) and a number too
large to be exact. Like the other `VITE_` variables it is written into the
bundle at build time, so changing it means building again. In `npm run dev`
and in the tests nothing refuses a malformed value, and it counts as 3 days.

### Verification

(Step 11.) With steps 1 to 10 done, check on the live site:

1. `https://<production-origin>/login` opens the sign-in page (not the home
   page). If it does not, the build has no Supabase variables: redo step 8
   and redeploy.
2. A test sign-up with a second address you can read sends an email with the
   subject "Confirma tu cuenta de Expresión Latina", whose link starts with
   `https://<production-origin>/auth/confirm?token_hash=`. Open it and press
   "Confirmar mi correo". Then use "¿Olvidaste tu contraseña?" and check the
   email "Restablece tu contraseña de Expresión Latina". Delete the test
   account afterwards from "Mi cuenta" -> "Eliminar mi cuenta".
3. The admin account sees "Admin" and `/admin/members` opens.
4. `https://<production-origin>/privacy` shows the controller, the contact
   and the region you confirmed in step 7.
5. If Google is on, "Continuar con Google" appears on `/login`; if it is off,
   it is absent.
6. Run the "Keep-alive ping" workflow once by hand (GitHub -> Actions ->
   Keep-alive ping -> Run workflow) and check that it is green, if you did not
   skip step 10.
7. Come back after an hour and run the query of "Checking the scheduled
   purges": every job should show a recent row with `status = 'succeeded'`.

### Kill switch

While `VITE_SUPABASE_URL`/`VITE_SUPABASE_PUBLISHABLE_KEY` are unset (or
removed) at build time, every route and control this feature adds stays
off: the rest of the site renders exactly as it does today, and the
Supabase client library is never loaded into the bundle. Vite inlines
environment variables at build time, so turning the feature off -- or
back on -- is a matter of changing the Vercel environment variables and
redeploying, not a code change. Migrations themselves are additive and
are never part of the kill switch.

### Checking the scheduled purges

Five pg_cron jobs run on their own schedule (all times UTC), each in its
own transaction so one failing job never blocks the others:

| Job                                | Schedule                     | Does                                                                    |
| ---------------------------------- | ---------------------------- | ----------------------------------------------------------------------- |
| `purge-pending-consent-accounts`   | `17 * * * *` (hourly)        | Deletes accounts that never recorded consent, about 24h after creation  |
| `purge-unconfirmed-email-accounts` | `22 * * * *` (hourly)        | Deletes email sign-ups that never confirmed their address, after 7 days |
| `purge-dormant-accounts`           | `27 * * * *` (hourly)        | Deletes accounts with no sign-in and no payment for 2 years             |
| `purge-expired-confirmations`      | `32 * * * *` (hourly)        | Deletes attendance confirmations 30 days after their class date         |
| `purge-cron-job-run-details`       | `0 4 * * 0` (weekly, Sunday) | Trims `cron.job_run_details` itself, keeping 7 days of run history      |

Check recent runs (as `postgres`, or an admin with SQL editor access):

```sql
select j.jobname, r.status, r.start_time, r.return_message
from cron.job_run_details r
join cron.job j on j.jobid = r.jobid
order by r.start_time desc
limit 20;
```

A failing purge shows `status = 'failed'` on its own row, with the error
in `return_message`, while the other jobs' rows are unaffected.

### Teardown

To abandon the feature entirely: delete the personal data and auth users
with SQL (or through the dashboard), then delete the Supabase project
itself. Stopping the GitHub keep-alive schedule is optional -- pointing
it at a project that no longer exists just means every run fails loudly,
which is itself a correct signal -- but disable or delete the workflow,
and remove the two repository secrets, if that noise is not wanted.
Migrations are additive and version-controlled, so nothing here is lost
by deleting the project; recreating it and pushing them again is enough
to come back. This is separate from stopping the **local** dev stack
(`supabase stop`, see "Bootstrapping" above), which never touches a
hosted project.

## What's here

| Path              | What                                                                                        |
| ----------------- | ------------------------------------------------------------------------------------------- |
| `config.toml`     | Local stack config -- only the settings this project depends on (see the file's own header) |
| `migrations/`     | Schema, RLS, grants, triggers, RPCs, in filename order; the only data is the site content   |
| `tests/database/` | pgTAP suite, run by `npm run test:db` and CI (`.github/workflows/db-tests.yml`)             |
| `seed.sql`        | Synthetic local dev data (see above)                                                        |
