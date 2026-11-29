-- Catalog content (business model delivery 1, odd/tasks/business-model-d1-base
-- T2, S2): loads what the workbook last published (src/data/academy.json,
-- generated 2026-09-23 from horarios.xlsx) into the catalog tables, so a local
-- reset and a later production cutover start from the same data. Proven by
-- supabase/tests/database/catalog_content.test.sql.
--
-- Ids keep the workbook's slugs, so the bundled videos, photos and the pase
-- libre attendance snapshots keep matching. Sessions that share genre,
-- teacher, level, room and times on different days become one course that
-- meets several times a week: 15 sessions become 12 courses.
--
-- The workbook never stored start dates, so every course starts on the first
-- day of the month this migration runs in (Lima calendar), with one cycle
-- for that whole month. The admin adjusts both from the panel.

insert into public.genres (id, name, kind, description, accent_color, video_ids, position) values
  ('salsa', 'Salsa', 'class', '', null, '{}'::text[], 0),
  ('bachata', 'Bachata', 'class', '', null, '{}'::text[], 1),
  ('jazz', 'Jazz', 'class', '', null, '{}'::text[], 2),
  ('latin-urban', 'Latin Urban', 'class', '', null, '{}'::text[], 3),
  ('ladies', 'Ladies', 'class', '', null, array['ladies-latinas']::text[], 4),
  ('ballet', 'Ballet', 'class', '', null, '{}'::text[], 5),
  ('urban-style', 'Urban Style', 'class', '', null, '{}'::text[], 6),
  ('mambo', 'Mambo', 'class', '', null, '{}'::text[], 7),
  ('body-movement', 'Body Movement', 'class', '', null, '{}'::text[], 8),
  ('urban-dance', 'Urban Dance', 'class', '', null, '{}'::text[], 9),
  ('sexy-style', 'Sexy Style', 'class', '', null, '{}'::text[], 10),
  ('sexy-power', 'Sexy Power', 'class', '', null, '{}'::text[], 11),
  ('comercial-dance', 'Comercial Dance', 'class', '', null, '{}'::text[], 12),
  ('heels', 'Heels', 'class', '', null, '{}'::text[], 13),
  ('reggaeton', 'Reggaeton', 'class', '', null, '{}'::text[], 14),
  ('ensayo-elenco', 'Ensayo Elenco', 'rehearsal', '', null, '{}'::text[], 15);

insert into public.teachers (id, name, short_name, image_key, bio, facebook_url, instagram_url, tiktok_url, birth_date, achievements, video_ids, position) values
  ('izquierdo', 'Izquierdo', 'Izquierdo', 'bachata_izquierdo.jpg', '', null, null, null, null, '[]'::jsonb, '{}'::text[], 0),
  ('joan', 'Joan', 'Joan', 'mambo_joan.jpg', '', null, null, null, null, '[]'::jsonb, '{}'::text[], 1),
  ('martinez', 'Martinez', 'Martinez', 'ballet_martinez.jpg', '', null, null, null, null, '[]'::jsonb, '{}'::text[], 2),
  ('kike', 'Kike', 'Kike', 'body_kike.jpg', '', null, null, null, null, '[]'::jsonb, '{}'::text[], 3),
  ('pedro', 'Pedro', 'Pedro', 'hells_pedro.jpg', '', null, null, null, null, '[]'::jsonb, '{}'::text[], 4),
  ('stefanie', 'Stefanie', 'Stefanie', 'jazz_stephany.jpg', '', null, null, null, null, '[]'::jsonb, '{}'::text[], 5),
  ('mary', 'Mary', 'Mary', 'ladies_mary.jpg', '', null, null, null, null, '[]'::jsonb, '{}'::text[], 6),
  ('estrella', 'Estrella', 'Estrella', 'latin_estrella.jpg', '', null, null, null, null, '[]'::jsonb, '{}'::text[], 7),
  ('mishel-fernandez', 'Mishel Fernández', 'Mishel', null, '', null, null, null, '1997', '[{"title":"Instructora certificada","year":null}]'::jsonb, '{}'::text[], 8),
  ('giusmary-sosa', 'Giusmary Sosa', 'Giusmary', null, '', null, null, null, null, '[]'::jsonb, '{}'::text[], 9),
  ('vannia-valdivia', 'Vannia Valdivia', 'Vannia', null, '', null, null, null, null, '[]'::jsonb, '{}'::text[], 10),
  ('edson-cabanillas', 'Edson Cabanillas', 'Edson', null, '', null, null, null, null, '[]'::jsonb, '{}'::text[], 11),
  ('kenneth-ocana', 'Kenneth Ocaña', 'Kenneth', null, '', null, null, null, null, '[]'::jsonb, '{}'::text[], 12),
  ('omar-lopez', 'Omar López', 'Omar', null, '', null, null, null, '1994-06-12', '[{"title":"Campeón Nacional de Salsa en Línea","year":2023},{"title":"Finalista World Latin Dance Cup","year":2021}]'::jsonb, '{}'::text[], 13),
  ('anthony-sevillano', 'Anthony Sevillano', 'Anthony', null, '', null, null, null, null, '[]'::jsonb, '{}'::text[], 14),
  ('gonzalo-povis', 'Gonzalo Povis', 'Gonzalo', 'urban_povis.jpg', '', null, null, null, null, '[]'::jsonb, '{}'::text[], 15),
  ('por-confirmar', 'Por confirmar', 'Por confirmar', null, '', null, null, null, null, '[]'::jsonb, '{}'::text[], 16);

insert into public.teacher_genres (teacher_id, genre_id, position) values
  ('izquierdo', 'bachata', 0),
  ('joan', 'mambo', 0),
  ('martinez', 'ballet', 0),
  ('kike', 'body-movement', 0),
  ('stefanie', 'jazz', 0),
  ('mary', 'ladies', 0),
  ('estrella', 'latin-urban', 0),
  ('mishel-fernandez', 'salsa', 0),
  ('mishel-fernandez', 'bachata', 1),
  ('giusmary-sosa', 'urban-dance', 0),
  ('vannia-valdivia', 'sexy-power', 0),
  ('edson-cabanillas', 'heels', 0),
  ('kenneth-ocana', 'bachata', 0),
  ('omar-lopez', 'salsa', 0),
  ('anthony-sevillano', 'reggaeton', 0),
  ('gonzalo-povis', 'comercial-dance', 0),
  ('por-confirmar', 'sexy-style', 0);

insert into public.courses (id, genre_id, teacher_id, room_id, level, note, starts_on) values
  ('bbb1e117-48ee-46d8-817f-3934e848840f', 'urban-dance', 'giusmary-sosa', 'sala-1', 'Principiantes', 'Prueba de publicación', date_trunc('month', private.lima_today ())::date),
  ('cdaf8947-5096-42e6-a16b-39e8b2b417d2', 'sexy-power', 'vannia-valdivia', 'sala-1', 'All levels', 'Pack Noches', date_trunc('month', private.lima_today ())::date),
  ('4cbfc727-3fd5-4eac-9e61-f7021a0fcd63', 'heels', 'edson-cabanillas', 'sala-1', 'Básico', null, date_trunc('month', private.lima_today ())::date),
  ('e870e57c-2971-48cd-8d2c-d196f30a0cf3', 'sexy-style', 'por-confirmar', 'sala-1', 'Principiantes', null, date_trunc('month', private.lima_today ())::date),
  ('2841554f-8536-4ca7-8607-130a27635301', 'bachata', 'mishel-fernandez', 'sala-1', 'Básico', null, date_trunc('month', private.lima_today ())::date),
  ('4f94c08c-11af-4cfa-9115-7abae122a3ac', 'bachata', 'kenneth-ocana', 'sala-1', 'Intermedio', null, date_trunc('month', private.lima_today ())::date),
  ('191f183e-9b0d-410a-aba7-8df45568d374', 'comercial-dance', 'gonzalo-povis', 'sala-1', 'All levels', 'Pack Noches', date_trunc('month', private.lima_today ())::date),
  ('22c15309-69b9-4eab-9574-75c60522015e', 'salsa', 'omar-lopez', 'sala-1', 'Básico', null, date_trunc('month', private.lima_today ())::date),
  ('9e6f5fcf-0d02-4cc9-b8ff-fb4f04ec6f4c', 'salsa', 'omar-lopez', 'sala-1', 'Intermedio', null, date_trunc('month', private.lima_today ())::date),
  ('874ee6f8-895f-4f31-98a5-9aa32ef54eee', 'heels', 'edson-cabanillas', 'sala-1', 'Principiantes', 'Nuevo curso', date_trunc('month', private.lima_today ())::date),
  ('7ca87c84-b45e-411f-a589-5bcbc2e173f6', 'reggaeton', 'anthony-sevillano', 'sala-1', 'All levels', 'Pack Noches', date_trunc('month', private.lima_today ())::date),
  ('0d8de68d-1388-4cbd-ab49-1f2e681b72ca', 'ensayo-elenco', null, 'sala-1', null, null, date_trunc('month', private.lima_today ())::date);

insert into public.course_slots (course_id, weekday, starts_at, ends_at) values
  ('bbb1e117-48ee-46d8-817f-3934e848840f', 1, '18:00', '19:00'),
  ('bbb1e117-48ee-46d8-817f-3934e848840f', 3, '18:00', '19:00'),
  ('cdaf8947-5096-42e6-a16b-39e8b2b417d2', 1, '19:00', '20:30'),
  ('4cbfc727-3fd5-4eac-9e61-f7021a0fcd63', 1, '20:30', '22:00'),
  ('e870e57c-2971-48cd-8d2c-d196f30a0cf3', 2, '19:00', '20:00'),
  ('e870e57c-2971-48cd-8d2c-d196f30a0cf3', 4, '19:00', '20:00'),
  ('2841554f-8536-4ca7-8607-130a27635301', 2, '20:00', '21:00'),
  ('4f94c08c-11af-4cfa-9115-7abae122a3ac', 2, '21:00', '22:00'),
  ('191f183e-9b0d-410a-aba7-8df45568d374', 3, '19:00', '20:30'),
  ('22c15309-69b9-4eab-9574-75c60522015e', 4, '20:00', '21:00'),
  ('9e6f5fcf-0d02-4cc9-b8ff-fb4f04ec6f4c', 4, '21:00', '22:00'),
  ('874ee6f8-895f-4f31-98a5-9aa32ef54eee', 5, '10:00', '11:30'),
  ('7ca87c84-b45e-411f-a589-5bcbc2e173f6', 5, '19:00', '20:30'),
  ('0d8de68d-1388-4cbd-ab49-1f2e681b72ca', 3, '20:30', '22:00'),
  ('0d8de68d-1388-4cbd-ab49-1f2e681b72ca', 5, '20:30', '22:00');

insert into public.course_cycles (course_id, starts_on, ends_on)
select id, starts_on, (starts_on + interval '1 month' - interval '1 day')::date
from public.courses;
