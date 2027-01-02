-- Several people can move an incident forward: one says "I am on it", everyone adds notes, any of them resolves it.
-- "In progress" is not a new status: an open incident that someone has taken. A site or a phone that does not know it still shows "open".

-- Once only, when this file is installed: the driver and the treasurer can now handle incidents.
-- Running it again changes nothing: afterwards, the boxes ticked in Admin decide. Has to stay before "create table".
do $$
begin
  if to_regclass('public.incident_events') is null then
    insert into public.role_permissions (role_key, permission)
    select r.key, p.permission
      from (values ('DRIVER', 'incident.handle'), ('TREASURER', 'incident.handle'), ('TREASURER', 'incident.read.all')) as p (role_key, permission)
      join public.roles r on r.key = p.role_key
    on conflict do nothing;
  end if;
end $$;

alter table public.incidents add column if not exists handler_id uuid references public.profiles(user_id);
alter table public.incidents add column if not exists handler_name text;
alter table public.incidents add column if not exists handled_at timestamptz;

-- The history: who took the incident, and notes. A note always has a text; an amount and a photo as proof are optional.
-- Nobody edits or deletes a line: a mistake is corrected by another note. A resolved incident still takes notes: a refund can come later.
create table if not exists public.incident_events (
  id          uuid primary key default gen_random_uuid(),
  incident_id uuid not null references public.incidents(id) on delete cascade,
  kind        text not null default 'NOTE',
  body        text,
  amount      integer,                         -- in FCFA
  to_refund   boolean not null default false,  -- the author paid this amount and asks for it back
  photo       text,
  author_id   uuid references public.profiles(user_id),
  author_name text not null default '',
  created_at  timestamptz not null default now(),
  constraint incident_events_kind check (kind in ('NOTE', 'TAKEN')),
  constraint note_is_written check (kind <> 'NOTE' or length(trim(coalesce(body, ''))) > 0),
  constraint note_length check (length(body) <= 2000),
  constraint refund_has_amount check (not to_refund or amount is not null),
  constraint amount_is_positive check (amount > 0),
  constraint photo_of_the_author check (photo like author_id::text || '/' || incident_id::text || '/%')
);
create index if not exists incident_events_incident_idx on public.incident_events (incident_id, created_at);

-- Replaces the function of remittances.sql; its trigger stays in place.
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
    new.handler_id := null; new.handler_name := null; new.handled_at := null;
    return new;
  end if;
  if old.status = 'RESOLVED' and (new.status, new.handler_id) is distinct from (old.status, old.handler_id) then
    raise exception 'INCIDENT_IS_CLOSED';
  end if;
  if new.status is distinct from old.status then
    new.resolved_by_name := coalesce(me, '');
    new.resolved_at := now();
  end if;
  if new.handler_id is distinct from old.handler_id then
    -- Whatever the phone sent: a person can only take an incident for themselves.
    new.handler_id := auth.uid();
    new.handler_name := coalesce(me, '');
    new.handled_at := now();
  end if;
  return new;
end $$;

create or replace function public.stamp_incident_event() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  new.author_id := auth.uid();
  new.author_name := coalesce((select full_name from public.profiles where user_id = auth.uid()), '');
  new.created_at := now();
  return new;
end $$;
drop trigger if exists stamp_incident_event on public.incident_events;
create trigger stamp_incident_event before insert on public.incident_events
  for each row execute function public.stamp_incident_event();

-- Same transaction as the change itself: nobody takes an incident without a trace.
create or replace function public.log_incident_taken() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.incident_events (incident_id, kind) values (new.id, 'TAKEN');
  return null;
end $$;
drop trigger if exists log_incident_taken on public.incidents;
create trigger log_incident_taken after update on public.incidents
  for each row when (new.status = 'OPEN' and new.handler_id is distinct from old.handler_id)
  execute function public.log_incident_taken();

grant update (handler_id) on public.incidents to authenticated;
revoke all on public.incident_events from anon, authenticated, service_role;
grant select on public.incident_events to authenticated, service_role;
grant insert (id, incident_id, body, amount, to_refund, photo) on public.incident_events to authenticated; -- never `kind`: only the database writes TAKEN

-- "exists" follows the read rule of the incidents: whoever sees the incident sees its history.
alter table public.incident_events enable row level security;
drop policy if exists "read" on public.incident_events;
create policy "read" on public.incident_events for select to authenticated
  using (exists (select 1 from public.incidents i where i.id = incident_id));
drop policy if exists "note" on public.incident_events;
create policy "note" on public.incident_events for insert to authenticated
  with check ((select public.has_permission('incident.handle')) and exists (select 1 from public.incidents i where i.id = incident_id));

-- The photo of a note goes in the same folder as those of the incident, and follows the same read rule.
-- Until now, only those who report an incident could add one: the treasurer could not. Replaces the rule of remittances.sql.
drop policy if exists "incident photos add" on storage.objects;
create policy "incident photos add" on storage.objects for insert to authenticated
  with check (bucket_id = 'incidents' and (storage.foldername(name))[1] = (select auth.uid())::text
    and ((select public.has_permission('incident.report')) or (select public.has_permission('incident.handle'))));

notify pgrst, 'reload schema';
