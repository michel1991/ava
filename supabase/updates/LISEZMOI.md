# Nouveaux scripts de la base

Déposez ici un fichier par changement de la base : `AAAAMMJJHHmmss_sujet.sql`, par exemple `20270115093000_kilometrage.sql`.
Le nom commence par la date et l'heure UTC : il donne l'ordre d'exécution ([règle](../../CONTRIBUTING.md#nommer-un-script-de-base-de-données)).

- **Kubernetes** : le Job `migrate` exécute `remittances.sql`, puis tous les fichiers de ce dossier, à chaque lancement.
- **Supabase en ligne** : exécutez le nouveau fichier à la main dans **SQL Editor**, avant la mise en production.

Règles, vérifiées en partie par `npm test` :

1. **Le script peut être relancé** sans erreur et sans effet de plus : `if not exists`, `create or replace`, `on conflict do nothing`.
2. **Il ajoute, il ne supprime pas** : pas de `drop table`, `drop column`, `truncate` ni `delete from`, sauf dans le corps d'une fonction.
3. **Ni `begin` ni `commit`** : `migrate` applique déjà chaque fichier en entier ou pas du tout.
4. Une nouvelle table est fermée par défaut : donnez ses droits (`grant`), activez `row level security` et écrivez ses règles.
5. Ajoutez la table ou la colonne dans `src/modules/shared/schema.js`. Ne modifiez plus un script déjà publié : ajoutez-en un autre.

```sql
-- 20270115093000_kilometrage.sql : ajoute le kilométrage d'un véhicule
alter table public.vehicles add column if not exists mileage integer;
```

## Suivre une table dans le journal

Si l'application peut supprimer les fiches d'une nouvelle table, ajoutez-la au journal (**Admin > Journal**) :

```sql
drop trigger if exists log_activity on public.trips;
create trigger log_activity after delete on public.trips
  for each row execute function public.log_activity('id', 'plate', 'destination');
```

Entre parenthèses : les colonnes à garder. Prenez juste de quoi reconnaître la fiche, sans donnée personnelle inutile. Pour suivre aussi
les ajouts et les modifications : `after insert or update or delete`. Son nom affiché se règle dans `src/modules/activity/ui/describe.js`.

Marche à suivre complète : [deploy/EXPLOITATION-KUBERNETES.md](../../deploy/EXPLOITATION-KUBERNETES.md#2-ajouter-un-script-de-base-de-données).
