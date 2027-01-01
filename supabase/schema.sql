-- Contrôle véhicule : à coller une seule fois dans Supabase > SQL Editor > New query > Run.
-- Modèle de sécurité volontairement simple : toute personne connectée (vous et votre
-- collaborateur) voit et modifie les mêmes données. Personne d'autre ne peut se connecter,
-- car les inscriptions publiques sont désactivées (voir README).

begin;

-- Relancé après remittances.sql, ce script rouvrirait les véhicules et les contrôles à tous les comptes connectés.
do $$
begin
  if to_regclass('public.role_permissions') is not null then
    raise exception 'La version 2 est déjà installée : ne relancez pas schema.sql. Rien n''a été modifié.';
  end if;
end $$;

create table if not exists public.vehicles (
  id          uuid primary key default gen_random_uuid(),
  plate       text not null,
  model       text,
  color       text,
  created_at  timestamptz not null default now(),
  created_by  uuid default auth.uid()
);

create table if not exists public.inspections (
  id           uuid primary key default gen_random_uuid(),
  vehicle_id   uuid not null references public.vehicles(id) on delete cascade,
  created_at   timestamptz not null default now(),
  created_by   uuid default auth.uid(),
  author       text,                          -- e-mail de la personne qui a fait le contrôle
  km           integer,
  driver       text,                          -- chauffeur / locataire
  note         text,
  photos       jsonb not null default '{}',   -- { "avant": "chemin/dans/le/stockage.jpg", ... }
  detections   jsonb not null default '{}',   -- { "avant": [ {label, score, box, isNew} ], ... }
  new_count    integer not null default 0     -- nombre de nouveaux dégâts détectés
);
create index if not exists inspections_vehicle_idx on public.inspections (vehicle_id, created_at desc);

-- Droit d'accès aux tables pour les personnes connectées. Les nouveaux projets Supabase
-- ne le donnent plus automatiquement : sans lui, l'appli reçoit « permission denied » (code 42501).
-- Les règles RLS ci-dessous décident ensuite quelles lignes sont visibles.
grant select, insert, update, delete
  on public.vehicles, public.inspections
  to authenticated;

alter table public.vehicles    enable row level security;
alter table public.inspections enable row level security;

drop policy if exists "equipe vehicles" on public.vehicles;
create policy "equipe vehicles" on public.vehicles
  for all to authenticated using (true) with check (true);

drop policy if exists "equipe inspections" on public.inspections;
create policy "equipe inspections" on public.inspections
  for all to authenticated using (true) with check (true);

-- Stockage des photos : un dossier privé, lisible seulement par les personnes connectées.
insert into storage.buckets (id, name, public)
values ('photos', 'photos', false)
on conflict (id) do nothing;

drop policy if exists "equipe photos lecture" on storage.objects;
create policy "equipe photos lecture" on storage.objects
  for select to authenticated using (bucket_id = 'photos');

drop policy if exists "equipe photos ajout" on storage.objects;
create policy "equipe photos ajout" on storage.objects
  for insert to authenticated with check (bucket_id = 'photos');

drop policy if exists "equipe photos suppression" on storage.objects;
create policy "equipe photos suppression" on storage.objects
  for delete to authenticated using (bucket_id = 'photos');

commit;
