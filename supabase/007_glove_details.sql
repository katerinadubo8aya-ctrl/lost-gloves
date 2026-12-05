-- Update 007: senders can add details to their glove while it waits for review:
-- where it was found, which hand, what kind, colour and a one-line caption.
-- Run once in SQL Editor (new query -> paste the whole file -> Run). Safe to re-run.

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
