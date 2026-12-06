-- Update 008: senders can change the details of an approved glove too (where it was found, hand, kind,
-- colour, caption). For a glove still waiting for review they apply at once; for an approved glove they
-- become a suggestion for the moderator, next to any other suggested change instead of replacing it.
-- Run once in SQL Editor (new query -> paste the whole file -> Run). Safe to re-run.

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
