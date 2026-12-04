-- Update 004: senders can edit or withdraw their own glove while it is pending.
-- Each submission returns a private edit key to the sender's browser; only its hash is stored.
-- Run once in SQL Editor (new query -> paste the whole file -> Run). Safe to re-run.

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
