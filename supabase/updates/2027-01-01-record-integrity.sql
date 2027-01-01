-- Inspections and resolved incidents can no longer be falsified from a phone.

-- Who and when are filled in by the database. Without a signed-in person (restoring a backup), the row is kept as it is.
create or replace function public.stamp_inspection() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is not null then
    new.created_at := now();
    new.created_by := auth.uid();
    new.author := (select email from public.profiles where user_id = auth.uid());
  end if;
  return new;
end $$;
drop trigger if exists stamp_inspection on public.inspections;
create trigger stamp_inspection before insert on public.inspections
  for each row execute function public.stamp_inspection();

-- The explanation is signed by the person who resolved the incident: nobody rewrites it afterwards.
create or replace function public.guard_resolved_incident() returns trigger
language plpgsql set search_path = '' as $$
begin
  raise exception 'INCIDENT_IS_CLOSED';
end $$;
drop trigger if exists guard_resolved_incident on public.incidents;
create trigger guard_resolved_incident before update on public.incidents
  for each row when (old.status = 'RESOLVED' and (new.status, new.resolution) is distinct from (old.status, old.resolution))
  execute function public.guard_resolved_incident();
