-- Update 005: senders can suggest changes to (or removal of) their approved glove.
-- The approved version stays public until a moderator accepts the change.
-- Run once in SQL Editor (new query -> paste the whole file -> Run). Safe to re-run.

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
