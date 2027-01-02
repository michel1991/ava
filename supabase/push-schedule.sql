-- Turns the phone notifications on. Run once by hand, after the server function: see deploy/NOTIFICATIONS.md.
-- Replace the address first. Supabase online: https://<reference>.supabase.co/functions/v1/api/push/dispatch
-- Kubernetes: http://functions:9000/api/push/dispatch
create extension if not exists pg_net;
create extension if not exists pg_cron;

insert into private.push_schedule (function_url) values ('https://<reference>.supabase.co/functions/v1/api/push/dispatch')
on conflict (id) do update set function_url = excluded.function_url;

-- Every minute: the retries that are due. Does nothing when the queue is empty.
select cron.schedule('push-retry', '* * * * *', 'select private.push_tick()');
-- Every night: forget the old traces.
select cron.schedule('push-cleanup', '0 3 * * *', $$
  delete from public.push_deliveries where created_at < now() - interval '30 days';
  delete from cron.job_run_details where end_time < now() - interval '7 days';
$$);

-- To turn them off:
--   select cron.unschedule('push-retry'); select cron.unschedule('push-cleanup');
--   delete from private.push_schedule;
