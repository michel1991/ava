-- "To refund" was only written down. Someone who sees every incident now marks the expense as settled, once, with an optional comment.
-- Settled also means refused: the comment says so. The note itself still cannot be edited.
-- After 20270102124040_incident_follow_up.sql, which removes the grant below if it runs again alone: run both, in order.

alter table public.incident_events add column if not exists settled_by uuid references public.profiles(user_id) check (settled_by is null or (to_refund and settled_by <> author_id));
alter table public.incident_events add column if not exists settled_by_name text;
alter table public.incident_events add column if not exists settled_at timestamptz;
alter table public.incident_events add column if not exists settled_comment text check (length(settled_comment) <= 1000);
create index if not exists incident_events_to_settle_idx on public.incident_events (created_at) where to_refund and settled_at is null;

-- The phone only sends the comment, even empty: the database writes who and when. Two people at the same time: the second one is refused.
create or replace function public.settle_expense() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if not old.to_refund then raise exception 'NOTHING_TO_SETTLE'; end if;
  if old.settled_at is not null then raise exception 'ALREADY_SETTLED'; end if;
  if auth.uid() is null then raise exception 'FORBIDDEN' using errcode = '42501'; end if;
  if old.author_id = auth.uid() then raise exception 'OWN_EXPENSE'; end if;
  new.settled_by := auth.uid();
  new.settled_by_name := coalesce((select full_name from public.profiles where user_id = auth.uid()), '');
  new.settled_at := now();
  new.settled_comment := nullif(trim(new.settled_comment), '');
  return new;
end $$;
drop trigger if exists settle_expense on public.incident_events;
create trigger settle_expense before update of settled_comment on public.incident_events
  for each row execute function public.settle_expense();

grant update (settled_comment) on public.incident_events to authenticated; -- nothing else: a note keeps reading as it was written

-- No new permission: handling every incident is what the treasurer and the administrator have, and the supervisor and the driver do not.
drop policy if exists "settle" on public.incident_events;
create policy "settle" on public.incident_events for update to authenticated
  using ((select public.has_permission('incident.handle')) and (select public.has_permission('incident.read.all')))
  with check (true);

notify pgrst, 'reload schema';
