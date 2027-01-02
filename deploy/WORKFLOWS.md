# Les workflows et la mise en ligne

Ce guide explique ce que fait GitHub Actions dans ce dépôt, et quoi faire quand une mise en ligne échoue.

| Vous êtes... | Lisez |
|---|---|
| Développeur | [De votre commit à la mise en ligne](#1-de-votre-commit-à-la-mise-en-ligne), [Ce que fait chaque fichier](#2-ce-que-fait-chaque-fichier), [Modifier un workflow](#7-modifier-un-workflow) |
| Chargé de la mise en ligne | [Publier une version](#3-publier-une-version), [Relancer après un échec](#4-relancer-après-un-échec), [Quand saisir l'étiquette](#quand-faut-il-saisir-létiquette-tag-), [Remettre une ancienne version](#5-remettre-une-ancienne-version) |

Ailleurs : écrire un commit dans [CONTRIBUTING.md](../CONTRIBUTING.md), première installation, secrets et variables dans
[DEPLOIEMENT-CLOUDFLARE.md](DEPLOIEMENT-CLOUDFLARE.md).

## 1. De votre commit à la mise en ligne

```mermaid
flowchart TD
  A["Pull request"] -->|Tests, Base de données et Messages de commit| B["Fusion sur main"]
  B -->|Version| C{"fix, perf, feat ou rupture ?"}
  C -->|non| D["Rien à publier : le code attend la version suivante"]
  C -->|oui| E["La pull request de version s'ouvre ou se met à jour"]
  E -->|"quelqu'un la fusionne"| F["Étiquette et release vX.Y.Z"]
  F -->|Mise en production| G["Fonction Supabase, puis site Cloudflare"]
```

Il y a donc **deux fusions** : celle de votre changement, qui ne met rien en ligne, puis celle de la pull request
`chore(main): release x.y.z`, qui met tout en ligne.
Les deux se font toujours avec **Squash and merge**.

### `main` est protégée

La règle [`protect-main`](https://github.com/michel1991/ava/rules) s'applique à tout le monde, administrateur compris :

- rien n'arrive sur `main` sans pull request : un `git push` direct est refusé ;
- la fusion est impossible tant que `test`, `commits` et `database` ne sont pas verts ;
- personne ne peut supprimer `main` ni réécrire son historique.

Aucune approbation n'est demandée, car GitHub ne permet pas d'approuver sa propre pull request.

### Pourquoi `deploy` est « skipped »

C'est normal. Le workflow **Version** se lance à chaque envoi sur `main`, mais son étape `deploy` ne s'exécute que si une version vient
d'être créée, donc seulement après la fusion de la pull request de version.

Ce n'est **pas** normal si vous venez de fusionner cette pull request : ouvrez le journal de l'étape `version`.

### Publier un changement qui ne crée pas de version

Un `refactor:`, `docs:`, `ci:` ou `build:` n'ouvre pas de pull request de version. Son code partira avec le prochain `fix:` ou `feat:` :
le plus simple est d'attendre.

S'il faut vraiment le publier tout de suite :

1. Ouvrez la pull request déjà fusionnée qui contient ce changement, et ajoutez ceci à la fin de sa description :
   ```
   BEGIN_COMMIT_OVERRIDE
   fix: met en ligne la centralisation des noms de la base
   END_COMMIT_OVERRIDE
   ```
2. Dans [Actions > Version](https://github.com/michel1991/ava/actions/workflows/release.yml), ouvrez la **dernière** exécution et cliquez sur **Re-run all jobs**.
3. La pull request de version s'ouvre : [publiez-la](#3-publier-une-version) comme d'habitude.

Ce texte remplace le message du commit pour Release Please ([documentation](https://github.com/googleapis/release-please#how-can-i-fix-release-notes)) et apparaît
dans `CHANGELOG.md` : décrivez ce qui est publié. Cela ne marche qu'avec **Squash and merge**. L'ancienne méthode, un commit vide envoyé sur `main`, est maintenant refusée.

## 2. Ce que fait chaque fichier

### Les workflows, dans `.github/workflows/`

| Fichier | Nom dans Actions | Quand | Ce qu'il fait |
|---|---|---|---|
| `ci.yml` | **Tests** | Chaque pull request, chaque envoi sur `main` | Installe, lance `npm test`, puis `npm run build`. Aucun secret, aucune mise en ligne |
| `database.yml` | **Base de données** | Chaque pull request. Le test complet ne tourne que si la base ou le serveur changent | Démarre un Supabase temporaire et vide, y installe la base et la fonction serveur, puis lance `npm run test:stack`. Aucun secret, jamais la production |
| `commits.yml` | **Messages de commit** | Chaque pull request, et quand son titre change | Vérifie le titre et les commits avec `scripts/check-commits.mjs` |
| `release.yml` | **Version** | Chaque envoi sur `main` | Tient à jour la pull request de version. Après sa fusion, crée l'étiquette et la release, puis appelle `deploy.yml` |
| `deploy.yml` | **Mise en production** | Appelé par `release.yml`, ou à la main avec **Run workflow** | Met en ligne une version qui **existe déjà** |

Une mise en ligne automatique apparaît dans **Version**, étape `deploy / deploy`. La page **Mise en production** ne montre que les lancements à la main.

### Les étapes de `deploy.yml`

Chaque étape bloque les suivantes si elle échoue. Une seule mise en production tourne à la fois.

| Étape | Rôle | Si elle échoue, en ligne il y a... |
|---|---|---|
| Vérifier les réglages | Aucun secret ni variable ne manque | L'ancienne version |
| Récupérer le code, vérifier le numéro | Le code de l'étiquette, et `package.json` porte le même numéro | L'ancienne version |
| `npm ci`, `npm test`, `npm run build` | Installe, teste et compile | L'ancienne version |
| Écrire la configuration du site | Crée `dist/config.js`. Refuse une clé secrète | L'ancienne version |
| Déployer la fonction Supabase | Envoie la fonction `api` | En général, l'ancienne version |
| Contrôler la fonction | Attend que `/health` réponde avec le bon numéro, environ une minute ou plus | L'ancien site, et peut-être la nouvelle fonction |
| Déployer le site Cloudflare | Envoie `dist/` sur le Worker | L'ancien site avec la **nouvelle** fonction |

**La base de données n'est jamais modifiée** : les fichiers `.sql` s'exécutent à la main, avant.

### Les fichiers utilisés par les workflows

| Fichier | Rôle | À modifier à la main ? |
|---|---|---|
| `release-please-config.json` | Types publiés dans `CHANGELOG.md`, fichiers où écrire le numéro | Oui, rarement |
| `.release-please-manifest.json` | Dernière version publiée | Non |
| `package.json`, `package-lock.json`, `src/version.js` | Numéro de version. `src/version.js` est celui qu'affichent le site et la fonction | Non, pas le numéro |
| `CHANGELOG.md` | Liste des changements par version | Non |
| `scripts/check-commits.mjs` | Règles des messages de commit | Oui, avec `tests/commits.test.js` |
| `scripts/write-config.mjs` | Écrit la configuration publique du site | Oui |

Le commentaire `x-release-please-version` marque les lignes où le numéro est remplacé, y compris dans `deploy/` : ne l'enlevez pas.

## 3. Publier une version

**Avant**

1. Ouvrez la [pull request de version](https://github.com/michel1991/ava/pulls) et lisez la liste des changements, surtout les `BREAKING CHANGE`.
2. Cherchez si un fichier SQL a changé depuis la version en ligne, ici 2.1.1 :
   ```bash
   git fetch origin --tags
   git diff --stat v2.1.1 origin/main -- 'supabase/*.sql'
   ```
   Si un fichier s'affiche, faites une sauvegarde puis exécutez-le dans Supabase : [étape 1 du guide Cloudflare](DEPLOIEMENT-CLOUDFLARE.md#1-la-base).
3. Si GitHub affiche **Approve workflows to run**, cliquez dessus et attendez le vert. GitHub le demande parce qu'un robot a ouvert la pull request.
   Sans cela, la fusion reste bloquée.

**Publier**

4. Cliquez sur **Squash and merge**, **sans changer le titre**. La mise en production démarre seule : n'utilisez pas **Run workflow**.

**Après**

5. Dans [Actions > Version](https://github.com/michel1991/ava/actions/workflows/release.yml), attendez que `deploy / deploy` soit vert.
6. Ouvrez le site et vérifiez le numéro affiché en bas de l'écran. S'il est ancien, rechargez la page.
7. Ouvrez un véhicule, un contrôle, un chauffeur et une recette, puis regardez **Admin > Erreurs**.

Une release visible sur GitHub **ne prouve pas** que la version est en ligne : elle est créée avant la mise en production, qui peut échouer ensuite.

## 4. Relancer après un échec

Ouvrez l'exécution en rouge dans [Actions](https://github.com/michel1991/ava/actions), puis l'étape en rouge, et lisez la ligne `Error`.
Le bon bouton dépend de **ce que vous avez corrigé** :

| Cause | Que faire |
|---|---|
| Panne passagère : réseau, Supabase ou Cloudflare indisponible | **A.** Re-run failed jobs |
| Secret ou variable manquant, faux ou expiré ; droit manquant sur un jeton | Corrigez le réglage, puis **A.** Re-run failed jobs |
| Erreur dans `.github/workflows/deploy.yml` | Fusionnez la correction (`ci: ...`), puis **B.** Run workflow |
| Erreur dans le code, un test ou un script du dépôt | Fusionnez un `fix:`, puis publiez la **nouvelle version**. Relancer l'ancienne échouera encore |

**Pourquoi deux boutons ?** **Re-run** rejoue l'exécution avec le fichier workflow **d'origine**, mais lit les secrets actuels.
**Run workflow** prend le `deploy.yml` **actuel** de `main`, avec le code de l'étiquette choisie.

### Quand faut-il saisir l'étiquette (tag) ?

**Seulement avec Run workflow.** D'habitude, la fusion de la pull request de version crée l'étiquette et la transmet à la mise en production.
Quand vous lancez celle-ci à la main, GitHub ne sait pas quelle version envoyer : c'est à vous de l'écrire.

| Situation | Étiquette à saisir ? |
|---|---|
| Publication normale : vous fusionnez la pull request de version | Non, elle est transmise toute seule |
| Panne passagère, secret ou jeton corrigé (**A**) | Non, l'exécution garde la sienne |
| Erreur dans le code de l'application | Non, publiez une nouvelle version |
| `deploy.yml` vient d'être corrigé (**B**) | **Oui**, celle de la version qui n'est pas passée. C'est le cas de la [2.1.0](#exemple-réel--la-version-210) |
| Échec datant de plus de 30 jours (**B**) | **Oui**, celle de la version à envoyer |
| Une variable a changé après une mise en ligne réussie, par exemple `REMITTANCES_ENABLED` (**B**) | **Oui**, celle de la version déjà en ligne, pour la republier avec le nouveau réglage |
| [Remettre une ancienne version](#5-remettre-une-ancienne-version) (**B**) | **Oui**, celle de l'ancienne version. La base ne revient pas en arrière |

Si l'étiquette n'existe pas, l'exécution échoue avant de toucher à la fonction ou au site : rien ne change en ligne.

### A. Re-run failed jobs

1. Dans [Actions](https://github.com/michel1991/ava/actions), ouvrez l'exécution en échec.
2. En haut à droite : **Re-run jobs > Re-run failed jobs**.

- **Ne choisissez pas « Re-run all jobs »** dans une exécution de **Version** : l'étape `version` constate que la version existe déjà, et `deploy` est « skipped ».
- Ne relancez pas une vieille exécution : elle remettrait sa vieille version en ligne.
- GitHub le permet pendant [30 jours](https://docs.github.com/fr/actions/how-tos/manage-workflow-runs/re-run-workflows-and-jobs). Après, utilisez **B**.

### B. Run workflow

1. Ouvrez [Actions > Mise en production](https://github.com/michel1991/ava/actions/workflows/deploy.yml).
2. Cliquez sur **Run workflow** et gardez la branche **`main`**.
3. Écrivez l'étiquette complète, avec le `v`, par exemple `v2.6.0`. Elle doit exister dans les [releases](https://github.com/michel1991/ava/releases).
4. Cliquez sur **Run workflow**, puis suivez l'exécution.

Cela ne crée pas de nouvelle version : vous choisissez seulement laquelle envoyer. Avec la ligne de commande GitHub :

```bash
gh workflow run deploy.yml --ref main -f tag=v2.6.0
```

### Exemple réel : la version 2.1.0

1. La pull request de version est fusionnée : l'étiquette et la release `v2.1.0` sont créées.
2. La fonction Supabase passe en 2.1.0, mais [l'envoi du site échoue](https://github.com/michel1991/ava/actions/runs/53135221856) :
   `The Pages project "ava" does not exist.` Le workflow cherchait un projet Pages, alors que `ava` est un Worker.
3. L'erreur était dans `deploy.yml`. **Re-run** aurait repris l'ancien fichier et échoué encore.
4. La [PR 5](https://github.com/michel1991/ava/pull/5) corrige `deploy.yml`. Le jeton Cloudflare doit aussi avoir le droit **Workers Scripts / Edit**.
5. **Run workflow**, sur `main`, avec `v2.1.0` : [le site est en ligne](https://github.com/michel1991/ava/actions/runs/53141200551), sans créer de nouvelle version.

### Erreurs fréquentes

| Message ou symptôme | Solution |
|---|---|
| `Réglage manquant : ...` | Ajoutez-le dans [l'environnement `production`](https://github.com/michel1991/ava/settings/environments), puis **A**. `PROJECT_REF` correspond à `SUPABASE_PROJECT_REF`, `WORKER_NAME` à `CLOUDFLARE_PAGES_PROJECT` |
| Échec à la récupération du code | L'étiquette n'existe pas ou le `v` manque. Recommencez **B** |
| `This is a secret key` | `SUPABASE_ANON_KEY` contient une clé secrète : mettez la clé anon ou publishable, puis **A** |
| Supabase refuse l'accès | Jeton `SUPABASE_ACCESS_TOKEN` expiré ou supprimé : remplacez-le, puis **A** |
| Cloudflare refuse l'accès | Vérifiez le droit **Account / Workers Scripts / Edit** du jeton et `CLOUDFLARE_ACCOUNT_ID`, puis **A** |
| `La fonction ne répond pas en version ...` | Regardez **Edge Functions > api > Logs** dans Supabase. Si tout y est normal, **A** |
| L'étape `version` n'arrive pas à créer la pull request | Cochez **Allow GitHub Actions to create and approve pull requests** dans [Settings > Actions > General](https://github.com/michel1991/ava/settings/actions), puis **Re-run failed jobs** |
| Aucune pull request de version ne s'ouvre | Aucun `fix:`, `perf:`, `feat:` ni `!` depuis la dernière version, ou message mal écrit : [CONTRIBUTING.md](../CONTRIBUTING.md#corriger-un-message-déjà-fusionné) |

La liste des secrets et variables est dans le [guide Cloudflare](DEPLOIEMENT-CLOUDFLARE.md#livraison-automatique). N'écrivez jamais leur valeur
dans le dépôt, une pull request ou une capture d'écran.

## 5. Remettre une ancienne version

Si la nouvelle version pose problème, **Run workflow** (**B**) avec l'étiquette d'avant, par exemple `v2.1.0`, remet la fonction **et** le site.

- La première version possible est `v2.1.0` : les précédentes n'ont pas d'étiquette.
- **La base ne revient pas en arrière.** Si un script SQL a été exécuté pour la nouvelle version, vérifiez d'abord que l'ancienne marche avec.
- En urgence, **Deployments > Rollback** dans Cloudflare est plus rapide, mais ne remet que le site, pas la fonction.
- Corrigez ensuite le problème avec un `fix:` et publiez. Sans correction, la prochaine version remettrait le même défaut en ligne.

Autres retours possibles : [guide Cloudflare](DEPLOIEMENT-CLOUDFLARE.md#4-revenir-en-arrière).

## 6. À ne jamais faire

- Créer, déplacer ou supprimer une étiquette `v...` à la main.
- Changer le titre de la pull request de version, ou un numéro de version.
- Lancer **Run workflow** depuis une autre branche que `main` pour « essayer » : c'est la vraie production.
- Fusionner la pull request de version avant d'avoir exécuté les scripts SQL nécessaires.

## 7. Modifier un workflow

- Le commit commence par `ci:`, même pour corriger un bug : il ne crée pas de version.
- **Les tests des pull requests n'essaient pas `deploy.yml`.** Une erreur n'apparaît qu'à la mise en ligne suivante : relisez bien et surveillez-la.
- `deploy.yml` vient de `main`, mais les fichiers du dépôt qu'il utilise (`scripts/`, `package.json`) viennent de l'étiquette. Ne lui faites pas
  utiliser un nouveau fichier si vous voulez encore pouvoir publier les anciennes versions.
- `test`, `commits` et `database` sont les noms de `jobs:` exigés par la règle `protect-main`. Si vous en renommez un, changez aussi la règle :
  sinon, toutes les pull requests restent bloquées.
- `release.yml` appelle `deploy.yml` par son chemin : si vous renommez l'un, corrigez l'autre.
- L'action Release Please, Supabase CLI et Wrangler ont une version fixe, écrite dans les fichiers. Changez-les une par une.
  Supabase CLI est écrite deux fois, avec le même numéro : dans `deploy.yml` et dans `tests/integration/local.sh`.
- Un nouveau secret s'ajoute dans l'environnement `production`, dans l'étape « Vérifier les réglages » et dans le tableau du guide Cloudflare.
