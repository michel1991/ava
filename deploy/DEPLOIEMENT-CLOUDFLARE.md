# Mettre en production : Cloudflare Workers et Supabase

Un Worker Cloudflare sert le site (adresse en `.workers.dev`). Supabase en ligne garde les comptes, les données, les photos et exécute la fonction serveur.
L'ordre compte : **base, puis fonction, puis site**. La version 1 en ligne continue de fonctionner à chaque étape.

## Livraison automatique

Une fois les réglages ci-dessous faits, GitHub Actions remplace les étapes 2 et 3. **L'étape 1 (la base) reste manuelle.**

1. Commencez chaque message de commit par `fix:` (2.0.2), `feat:` (2.1.0) ou `feat!:` (3.0.0). `docs:`, `ci:`, `chore:` ne créent pas de version.
   Toutes les règles : [CONTRIBUTING.md](../CONTRIBUTING.md).
2. Une pull request de version s'ouvre et se met à jour toute seule, avec le numéro et la liste des changements.
3. Si un fichier `.sql` a changé, exécutez-le d'abord dans Supabase (étape 1).
4. Fusionnez cette pull request : l'étiquette est créée, puis la fonction et le site sont déployés. Si la fonction ne répond pas
   dans la bonne version, le site n'est pas modifié.

Pour remettre une ancienne version : **Actions > Mise en production > Run workflow**, avec son étiquette. Seules les versions
créées par cette chaîne sont possibles, et la base ne revient pas en arrière.

En cas d'échec, et pour savoir ce que fait chaque workflow : [WORKFLOWS.md](WORKFLOWS.md).

Réglages, dans **Settings > Environments > production** du dépôt :

| Type | Nom | Valeur |
|---|---|---|
| Secret | `SUPABASE_ACCESS_TOKEN` | Supabase > Account > Access Tokens |
| Secret | `CLOUDFLARE_API_TOKEN` | Jeton Cloudflare limité à **Account / Workers Scripts / Edit**, sur ce seul compte |
| Secret | `CLOUDFLARE_ACCOUNT_ID` | Identifiant du compte Cloudflare |
| Variable | `SUPABASE_PROJECT_REF` | La référence du projet |
| Variable | `SUPABASE_ANON_KEY` | Clé anon ou publishable, jamais `service_role` ou `secret` |
| Variable | `CLOUDFLARE_PAGES_PROJECT` | Nom exact du Worker, par exemple `ava`. Un nom inconnu crée un nouveau Worker. La variable garde son ancien nom |
| Variable facultative | `REMITTANCES_ENABLED` | `false` pour revenir aux écrans de la version 1 |
| Variable facultative | `TASKS_REFRESH_MINUTES` | Minutes entre deux mises à jour de « À faire » à l'écran : 5 par défaut, `0` pour seulement à l'ouverture et au retour sur l'appli |

Si le Worker est relié au dépôt dans Cloudflare (**Settings > Build**), déconnectez-le : sinon Cloudflare publie aussi chaque envoi sur `main`.

Cochez aussi **Settings > Actions > General > Allow GitHub Actions to create and approve pull requests**.

## 1. La base

1. **Faites une sauvegarde.** Dans Supabase, bouton **Connect** : copiez l'adresse « Session pooler », puis
   `pg_dump "<adresse>" -Fc -f avant-v2.dump`.
2. **SQL Editor > New query**. Nouveau projet : exécutez d'abord `supabase/schema.sql`. Projet déjà utilisé en version 1 : **ne le relancez pas**.
3. Exécutez `supabase/remittances.sql`. Il s'applique en entier ou pas du tout. S'il manque un droit, il s'arrête en le nommant.
4. Exécutez ensuite les fichiers de `supabase/updates/`, dans l'ordre de leur nom. Pour une mise à jour, seuls les nouveaux sont nécessaires :
   ici, personne ne les exécute à votre place. Ils ajoutent sans supprimer ([règles](../supabase/updates/LISEZMOI.md)).

Vos comptes existants deviennent administrateurs, pour que personne ne perde d'accès. Donnez ensuite à chacun son rôle dans
**Admin > Comptes**. Sur un projet neuf, créez votre compte dans **Authentication > Users** : le premier est administrateur.

Gardez **Allow new users to sign up** désactivé (Authentication > Sign In / Providers).

## 2. La fonction serveur

```bash
npx supabase login
npx supabase functions deploy api --use-api --project-ref <reference-du-projet>
```

La référence est dans l'adresse du projet : `https://<reference>.supabase.co`. Aucun secret à saisir, Supabase les fournit.

Sans terminal : **Edge Functions > Deploy a new function > Via Editor**, nommez-la `api`, collez le contenu de
`dist-functions/dashboard/index.js` (environ 1 200 lignes, seulement le code de l'application), déployez, puis désactivez la vérification JWT dans les réglages de la fonction
(la fonction vérifie elle-même le compte).

Contrôle : `https://<reference>.supabase.co/functions/v1/api/health` doit répondre `"ok":true,"version":"2.1.2"`. <!-- x-release-please-version -->

## 3. Le site

1. Dans le site compilé (`site-cloudflare-v2.1.2.zip` décompressé, ou `npm run build` puis `dist/`), remplissez `config.js` : <!-- x-release-please-version -->
   ```js
   window.APP_CONFIG = {
     SUPABASE_URL: 'https://<reference>.supabase.co',
     SUPABASE_ANON_KEY: '<clé anon ou publishable>',
     ENVIRONMENT: 'production',
     FEATURES: { remittances: true },
   }
   ```
   Cette clé est publique par nature. N'y mettez **jamais** la clé `service_role` ou `secret`.
2. Connectez-vous avec `npx wrangler login`, puis envoyez un aperçu : vous testez la nouvelle version à une adresse à part,
   pendant que vos utilisateurs gardent l'ancienne. Attention, l'aperçu utilise la vraie base : ce que vous y saisissez est réel.
   ```bash
   npx wrangler versions upload --name <worker> --assets dist --compatibility-date 2026-12-01 --keep-vars --preview-alias essai
   ```
   L'adresse s'affiche à la fin, si les **Preview URLs** sont activées dans les réglages du Worker.
3. Si tout va bien, publiez :
   ```bash
   npx wrangler deploy --name <worker> --assets dist --compatibility-date 2026-12-01 --keep-vars --autoconfig=false
   ```

Pour les notifications sur téléphone, facultatives : [NOTIFICATIONS.md](NOTIFICATIONS.md).

## 4. Revenir en arrière

| Problème | Action | Effet |
|---|---|---|
| Le nouveau module gêne | `remittances: false` dans `config.js`, puis nouveau déploiement | Écrans de la version 1 |
| Le site ne va pas | Worker > **Deployments** > menu à trois points d'une ancienne version > **Rollback** | Le site précédent revient tout de suite, `config.js` compris |
| Les règles d'accès gênent | Exécutez `supabase/remittances.rollback.sql` dans SQL Editor | Règles de la version 1. Aucune donnée supprimée, réversible avec `remittances.sql` |

La version 1 du site fonctionne sur la base de la version 2 : dans la plupart des cas, la deuxième ligne suffit.

## 5. Voir les erreurs

**Admin > Erreurs** réunit les erreurs des téléphones et de la fonction serveur. Les journaux complets de la fonction sont dans
Supabase, **Edge Functions > api > Logs**. L'identifiant `requestId` d'une erreur permet de la retrouver.
