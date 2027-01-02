-- Lost glove: database setup.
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
  title_ru         text check (char_length(title_ru) <= 80),      -- the Russian site's name and caption (update 009)
  caption_ru       text check (char_length(caption_ru) <= 140),
  colour           text check (char_length(colour) <= 30),
  material         text check (char_length(material) <= 40),
  glove_type       text check (glove_type in ('knitted','leather','ski','work','kids','mitten','other')),
  found_on         text check (found_on in ('ground','fence','branch','railing','bench','wall','transport','other')),
  hand             text check (hand in ('left','right','both','unknown')),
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
         glove_type, found_on, hand, contributor_name, approved_at,
         title_ru, caption_ru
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

-- ---------------------------------------------------------------------------
-- Sender edits (also shipped as update 004)
-- ---------------------------------------------------------------------------

alter table public.gloves add column if not exists edit_token_hash text;

-- Submissions now go through submit_glove(), which hands back the glove number and edit key.
revoke insert on public.gloves from anon, authenticated;

create or replace function public.submit_glove(
  p_photo_path text, p_lat double precision, p_lng double precision,
  p_discovery_date date default null, p_title text default null, p_location_label text default null)
returns json language plpgsql security definer set search_path = public as $$
declare
  t text := encode(extensions.gen_random_bytes(18), 'hex');
  new_id bigint;
begin
  if p_photo_path is null or p_photo_path not like 'submissions/%' then
    raise exception 'Please add a photo.' using errcode = 'P0001';
  end if;
  insert into public.gloves (photo_path, lat, lng, discovery_date, title, location_label, edit_token_hash)
  values (p_photo_path, p_lat, p_lng,
          least(coalesce(p_discovery_date, current_date), current_date + 1),
          nullif(trim(p_title), ''), nullif(trim(p_location_label), ''),
          encode(extensions.digest(t, 'sha256'), 'hex'))
  returning id into new_id;
  return json_build_object('id', new_id, 'token', t);
end $$;

-- What a sender may see about their own gloves (status and their own fields).
create or replace function public.my_gloves(p_ids bigint[], p_tokens text[])
returns table (id bigint, status text, title text, discovery_date date,
               lat double precision, lng double precision, location_label text)
language sql stable security definer set search_path = public as $$
  select g.id, g.status, g.title, g.discovery_date, g.lat, g.lng, g.location_label
  from public.gloves g
  join unnest(p_ids[1:50], p_tokens[1:50]) as u(id, token)
    on g.id = u.id and g.edit_token_hash = encode(extensions.digest(u.token, 'sha256'), 'hex');
$$;

create or replace function public.edit_my_glove(
  p_id bigint, p_token text, p_title text, p_discovery_date date,
  p_lat double precision, p_lng double precision,
  p_photo_path text default null, p_location_label text default null)
returns void language plpgsql security definer set search_path = public as $$
begin
  if p_photo_path is not null and p_photo_path not like 'submissions/%' then
    raise exception 'That photo can’t be used.' using errcode = 'P0001';
  end if;
  update public.gloves set
    title = nullif(trim(p_title), ''),
    discovery_date = least(coalesce(p_discovery_date, discovery_date), current_date + 1),
    lat = p_lat, lng = p_lng,
    photo_path = coalesce(p_photo_path, photo_path),
    location_label = coalesce(nullif(trim(p_location_label), ''), location_label)
  where id = p_id and status = 'pending'
    and edit_token_hash = encode(extensions.digest(p_token, 'sha256'), 'hex');
  if not found then
    raise exception 'This glove can’t be changed any more. It has already been reviewed.' using errcode = 'P0001';
  end if;
end $$;

create or replace function public.withdraw_my_glove(p_id bigint, p_token text)
returns void language plpgsql security definer set search_path = public as $$
begin
  delete from public.gloves
  where id = p_id and status = 'pending'
    and edit_token_hash = encode(extensions.digest(p_token, 'sha256'), 'hex');
  if not found then
    raise exception 'This glove can’t be deleted any more. It has already been reviewed.' using errcode = 'P0001';
  end if;
end $$;

revoke execute on function public.submit_glove(text, double precision, double precision, date, text, text) from public;
revoke execute on function public.my_gloves(bigint[], text[]) from public;
revoke execute on function public.edit_my_glove(bigint, text, text, date, double precision, double precision, text, text) from public;
revoke execute on function public.withdraw_my_glove(bigint, text) from public;
grant execute on function public.submit_glove(text, double precision, double precision, date, text, text) to anon, authenticated;
grant execute on function public.my_gloves(bigint[], text[]) to anon, authenticated;
grant execute on function public.edit_my_glove(bigint, text, text, date, double precision, double precision, text, text) to anon, authenticated;
grant execute on function public.withdraw_my_glove(bigint, text) to anon, authenticated;

-- ---------------------------------------------------------------------------
-- Suggested changes (also shipped as update 005)
-- ---------------------------------------------------------------------------

alter table public.gloves add column if not exists proposed jsonb;          -- the suggested change, or {"remove": true}
alter table public.gloves add column if not exists proposed_at timestamptz;

-- Return types change, so the old versions are dropped first.
drop function if exists public.edit_my_glove(bigint, text, text, date, double precision, double precision, text, text);
drop function if exists public.withdraw_my_glove(bigint, text);
drop function if exists public.my_gloves(bigint[], text[]);

create function public.my_gloves(p_ids bigint[], p_tokens text[])
returns table (id bigint, status text, title text, discovery_date date,
               lat double precision, lng double precision, location_label text, has_proposal boolean)
language sql stable security definer set search_path = public as $$
  select g.id, g.status, g.title, g.discovery_date, g.lat, g.lng, g.location_label, g.proposed is not null
  from public.gloves g
  join unnest(p_ids[1:50], p_tokens[1:50]) as u(id, token)
    on g.id = u.id and g.edit_token_hash = encode(extensions.digest(u.token, 'sha256'), 'hex');
$$;

-- Pending: changes apply at once. Approved: saved as a suggestion for the moderator.
create function public.edit_my_glove(
  p_id bigint, p_token text, p_title text, p_discovery_date date,
  p_lat double precision, p_lng double precision,
  p_photo_path text default null, p_location_label text default null)
returns text language plpgsql security definer set search_path = public as $$
declare
  g public.gloves;
  d date := least(coalesce(p_discovery_date, current_date), current_date + 1);
begin
  select * into g from public.gloves
   where id = p_id and edit_token_hash = encode(extensions.digest(p_token, 'sha256'), 'hex');
  if not found or g.status = 'rejected' then
    raise exception 'This glove can’t be changed.' using errcode = 'P0001';
  end if;
  if p_photo_path is not null and p_photo_path not like 'submissions/%' then
    raise exception 'That photo can’t be used.' using errcode = 'P0001';
  end if;
  if p_lat is null or p_lng is null or p_lat not between -90 and 90 or p_lng not between -180 and 180 then
    raise exception 'That place isn’t on the map.' using errcode = 'P0001';
  end if;
  if char_length(coalesce(p_title, '')) > 80 or char_length(coalesce(p_location_label, '')) > 120 then
    raise exception 'That name is too long.' using errcode = 'P0001';
  end if;

  if g.status = 'pending' then
    update public.gloves set
      title = nullif(trim(p_title), ''), discovery_date = d, lat = p_lat, lng = p_lng,
      photo_path = coalesce(p_photo_path, photo_path),
      location_label = coalesce(nullif(trim(p_location_label), ''), location_label)
    where id = p_id;
    return 'saved';
  end if;

  update public.gloves set
    proposed = jsonb_build_object(
      'title', nullif(trim(p_title), ''), 'discovery_date', d, 'lat', p_lat, 'lng', p_lng,
      'photo_path', p_photo_path,
      'location_label', coalesce(nullif(trim(p_location_label), ''), location_label)),
    proposed_at = now()
  where id = p_id;
  return 'proposed';
end $$;

-- Pending: deleted at once. Approved: a removal request for the moderator.
create function public.withdraw_my_glove(p_id bigint, p_token text)
returns text language plpgsql security definer set search_path = public as $$
declare g public.gloves;
begin
  select * into g from public.gloves
   where id = p_id and edit_token_hash = encode(extensions.digest(p_token, 'sha256'), 'hex');
  if not found or g.status = 'rejected' then
    raise exception 'This glove can’t be changed.' using errcode = 'P0001';
  end if;
  if g.status = 'pending' then
    delete from public.gloves where id = p_id;
    return 'deleted';
  end if;
  update public.gloves set proposed = '{"remove": true}'::jsonb, proposed_at = now() where id = p_id;
  return 'proposed';
end $$;

revoke execute on function public.my_gloves(bigint[], text[]) from public;
revoke execute on function public.edit_my_glove(bigint, text, text, date, double precision, double precision, text, text) from public;
revoke execute on function public.withdraw_my_glove(bigint, text) from public;
grant execute on function public.my_gloves(bigint[], text[]) to anon, authenticated;
grant execute on function public.edit_my_glove(bigint, text, text, date, double precision, double precision, text, text) to anon, authenticated;
grant execute on function public.withdraw_my_glove(bigint, text) to anon, authenticated;

-- ===== 006: moderator alerts (Telegram and/or email) =====

create extension if not exists pg_net;   -- lets the database make web requests

-- Sends one plain-text message. Never fails a submission: problems become a warning in the logs.
create or replace function public.notify_moderator(msg text)
returns void language plpgsql security definer set search_path = public as $$
declare
  s jsonb := (select coalesce(jsonb_object_agg(name, decrypted_secret), '{}') from vault.decrypted_secrets
              where name in ('tg_bot_token', 'tg_chat_id', 'resend_api_key', 'moderator_email'));
begin
  -- Telegram, if its bot token and chat id are saved
  if s ? 'tg_bot_token' and s ? 'tg_chat_id' then
    perform net.http_post(
      url := 'https://api.telegram.org/bot' || (s->>'tg_bot_token') || '/sendMessage',
      body := jsonb_build_object('chat_id', s->>'tg_chat_id', 'text', left(msg, 1000), 'disable_web_page_preview', true),
      headers := '{"Content-Type": "application/json"}'::jsonb);
  end if;
  -- Email through Resend, if its key and the moderator's address are saved; the first line is the subject
  if s ? 'resend_api_key' and s ? 'moderator_email' then
    perform net.http_post(
      url := 'https://api.resend.com/emails',
      body := jsonb_build_object('from', 'Lost glove <onboarding@resend.dev>', 'to', s->>'moderator_email',
                                 'subject', split_part(msg, E'\n', 1), 'text', left(msg, 2000)),
      headers := jsonb_build_object('Content-Type', 'application/json', 'Authorization', 'Bearer ' || (s->>'resend_api_key')));
  end if;
exception when others then
  raise warning 'notify_moderator: %', sqlerrm;   -- never block a submission
end $$;
revoke execute on function public.notify_moderator(text) from public, anon, authenticated;

create or replace function public.gloves_notify()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  admin text := 'https://katerinadubo8aya-ctrl.github.io/lost-gloves/admin.html';
  n_new int; n_chg int;
begin
  -- only when something new needs a look: a new glove, or a fresh change or removal request
  if tg_op = 'UPDATE' and (new.proposed is null or old.proposed is not distinct from new.proposed) then return null; end if;
  select count(*) filter (where status = 'pending'),
         count(*) filter (where status = 'approved' and proposed is not null)
    into n_new, n_chg from public.gloves;
  perform public.notify_moderator(format(E'Lost glove: something to review\n%s\n\n%s',
    concat_ws(' · ',
      case when n_new = 1 then '1 new glove' when n_new > 1 then n_new || ' new gloves' end,
      case when n_chg = 1 then '1 change' when n_chg > 1 then n_chg || ' changes' end),
    admin || case when tg_op = 'UPDATE' then '#changes' else '#pending' end));
  return null;
end $$;
revoke execute on function public.gloves_notify() from public, anon, authenticated;

drop trigger if exists gloves_notify on public.gloves;
create trigger gloves_notify after insert or update of proposed on public.gloves
  for each row execute function public.gloves_notify();

-- To check it works, run on its own:
--   select public.notify_moderator('Test from Lost glove');

-- ===== 007: glove details from the sender =====

create or replace function public.add_glove_details(
  p_id bigint, p_token text, p_found_on text, p_hand text, p_glove_type text, p_colour text, p_caption text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if p_colour is not null and p_colour not in
     ('black','grey','white','beige','brown','red','pink','orange','yellow','green','blue','purple','multi') then
    raise exception 'That colour isn’t on the list.' using errcode = 'P0001';
  end if;
  update public.gloves set
    found_on = p_found_on, hand = p_hand, glove_type = p_glove_type, colour = p_colour,
    caption = nullif(left(trim(coalesce(p_caption, '')), 140), '')
  where id = p_id and status = 'pending'
    and edit_token_hash = encode(extensions.digest(p_token, 'sha256'), 'hex');
  if not found then
    raise exception 'This glove can’t be changed any more. It has already been reviewed.' using errcode = 'P0001';
  end if;
end $$;

revoke execute on function public.add_glove_details(bigint, text, text, text, text, text, text) from public;
grant execute on function public.add_glove_details(bigint, text, text, text, text, text, text) to anon, authenticated;

-- ===== 008: details for approved gloves =====

create or replace function public.add_glove_details(
  p_id bigint, p_token text, p_found_on text, p_hand text, p_glove_type text, p_colour text, p_caption text)
returns void language plpgsql security definer set search_path = public as $$
declare
  g public.gloves;
  cap text := nullif(left(trim(coalesce(p_caption, '')), 140), '');
begin
  if p_colour is not null and p_colour not in
     ('black','grey','white','beige','brown','red','pink','orange','yellow','green','blue','purple','multi') then
    raise exception 'That colour isn’t on the list.' using errcode = 'P0001';
  end if;
  select * into g from public.gloves
   where id = p_id and edit_token_hash = encode(extensions.digest(p_token, 'sha256'), 'hex');
  if not found or g.status = 'rejected' then
    raise exception 'This glove can’t be changed.' using errcode = 'P0001';
  end if;

  if g.status = 'pending' then
    update public.gloves set found_on = p_found_on, hand = p_hand, glove_type = p_glove_type, colour = p_colour, caption = cap
    where id = p_id;
    return;
  end if;

  update public.gloves set
    proposed = coalesce(proposed - 'remove', '{}'::jsonb) || jsonb_build_object('details', jsonb_build_object(
      'found_on', p_found_on, 'hand', p_hand, 'glove_type', p_glove_type, 'colour', p_colour, 'caption', cap)),
    proposed_at = now()
  where id = p_id;
end $$;

revoke execute on function public.add_glove_details(bigint, text, text, text, text, text, text) from public;
grant execute on function public.add_glove_details(bigint, text, text, text, text, text, text) to anon, authenticated;

-- Suggested edits to an approved glove now add to an earlier suggestion (such as new details) instead of replacing it.
create or replace function public.edit_my_glove(
  p_id bigint, p_token text, p_title text, p_discovery_date date,
  p_lat double precision, p_lng double precision,
  p_photo_path text default null, p_location_label text default null)
returns text language plpgsql security definer set search_path = public as $$
declare
  g public.gloves;
  d date := least(coalesce(p_discovery_date, current_date), current_date + 1);
begin
  select * into g from public.gloves
   where id = p_id and edit_token_hash = encode(extensions.digest(p_token, 'sha256'), 'hex');
  if not found or g.status = 'rejected' then
    raise exception 'This glove can’t be changed.' using errcode = 'P0001';
  end if;
  if p_photo_path is not null and p_photo_path not like 'submissions/%' then
    raise exception 'That photo can’t be used.' using errcode = 'P0001';
  end if;
  if p_lat is null or p_lng is null or p_lat not between -90 and 90 or p_lng not between -180 and 180 then
    raise exception 'That place isn’t on the map.' using errcode = 'P0001';
  end if;
  if char_length(coalesce(p_title, '')) > 80 or char_length(coalesce(p_location_label, '')) > 120 then
    raise exception 'That name is too long.' using errcode = 'P0001';
  end if;

  if g.status = 'pending' then
    update public.gloves set
      title = nullif(trim(p_title), ''), discovery_date = d, lat = p_lat, lng = p_lng,
      photo_path = coalesce(p_photo_path, photo_path),
      location_label = coalesce(nullif(trim(p_location_label), ''), location_label)
    where id = p_id;
    return 'saved';
  end if;

  update public.gloves set
    proposed = coalesce(proposed - 'remove', '{}'::jsonb) || jsonb_build_object(
      'title', nullif(trim(p_title), ''), 'discovery_date', d, 'lat', p_lat, 'lng', p_lng,
      'photo_path', coalesce(p_photo_path, proposed ->> 'photo_path'),
      'location_label', coalesce(nullif(trim(p_location_label), ''), location_label)),
    proposed_at = now()
  where id = p_id;
  return 'proposed';
end $$;

revoke execute on function public.edit_my_glove(bigint, text, text, date, double precision, double precision, text, text) from public;
grant execute on function public.edit_my_glove(bigint, text, text, date, double precision, double precision, text, text) to anon, authenticated;
