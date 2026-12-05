-- Update 006: a short Telegram nudge to the moderator when something needs review, with how much is waiting.
-- Sent by Telegram, by email (Resend), or both: whichever has its keys in Vault.
--   select vault.create_secret('<bot token from BotFather>', 'tg_bot_token');
--   select vault.create_secret('<your chat id>', 'tg_chat_id');
--   select vault.create_secret('<Resend API key>', 'resend_api_key');
--   select vault.create_secret('<your email address>', 'moderator_email');
-- Then run this whole file once in SQL Editor. Safe to re-run.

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
      body := jsonb_build_object('from', 'Lost gloves <onboarding@resend.dev>', 'to', s->>'moderator_email',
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
