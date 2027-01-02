-- Version 2: configurable permissions, drivers, cash remittances, incidents, error log.
-- Run once AFTER schema.sql (Supabase > SQL Editor > New query > Run). Safe to run again.
-- Existing data is untouched. Every account that exists when this runs becomes ADMIN.
-- To go back: remittances.rollback.sql.
begin;

/* ------------------------------------------------------------ Roles and permissions */

create table if not exists public.permissions (
  key text primary key
);
insert into public.permissions (key) values
  ('vehicle.read'), ('vehicle.manage'),
  ('inspection.read'), ('inspection.create'), ('inspection.delete'),
  ('driver.manage'), ('driver.manage.all'),
  ('remittance.read.own'), ('remittance.read.all'),
  ('remittance.send'), ('remittance.receive'), ('remittance.cancel'),
  ('incident.report'), ('incident.handle'), ('incident.read.all'),
  ('event.read'), ('error.read'), ('access.manage')
on conflict do nothing;

create table if not exists public.roles (
  key        text primary key check (key ~ '^[A-Z][A-Z0-9_]{1,39}$'),
  label      text not null check (length(trim(label)) between 1 and 60),
  is_system  boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.role_permissions (
  role_key   text not null references public.roles(key) on delete cascade,
  permission text not null references public.permissions(key),
  primary key (role_key, permission)
);

-- Defaults are written on first install only: running the file again never undoes the administrator's choices.
do $$
begin
  if not exists (select 1 from public.roles) then
    insert into public.roles (key, label, is_system) values
      ('ADMIN', 'Administrateur', true), ('SUPERVISOR', 'Superviseur', true),
      ('TREASURER', 'Trésorier', true), ('DRIVER', 'Chauffeur', true);
    insert into public.role_permissions (role_key, permission)
      select 'ADMIN', key from public.permissions where key not in ('remittance.send', 'remittance.receive');
    insert into public.role_permissions (role_key, permission)
      select 'SUPERVISOR', unnest(array['vehicle.read', 'vehicle.manage', 'inspection.read', 'inspection.create', 'inspection.delete',
        'driver.manage', 'remittance.read.own', 'remittance.send', 'incident.report', 'incident.handle']);
    insert into public.role_permissions (role_key, permission)
      select 'TREASURER', unnest(array['remittance.read.own', 'remittance.read.all', 'remittance.receive', 'incident.handle', 'incident.read.all']);
    insert into public.role_permissions (role_key, permission)
      select 'DRIVER', unnest(array['vehicle.read', 'remittance.read.own', 'incident.report', 'incident.handle']);
  end if;
end $$;

create table if not exists public.profiles (
  user_id    uuid primary key references auth.users(id),
  email      text,
  full_name  text not null default '' check (length(full_name) <= 120),
  role_key   text references public.roles(key),   -- null = signed in, but no access to anything
  is_active  boolean not null default true,
  created_at timestamptz not null default now()
);

-- First install: everyone who already has an account keeps full access.
insert into public.profiles (user_id, email, full_name, role_key)
select u.id, u.email, coalesce(u.raw_user_meta_data->>'full_name', split_part(u.email, '@', 1), ''),
       case when not exists (select 1 from public.profiles) then 'ADMIN' end
from auth.users u
on conflict (user_id) do nothing;

-- New accounts get a profile without a role. The very first account of a new installation is the administrator.
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (user_id, email, full_name, role_key)
  values (new.id, new.email, left(coalesce(new.raw_user_meta_data->>'full_name', split_part(new.email, '@', 1), ''), 120),
          case when not exists (select 1 from public.profiles) then 'ADMIN' end)
  on conflict (user_id) do nothing;
  return new;
end $$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- The single question every rule asks. security definer: reads the tables without going through their own rules.
create or replace function public.has_permission(p text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.profiles pr
    join public.role_permissions rp on rp.role_key = pr.role_key
    where pr.user_id = (select auth.uid()) and pr.is_active and rp.permission = p)
$$;

-- Nobody can lock everyone out: at least one active account must keep access.manage.
create or replace function public.guard_last_admin() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from public.profiles) and not exists (
    select 1 from public.profiles pr join public.role_permissions rp on rp.role_key = pr.role_key
    where pr.is_active and rp.permission = 'access.manage')
  then
    raise exception 'LAST_ADMIN' using errcode = 'P0001';
  end if;
  return null;
end $$;
drop trigger if exists guard_last_admin on public.role_permissions;
create trigger guard_last_admin after delete or update on public.role_permissions
  for each statement execute function public.guard_last_admin();
drop trigger if exists guard_last_admin on public.profiles;
create trigger guard_last_admin after delete or update on public.profiles
  for each statement execute function public.guard_last_admin();

/* ------------------------------------------------------------ Drivers */

create table if not exists public.drivers (
  id            uuid primary key default gen_random_uuid(),
  full_name     text not null check (length(trim(full_name)) between 1 and 120),
  phone         text check (length(phone) <= 40),
  supervisor_id uuid default auth.uid() references public.profiles(user_id),
  user_id       uuid unique references public.profiles(user_id),   -- optional account of the driver
  is_active     boolean not null default true,
  created_at    timestamptz not null default now()
);
create index if not exists drivers_supervisor_idx on public.drivers (supervisor_id);

create or replace function public.current_driver_id() returns uuid
language sql stable security definer set search_path = '' as $$
  select id from public.drivers where user_id = (select auth.uid())
$$;

-- Linking a driver to an account opens access to data: administrators only.
create or replace function public.guard_driver_account() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.user_id is distinct from (case when tg_op = 'UPDATE' then old.user_id end)
     and auth.uid() is not null and not public.has_permission('access.manage')
  then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;
  return new;
end $$;
drop trigger if exists guard_driver_account on public.drivers;
create trigger guard_driver_account before insert or update on public.drivers
  for each row execute function public.guard_driver_account();

/* ------------------------------------------------------------ Remittances */

-- Names are copied on purpose: the record must keep reading as it was signed.
create table if not exists public.remittances (
  id                uuid primary key,
  driver_id         uuid not null references public.drivers(id),
  driver_name       text not null,
  supervisor_id     uuid not null references public.profiles(user_id),
  supervisor_name   text not null,
  business_date     date not null,
  declared_amount   integer not null check (declared_amount > 0),
  handover_photo    text not null,
  signature         text not null,
  content_hash      text not null,
  signed_at         timestamptz not null,
  status            text not null default 'SENT' check (status in ('SENT', 'RECEIVED', 'CANCELLED')),
  treasurer_id      uuid references public.profiles(user_id),
  treasurer_name    text,
  received_amount   integer check (received_amount > 0),
  receipt_photo     text,
  comment           text,
  received_at       timestamptz,
  cancelled_by      uuid references public.profiles(user_id),
  cancelled_by_name text,
  cancel_reason     text,
  cancelled_at      timestamptz,
  constraint two_people check (treasurer_id is null or treasurer_id <> supervisor_id),
  constraint received_is_complete check (status <> 'RECEIVED' or
    (treasurer_id is not null and received_amount is not null and receipt_photo is not null and received_at is not null)),
  constraint discrepancy_is_explained check (status <> 'RECEIVED' or received_amount = declared_amount
    or length(trim(coalesce(comment, ''))) > 0),
  constraint cancelled_is_complete check (status <> 'CANCELLED' or
    (cancelled_by is not null and cancelled_at is not null and length(trim(coalesce(cancel_reason, ''))) > 0))
);
create index if not exists remittances_signed_idx on public.remittances (signed_at desc);
create index if not exists remittances_status_idx on public.remittances (status, signed_at desc);
create index if not exists remittances_supervisor_idx on public.remittances (supervisor_id, signed_at desc);
create index if not exists remittances_driver_idx on public.remittances (driver_id, signed_at desc);

create table if not exists public.remittance_events (
  id            bigint generated always as identity primary key,
  remittance_id uuid not null references public.remittances(id),
  actor_id      uuid not null,
  actor_name    text not null,
  from_status   text,
  to_status     text not null,
  occurred_at   timestamptz not null default now()
);
create index if not exists remittance_events_idx on public.remittance_events (remittance_id, id);

-- Safety net behind the use cases: applies to every role, the server function included.
create or replace function public.guard_remittance() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'DELETE' then
    raise exception 'REMITTANCE_IS_IMMUTABLE';
  end if;
  if tg_op = 'INSERT' then
    if new.status <> 'SENT' then raise exception 'INVALID_TRANSITION'; end if;
    return new;
  end if;
  if old.status <> 'SENT' or new.status not in ('RECEIVED', 'CANCELLED') then
    raise exception 'INVALID_TRANSITION';
  end if;
  if (new.id, new.driver_id, new.driver_name, new.supervisor_id, new.supervisor_name, new.business_date,
      new.declared_amount, new.handover_photo, new.signature, new.content_hash, new.signed_at)
     is distinct from
     (old.id, old.driver_id, old.driver_name, old.supervisor_id, old.supervisor_name, old.business_date,
      old.declared_amount, old.handover_photo, old.signature, old.content_hash, old.signed_at)
  then
    raise exception 'REMITTANCE_IS_IMMUTABLE';
  end if;
  return new;
end $$;
drop trigger if exists guard_remittance on public.remittances;
create trigger guard_remittance before insert or update or delete on public.remittances
  for each row execute function public.guard_remittance();

-- Same transaction as the change itself: a change without its trace cannot exist.
create or replace function public.log_remittance_event() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.remittance_events (remittance_id, actor_id, actor_name, from_status, to_status)
  values (new.id,
    case new.status when 'SENT' then new.supervisor_id when 'RECEIVED' then new.treasurer_id else new.cancelled_by end,
    coalesce(case new.status when 'SENT' then new.supervisor_name when 'RECEIVED' then new.treasurer_name else new.cancelled_by_name end, ''),
    case when tg_op = 'UPDATE' then old.status end, new.status);
  return null;
end $$;
drop trigger if exists log_remittance_event on public.remittances;
create trigger log_remittance_event after insert or update on public.remittances
  for each row execute function public.log_remittance_event();

create or replace function public.guard_event() returns trigger
language plpgsql set search_path = '' as $$
begin
  raise exception 'EVENT_IS_IMMUTABLE';
end $$;
drop trigger if exists guard_event on public.remittance_events;
create trigger guard_event before update or delete on public.remittance_events
  for each row execute function public.guard_event();

/* ------------------------------------------------------------ Incidents */

create table if not exists public.incidents (
  id               uuid primary key default gen_random_uuid(),
  reporter_id      uuid not null default auth.uid() references public.profiles(user_id),
  reporter_name    text not null default '',
  supervisor_id    uuid references public.profiles(user_id),
  vehicle_id       uuid references public.vehicles(id) on delete set null,
  plate            text,
  kind             text not null check (kind in ('BREAKDOWN', 'ACCIDENT', 'DAMAGE', 'OTHER')),
  description      text not null check (length(trim(description)) between 1 and 2000),
  photos           text[] not null default '{}' check (cardinality(photos) <= 4),
  status           text not null default 'OPEN' check (status in ('OPEN', 'RESOLVED')),
  resolution       text check (length(resolution) <= 2000),
  resolved_by_name text,
  resolved_at      timestamptz,
  created_at       timestamptz not null default now(),
  constraint resolved_is_explained check (status <> 'RESOLVED' or length(trim(coalesce(resolution, ''))) > 0)
);
create index if not exists incidents_created_idx on public.incidents (created_at desc);

-- Who, for whom and when are filled in by the database, never by the phone.
create or replace function public.stamp_incident() returns trigger
language plpgsql security definer set search_path = '' as $$
declare me text := (select full_name from public.profiles where user_id = auth.uid());
begin
  if tg_op = 'INSERT' then
    new.reporter_id := auth.uid();
    new.reporter_name := coalesce(me, '');
    new.supervisor_id := (select supervisor_id from public.drivers where user_id = auth.uid());
    new.plate := (select plate from public.vehicles where id = new.vehicle_id);
    new.created_at := now();
    new.status := 'OPEN';
    new.resolution := null; new.resolved_by_name := null; new.resolved_at := null;
  elsif new.status is distinct from old.status then
    if old.status = 'RESOLVED' then raise exception 'INCIDENT_IS_CLOSED'; end if;
    new.resolved_by_name := coalesce(me, '');
    new.resolved_at := now();
  end if;
  return new;
end $$;
drop trigger if exists stamp_incident on public.incidents;
create trigger stamp_incident before insert or update on public.incidents
  for each row execute function public.stamp_incident();

/* ------------------------------------------------------------ Error log */

create table if not exists public.error_logs (
  id          uuid primary key default gen_random_uuid(),
  created_at  timestamptz not null default now(),
  source      text not null check (source in ('client', 'server')),
  code        text not null check (length(code) <= 80),
  message     text not null check (length(message) <= 2000),
  stack       text check (length(stack) <= 8000),
  route       text check (length(route) <= 300),
  context     jsonb not null default '{}' check (length(context::text) <= 4000),
  app_version text check (length(app_version) <= 40),
  user_agent  text check (length(user_agent) <= 400),
  request_id  text check (length(request_id) <= 60),
  user_id     uuid default auth.uid(),
  resolved_at timestamptz
);
create index if not exists error_logs_created_idx on public.error_logs (created_at desc);

-- Errors older than 90 days go away by themselves, so the log cannot fill the free database.
create or replace function public.trim_error_logs() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if random() < 0.02 then
    delete from public.error_logs where created_at < now() - interval '90 days';
  end if;
  return null;
end $$;
drop trigger if exists trim_error_logs on public.error_logs;
create trigger trim_error_logs after insert on public.error_logs
  for each statement execute function public.trim_error_logs();

/* ------------------------------------------------------------ Grants: least privilege */

revoke all on public.permissions, public.roles, public.role_permissions, public.profiles, public.drivers,
  public.remittances, public.remittance_events, public.incidents, public.error_logs from anon, authenticated;

grant select on public.permissions, public.roles, public.role_permissions, public.profiles, public.drivers,
  public.remittances, public.remittance_events, public.incidents, public.error_logs to authenticated;
grant insert, delete on public.roles, public.role_permissions to authenticated;
grant update (label) on public.roles to authenticated;
grant update (full_name, role_key, is_active) on public.profiles to authenticated;
grant insert, update on public.drivers to authenticated;
grant insert (id, vehicle_id, kind, description, photos) on public.incidents to authenticated;
grant update (status, resolution) on public.incidents to authenticated;
grant insert (id, source, code, message, stack, route, context, app_version, user_agent, request_id) on public.error_logs to authenticated;
grant update (resolved_at) on public.error_logs to authenticated;

-- Everything the API roles need is granted here, table by table. New Supabase projects grant nothing by
-- default: a forgotten line is what produces "permission denied for table ..." (code 42501).
grant usage on schema public to anon, authenticated, service_role;
-- Version 1 tables: same rights as schema.sql, repeated in case an older copy of it was used.
grant select, insert, update, delete on public.vehicles, public.inspections to authenticated;
-- The server function. Having the right to delete is not enough to delete a remittance: see guard_remittance.
grant select, insert, update, delete on public.vehicles, public.inspections, public.permissions, public.roles,
  public.role_permissions, public.profiles, public.drivers, public.remittances, public.remittance_events,
  public.incidents, public.error_logs to service_role;
grant usage, select on all sequences in schema public to service_role;

revoke execute on function public.has_permission(text), public.current_driver_id() from public, anon;
grant execute on function public.has_permission(text), public.current_driver_id() to authenticated, service_role;

-- Self-check: stops here, with the name of what is missing, rather than failing later in the app.
do $$
declare t text; missing text[] := '{}';
begin
  foreach t in array array['vehicles', 'inspections', 'permissions', 'roles', 'role_permissions', 'profiles', 'drivers',
    'remittances', 'remittance_events', 'incidents', 'error_logs'] loop
    if not has_table_privilege('authenticated', 'public.' || t, 'select') then missing := missing || ('authenticated: select on ' || t); end if;
    if not has_table_privilege('service_role', 'public.' || t, 'select, insert, update, delete') then missing := missing || ('service_role: ' || t); end if;
  end loop;
  foreach t in array array['vehicles', 'inspections', 'roles', 'role_permissions', 'drivers', 'incidents', 'error_logs'] loop
    if not has_any_column_privilege('authenticated', 'public.' || t, 'insert') then missing := missing || ('authenticated: insert on ' || t); end if;
  end loop;
  foreach t in array array['profiles', 'drivers', 'incidents', 'error_logs'] loop
    if not has_any_column_privilege('authenticated', 'public.' || t, 'update') then missing := missing || ('authenticated: update on ' || t); end if;
  end loop;
  if not has_function_privilege('authenticated', 'public.has_permission(text)', 'execute') then missing := missing || 'authenticated: has_permission()'::text; end if;
  if cardinality(missing) > 0 then raise exception 'Missing privileges: %', array_to_string(missing, ', '); end if;
end $$;

/* ------------------------------------------------------------ Row level security */

alter table public.permissions       enable row level security;
alter table public.roles             enable row level security;
alter table public.role_permissions  enable row level security;
alter table public.profiles          enable row level security;
alter table public.drivers           enable row level security;
alter table public.remittances       enable row level security;
alter table public.remittance_events enable row level security;
alter table public.incidents         enable row level security;
alter table public.error_logs        enable row level security;

drop policy if exists "read" on public.permissions;
create policy "read" on public.permissions for select to authenticated using (true);
drop policy if exists "read" on public.roles;
create policy "read" on public.roles for select to authenticated using (true);
drop policy if exists "create" on public.roles;
create policy "create" on public.roles for insert to authenticated
  with check ((select public.has_permission('access.manage')) and not is_system);
drop policy if exists "rename" on public.roles;
create policy "rename" on public.roles for update to authenticated
  using ((select public.has_permission('access.manage'))) with check (true);
drop policy if exists "delete" on public.roles;
create policy "delete" on public.roles for delete to authenticated
  using ((select public.has_permission('access.manage')) and not is_system);

drop policy if exists "read" on public.role_permissions;
create policy "read" on public.role_permissions for select to authenticated using (true);
drop policy if exists "grant" on public.role_permissions;
create policy "grant" on public.role_permissions for insert to authenticated
  with check ((select public.has_permission('access.manage')));
drop policy if exists "revoke" on public.role_permissions;
create policy "revoke" on public.role_permissions for delete to authenticated
  using ((select public.has_permission('access.manage')));

drop policy if exists "read" on public.profiles;
create policy "read" on public.profiles for select to authenticated
  using (user_id = (select auth.uid()) or (select public.has_permission('access.manage')));
drop policy if exists "manage" on public.profiles;
create policy "manage" on public.profiles for update to authenticated
  using ((select public.has_permission('access.manage'))) with check (true);

drop policy if exists "read" on public.drivers;
create policy "read" on public.drivers for select to authenticated
  using (user_id = (select auth.uid())
    or (supervisor_id = (select auth.uid()) and (select public.has_permission('driver.manage')))
    or (select public.has_permission('driver.manage.all'))
    or (supervisor_id is null and (select public.has_permission('remittance.send')))
    or (supervisor_id = (select auth.uid()) and (select public.has_permission('remittance.send'))));
drop policy if exists "create" on public.drivers;
create policy "create" on public.drivers for insert to authenticated
  with check ((supervisor_id = (select auth.uid()) and (select public.has_permission('driver.manage')))
    or (select public.has_permission('driver.manage.all')));
drop policy if exists "update" on public.drivers;
create policy "update" on public.drivers for update to authenticated
  using ((supervisor_id = (select auth.uid()) and (select public.has_permission('driver.manage')))
    or (select public.has_permission('driver.manage.all')))
  with check ((supervisor_id = (select auth.uid()) and (select public.has_permission('driver.manage')))
    or (select public.has_permission('driver.manage.all')));

-- No insert, update or delete rule: writing goes through the server function only.
drop policy if exists "read" on public.remittances;
create policy "read" on public.remittances for select to authenticated
  using ((select public.has_permission('remittance.read.all'))
    or ((select public.has_permission('remittance.read.own'))
      and (supervisor_id = (select auth.uid()) or treasurer_id = (select auth.uid())
        or driver_id = (select public.current_driver_id()))));
drop policy if exists "read" on public.remittance_events;
create policy "read" on public.remittance_events for select to authenticated
  using ((select public.has_permission('event.read')));

drop policy if exists "read" on public.incidents;
create policy "read" on public.incidents for select to authenticated
  using ((select public.has_permission('incident.read.all'))
    or (reporter_id = (select auth.uid()) and (select public.has_permission('incident.report')))
    or (supervisor_id = (select auth.uid()) and (select public.has_permission('incident.handle'))));
drop policy if exists "report" on public.incidents;
create policy "report" on public.incidents for insert to authenticated
  with check (reporter_id = (select auth.uid()) and (select public.has_permission('incident.report')));
drop policy if exists "handle" on public.incidents;
create policy "handle" on public.incidents for update to authenticated
  using ((select public.has_permission('incident.handle'))
    and (supervisor_id = (select auth.uid()) or reporter_id = (select auth.uid()) or (select public.has_permission('incident.read.all'))))
  with check (true);

drop policy if exists "report" on public.error_logs;
create policy "report" on public.error_logs for insert to authenticated
  with check (user_id = (select auth.uid()) and source = 'client');
drop policy if exists "read" on public.error_logs;
create policy "read" on public.error_logs for select to authenticated
  using ((select public.has_permission('error.read')));
drop policy if exists "resolve" on public.error_logs;
create policy "resolve" on public.error_logs for update to authenticated
  using ((select public.has_permission('error.read'))) with check (true);

/* ------------------------------------------------------------ Existing tables: now follow the permissions */

drop policy if exists "equipe vehicles" on public.vehicles;
drop policy if exists "read" on public.vehicles;
create policy "read" on public.vehicles for select to authenticated using ((select public.has_permission('vehicle.read')));
drop policy if exists "manage" on public.vehicles;
create policy "manage" on public.vehicles for all to authenticated
  using ((select public.has_permission('vehicle.manage'))) with check ((select public.has_permission('vehicle.manage')));

drop policy if exists "equipe inspections" on public.inspections;
drop policy if exists "read" on public.inspections;
create policy "read" on public.inspections for select to authenticated using ((select public.has_permission('inspection.read')));
drop policy if exists "create" on public.inspections;
create policy "create" on public.inspections for insert to authenticated with check ((select public.has_permission('inspection.create')));
drop policy if exists "delete" on public.inspections;
create policy "delete" on public.inspections for delete to authenticated using ((select public.has_permission('inspection.delete')));

drop policy if exists "equipe photos lecture" on storage.objects;
create policy "equipe photos lecture" on storage.objects for select to authenticated
  using (bucket_id = 'photos' and (select public.has_permission('inspection.read')));
drop policy if exists "equipe photos ajout" on storage.objects;
create policy "equipe photos ajout" on storage.objects for insert to authenticated
  with check (bucket_id = 'photos' and (select public.has_permission('inspection.create')));
drop policy if exists "equipe photos suppression" on storage.objects;
create policy "equipe photos suppression" on storage.objects for delete to authenticated
  using (bucket_id = 'photos' and ((select public.has_permission('inspection.delete')) or (select public.has_permission('vehicle.manage'))));

/* ------------------------------------------------------------ Private files */

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('remittances', 'remittances', false, 5242880, array['image/jpeg', 'image/png']),
  ('incidents', 'incidents', false, 5242880, array['image/jpeg', 'image/png'])
on conflict (id) do nothing;

-- Read-only for users: whoever can see the remittance can see its photos. Files are written by the server function.
drop policy if exists "remittance evidence read" on storage.objects;
create policy "remittance evidence read" on storage.objects for select to authenticated
  using (bucket_id = 'remittances' and exists (
    select 1 from public.remittances r where r.id::text = (storage.foldername(name))[1]));

-- Path: <account id>/<incident id>/<file>
drop policy if exists "incident photos read" on storage.objects;
create policy "incident photos read" on storage.objects for select to authenticated
  using (bucket_id = 'incidents' and ((storage.foldername(name))[1] = (select auth.uid())::text or exists (
    select 1 from public.incidents i where i.id::text = (storage.foldername(name))[2])));
drop policy if exists "incident photos add" on storage.objects;
create policy "incident photos add" on storage.objects for insert to authenticated
  with check (bucket_id = 'incidents' and (storage.foldername(name))[1] = (select auth.uid())::text
    and (select public.has_permission('incident.report')));

commit;
notify pgrst, 'reload schema';
