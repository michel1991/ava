# 0011. Les noms de la base dans un seul fichier, sans ORM

- **Date** : 2027-01-01
- **Statut** : Acceptée

## Problème

Les noms des tables et des colonnes étaient écrits dans de nombreux fichiers. En renommer une obligeait à les modifier tous, et un oubli cassait l'application.

## Décision

- `schema.js` est le seul fichier JavaScript qui connaît ces noms. Le code écrit `fullName`, la colonne s'appelle `full_name`.
- Toutes les requêtes passent par `database.js`.
- Un test compare ces noms au SQL, et signale un nom inconnu avec son fichier et sa ligne.
- On reste léger : une seule traduction commune, pas un fichier par table.

## Solutions écartées

| Solution | Pourquoi non |
|---|---|
| Un ORM (Prisma, Drizzle) | Il lui faut une [connexion directe à la base](https://supabase.com/docs/guides/database/connecting-to-postgres), donc un serveur. L'application lit depuis le navigateur |
| Les [types générés](https://supabase.com/docs/guides/api/rest/generating-types) par Supabase, seuls | Ils montrent les fichiers à corriger, mais il faut quand même tous les modifier. Ils servent surtout en TypeScript |
| Des constantes comme `COLUMNS.FULL_NAME` dans les écrans | Les écrans dépendraient toujours de la base |

## Conséquences

- Renommer une colonne demande un script SQL et une ligne dans `schema.js`. Les écrans ne changent pas.
- Les fonctions et les règles des fichiers SQL contiennent aussi ces noms : elles se corrigent dans le même script.
- Les données du mode démo gardent leurs propres noms de tables.

## Où dans le code

`src/modules/shared/schema.js`, `src/modules/shared/database.js`, `tests/database.test.js`.
Mode d'emploi : [README](../../README.md#noms-des-tables-et-des-colonnes)
