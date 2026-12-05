-- Update 006: a short Telegram nudge to the moderator when something needs review, with how much is waiting.
-- Before running: put your bot's token and your chat id into Vault (see the steps in the chat, or below).
--   select vault.create_secret('<bot token from BotFather>', 'tg_bot_token');
--   select vault.create_secret('<your chat id>', 'tg_chat_id');
-- Then run this whole file once in SQL Editor. Safe to re-run.

create extension if not exists pg_net;   -- lets the database make web requests

-- Sends one plain-text message. Never fails a submission: problems become a warning in the logs.
create or replace function public.notify_moderator(msg text)
returns void language plpgsql security definer set search_path = public as $$
declare tok text; chat text;
begin
  select decrypted_secret into tok from vault.decrypted_secrets where name = 'tg_bot_token';
  select decrypted_secret into chat from vault.decrypted_secrets where name = 'tg_chat_id';
  if tok is null or chat is null then return; end if;
  perform net.http_post(
    url := 'https://api.telegram.org/bot' || tok || '/sendMessage',
    body := jsonb_build_object('chat_id', chat, 'text', left(msg, 1000), 'disable_web_page_preview', true),
    headers := '{"Content-Type": "application/json"}'::jsonb);
exception when others then
  raise warning 'notify_moderator: %', sqlerrm;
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
  perform public.notify_moderator(format(E'Lost gloves: something to review\n%s\n\n%s',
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
--   select public.notify_moderator('Test from Lost gloves');
