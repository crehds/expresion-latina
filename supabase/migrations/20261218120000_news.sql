-- Novedades (odd/tasks/news-admin S2-S5): the posters the home page shows
-- between two dates, written by the admin.
--
-- Anyone reads only the posters visible today in Lima (show_from <= today <=
-- show_until, or no end), so a scheduled poster stays hidden until its day;
-- the admin reads all of them and is the only one who writes. The Lima date
-- is computed inline because anon cannot run private.lima_today().
--
-- The images live in the public `news` bucket: anyone fetches one by its
-- public URL, and only the admin uploads, sees the listing of, or deletes
-- them (the Storage API needs select next to delete). JPG, PNG and WebP up to
-- 5 MB.

create table public.news (
  id uuid primary key default gen_random_uuid(),
  -- The image's path inside the `news` bucket.
  image_path text not null check (char_length(image_path) between 1 and 300),
  -- What the poster says, for people who cannot see the image (its alt text).
  -- Optional: without one the home page describes it as a poster of the academy.
  description text check (char_length(btrim(description)) between 1 and 500),
  show_from date not null,
  -- No end: it shows until the admin deletes it.
  show_until date,
  created_at timestamptz not null default now(),
  constraint news_dates_ordered check (show_until is null or show_until >= show_from)
);

alter table public.news enable row level security;

revoke all on public.news from public, anon, authenticated;
grant select on public.news to anon, authenticated;
grant insert, update, delete on public.news to authenticated;

create policy news_select_visible on public.news for select to anon, authenticated
using (
  show_from <= (now() at time zone 'America/Lima')::date
  and (show_until is null or show_until >= (now() at time zone 'America/Lima')::date)
);

create policy news_admin_select on public.news for select to authenticated
using ((select private.is_admin ()));
create policy news_admin_insert on public.news for insert to authenticated
with check ((select private.is_admin ()));
create policy news_admin_update on public.news for update to authenticated
using ((select private.is_admin ())) with check ((select private.is_admin ()));
create policy news_admin_delete on public.news for delete to authenticated
using ((select private.is_admin ()));

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('news', 'news', true, 5242880, array['image/jpeg', 'image/png', 'image/webp']);

create policy news_images_admin_select on storage.objects for select to authenticated
using (bucket_id = 'news' and (select private.is_admin ()));
create policy news_images_admin_insert on storage.objects for insert to authenticated
with check (bucket_id = 'news' and (select private.is_admin ()));
create policy news_images_admin_update on storage.objects for update to authenticated
using (bucket_id = 'news' and (select private.is_admin ()))
with check (bucket_id = 'news' and (select private.is_admin ()));
create policy news_images_admin_delete on storage.objects for delete to authenticated
using (bucket_id = 'news' and (select private.is_admin ()));
