-- Catalog content (business model delivery 1, T2): the data migration
-- 20261128130000_catalog_content.sql loads what the workbook last published
-- (src/data/academy.json) into the catalog tables.
begin;

select plan(12);

select is((select count(*)::int from public.genres), 16, 'all 16 published genres are loaded');

select is(
  (select count(*)::int from public.genres where kind = 'rehearsal'),
  1,
  'the cast rehearsal keeps its rehearsal kind'
);

select is(
  (select video_ids from public.genres where id = 'ladies'),
  array['ladies-latinas']::text[],
  'a genre keeps its bundled video ids'
);

select is((select count(*)::int from public.teachers), 17, 'all 17 published teachers are loaded');

select is(
  (select array_agg(genre_id order by position) from public.teacher_genres where teacher_id = 'mishel-fernandez'),
  array['salsa', 'bachata']::text[],
  'a teacher keeps their genres in workbook order'
);

select is(
  (select birth_date from public.teachers where id = 'mishel-fernandez'),
  '1997',
  'a year-only birth date is kept as published'
);

select is(
  (select jsonb_array_length(achievements) from public.teachers where id = 'omar-lopez'),
  2,
  'a teacher keeps their achievements'
);

select is(
  (select count(*)::int from public.courses),
  12,
  '15 published sessions become 12 courses'
);

select is((select count(*)::int from public.course_slots), 15, 'every published session is a weekly slot');

select is(
  (
    select array_agg(s.weekday order by s.weekday)
    from public.courses c join public.course_slots s on s.course_id = c.id
    where c.genre_id = 'urban-dance' and c.teacher_id = 'giusmary-sosa'
  ),
  array[1, 3]::smallint[],
  'the Monday and Wednesday urban dance sessions are one course meeting twice a week'
);

select is(
  (select count(*)::int from public.courses where room_id <> 'sala-1'),
  0,
  'every loaded course is in Sala 1'
);

select is(
  (
    select count(*)::int from public.course_cycles cc join public.courses c on c.id = cc.course_id
    where cc.starts_on = c.starts_on
      and cc.starts_on = date_trunc('month', private.lima_today ())::date
      and cc.ends_on = (cc.starts_on + interval '1 month' - interval '1 day')::date
  ),
  12,
  'each loaded course starts this month with one cycle covering the whole month'
);

select * from finish();
rollback;
