-- Synthetic local-only seed data. Never real personal data, and never
-- meant to run against a hosted/linked project. It runs whenever
-- migrations are applied to a fresh or reset local database: explicitly
-- via `supabase db reset` (which `npm run test:db` always calls), or
-- implicitly the first time `supabase db start` initializes a brand new
-- local Docker volume (no prior migrations to have run) -- CI relies on
-- this second path, since its stack is always freshly started, never
-- reset.

-- The migration that creates privacy_notice_versions already seeds this
-- row (a valid version has to exist in every environment for sign-up to
-- work at all -- that is schema, not sample data). Repeated here with
-- `on conflict do nothing` only so this file stays safe to re-run.
insert into
  public.privacy_notice_versions (version)
values
  ('2026-01-01'),
  ('2026-12-02'),
  ('2026-12-03')
on conflict (version) do nothing;

-- Every seed account accepts the newest version in that table, read when it is inserted, so a
-- notice version that a later migration adds never stops them at the consent screen.

-- One fake member, so a fresh local stack has something to look at (e.g.
-- in Supabase Studio) without running a real sign-up first. `example.test`
-- is the RFC 6761 reserved test domain, not a real address.
--
-- email_confirmed_at is set immediately (owner decision 2026-09-26): the
-- member directory and payments now require a confirmed email in
-- addition to recorded consent, and the hourly purge deletes an
-- unconfirmed email account after 7 days. Without this, this seed row
-- would silently disappear from a local stack left running for a week,
-- and would never show up in the directory to begin with.
insert into
  auth.users (
    id,
    instance_id,
    aud,
    role,
    email,
    email_confirmed_at,
    raw_app_meta_data,
    raw_user_meta_data,
    created_at,
    updated_at
  )
values
  (
    '00000000-0000-0000-0000-0000000000f0',
    '00000000-0000-0000-0000-000000000000',
    'authenticated',
    'authenticated',
    'seed-member@example.test',
    now(),
    '{"provider":"email","providers":["email"]}',
    jsonb_build_object('full_name', 'Seed Member', 'consent_version', (select max(version) from public.privacy_notice_versions)),
    now(),
    now()
  )
on conflict (id) do nothing;

-- Local admin you can sign in with (local only, never production):
--   email    admin@example.test
--   password local-admin-pass
-- Same consent/confirmed-email pattern as the seed member; is_admin cannot
-- be set by any client, so it is flipped here as postgres. The
-- auth.identities row is what Supabase Studio and newer GoTrue expect for
-- an email/password user. Token columns are '' (not null) or GoTrue fails
-- to scan the row at sign-in.
insert into
  auth.users (
    id,
    instance_id,
    aud,
    role,
    email,
    encrypted_password,
    email_confirmed_at,
    confirmation_token,
    recovery_token,
    email_change,
    email_change_token_new,
    raw_app_meta_data,
    raw_user_meta_data,
    created_at,
    updated_at
  )
values
  (
    '00000000-0000-0000-0000-0000000000a1',
    '00000000-0000-0000-0000-000000000000',
    'authenticated',
    'authenticated',
    'admin@example.test',
    extensions.crypt('local-admin-pass', extensions.gen_salt('bf')),
    now(),
    '',
    '',
    '',
    '',
    '{"provider":"email","providers":["email"]}',
    jsonb_build_object('full_name', 'Admin Local', 'consent_version', (select max(version) from public.privacy_notice_versions)),
    now(),
    now()
  )
on conflict (id) do nothing;

insert into
  auth.identities (
    id,
    provider_id,
    user_id,
    identity_data,
    provider,
    created_at,
    updated_at
  )
values
  (
    '00000000-0000-0000-0000-0000000000a1',
    '00000000-0000-0000-0000-0000000000a1',
    '00000000-0000-0000-0000-0000000000a1',
    '{"sub":"00000000-0000-0000-0000-0000000000a1","email":"admin@example.test","email_verified":true}',
    'email',
    now(),
    now()
  )
on conflict do nothing;

update public.profiles
set
  is_admin = true
where
  id = '00000000-0000-0000-0000-0000000000a1';

-- Complete, clearly fictional catalog (no real people, no photos: the site
-- shows initials). Dates are relative to the reset day so it stays current.
insert into
  public.genres (id, name, kind, description, accent_color, position)
values
  ('salsa', 'Salsa', 'class', 'Baile en pareja de ritmo vivo. Aprenderás pasos básicos, giros y conexión con tu compañero.', '#e63946', 1),
  ('bachata', 'Bachata', 'class', 'Un baile sensual y cercano, con movimientos de cadera y mucha musicalidad.', '#d62f8a', 2),
  ('merengue', 'Merengue', 'class', 'El ritmo más sencillo para empezar: pasos marcados, alegres y fáciles de seguir.', '#f4a300', 3),
  ('cumbia', 'Cumbia', 'class', 'Ritmo popular de gran energía, ideal para soltarse y divertirse en grupo.', '#2a9d8f', 4),
  ('kizomba', 'Kizomba', 'class', 'Baile suave y fluido en pareja, con un abrazo cercano y pasos pausados.', '#6a4c93', 5),
  ('zouk', 'Zouk', 'class', 'Movimientos ondulantes y giros de cabeza que se bailan con calma y control.', '#3a86ff', 6),
  ('tango', 'Tango', 'class', 'Elegancia y precisión: caminata, pausas y adornos sobre música clásica.', '#8d0801', 7),
  ('reggaeton', 'Reggaetón', 'class', 'Coreografías urbanas con mucho ritmo, ideales para aprender en grupo.', '#ff6b35', 8),
  ('marinera', 'Marinera', 'class', 'Baile tradicional de coqueteo con pañuelo, zapateo y mucha gracia.', '#c9184a', 9),
  ('mambo', 'Mambo', 'class', 'Ritmo clásico con quiebres y cambios de tiempo para bailarines con experiencia.', '#b5651d', 10),
  ('ritmos-fit', 'Ritmos Fit', 'class', 'Clase de ejercicio al ritmo de música latina para mover todo el cuerpo.', '#52b788', 11),
  ('ensayo-libre', 'Ensayo libre', 'rehearsal', 'Sala reservada para practicar por tu cuenta o ensayar con tu grupo.', '#6c757d', 12)
on conflict (id) do nothing;

insert into
  public.teachers (id, name, short_name, bio, birth_date, achievements, instagram_url, facebook_url, tiktok_url, position)
values
  ('valeria-montoya', 'Valeria Montoya Ríos', 'Valeria', 'Bailarina de salsa desde los doce años. Disfruta de enseñar a quienes pisan una pista por primera vez. Sus clases son pacientes y llenas de risas.', '1990-03-14', '[{"title":"Campeona nacional de salsa en pareja","year":2016},{"title":"Finalista del festival Ritmo Abierto","year":2019}]', 'https://instagram.example/valeria.baila', null, null, 1),
  ('diego-alarcon', 'Diego Alarcón Peña', 'Diego', 'Profesor de bachata con enfoque en la musicalidad. Ha dado talleres en varias ciudades y le gusta que cada alumno encuentre su propio estilo.', '1988-07-02', '[{"title":"Jurado invitado del concurso Bachata Viva","year":2021},{"title":"Instructor certificado de baile social","year":null}]', 'https://instagram.example/diego.bachata', 'https://facebook.example/diegoalarcon', null, 2),
  ('camila-torres', 'Camila Torres Vega', 'Camila', 'Se especializa en ritmos tropicales. Sus clases de merengue son las más animadas de la academia y siempre terminan con una sonrisa.', '1995-11-23', '[{"title":"Coreógrafa del espectáculo Noche Tropical","year":2022}]', null, null, 'https://tiktok.example/@camila.tropical', 3),
  ('mateo-quispe', 'Mateo Quispe Salas', 'Mateo', 'Músico y bailarín. Lleva la cumbia en la sangre y comparte su pasión con grupos de todos los niveles, siempre con buen humor.', '1992', '[{"title":"Director del grupo Sabor Andino","year":2018},{"title":"Premio al mejor bailarín del certamen Baila Perú","year":2015},{"title":"Gira de baile por tres países","year":2023}]', 'https://instagram.example/mateo.cumbia', null, null, 4),
  ('lucia-fernandez', 'Lucía Fernández Cano', 'Lucía', 'Instructora de kizomba y de ritmos suaves en pareja. Cree que el baile se aprende escuchando al compañero y dándose tiempo.', '1991-05-30', '[{"title":"Residencia de baile en festival de verano","year":2020}]', 'https://instagram.example/lucia.kizomba', null, null, 5),
  ('andres-rojas', 'Andrés Rojas Lima', 'Andrés', 'Bailarín de zouk con formación en danza contemporánea. Sus clases trabajan el equilibrio, el eje y la fluidez del movimiento.', '1993-09-08', '[{"title":"Bailarín en la gala Cielo y Mar","year":2017},{"title":"Taller internacional de zouk","year":2022}]', null, null, null, 6),
  ('sofia-paredes', 'Sofía Paredes Núñez', 'Sofía', 'Maestra de tango con muchos años de escenario. Enseña la técnica con rigor y mucho cariño, paso a paso, desde la postura hasta el abrazo.', '1985-01-19', '[{"title":"Primer lugar del torneo Tango del Sur","year":2013},{"title":"Fundadora de la milonga Luna Llena","year":2018}]', 'https://instagram.example/sofia.tango', 'https://facebook.example/sofiaparedes', null, 7),
  ('javier-cordova', 'Javier Córdova Díaz', 'Javi', 'Coreógrafo urbano. Arma rutinas divertidas y exigentes de reggaetón para quienes quieren sudar y aprender a la vez.', '1998-12-04', '[{"title":"Campeón del concurso Urban Fest","year":2020}]', 'https://instagram.example/javi.urbano', null, 'https://tiktok.example/@javi.urbano', 8),
  ('rosa-delgado', 'Rosa Delgado Huamán', 'Rosa', 'Cultora de la marinera desde niña. Transmite la gracia del pañuelo y el zapateo con mucho respeto por la tradición.', '1980-06-27', '[{"title":"Reina del certamen Marinera de Plata","year":2008},{"title":"Jurado de concursos locales","year":null}]', null, 'https://facebook.example/rosadelgado', null, 9),
  ('nicolas-vargas', 'Nicolás Vargas Ibáñez', 'Nico', 'Bailarín de mambo y salsa en línea. Enseña estructura, tiempos y adornos para quienes ya dominan lo básico.', '1987', '[{"title":"Solista en la orquesta La Gran Pista","year":2014},{"title":"Campeón de salsa en línea","year":2017}]', 'https://instagram.example/nico.mambo', null, null, 10),
  ('paula-guerrero', 'Paula Guerrero Soto', 'Pau', 'Instructora de acondicionamiento físico con música latina. Sus clases combinan baile y ejercicio y son aptas para todas las edades.', '1994-04-16', '[{"title":"Certificación en acondicionamiento físico grupal","year":2019}]', 'https://instagram.example/pau.fit', null, null, 11),
  ('tomas-bravo', 'Tomás Bravo Castro', 'Tomás', 'Profesor versátil de salsa y bachata. Explica con ejemplos sencillos y convierte cada clase en un buen momento para aprender.', '1996-08-11', '[{"title":"Instructor del año de la academia","year":2024}]', 'https://instagram.example/tomas.baila', null, null, 12)
on conflict (id) do nothing;

insert into
  public.teacher_genres (teacher_id, genre_id, position)
values
  ('valeria-montoya', 'salsa', 1),
  ('valeria-montoya', 'mambo', 2),
  ('diego-alarcon', 'bachata', 1),
  ('camila-torres', 'merengue', 1),
  ('camila-torres', 'cumbia', 2),
  ('mateo-quispe', 'cumbia', 1),
  ('mateo-quispe', 'merengue', 2),
  ('lucia-fernandez', 'kizomba', 1),
  ('lucia-fernandez', 'zouk', 2),
  ('andres-rojas', 'zouk', 1),
  ('andres-rojas', 'kizomba', 2),
  ('sofia-paredes', 'tango', 1),
  ('javier-cordova', 'reggaeton', 1),
  ('rosa-delgado', 'marinera', 1),
  ('nicolas-vargas', 'mambo', 1),
  ('nicolas-vargas', 'salsa', 2),
  ('nicolas-vargas', 'bachata', 3),
  ('paula-guerrero', 'ritmos-fit', 1),
  ('paula-guerrero', 'reggaeton', 2),
  ('tomas-bravo', 'salsa', 1),
  ('tomas-bravo', 'bachata', 2)
on conflict do nothing;

-- Peru's national public holidays, 2026 and 2027 (Holy Thursday and Good
-- Friday move with Easter: 2026-04-05 and 2027-03-28).
insert into
  public.holidays (day, name)
values
  ('2026-01-01', 'Año Nuevo'),
  ('2026-04-02', 'Jueves Santo'),
  ('2026-04-03', 'Viernes Santo'),
  ('2026-05-01', 'Día del Trabajo'),
  ('2026-06-07', 'Día de la Bandera y Batalla de Arica'),
  ('2026-06-29', 'San Pedro y San Pablo'),
  ('2026-07-23', 'Día de la Fuerza Aérea del Perú'),
  ('2026-07-28', 'Fiestas Patrias'),
  ('2026-07-29', 'Fiestas Patrias'),
  ('2026-08-06', 'Batalla de Junín'),
  ('2026-08-30', 'Santa Rosa de Lima'),
  ('2026-10-08', 'Combate de Angamos'),
  ('2026-11-01', 'Día de Todos los Santos'),
  ('2026-12-08', 'Inmaculada Concepción'),
  ('2026-12-09', 'Batalla de Ayacucho'),
  ('2026-12-25', 'Navidad'),
  ('2027-01-01', 'Año Nuevo'),
  ('2027-03-25', 'Jueves Santo'),
  ('2027-03-26', 'Viernes Santo'),
  ('2027-05-01', 'Día del Trabajo'),
  ('2027-06-07', 'Día de la Bandera y Batalla de Arica'),
  ('2027-06-29', 'San Pedro y San Pablo'),
  ('2027-07-23', 'Día de la Fuerza Aérea del Perú'),
  ('2027-07-28', 'Fiestas Patrias'),
  ('2027-07-29', 'Fiestas Patrias'),
  ('2027-08-06', 'Batalla de Junín'),
  ('2027-08-30', 'Santa Rosa de Lima'),
  ('2027-10-08', 'Combate de Angamos'),
  ('2027-11-01', 'Día de Todos los Santos'),
  ('2027-12-08', 'Inmaculada Concepción'),
  ('2027-12-09', 'Batalla de Ayacucho'),
  ('2027-12-25', 'Navidad')
on conflict (day) do nothing;

-- 20 courses. `start` is relative to the Lima month of the reset:
-- 'm' = first of this month, 'n' = first of next month, 'mid' = the 15th,
-- 'ended' = started three months ago and ended last month.
-- One deliberate room clash (exercises the clash warning): course 12
-- (mambo, Fri 20:30-22:00) and course 18 (open rehearsal, Fri 21:00-22:30).
insert into
  public.courses (id, genre_id, teacher_id, room_id, level, note, starts_on, ends_on)
select
  ('c2000000-0000-0000-0000-' || lpad(v.n::text, 12, '0'))::uuid,
  v.genre_id,
  v.teacher_id,
  'sala-1',
  v.level,
  v.note,
  case v.start
    when 'm' then t.m
    when 'n' then (t.m + interval '1 month')::date
    when 'mid' then t.m + 14
    else (t.m - interval '3 months')::date
  end,
  case when v.start = 'ended' then t.m - 1 end
from
  (select date_trunc('month', private.lima_today())::date as m) t,
  (
    values
      (1, 'salsa', 'valeria-montoya', 'Principiantes', null, 'm'),
      (2, 'salsa', 'valeria-montoya', 'Intermedio', null, 'm'),
      (3, 'bachata', 'diego-alarcon', 'Principiantes', null, 'm'),
      (4, 'bachata', 'diego-alarcon', 'Avanzado', null, 'm'),
      (5, 'merengue', 'camila-torres', 'Básico', 'Cupos limitados', 'm'),
      (6, 'cumbia', 'mateo-quispe', 'Todos los niveles', null, 'm'),
      (7, 'kizomba', 'lucia-fernandez', 'Principiantes', null, 'm'),
      (8, 'zouk', 'andres-rojas', 'Intermedio', null, 'm'),
      (9, 'tango', 'sofia-paredes', 'Básico', null, 'm'),
      (10, 'reggaeton', 'javier-cordova', 'Todos los niveles', null, 'n'),
      (11, 'marinera', 'rosa-delgado', 'Principiantes', null, 'm'),
      (12, 'mambo', 'nicolas-vargas', 'Avanzado', null, 'm'),
      (13, 'ritmos-fit', 'paula-guerrero', 'Todos los niveles', null, 'm'),
      (14, 'ritmos-fit', 'paula-guerrero', 'Todos los niveles', null, 'm'),
      (15, 'salsa', 'tomas-bravo', 'Básico', 'Trae zapatillas cómodas', 'm'),
      (16, 'bachata', 'tomas-bravo', 'Todos los niveles', null, 'n'),
      (17, 'ensayo-libre', null, 'Todos los niveles', 'Reserva tu hora en recepción', 'm'),
      (18, 'ensayo-libre', null, 'Todos los niveles', null, 'm'),
      (19, 'kizomba', 'lucia-fernandez', 'Intermedio', null, 'ended'),
      (20, 'tango', 'sofia-paredes', 'Intermedio', null, 'mid')
  ) as v (n, genre_id, teacher_id, level, note, start)
on conflict (id) do nothing;

-- Cycles: previous, current and next calendar month where the course is
-- active. Course 1's next cycle starts earlier, on the Monday of the week
-- that holds the 1st (when the 1st is not already a Monday), and its
-- current cycle ends the day before so the two never overlap.
insert into
  public.course_cycles (course_id, starts_on, ends_on)
select
  c.id,
  case
    when c.id = 'c2000000-0000-0000-0000-000000000001' and k.k = 1
      then date_trunc('week', k.ms)::date
    else greatest(c.starts_on, k.ms)
  end,
  case
    when c.id = 'c2000000-0000-0000-0000-000000000001' and k.k = 0
      then date_trunc('week', k.ms + interval '1 month')::date - 1
    else least(k.me, coalesce(c.ends_on, k.me))
  end
from
  public.courses c
  cross join lateral (
    select
      k,
      (date_trunc('month', private.lima_today()) + k * interval '1 month')::date as ms,
      (date_trunc('month', private.lima_today()) + (k + 1) * interval '1 month')::date - 1 as me
    from generate_series(-1, 1) k
  ) k
where
  c.id::text like 'c2000000-%'
  and c.starts_on <= k.me
  and coalesce(c.ends_on, k.me) >= k.ms
on conflict do nothing;

-- The monthly price lives on the cycle; every cycle of a course repeats it.
update public.course_cycles cc
set monthly_price = p.price
from
  (
    values
      (1, 160.00),
      (2, 170.00),
      (3, 150.00),
      (4, 190.00),
      (5, 120.00),
      (6, 130.00),
      (7, 140.00),
      (8, 180.00),
      (9, null),
      (10, 125.00),
      (11, 135.00),
      (12, 210.00),
      (13, 140.00),
      (14, 145.00),
      (15, 150.00),
      (16, 155.00),
      (17, null),
      (18, null),
      (19, 220.00),
      (20, 200.00)
  ) as p (n, price)
where cc.course_id = ('c2000000-0000-0000-0000-' || lpad(p.n::text, 12, '0'))::uuid;

-- Every cycle of a course repeats the course's weekly schedule.
-- Weekday: 0 = Sunday ... 6 = Saturday.
insert into
  public.cycle_slots (cycle_id, weekday, starts_at, ends_at)
select
  cc.id,
  v.weekday,
  v.starts_at::time,
  v.ends_at::time
from
  (
    values
      (1, 1, '19:00', '20:30'), (1, 3, '19:00', '20:30'),
      (2, 1, '20:30', '22:00'), (2, 3, '20:30', '22:00'),
      (3, 2, '19:00', '20:30'), (3, 4, '19:00', '20:30'),
      (4, 2, '20:30', '22:00'), (4, 4, '20:30', '22:00'),
      (5, 6, '10:00', '11:30'),
      (6, 5, '19:00', '20:30'),
      (7, 2, '18:00', '19:00'), (7, 4, '18:00', '19:00'),
      (8, 6, '11:30', '13:00'),
      (9, 1, '17:30', '19:00'),
      (10, 2, '17:00', '18:00'), (10, 4, '17:00', '18:00'),
      (11, 3, '17:00', '18:30'),
      (12, 5, '20:30', '22:00'),
      (13, 1, '08:00', '09:00'), (13, 3, '08:00', '09:00'), (13, 5, '08:00', '09:00'),
      (14, 1, '09:30', '10:30'), (14, 3, '09:30', '10:30'), (14, 5, '10:00', '11:00'),
      (15, 2, '10:00', '11:30'), (15, 4, '10:00', '11:30'),
      (16, 6, '15:00', '16:30'),
      (17, 6, '17:00', '19:00'),
      (18, 1, '14:00', '16:00'), (18, 3, '14:00', '16:00'), (18, 5, '21:00', '22:30'),
      (19, 6, '13:30', '15:00'),
      (20, 5, '17:00', '18:30')
  ) as v (n, weekday, starts_at, ends_at)
  join public.course_cycles cc
    on cc.course_id = ('c2000000-0000-0000-0000-' || lpad(v.n::text, 12, '0'))::uuid
on conflict do nothing;

-- Ten fictional members to see the member side of the app locally. All
-- sign in with their email and password `local-member-pass`. Same
-- confirmed-email + consent pattern as the local admin above (the
-- handle_new_user trigger records consent from raw_user_meta_data), and
-- created_at = now(), so none matches a purge rule: consent is recorded
-- (not pending), the email is confirmed, and the account is brand new
-- (not dormant). Local only, never production.
-- Ids b1-b9 and ba: 4 active, 2 expired, 1 starting next week, 3 never paid.
insert into
  auth.users (
    id,
    instance_id,
    aud,
    role,
    email,
    encrypted_password,
    email_confirmed_at,
    confirmation_token,
    recovery_token,
    email_change,
    email_change_token_new,
    raw_app_meta_data,
    raw_user_meta_data,
    created_at,
    updated_at
  )
select
  ('00000000-0000-0000-0000-0000000000' || v.hex)::uuid,
  '00000000-0000-0000-0000-000000000000',
  'authenticated',
  'authenticated',
  v.email,
  extensions.crypt('local-member-pass', extensions.gen_salt('bf')),
  now(),
  '',
  '',
  '',
  '',
  '{"provider":"email","providers":["email"]}',
  jsonb_build_object('full_name', v.full_name, 'consent_version', (select max(version) from public.privacy_notice_versions)),
  now(),
  now()
from
  (
    values
      ('b1', 'ana.quispe@example.test', 'Ana Quispe Mamani'),
      ('b2', 'bruno.salas@example.test', 'Bruno Salas Vidal'),
      ('b3', 'carla.mendoza@example.test', 'Carla Mendoza Ruiz'),
      ('b4', 'dario.huaman@example.test', 'Darío Huamán Soto'),
      ('b5', 'elena.paredes@example.test', 'Elena Paredes Luna'),
      ('b6', 'fabian.rios@example.test', 'Fabián Ríos Cabrera'),
      ('b7', 'gabriela.neyra@example.test', 'Gabriela Neyra Arce'),
      ('b8', 'hugo.campos@example.test', 'Hugo Campos Tello'),
      ('b9', 'ines.valdez@example.test', 'Inés Valdez Rojas'),
      ('ba', 'joaquin.mejia@example.test', 'Joaquín Mejía Ponce')
  ) as v (hex, email, full_name)
on conflict (id) do nothing;

insert into
  auth.identities (id, provider_id, user_id, identity_data, provider, created_at, updated_at)
select
  u.id,
  u.id,
  u.id,
  jsonb_build_object('sub', u.id, 'email', u.email, 'email_verified', true),
  'email',
  now(),
  now()
from
  auth.users u
where
  u.id::text like '00000000-0000-0000-0000-0000000000b%'
on conflict do nothing;

-- Paid periods relative to today in Lima (private.lima_today(), the day
-- the app uses). The admin records them in production; here postgres
-- writes them directly, so recorded_by stays null.
--   b1 active, long; b2 active, ends in 5 days; b3 active, started 3 days
--   ago; b4 active, wide; b5/b6 ended last month; b7 starts in 7 days;
--   b8-ba never paid.
insert into
  public.paid_periods (member_id, starts_on, ends_on)
select
  ('00000000-0000-0000-0000-0000000000' || v.hex)::uuid,
  t.d + v.s,
  t.d + v.e
from
  (select private.lima_today() as d) t,
  (
    values
      ('b1', -20, 10),
      ('b2', -25, 5),
      ('b3', -3, 27),
      ('b4', -60, 60),
      ('b5', -70, -35),
      ('b6', -65, -40),
      ('b7', 7, 37)
  ) as v (hex, s, e)
on conflict do nothing;

-- Confirmations: for each member with a period, about a third of the real
-- occurrences of the seeded schedule from 14 days back to 4 days ahead,
-- only on dates that period covers. An occurrence is a cycle slot of a
-- cycle covering the date, on the slot's weekday (0 = Sunday), carrying
-- the same genre id/name and room key/label the app builds. The window
-- stays inside the 30-day purge of attendance_confirmations. Inserted as
-- postgres, so confirm_own does not apply; the trigger still sets
-- starts_at. A fixed hash (not random()) keeps a reset reproducible.
insert into
  public.attendance_confirmations (
    member_id, class_date, start_time, end_time, genre_id, room_key, genre_name, room_label
  )
select distinct on (pp.member_id, d.day, cs.starts_at, c.genre_id, c.room_id)
  pp.member_id,
  d.day,
  cs.starts_at,
  cs.ends_at,
  c.genre_id,
  c.room_id,
  g.name,
  r.name
from
  public.paid_periods pp
  cross join lateral generate_series(
    private.lima_today() - 14, private.lima_today() + 4, interval '1 day'
  ) as d (day)
  join public.course_cycles cc
    on cc.starts_on <= d.day::date and coalesce(cc.ends_on, d.day::date) >= d.day::date
  join public.cycle_slots cs on cs.cycle_id = cc.id and cs.weekday = extract(dow from d.day)
  join public.courses c on c.id = cc.course_id
  join public.genres g on g.id = c.genre_id
  join public.rooms r on r.id = c.room_id
where
  pp.member_id::text like '00000000-0000-0000-0000-0000000000b%'
  and pp.starts_on <= d.day::date
  and pp.ends_on >= d.day::date
  and pp.starts_on <= private.lima_today()
  and pp.ends_on >= private.lima_today()
  and abs(hashtext(pp.member_id::text || cs.id::text || d.day::date::text)) % 3 = 0
on conflict do nothing;

-- Space rentals (20261202120000_rentals.sql). One hourly rate for sala-1,
-- three fictional renters, and rentals relative to the reset day on hours
-- no seeded class uses: Sundays, Saturday from 19:00, Tuesday before 10:00.
-- Their payments cover the three cases: paid, partly paid, unpaid.
insert into public.room_rates (room_id, starts_at, ends_at, hourly_price)
values ('sala-1', '08:00', '22:30', 40.00);

insert into
  public.renters (id, name, phone, email, note)
values
  (
    'e1000000-0000-0000-0000-000000000001', 'Compañía Ritmo Andino',
    '+51 900 000 101', 'ritmo.andino@example.test', 'Ensaya con su elenco los domingos.'
  ),
  (
    'e1000000-0000-0000-0000-000000000002', 'Marco Villena',
    '+51 900 000 102', null, 'Profesor invitado de kizomba.'
  ),
  (
    'e1000000-0000-0000-0000-000000000003', 'Taller Sur',
    null, 'taller.sur@example.test', null
  );

insert into
  public.rentals (id, room_id, renter_id, date, starts_at, ends_at, rent, note)
select
  r.id, 'sala-1', r.renter_id, r.day, r.starts_at, r.ends_at, r.rent, r.note
from (
  values
    -- Last Sunday and next Sunday: 4 hours at the rate.
    (
      'e2000000-0000-0000-0000-000000000001'::uuid, 'e1000000-0000-0000-0000-000000000001'::uuid,
      private.lima_today() + (7 - extract(dow from private.lima_today())::int) - 7,
      '10:00'::time, '14:00'::time, 160.00, null
    ),
    (
      'e2000000-0000-0000-0000-000000000002', 'e1000000-0000-0000-0000-000000000001',
      private.lima_today() + (7 - extract(dow from private.lima_today())::int),
      '10:00', '14:00', 160.00, null
    ),
    -- Next Saturday after the last class: an agreed price below 3 x 40.
    (
      'e2000000-0000-0000-0000-000000000003', 'e1000000-0000-0000-0000-000000000002',
      private.lima_today() + (6 - extract(dow from private.lima_today())::int + 7) % 7,
      '19:00', '22:00', 100.00, 'Precio acordado por tres horas.'
    ),
    -- A Tuesday about two weeks ahead, before the first class.
    (
      'e2000000-0000-0000-0000-000000000004', 'e1000000-0000-0000-0000-000000000003',
      private.lima_today() + 7 + (2 - extract(dow from private.lima_today())::int + 7) % 7,
      '08:00', '10:00', 80.00, null
    )
) as r (id, renter_id, day, starts_at, ends_at, rent, note);

insert into
  public.rent_payments (rental_id, amount, method, paid_on, note)
values
  ('e2000000-0000-0000-0000-000000000001', 160.00, 'transfer', private.lima_today() - 7, null),
  ('e2000000-0000-0000-0000-000000000002', 160.00, 'cash', private.lima_today(), 'Pagó por adelantado.'),
  ('e2000000-0000-0000-0000-000000000003', 50.00, 'qr', private.lima_today(), 'Adelanto.');

-- One cancelled class date, rented out in its freed hours: the first class of
-- course 1 from 8 days ahead, outside the confirmations window (up to 4 days
-- ahead) and the e2e journey's week. Nothing is inserted when no cycle of
-- course 1 reaches that far.
do $$
declare
  occurrence record;
begin
  select cc.course_id, d.day::date as day, cs.starts_at, cs.ends_at
  into occurrence
  from
    generate_series(private.lima_today() + 8, private.lima_today() + 27, interval '1 day') as d (day)
    join public.course_cycles cc
      on cc.course_id = 'c2000000-0000-0000-0000-000000000001'
      and cc.starts_on <= d.day::date and coalesce(cc.ends_on, d.day::date) >= d.day::date
    join public.cycle_slots cs on cs.cycle_id = cc.id and cs.weekday = extract(dow from d.day)
  order by d.day, cs.starts_at
  limit 1;
  if not found then
    return;
  end if;
  insert into public.class_cancellations (id, course_id, date, starts_at)
  values ('e3000000-0000-0000-0000-000000000001', occurrence.course_id, occurrence.day, occurrence.starts_at);
  insert into public.class_cancellation_reasons (cancellation_id, reason_id, reason)
  values ('e3000000-0000-0000-0000-000000000001', 'other', 'La sala se alquila para un ensayo general.');
  insert into public.rentals (id, room_id, renter_id, date, starts_at, ends_at, rent, note)
  values (
    'e2000000-0000-0000-0000-000000000005', 'sala-1', 'e1000000-0000-0000-0000-000000000001',
    occurrence.day, occurrence.starts_at, occurrence.ends_at,
    round(extract(epoch from occurrence.ends_at - occurrence.starts_at) / 3600 * 40, 2),
    'Ocupa el horario de una clase anulada.'
  );
end;
$$;

-- Rentals that repeat, and the cases to check them by hand (S8-S11, L34),
-- relative to the reset day. Hours no seeded class and no other rental uses:
-- Thursdays and Fridays 15:00-17:00, Mondays 16:00-17:30, and 12:00-14:00 on
-- Monday to Friday for the one-off rentals. The public schedule shows, whatever
-- the reset weekday, a Thursday block with a text (1) and a Friday block
-- without one (2).
insert into
  public.recurring_rentals (
    id, room_id, renter_id, weekdays, starts_at, ends_at, starts_on, ends_on,
    monthly_rent, public_title, note, cancelled_from, cancel_reason
  )
values
  -- (1) Thursdays, no end, with a public text, started five weeks ago, default
  -- rent (hours x rate x the month's dates). Last month paid, this month partly.
  (
    'e4000000-0000-0000-0000-000000000001', 'sala-1', 'e1000000-0000-0000-0000-000000000001', '{4}',
    '15:00', '17:00', private.lima_today() - 35, null,
    null, 'Ensayo de la Compañía Ritmo Andino', 'Ensaya con todo el elenco.', null, null
  ),
  -- (2) Fridays until the end of next month, no public text, an agreed monthly
  -- rent, unpaid. One upcoming date is cancelled below.
  (
    'e4000000-0000-0000-0000-000000000002', 'sala-1', 'e1000000-0000-0000-0000-000000000003', '{5}',
    '15:00', '17:00', private.lima_today() - 14,
    (date_trunc('month', private.lima_today()) + interval '2 months')::date - 1,
    300.00, null, 'Mensualidad acordada con el taller.', null, null
  ),
  -- (3) Mondays, cancelled from last week on.
  (
    'e4000000-0000-0000-0000-000000000003', 'sala-1', 'e1000000-0000-0000-0000-000000000002', '{1}',
    '16:00', '17:30', private.lima_today() - 42, null,
    null, null, null, private.lima_today() - 7, 'Incumplió las reglas de uso de la sala'
  );

-- (2) The second upcoming Friday is cancelled, so the first one still shows.
insert into
  public.recurring_rental_cancellations (recurring_rental_id, date, reason)
values
  (
    'e4000000-0000-0000-0000-000000000002',
    private.lima_today() + (5 - extract(dow from private.lima_today())::int + 7) % 7 + 7,
    'El taller no usará la sala ese día.'
  );

-- (1) Payments: last month in full, this month half of what is owed (80.00 a
-- date: 2 hours at the rate), counted from the rental's own start.
insert into
  public.rent_payments (recurring_rental_id, month, amount, method, paid_on, note)
select
  'e4000000-0000-0000-0000-000000000001', o.ms,
  case o.k when -1 then o.owed else round(o.owed / 2, 2) end,
  case o.k when -1 then 'transfer' else 'cash' end,
  least(o.ms + 2, private.lima_today()),
  case o.k when -1 then null else 'Pagó la mitad, el resto a fin de mes.' end
from (
  select
    m.k, m.ms,
    80.00 * count(*) filter (
      where d.day >= greatest(m.ms, private.lima_today() - 35)
        and d.day < (m.ms + interval '1 month')::date
        and extract(dow from d.day) = 4
    ) as owed
  from
    (
      select k, (date_trunc('month', private.lima_today()) + k * interval '1 month')::date as ms
      from generate_series(-1, 0) as k
    ) as m
    cross join lateral (select m.ms + n as day from generate_series(0, 30) as n) as d
  group by m.k, m.ms
) as o
where o.owed > 0;

-- (4) One-off rentals on a weekday: Monday to Friday, never a weekend.
insert into
  public.rentals (
    id, room_id, renter_id, date, starts_at, ends_at, rent, note, public_title, cancelled_at, cancel_reason
  )
select
  v.id, 'sala-1', v.renter_id,
  b.day + case when v.fwd then (case extract(dow from b.day)::int when 6 then 2 when 0 then 1 else 0 end)
              else (case extract(dow from b.day)::int when 6 then -1 when 0 then -2 else 0 end) end,
  v.starts_at, v.ends_at, 40.00, v.note, v.public_title, v.cancelled_at, v.cancel_reason
from (
  values
    -- In the next days: one without a public text, one with.
    (
      'e2000000-0000-0000-0000-000000000006'::uuid, 'e1000000-0000-0000-0000-000000000003'::uuid, 1, true,
      '12:00'::time, '13:00'::time, null, null, null::timestamptz, null
    ),
    (
      'e2000000-0000-0000-0000-000000000007', 'e1000000-0000-0000-0000-000000000002', 3, true,
      '13:00', '14:00', 'Acordado con la academia.', 'Clase abierta de kizomba', null, null
    ),
    -- Cancelled by the academy, with a reason.
    (
      'e2000000-0000-0000-0000-000000000008', 'e1000000-0000-0000-0000-000000000001', 5, true,
      '12:00', '13:00', null, null, now(), 'Incumplió las reglas de uso de la sala'
    ),
    -- Past and paid.
    (
      'e2000000-0000-0000-0000-000000000009', 'e1000000-0000-0000-0000-000000000001', -10, false,
      '13:00', '14:00', null, null, null, null
    )
) as v (id, renter_id, k, fwd, starts_at, ends_at, note, public_title, cancelled_at, cancel_reason)
cross join lateral (select private.lima_today() + v.k as day) as b;

insert into
  public.rent_payments (rental_id, amount, method, paid_on, note)
select id, 40.00, 'cash', date, null
from public.rentals
where id = 'e2000000-0000-0000-0000-000000000009';

-- (1) The month the rental started in: its dates from the start, paid in full,
-- so the rows read first month paid, last month paid, this month half paid.
-- Nothing is inserted when that month is last month (already paid above).
insert into
  public.rent_payments (recurring_rental_id, month, amount, method, paid_on, note)
select
  rr.id, date_trunc('month', rr.starts_on)::date, 80.00 * count(*), 'cash', rr.starts_on, null
from
  public.recurring_rentals rr
  cross join lateral (select rr.starts_on + n as day from generate_series(0, 30) as n) as d
where
  rr.id = 'e4000000-0000-0000-0000-000000000001'
  and d.day < (date_trunc('month', rr.starts_on) + interval '1 month')::date
  and extract(dow from d.day) = 4
  and date_trunc('month', rr.starts_on) < date_trunc('month', private.lima_today()) - interval '1 month'
group by
  rr.id, rr.starts_on
having
  count(*) > 0;

-- The academy's two sample single classes (20261209120000_single_classes.sql),
-- like everything above relative to the reset day: the first Saturday at least
-- 7 days ahead (19:00-21:00) and the first Sunday at least 8 days ahead
-- (10:00-12:00; the seeded Sunday rental is at most 7 days ahead). Each is
-- skipped when a rental, a repeating rental occurrence or a course class
-- overlaps it (the clash trigger would refuse it and abort the seed); none
-- does today, as no seeded course uses these hours.
insert into
  public.single_classes (id, name, genre_id, teacher_id, day, starts_at, ends_at, price, places)
select v.id, v.name, v.genre_id, v.teacher_id, v.day, v.starts_at, v.ends_at, v.price, v.places
from (
  values
    (
      'e8000000-0000-0000-0000-000000000001'::uuid, 'Taller de giros de salsa', 'salsa', 'valeria-montoya',
      private.lima_today() + 7 + (6 - extract(dow from private.lima_today() + 7)::int + 7) % 7,
      time '19:00', time '21:00', 35.00, 20
    ),
    (
      'e8000000-0000-0000-0000-000000000002', 'Bachata: clase abierta', 'bachata', 'diego-alarcon',
      private.lima_today() + 8 + (0 - extract(dow from private.lima_today() + 8)::int + 7) % 7,
      time '10:00', time '12:00', 30.00, 15
    )
) as v (id, name, genre_id, teacher_id, day, starts_at, ends_at, price, places)
where not exists (
    select 1
    from public.rentals r
    where r.room_id = 'sala-1' and r.cancelled_at is null and r.date = v.day
      and r.starts_at < v.ends_at and v.starts_at < r.ends_at
  )
  and not exists (
    select 1
    from public.recurring_rentals rr
    where rr.room_id = 'sala-1' and rr.starts_on <= v.day and (rr.last_on is null or rr.last_on >= v.day)
      and extract(dow from v.day)::smallint = any (rr.weekdays)
      and rr.starts_at < v.ends_at and v.starts_at < rr.ends_at
  )
  and not exists (
    select 1
    from public.courses c
    join public.course_cycles cc
      on cc.course_id = c.id and cc.starts_on <= v.day and (cc.ends_on is null or cc.ends_on >= v.day)
    join public.cycle_slots k on k.cycle_id = cc.id and k.weekday = extract(dow from v.day)
    where c.room_id = 'sala-1' and k.starts_at < v.ends_at and v.starts_at < k.ends_at
  );

-- People, packages and subscriptions (delivery 3). Fictional and relative to
-- the reset day, like everything above. The cycle helper finds a course's
-- previous, current or next cycle by date; the web offer is the one the
-- database itself offers (private.offered_cycle), so a request is always one
-- a member could really send.
create function pg_temp.cyc(n integer, w text)
returns uuid
language sql
as $$
  select cc.id
  from public.course_cycles cc
  where cc.course_id = ('c2000000-0000-0000-0000-' || lpad(n::text, 12, '0'))::uuid
    and case w
      when 'prev' then cc.ends_on < private.lima_today()
      when 'cur' then cc.starts_on <= private.lima_today() and cc.ends_on >= private.lima_today()
      else cc.starts_on > private.lima_today()
    end
  order by case when w = 'prev' then cc.starts_on end desc, cc.starts_on
  limit 1;
$$;

create function pg_temp.offered(n integer)
returns uuid
language sql
as $$
  select coalesce(
    private.offered_cycle (('c2000000-0000-0000-0000-' || lpad(n::text, 12, '0'))::uuid, now()),
    pg_temp.cyc (n, 'cur')
  );
$$;

-- A full plan, or a partial one of up to p_count classes from the first class
-- still to come (from the first of the cycle when none is).
create function pg_temp.plan(p_cycle uuid, p_count integer default null)
returns jsonb
language sql
as $$
  select case
    when p_count is null then jsonb_build_object('cycle_id', p_cycle)
    else jsonb_build_object(
      'cycle_id', p_cycle,
      'first_class', f.first_class,
      'class_count', least(p_count, (select count(*) from private.cycle_classes (p_cycle) c where c.class_date >= f.first_class))
    )
  end
  from (
    select coalesce(
      (select min(c.class_date) from private.cycle_classes (p_cycle) c where c.class_date >= private.lima_today()),
      (select min(c.class_date) from private.cycle_classes (p_cycle) c)
    ) as first_class
  ) f;
$$;

create function pg_temp.person_of(hex text)
returns uuid
language sql
as $$
  select pe.id from public.people pe where pe.profile_id = ('00000000-0000-0000-0000-0000000000' || hex)::uuid;
$$;

-- Writes a subscription the way the functions do: the plans through
-- private.insert_plans (a trigger sets the expiry), a state straight away.
create function pg_temp.subscribe(
  p_id uuid, p_person uuid, p_origin text, p_package uuid, p_source text, p_status text,
  p_amount numeric, p_plans jsonb, p_reason text default null
)
returns void
language plpgsql
as $$
begin
  insert into public.subscriptions (
    id, person_id, origin, package_id, source, status, amount, decided_at, rejection_reason
  )
  values (
    p_id, p_person, p_origin, p_package, p_source, p_status, p_amount,
    case when p_status = 'pending' then null else now() end, p_reason
  );
  perform private.insert_plans (p_id, p_plans);
end;
$$;

-- People without an account. Marisol and Renzo have a phone, a DNI and the
-- marketing box ticked; "Renzo Aguirre" and "Renso Aguirre" share a phone
-- (Posible duplicado); the fourth guest shares the confirmed email of the
-- account of Elena Paredes (Posible coincidencia: vincular).
insert into
  public.people (id, first_name, last_name, phone, dni, email)
values
  ('e5000000-0000-0000-0000-000000000001', 'Marisol', 'Tapia Rojas', '+51987000001', '70000001', 'marisol.tapia@example.test'),
  ('e5000000-0000-0000-0000-000000000002', 'Renzo', 'Aguirre Pinto', '+51987000002', '70000002', null),
  ('e5000000-0000-0000-0000-000000000003', 'Renso', 'Aguirre Pinto', '+51987000002', null, null),
  ('e5000000-0000-0000-0000-000000000004', 'Paola', 'Cusi Alvarado', null, null, 'paola.cusi@example.test'),
  ('e5000000-0000-0000-0000-000000000005', 'Mariela', 'Ccori Huanca', '+51987000005', '70000005', null),
  ('e5000000-0000-0000-0000-000000000006', 'Elena', 'Paredes', '+51987000006', null, 'elena.paredes@example.test');

select private.set_marketing (id, true, 'admin')
from public.people
where id in (
  'e5000000-0000-0000-0000-000000000001', 'e5000000-0000-0000-0000-000000000002',
  'e5000000-0000-0000-0000-000000000005'
);

-- Packages of two courses, with a monthly price for all of it.
insert into
  public.packages (id, name, monthly_price)
values
  ('e6000000-0000-0000-0000-000000000001', 'Salsa + Bachata', 290.00),
  ('e6000000-0000-0000-0000-000000000002', 'Ritmos tropicales', 230.00),
  ('e6000000-0000-0000-0000-000000000003', 'Parejas suaves', 260.00);

insert into
  public.package_courses (package_id, course_id)
values
  ('e6000000-0000-0000-0000-000000000001', 'c2000000-0000-0000-0000-000000000001'),
  ('e6000000-0000-0000-0000-000000000001', 'c2000000-0000-0000-0000-000000000003'),
  ('e6000000-0000-0000-0000-000000000002', 'c2000000-0000-0000-0000-000000000005'),
  ('e6000000-0000-0000-0000-000000000002', 'c2000000-0000-0000-0000-000000000006'),
  ('e6000000-0000-0000-0000-000000000003', 'c2000000-0000-0000-0000-000000000007'),
  ('e6000000-0000-0000-0000-000000000003', 'c2000000-0000-0000-0000-000000000008');

-- Subscriptions, ids e7...01 to 10. Each line says what it is for.
-- Confirmed:
--   01 Ana, course 1 in full, paid in full.
--   02 Marisol, a partial of 4 classes of course 2 at an agreed S/ 90.00, in two payments.
--   03 Bruno, the package Salsa + Bachata in full, overpaid by S/ 10.00.
--   04 Renzo, course 5 in full, partly paid.
--   05 Paola, a custom package of courses 6 and 8 at an agreed S/ 280.00, paid in full.
--   06 Darío, course 7 in full with no payment yet.
-- Web requests:
--   07 Inés, pending, the cycle the web offers for course 2 (the one the
--      journey confirms).
--   08 Joaquín, pending but expired: its cycle (course 19) is over.
--   09 Carla, rejected with a reason.
--   10 Elena (her account), cancelled by her.
select pg_temp.subscribe ('e7000000-0000-0000-0000-000000000001', pg_temp.person_of ('b1'), 'course', null, 'web', 'confirmed', 160.00, jsonb_build_array (pg_temp.plan (pg_temp.cyc (1, 'cur'))));
select pg_temp.subscribe ('e7000000-0000-0000-0000-000000000002', 'e5000000-0000-0000-0000-000000000001', 'course', null, 'admin', 'confirmed', 90.00, jsonb_build_array (pg_temp.plan (pg_temp.cyc (2, 'cur'), 4)));
select pg_temp.subscribe ('e7000000-0000-0000-0000-000000000003', pg_temp.person_of ('b2'), 'package', 'e6000000-0000-0000-0000-000000000001', 'admin', 'confirmed', 290.00, jsonb_build_array (pg_temp.plan (pg_temp.cyc (1, 'cur')), pg_temp.plan (pg_temp.cyc (3, 'cur'))));
select pg_temp.subscribe ('e7000000-0000-0000-0000-000000000004', 'e5000000-0000-0000-0000-000000000002', 'course', null, 'admin', 'confirmed', 120.00, jsonb_build_array (pg_temp.plan (pg_temp.cyc (5, 'cur'))));
select pg_temp.subscribe ('e7000000-0000-0000-0000-000000000005', 'e5000000-0000-0000-0000-000000000004', 'custom', null, 'admin', 'confirmed', 280.00, jsonb_build_array (pg_temp.plan (pg_temp.cyc (6, 'cur')), pg_temp.plan (pg_temp.cyc (8, 'cur'))));
select pg_temp.subscribe ('e7000000-0000-0000-0000-000000000006', pg_temp.person_of ('b4'), 'course', null, 'admin', 'confirmed', 140.00, jsonb_build_array (pg_temp.plan (pg_temp.cyc (7, 'cur'))));
select pg_temp.subscribe ('e7000000-0000-0000-0000-000000000007', pg_temp.person_of ('b9'), 'course', null, 'web', 'pending', 170.00, jsonb_build_array (pg_temp.plan (pg_temp.offered (2))));
select pg_temp.subscribe ('e7000000-0000-0000-0000-000000000008', pg_temp.person_of ('ba'), 'course', null, 'web', 'pending', 220.00, jsonb_build_array (pg_temp.plan (pg_temp.cyc (19, 'prev'))));
select pg_temp.subscribe ('e7000000-0000-0000-0000-000000000009', pg_temp.person_of ('b3'), 'course', null, 'web', 'rejected', 190.00, jsonb_build_array (pg_temp.plan (pg_temp.offered (4))), 'No encontramos el pago en la cuenta de la academia.');
select pg_temp.subscribe ('e7000000-0000-0000-0000-000000000010', pg_temp.person_of ('b5'), 'course', null, 'web', 'cancelled', 130.00, jsonb_build_array (pg_temp.plan (pg_temp.offered (6))));

-- Payments (nothing is dated after the reset day).
select private.insert_payment (s.id, s.amount, s.method, private.lima_today() - s.ago)
from (
  values
    ('e7000000-0000-0000-0000-000000000001'::uuid, 160.00, 'transfer', 12),
    ('e7000000-0000-0000-0000-000000000002', 50.00, 'cash', 9),
    ('e7000000-0000-0000-0000-000000000002', 40.00, 'qr', 2),
    ('e7000000-0000-0000-0000-000000000003', 150.00, 'card', 10),
    ('e7000000-0000-0000-0000-000000000003', 150.00, 'card', 3),
    ('e7000000-0000-0000-0000-000000000004', 70.00, 'cash', 5),
    ('e7000000-0000-0000-0000-000000000005', 280.00, 'transfer', 4)
) as s (id, amount, method, ago);

-- Attendance by course (delivery 4). Relative to the reset day, so each piece
-- is inserted only when its condition holds; on a day when no class has ended
-- yet the absences and the make-up are simply left out.
--
-- A local teacher you can sign in with (local only, never production):
--   email    valeria.montoya@example.test
--   password local-teacher-pass
-- Linked through teacher_accounts to Valeria Montoya Ríos, the teacher of
-- course 1, so "Mis clases" lists that course's classes. Same confirmed-email
-- and consent pattern as the members, with the current notice version. Id c1
-- is unused (a1 admin, b1-ba members, f0 the seed member).
insert into
  auth.users (
    id, instance_id, aud, role, email, encrypted_password, email_confirmed_at,
    confirmation_token, recovery_token, email_change, email_change_token_new,
    raw_app_meta_data, raw_user_meta_data, created_at, updated_at
  )
values
  (
    '00000000-0000-0000-0000-0000000000c1',
    '00000000-0000-0000-0000-000000000000',
    'authenticated',
    'authenticated',
    'valeria.montoya@example.test',
    extensions.crypt('local-teacher-pass', extensions.gen_salt('bf')),
    now(),
    '', '', '', '',
    '{"provider":"email","providers":["email"]}',
    jsonb_build_object('full_name', 'Valeria Montoya Ríos', 'consent_version', (select max(version) from public.privacy_notice_versions)),
    now(),
    now()
  )
on conflict (id) do nothing;

insert into
  auth.identities (id, provider_id, user_id, identity_data, provider, created_at, updated_at)
values
  (
    '00000000-0000-0000-0000-0000000000c1',
    '00000000-0000-0000-0000-0000000000c1',
    '00000000-0000-0000-0000-0000000000c1',
    '{"sub":"00000000-0000-0000-0000-0000000000c1","email":"valeria.montoya@example.test","email_verified":true}',
    'email',
    now(),
    now()
  )
on conflict do nothing;

insert into
  public.teacher_accounts (teacher_id, profile_id)
values
  ('valeria-montoya', '00000000-0000-0000-0000-0000000000c1')
on conflict do nothing;

-- Subscription e7...11: Fabián (b6), a partial plan from the first class of a
-- previous cycle, where every class has ended, so his absence and his make-up
-- exist on any reset day. The plan takes up to 4 classes and always leaves one
-- for the make-up. The cycle is course 19's previous one (the one subscription
-- 08 uses; one Saturday slot, so about 4 classes) when it has at least 2
-- classes, else the previous cycle of the first course by number that has 2.
-- Only when no course has one does it fall back to course 1's current cycle,
-- and then the absence and the make-up below appear only once a class has
-- ended; when not even that cycle has 2 classes, nothing is inserted. Fabián
-- holds no other subscription.
create function pg_temp.fabian_cycle()
returns uuid
language sql
as $$
  select cy.id
  from (
    select pg_temp.cyc (n, 'prev') as id, n from generate_series(1, 20) n
    union all
    select pg_temp.cyc (1, 'cur'), 1000
  ) cy
  where case when cy.id is null then false
    else (select count(*) from private.cycle_classes (cy.id)) >= 2 end
  order by cy.n <> 19, cy.n
  limit 1;
$$;

select pg_temp.subscribe (
  'e7000000-0000-0000-0000-000000000011', pg_temp.person_of ('b6'), 'course', null, 'admin', 'confirmed', 90.00,
  jsonb_build_array (jsonb_build_object (
    'cycle_id', pg_temp.fabian_cycle (),
    'first_class', (select min(c.class_date) from private.cycle_classes (pg_temp.fabian_cycle ()) c),
    'class_count', least(4, (select count(*) from private.cycle_classes (pg_temp.fabian_cycle ())) - 1)
  ))
)
where pg_temp.fabian_cycle () is not null;

-- Ana's absence (subscription 01, her full plan): the latest class of the
-- plan that has already ended in Lima time. Nothing when none has ended.
insert into
  public.class_absences (plan_id, class_date, starts_at)
select
  p.id, c.class_date, c.starts_at
from
  public.subscription_plans p
  cross join lateral private.cycle_classes (p.cycle_id) c
where
  p.subscription_id = 'e7000000-0000-0000-0000-000000000001'
  and private.class_ended (c.class_date, c.ends_at, now())
  and not private.class_cancelled (p.course_id, c.class_date, c.starts_at)
order by
  c.class_date desc, c.starts_at desc
limit 1;

-- Fabián's absence: the first class of his plan (the cycle's first class),
-- when it has ended.
insert into
  public.class_absences (plan_id, class_date, starts_at)
select
  p.id, c.class_date, c.starts_at
from
  public.subscription_plans p
  cross join lateral private.plan_classes (p.cycle_id, p.first_class, p.class_count) c
where
  p.subscription_id = 'e7000000-0000-0000-0000-000000000011'
  and private.class_ended (c.class_date, c.ends_at, now())
order by
  c.class_date, c.starts_at
limit 1;

-- Fabián's make-up for that absence: the next class of the cycle outside his
-- plan that is not cancelled. Only when the absence exists; a future date is
-- allowed.
insert into
  public.makeups (plan_id, missed_date, missed_starts_at, makeup_date, makeup_starts_at)
select
  a.plan_id, a.class_date, a.starts_at, o.class_date, o.starts_at
from
  public.class_absences a
  join public.subscription_plans p on p.id = a.plan_id
  cross join lateral (
    select c.class_date, c.starts_at
    from private.cycle_classes (p.cycle_id) c
    where not private.plan_has_class (p.id, c.class_date, c.starts_at)
      and not private.class_cancelled (p.course_id, c.class_date, c.starts_at)
    order by c.class_date, c.starts_at
    limit 1
  ) o
where
  p.subscription_id = 'e7000000-0000-0000-0000-000000000011';

-- Sign-ups to the salsa single class (delivery 5; skipped when the class was):
-- Carla pending and Darío confirmed and paid, both with an account, and a guest
-- "Ana Quispe" whose email is the account of Ana Quispe Mamani's: a possible
-- duplicate to see in Personas and the sign-ups.
insert into
  public.subscriptions (
    id, person_id, origin, single_class_id, source, status, amount, decided_at, expires_at,
    terms_version, accepted_at
  )
select
  v.id, pg_temp.person_of (v.hex), 'single', c.id, 'web', v.status, c.price,
  case when v.status = 'pending' then null else now() end,
  (c.day + c.ends_at) at time zone 'America/Lima', '2026-12-04', now()
from public.single_classes c
cross join (
  values
    ('e9000000-0000-0000-0000-000000000001'::uuid, 'b3', 'pending'),
    ('e9000000-0000-0000-0000-000000000002', 'b4', 'confirmed')
) as v (id, hex, status)
where c.id = 'e8000000-0000-0000-0000-000000000001';

insert into
  public.subscription_payments (subscription_id, amount, method, paid_on)
select s.id, s.amount, 'cash', private.lima_today ()
from public.subscriptions s
where s.id = 'e9000000-0000-0000-0000-000000000002';

insert into
  public.people (id, first_name, last_name, phone, email)
select 'e5000000-0000-0000-0000-000000000007', 'Ana', 'Quispe', '+51987000007', 'ana.quispe@example.test'
where exists (select 1 from public.single_classes where id = 'e8000000-0000-0000-0000-000000000001');

insert into
  public.subscriptions (
    id, person_id, origin, single_class_id, source, status, amount, expires_at,
    privacy_version, terms_version, accepted_at
  )
select
  'e9000000-0000-0000-0000-000000000003', 'e5000000-0000-0000-0000-000000000007', 'single', c.id, 'web', 'pending',
  c.price, (c.day + c.ends_at) at time zone 'America/Lima', '2026-12-04', '2026-12-04', now()
from public.single_classes c
where c.id = 'e8000000-0000-0000-0000-000000000001';
