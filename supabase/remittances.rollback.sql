-- Back to the version 1 rules, if version 2 misbehaves in the database.
-- Nothing is deleted: remittances, drivers, incidents and roles stay in place, and
-- running remittances.sql again brings version 2 back with its data.
--
-- Most problems do not need this file: hide the new screens (FEATURES.remittances = false in
-- config.js) or put version 1 of the site back. Version 1 also works on the version 2 database.
begin;

-- Version 1 had no roles: any signed-in account could do anything. Accounts created since then for
-- treasurers and drivers must not inherit that, so only those allowed to run inspections get it back.
create or replace function public.is_v1_member() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.profiles pr join public.role_permissions rp on rp.role_key = pr.role_key
    where pr.user_id = (select auth.uid()) and pr.is_active and rp.permission = 'inspection.create')
$$;
revoke execute on function public.is_v1_member() from public, anon;
grant execute on function public.is_v1_member() to authenticated;

drop trigger if exists on_auth_user_created on auth.users;

drop policy if exists "read" on public.vehicles;
drop policy if exists "manage" on public.vehicles;
drop policy if exists "equipe vehicles" on public.vehicles;
create policy "equipe vehicles" on public.vehicles for all to authenticated
  using ((select public.is_v1_member())) with check ((select public.is_v1_member()));

drop policy if exists "read" on public.inspections;
drop policy if exists "create" on public.inspections;
drop policy if exists "delete" on public.inspections;
drop policy if exists "equipe inspections" on public.inspections;
create policy "equipe inspections" on public.inspections for all to authenticated
  using ((select public.is_v1_member())) with check ((select public.is_v1_member()));

drop policy if exists "equipe photos lecture" on storage.objects;
create policy "equipe photos lecture" on storage.objects for select to authenticated
  using (bucket_id = 'photos' and (select public.is_v1_member()));
drop policy if exists "equipe photos ajout" on storage.objects;
create policy "equipe photos ajout" on storage.objects for insert to authenticated
  with check (bucket_id = 'photos' and (select public.is_v1_member()));
drop policy if exists "equipe photos suppression" on storage.objects;
create policy "equipe photos suppression" on storage.objects for delete to authenticated
  using (bucket_id = 'photos' and (select public.is_v1_member()));

commit;
notify pgrst, 'reload schema';
