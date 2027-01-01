# Nouveaux scripts de la base

Déposez ici un fichier par changement de la base : `AAAA-MM-JJ-sujet.sql`, par exemple `2027-01-15-kilometrage.sql`.
Le nom donne l'ordre d'exécution.

- **Kubernetes** : le Job `migrate` exécute `remittances.sql`, puis tous les fichiers de ce dossier, à chaque lancement.
- **Supabase en ligne** : exécutez le nouveau fichier à la main dans **SQL Editor**, avant la mise en production.

Règles, vérifiées en partie par `npm test` :

1. **Le script peut être relancé** sans erreur et sans effet de plus : `if not exists`, `create or replace`, `on conflict do nothing`.
2. **Il ajoute, il ne supprime pas** : pas de `drop table`, `drop column`, `truncate` ni `delete from`.
3. **Ni `begin` ni `commit`** : `migrate` applique déjà chaque fichier en entier ou pas du tout.
4. Une nouvelle table est fermée par défaut : donnez ses droits (`grant`), activez `row level security` et écrivez ses règles.
5. Ajoutez la table ou la colonne dans `src/modules/shared/schema.js`. Ne modifiez plus un script déjà publié : ajoutez-en un autre.

```sql
-- 2027-01-15-kilometrage.sql : ajoute le kilométrage d'un véhicule
alter table public.vehicles add column if not exists mileage integer;
```

Marche à suivre complète : [deploy/EXPLOITATION-KUBERNETES.md](../../deploy/EXPLOITATION-KUBERNETES.md#2-ajouter-un-script-de-base-de-données).
