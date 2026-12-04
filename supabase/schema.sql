-- Lost gloves: database setup.
-- Run once in Supabase: SQL Editor -> New query -> paste all -> Run.
-- Safe to re-run: it creates what is missing and replaces policies/functions.

-- ---------------------------------------------------------------------------
-- Gloves
-- ---------------------------------------------------------------------------
create table if not exists public.gloves (
  id               bigint generated always as identity primary key,   -- public glove number, e.g. #12
  created_at       timestamptz not null default now(),
  status           text not null default 'pending' check (status in ('pending','approved','rejected')),
  approved_at      timestamptz,

  photo_path       text not null,          -- file in storage: 'submissions/...' while pending, 'gloves/...' once approved
  lat              double precision not null check (lat between -90 and 90),     -- exact; never exposed publicly
  lng              double precision not null check (lng between -180 and 180),
  discovery_date   date not null default current_date,
  location_label   text check (char_length(location_label) <= 120),             -- e.g. "Rue Oberkampf, Paris 11e"

  title            text check (char_length(title) <= 80),
  caption          text check (char_length(caption) <= 140),
  colour           text check (char_length(colour) <= 30),
  material         text check (char_length(material) <= 40),
  glove_type       text check (glove_type in ('knitted','leather','ski','work','kids','mitten','other')),
  found_on         text check (found_on in ('ground','fence','branch','railing','bench','wall','transport','other')),
  hand             text check (hand in ('left','right','unknown')),
  contributor_name text check (char_length(contributor_name) <= 60),             -- optional public credit

  submitter_hash   text,                   -- hashed network address, only for rate limiting; never exposed
  moderator_note   text
);

create index if not exists gloves_status_idx on public.gloves (status, created_at desc);
create index if not exists gloves_submitter_idx on public.gloves (submitter_hash, created_at desc);

-- ---------------------------------------------------------------------------
-- Admins (moderators). Add yourself separately, see the end of this file.
-- ---------------------------------------------------------------------------
create table if not exists public.admins (
  email text primary key
);
alter table public.admins enable row level security;   -- no policies: invisible to the public API

create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.admins where lower(email) = lower(coalesce(auth.jwt() ->> 'email', '')));
$$;

-- ---------------------------------------------------------------------------
-- Submissions: anyone may add a *pending* glove; only admins read or change.
-- ---------------------------------------------------------------------------
alter table public.gloves enable row level security;

revoke all on public.gloves from anon, authenticated;
grant insert (photo_path, lat, lng, discovery_date, location_label, title, caption, colour,
              material, glove_type, found_on, hand, contributor_name)
  on public.gloves to anon, authenticated;
grant select, update, delete on public.gloves to authenticated;   -- still limited by the policies below

drop policy if exists "anyone can submit" on public.gloves;
create policy "anyone can submit" on public.gloves for insert to anon, authenticated
  with check (status = 'pending' and photo_path like 'submissions/%');

drop policy if exists "admins read" on public.gloves;
create policy "admins read" on public.gloves for select to authenticated using (public.is_admin());
drop policy if exists "admins update" on public.gloves;
create policy "admins update" on public.gloves for update to authenticated using (public.is_admin()) with check (public.is_admin());
drop policy if exists "admins delete" on public.gloves;
create policy "admins delete" on public.gloves for delete to authenticated using (public.is_admin());

-- Every new submission: force pending, stamp a hashed sender, and apply rate limits.
create or replace function public.gloves_before_insert()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  h json := coalesce(current_setting('request.headers', true), '{}')::json;
  ip text := trim(split_part(coalesce(h ->> 'cf-connecting-ip', h ->> 'x-real-ip', h ->> 'x-forwarded-for', h ->> 'x-client-ip', ''), ',', 1));
  recent int;
begin
  if public.is_admin() then return new; end if;
  new.status := 'pending';
  new.approved_at := null;
  new.moderator_note := null;
  new.submitter_hash := case when ip <> '' then encode(extensions.digest(ip || 'lost-gloves', 'sha256'), 'hex') end;

  if new.submitter_hash is not null then
    select count(*) into recent from public.gloves
      where submitter_hash = new.submitter_hash and created_at > now() - interval '1 hour';
    if recent >= 5 then
      raise exception 'Too many gloves from you in the last hour. Please try again later.' using errcode = 'P0001';
    end if;
  end if;

  select count(*) into recent from public.gloves where status = 'pending' and created_at > now() - interval '1 hour';
  if recent >= 60 then
    raise exception 'The archive is very busy right now. Please try again later.' using errcode = 'P0001';
  end if;
  return new;
end $$;

drop trigger if exists gloves_before_insert on public.gloves;
create trigger gloves_before_insert before insert on public.gloves
  for each row execute function public.gloves_before_insert();

-- Forget sender hashes after a week; they are only needed for the hourly limit.
create or replace function public.forget_submitters()
returns void language sql security definer set search_path = public as $$
  update public.gloves set submitter_hash = null
  where submitter_hash is not null and created_at < now() - interval '7 days';
$$;

-- ---------------------------------------------------------------------------
-- Public view: approved gloves only, position rounded to ~20 m, no private fields.
-- ---------------------------------------------------------------------------
drop view if exists public.public_gloves;
create view public.public_gloves as
  select id,
         round((lat / 0.0002)::numeric) * 0.0002 as lat,
         round((lng / 0.0002)::numeric) * 0.0002 as lng,
         photo_path, discovery_date, location_label, title, caption, colour, material,
         glove_type, found_on, hand, contributor_name, approved_at
  from public.gloves
  where status = 'approved';
grant select on public.public_gloves to anon, authenticated;

-- ---------------------------------------------------------------------------
-- Photo storage
--   submissions: private. Anyone may upload a JPEG (max 2 MB); only admins can see it.
--   gloves:      public. Approved photos are copied here by an admin.
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('submissions', 'submissions', false, 2097152, array['image/jpeg']),
       ('gloves',      'gloves',      true,  2097152, array['image/jpeg'])
on conflict (id) do update set public = excluded.public,
  file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "anyone uploads a submission" on storage.objects;
create policy "anyone uploads a submission" on storage.objects for insert to anon, authenticated
  with check (bucket_id = 'submissions' and lower(storage.extension(name)) = 'jpg');

drop policy if exists "admins read submissions" on storage.objects;
create policy "admins read submissions" on storage.objects for select to authenticated
  using (bucket_id in ('submissions','gloves') and public.is_admin());

drop policy if exists "admins manage gloves" on storage.objects;
create policy "admins manage gloves" on storage.objects for all to authenticated
  using (bucket_id in ('submissions','gloves') and public.is_admin())
  with check (bucket_id in ('submissions','gloves') and public.is_admin());

-- ---------------------------------------------------------------------------
-- Make yourself a moderator (run separately, with your own email):
--   insert into public.admins (email) values ('you@example.com');
-- ---------------------------------------------------------------------------

-- ---------------------------------------------------------------------------
-- Daily at 03:17 UTC, erase sender hashes older than 7 days.
-- ---------------------------------------------------------------------------
create extension if not exists pg_cron;
select cron.schedule('forget-submitters', '17 3 * * *', 'select public.forget_submitters()');
