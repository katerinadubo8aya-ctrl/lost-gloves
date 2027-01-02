-- Update 010: a find can be a pair, not just one glove. Adds 'both' to the allowed hand values.
-- Run once in the Supabase SQL Editor. Safe to run again.
do $$
declare c text;
begin
  for c in select con.conname from pg_constraint con
           join pg_attribute a on a.attrelid = con.conrelid and a.attnum = any(con.conkey)
           where con.conrelid = 'public.gloves'::regclass and con.contype = 'c' and a.attname = 'hand'
  loop
    execute format('alter table public.gloves drop constraint %I', c);
  end loop;
end $$;
alter table public.gloves add constraint gloves_hand_check check (hand in ('left','right','both','unknown'));
