-- Phone notifications (Web Push): subscribed devices, and the queue of what to send them.
-- Nothing is sent until supabase/push-schedule.sql has been run: see deploy/NOTIFICATIONS.md.

create table if not exists public.push_subscriptions (
  endpoint   text primary key check (length(endpoint) <= 1000),
  user_id    uuid not null references public.profiles(user_id) on delete cascade,
  p256dh     text not null check (length(p256dh) <= 200),
  auth       text not null check (length(auth) <= 100),
  created_at timestamptz not null default now()
);

-- One line per event and per device. The unique constraint is what prevents sending twice.
create table if not exists public.push_deliveries (
  id              bigint generated always as identity primary key,
  endpoint        text not null references public.push_subscriptions(endpoint) on delete cascade,
  kind            text not null check (kind in ('RECEIVE_REMITTANCE', 'CHECK_DISCREPANCY', 'HANDLE_INCIDENT', 'INCIDENT_RESOLVED')),
  subject_id      uuid not null,
  status          text not null default 'PENDING' check (status in ('PENDING', 'SENT', 'SKIPPED', 'FAILED')),
  attempts        integer not null default 0,
  next_attempt_at timestamptz not null default now(),
  created_at      timestamptz not null default now(),
  unique (endpoint, kind, subject_id)
);
create index if not exists push_deliveries_due_idx on public.push_deliveries (next_attempt_at) where status = 'PENDING';

-- No rule on purpose: only the server function reads and writes these two tables.
revoke all on public.push_subscriptions, public.push_deliveries from anon, authenticated;
grant select, insert, update, delete on public.push_subscriptions, public.push_deliveries to service_role;
alter table public.push_subscriptions enable row level security;
alter table public.push_deliveries    enable row level security;

-- Address of the server function, filled in by push-schedule.sql. The token only allows emptying the queue.
create schema if not exists private;
create table if not exists private.push_schedule (
  id           boolean primary key default true check (id),
  function_url text not null check (function_url ~ '^https?://[^<>]+$'),
  token        uuid not null default gen_random_uuid()
);

-- Calls the server function when something is due. Run after each event, and every minute for the retries.
create or replace function private.push_tick() returns void
language plpgsql security definer set search_path = '' as $$
declare s private.push_schedule;
begin
  select * into s from private.push_schedule;
  if s.id and exists (select 1 from public.push_deliveries where status = 'PENDING' and attempts < 5 and next_attempt_at <= now()) then
    perform net.http_post(url := s.function_url, body := jsonb_build_object('token', s.token), timeout_milliseconds := 60000);
  end if;
end $$;

-- Takes what is due. A line taken is hidden for 5 minutes: two calls at once never send the same one,
-- and a call that dies halfway is retried.
create or replace function public.claim_push_deliveries(token uuid) returns setof public.push_deliveries
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from private.push_schedule s where s.token = claim_push_deliveries.token) then
    raise exception 'FORBIDDEN';
  end if;
  return query
    update public.push_deliveries d set attempts = d.attempts + 1, next_attempt_at = now() + interval '5 minutes'
    where d.id in (
      select q.id from public.push_deliveries q
      where q.status = 'PENDING' and q.attempts < 5 and q.next_attempt_at <= now()
      order by q.next_attempt_at limit 20 for update skip locked)
    returning d.*;
end $$;
revoke execute on function private.push_tick(), public.claim_push_deliveries(uuid) from public, anon, authenticated;
grant execute on function public.claim_push_deliveries(uuid) to service_role;

-- Same transaction as the remittance or the incident, whoever writes it: nothing is forgotten.
-- Every device is queued; the server function then keeps only the people concerned.
create or replace function public.queue_push() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.push_deliveries (endpoint, kind, subject_id)
    select endpoint, tg_argv[0], new.id from public.push_subscriptions where user_id is distinct from auth.uid()
  on conflict do nothing;
  if found then perform private.push_tick(); end if;
  return null;
exception when others then
  -- A notification never prevents the record itself from being saved.
  insert into public.error_logs (source, code, message) values ('server', 'PUSH_QUEUE', left(sqlerrm, 2000));
  return null;
end $$;

drop trigger if exists push_sent on public.remittances;
create trigger push_sent after insert on public.remittances
  for each row execute function public.queue_push('RECEIVE_REMITTANCE');
drop trigger if exists push_gap on public.remittances;
create trigger push_gap after update on public.remittances
  for each row when (new.status = 'RECEIVED' and new.received_amount <> new.declared_amount)
  execute function public.queue_push('CHECK_DISCREPANCY');
drop trigger if exists push_open on public.incidents;
create trigger push_open after insert on public.incidents
  for each row execute function public.queue_push('HANDLE_INCIDENT');
drop trigger if exists push_resolved on public.incidents;
create trigger push_resolved after update on public.incidents
  for each row when (old.status = 'OPEN' and new.status = 'RESOLVED')
  execute function public.queue_push('INCIDENT_RESOLVED');

notify pgrst, 'reload schema';
