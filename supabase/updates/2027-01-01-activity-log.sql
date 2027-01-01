-- Activity log: who did what, on which record and when, for every table that asks for it.
-- To follow another table, add one trigger like those at the end, in a new file.

create table if not exists public.activity_log (
  id          bigint generated always as identity primary key,
  occurred_at timestamptz not null default now(),
  actor_id    uuid,                            -- null = not done by a signed-in account: server function, SQL Editor
  actor_name  text,                            -- copied: still readable once the account is gone
  action      text not null check (action in ('INSERT', 'UPDATE', 'DELETE')),
  table_name  text not null,
  record      jsonb not null,                  -- only the columns named by the trigger
  previous    jsonb                            -- UPDATE only: the old value of those that changed
);
create index if not exists activity_log_occurred_idx on public.activity_log (occurred_at);

-- The columns to keep are the arguments of the trigger: enough to recognise the record, not a copy of it.
-- Same transaction as the change itself: a change without its trace cannot exist.
create or replace function public.log_activity() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  kept jsonb;
  before jsonb;
begin
  select jsonb_object_agg(key, value) into kept
    from jsonb_each(to_jsonb(case when tg_op = 'DELETE' then old else new end)) where key = any (tg_argv);
  if tg_op = 'UPDATE' then
    select jsonb_object_agg(key, value) into before
      from jsonb_each(to_jsonb(old)) where key = any (tg_argv) and value is distinct from kept -> key;
    if before is null then return null; end if; -- nothing we follow has changed
  end if;
  insert into public.activity_log (actor_id, actor_name, action, table_name, record, previous)
  values (auth.uid(), (select coalesce(nullif(full_name, ''), email) from public.profiles where user_id = auth.uid()),
    tg_op, tg_table_name, kept, before);
  return null;
end $$;

-- Kept for one year, then removed when the next activity is recorded.
create or replace function public.trim_activity_log() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.activity_log where occurred_at < now() - interval '1 year';
  return null;
end $$;
drop trigger if exists trim_activity_log on public.activity_log;
create trigger trim_activity_log after insert on public.activity_log
  for each statement execute function public.trim_activity_log();

-- Nobody rewrites the log, the server function included.
drop trigger if exists guard_update on public.activity_log;
create trigger guard_update before update on public.activity_log
  for each row execute function public.guard_event();
drop trigger if exists guard_delete on public.activity_log;
create trigger guard_delete before delete on public.activity_log
  for each row when (old.occurred_at >= now() - interval '1 year') execute function public.guard_event();

-- Read-only, and only for those who manage the accounts.
revoke all on public.activity_log from anon, authenticated, service_role;
grant select on public.activity_log to authenticated;
alter table public.activity_log enable row level security;
drop policy if exists "read" on public.activity_log;
create policy "read" on public.activity_log for select to authenticated
  using ((select public.has_permission('access.manage')));

/* ------------------------------------------------------------ Followed tables */

-- Every deletion.
drop trigger if exists log_activity on public.vehicles;
create trigger log_activity after delete on public.vehicles
  for each row execute function public.log_activity('id', 'plate', 'model', 'color');
drop trigger if exists log_activity on public.inspections;
create trigger log_activity after delete on public.inspections
  for each row execute function public.log_activity('id', 'vehicle_id', 'created_at', 'author', 'driver', 'km', 'new_count');
drop trigger if exists log_activity on public.incidents;
create trigger log_activity after delete on public.incidents
  for each row execute function public.log_activity('id', 'plate', 'kind', 'status', 'reporter_name', 'created_at');
drop trigger if exists log_activity on public.drivers;
create trigger log_activity after delete on public.drivers
  for each row execute function public.log_activity('id', 'full_name');

-- Roles, rights and accounts: every change, they are rare and decide who can do what.
drop trigger if exists log_activity on public.roles;
create trigger log_activity after insert or update or delete on public.roles
  for each row execute function public.log_activity('key', 'label');
drop trigger if exists log_activity on public.role_permissions;
create trigger log_activity after insert or update or delete on public.role_permissions
  for each row execute function public.log_activity('role_key', 'permission');
drop trigger if exists log_activity on public.profiles;
create trigger log_activity after insert or update or delete on public.profiles
  for each row execute function public.log_activity('user_id', 'full_name', 'role_key', 'is_active');

notify pgrst, 'reload schema';
