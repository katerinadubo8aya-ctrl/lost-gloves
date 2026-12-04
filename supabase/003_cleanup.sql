-- Update 003: remove test entries and the temporary check; forget sender hashes automatically.
-- Run once in SQL Editor. Safe to re-run.

delete from public.gloves where title like 'TEST%' or title like 'LIMIT TEST%';

drop function if exists public.debug_sender();

-- Daily at 03:17 UTC, erase sender hashes older than 7 days (they only serve the hourly limit).
create extension if not exists pg_cron;
select cron.schedule('forget-submitters', '17 3 * * *', 'select public.forget_submitters()');
