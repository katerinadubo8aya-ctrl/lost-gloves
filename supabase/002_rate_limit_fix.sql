-- Update 002: find the sender's address under the header names Supabase actually uses.
-- Run once in SQL Editor (new query -> paste -> Run). Safe to re-run.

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


-- Temporary check, so Claude can confirm which header carries the address.
-- Returns header NAMES only (no values). Remove later with: drop function public.debug_sender();
create or replace function public.debug_sender()
returns json language sql stable as $$
  select json_build_object(
    'header_names', (select json_agg(k) from json_object_keys(coalesce(current_setting('request.headers', true), '{}')::json) k),
    'address_found', (select coalesce(h ->> 'cf-connecting-ip', h ->> 'x-real-ip', h ->> 'x-forwarded-for', h ->> 'x-client-ip') is not null
                      from (select coalesce(current_setting('request.headers', true), '{}')::json h) t));
$$;
grant execute on function public.debug_sender() to anon;
