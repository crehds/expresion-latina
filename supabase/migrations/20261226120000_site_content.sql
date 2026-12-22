-- Site content (odd/tasks/site-content-db S1 S3 S5): the studio's data, the
-- videos and the reviews, which the site read from src/data/academy.json until
-- now. Additive: the site already in production reads none of it.
--
-- Anyone reads the three tables; only the admin writes, and each action is one
-- statement, so the policies are enough and there is no RPC. Every link is
-- checked here against the sites it may point to: https, then the host, then
-- `/`, so `https://www.facebook.com@evil.test/` does not pass.

-- ------------------------------------------------------------
-- studio: one row, filled below. Only UPDATE is granted, so it can neither go
-- missing nor be repeated. Everything but the name may be empty, and the site
-- then leaves that line out.
-- ------------------------------------------------------------
create table public.studio (
  id boolean primary key default true check (id),
  name text not null check (char_length(btrim(name)) between 1 and 80),
  address text check (char_length(btrim(address)) between 1 and 200),
  city text check (char_length(btrim(city)) between 1 and 80),
  country text check (char_length(btrim(country)) between 1 and 80),
  -- E.164, as people.phone; the site shows it in groups.
  whatsapp text check (whatsapp ~ '^\+[1-9][0-9]{7,14}$'),
  email text check (
    char_length(email) <= 254 and email ~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$'
  ),
  facebook_url text check (
    char_length(facebook_url) <= 300 and facebook_url ~ '^https://([a-z0-9-]+\.)*facebook\.com/[^[:space:]"''<>]*$'
  ),
  instagram_url text check (
    char_length(instagram_url) <= 300 and instagram_url ~ '^https://([a-z0-9-]+\.)*instagram\.com/[^[:space:]"''<>]*$'
  ),
  -- What Google Maps gives under "embed a map": the only address the page frames.
  map_embed_url text check (
    char_length(map_embed_url) <= 2000
    and map_embed_url ~ '^https://www\.google\.com/maps/embed\?pb=[^[:space:]"''<>]+$'
  )
);

-- ------------------------------------------------------------
-- videos: a file of the site (src/assets/videos) or a YouTube video, never
-- both. New ones come from YouTube; asset_key is written by migrations only, so
-- it is left out of the column grants below.
--
-- genre_id and teacher_id have no foreign key: the video "Ladies latinas" names
-- a genre that the database may not have, and with a key this migration would
-- fail or the video would change page. A video whose genre or teacher is gone is
-- shown nowhere and the admin list says so. With neither, it belongs to the
-- whole academy.
-- ------------------------------------------------------------
create table public.videos (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(btrim(title)) between 1 and 120),
  asset_key text check (asset_key ~ '^[a-z0-9_-]{1,100}\.(mp4|webm)$'),
  youtube_id text check (youtube_id ~ '^[A-Za-z0-9_-]{11}$'),
  genre_id text check (char_length(genre_id) between 1 and 120),
  teacher_id text check (char_length(teacher_id) between 1 and 120),
  position int not null default 0 check (position >= 0),
  constraint videos_one_source check (num_nonnulls(asset_key, youtube_id) = 1),
  constraint videos_one_place check (num_nonnulls(genre_id, teacher_id) <= 1)
);

-- ------------------------------------------------------------
-- reviews: what people said about the academy, with where they said it.
-- ------------------------------------------------------------
create table public.reviews (
  id uuid primary key default gen_random_uuid(),
  author text not null check (char_length(btrim(author)) between 1 and 80),
  body text not null check (char_length(btrim(body)) between 1 and 600),
  source text check (char_length(btrim(source)) between 1 and 40),
  source_url text check (
    char_length(source_url) <= 500
    and source_url ~ '^https://([a-z0-9-]+\.)*(instagram\.com|facebook\.com|google\.com|goo\.gl|share\.google|g\.page|g\.co|tiktok\.com)/[^[:space:]"''<>]*$'
  ),
  position int not null default 0 check (position >= 0)
);

alter table public.studio enable row level security;
alter table public.videos enable row level security;
alter table public.reviews enable row level security;

revoke all on public.studio from public, anon, authenticated;
revoke all on public.videos from public, anon, authenticated;
revoke all on public.reviews from public, anon, authenticated;

grant select on public.studio, public.videos, public.reviews to anon, authenticated;
grant update on public.studio to authenticated;
grant insert (id, title, youtube_id, genre_id, teacher_id, position) on public.videos to authenticated;
grant update (title, youtube_id, genre_id, teacher_id, position) on public.videos to authenticated;
grant delete on public.videos to authenticated;
grant insert, update, delete on public.reviews to authenticated;

create policy studio_select on public.studio for select to anon, authenticated using (true);
create policy studio_admin_update on public.studio for update to authenticated
using ((select private.is_admin ())) with check ((select private.is_admin ()));

create policy videos_select on public.videos for select to anon, authenticated using (true);
create policy videos_admin_insert on public.videos for insert to authenticated
with check ((select private.is_admin ()));
create policy videos_admin_update on public.videos for update to authenticated
using ((select private.is_admin ())) with check ((select private.is_admin ()));
create policy videos_admin_delete on public.videos for delete to authenticated
using ((select private.is_admin ()));

create policy reviews_select on public.reviews for select to anon, authenticated using (true);
create policy reviews_admin_insert on public.reviews for insert to authenticated
with check ((select private.is_admin ()));
create policy reviews_admin_update on public.reviews for update to authenticated
using ((select private.is_admin ())) with check ((select private.is_admin ()));
create policy reviews_admin_delete on public.reviews for delete to authenticated
using ((select private.is_admin ()));

-- ------------------------------------------------------------
-- What the site showed on the day it moved here (academy.json; no reviews).
-- ------------------------------------------------------------
insert into public.studio (
  name, address, city, country, whatsapp, email, facebook_url, instagram_url, map_embed_url
) values (
  'Expresión Latina',
  'Av. Palmeras 3839, 3er piso, Los Olivos',
  'Lima',
  'Perú',
  '+51960507583',
  'expresionlatina@gmail.com',
  'https://www.facebook.com/expresionlatina.peru',
  'https://www.instagram.com/expresionlatina.peru',
  'https://www.google.com/maps/embed?pb=!1m18!1m12!1m3!1d1951.385443483408!2d-77.0731053239558!3d-11.9903491741745!2m3!1f0!2f0!3f0!3m2!1i1024!2i768!4f13.1!3m3!1m2!1s0x9105cf0324c33b47%3A0x19abafda29543543!2sExpresi%C3%B3n%20Latina!5e0!3m2!1ses!2spe!4v1671234284867!5m2!1ses!2spe'
);

insert into public.videos (title, asset_key, genre_id, position) values
  ('Cómo llegar', 'como_llegar.mp4', null, 1),
  ('Ladies latinas', 'ladies_latinas.mp4', 'ladies', 2),
  ('Presentación corta', 'video_corto.mp4', null, 3),
  ('Presentación larga', 'video_largo.mp4', null, 4);
