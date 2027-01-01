-- Update 009: a Russian name and caption for each glove, for the Russian version of the site.
-- Empty means "use the English ones". Only moderators fill them in, from the admin page.
-- Run once in SQL Editor (new query -> paste the whole file -> Run). Safe to re-run.

alter table public.gloves
  add column if not exists title_ru   text check (char_length(title_ru) <= 80),
  add column if not exists caption_ru text check (char_length(caption_ru) <= 140);

-- the public view gains the two columns at its end (the same view, nothing else changes)
create or replace view public.public_gloves as
  select id,
         round((lat / 0.0002)::numeric) * 0.0002 as lat,
         round((lng / 0.0002)::numeric) * 0.0002 as lng,
         photo_path, discovery_date, location_label, title, caption, colour, material,
         glove_type, found_on, hand, contributor_name, approved_at,
         title_ru, caption_ru
  from public.gloves
  where status = 'approved';
grant select on public.public_gloves to anon, authenticated;
