# Guide du développeur : de zéro à la première pull request

Ce guide s'adresse à toute personne qui découvre le projet, même débutante. Suivez les parties 1 à 3 dans l'ordre : vous aurez
l'application sur votre ordinateur sans compte ni mot de passe. Le reste se lit quand vous en avez besoin.

1. [Installer](#1-installer)
2. [Lancer le mode démo](#2-lancer-le-mode-démo)
3. [Découvrir l'application](#3-découvrir-lapplication)
4. [Travailler avec Supabase](#4-travailler-avec-supabase) (facultatif)
5. [Revenir au mode démo](#5-revenir-au-mode-démo)
6. [Modifier le code](#6-modifier-le-code)
7. [Vérifier et proposer son changement](#7-vérifier-et-proposer-son-changement)
8. [Problèmes fréquents](#8-problèmes-fréquents)
9. [À ne jamais faire](#9-à-ne-jamais-faire)

## 1. Installer

Il vous faut :

- **Git** : [git-scm.com](https://git-scm.com/downloads).
- **Node.js 22** (22.12 ou plus récent), la version des tests automatiques : [nodejs.org](https://nodejs.org). Vérifiez avec `node -v`.
- Un navigateur récent et un éditeur de code.

Sous Windows, utilisez le terminal **Git Bash**, installé avec Git : toutes les commandes de ce guide y fonctionnent.

```bash
git clone https://github.com/michel1991/ava.git
cd ava
npm install
```

Toutes les commandes se lancent ensuite dans ce dossier `ava`, celui qui contient `package.json`.

## 2. Lancer le mode démo

```bash
npm run dev
```

Ouvrez l'adresse affichée, en général `http://localhost:5173`. La page se met à jour quand vous enregistrez un fichier.
Pour arrêter : `Ctrl + C` dans le terminal.

**Il n'y a pas d'identifiant ni de mot de passe.** Le mode démo démarre tout seul quand Supabase n'est pas configuré, ce qui est le
cas juste après le `git clone`. Un bandeau noir, sous l'en-tête, indique « Mode démo : les données restent dans ce navigateur ».

Si une page de connexion apparaît à la place, Supabase est configuré : voir [Revenir au mode démo](#5-revenir-au-mode-démo).

### Changer d'utilisateur

Dans le bandeau noir, la liste **Se mettre à la place de** remplace la connexion :

| Utilisateur | Rôle | Ce qu'il fait par défaut |
|---|---|---|
| Awa | Administratrice | Voit tout, gère les comptes et les droits, mais n'envoie pas et ne réceptionne pas de recette |
| Paul | Superviseur | Véhicules, contrôles, chauffeurs, incidents, envoi des recettes |
| Marie | Trésorière | Réception des recettes, suivi des incidents |
| Jean Mbarga | Chauffeur | Voit ses recettes, déclare et suit ses incidents |

Les adresses en `@demo.local` visibles dans **Admin > Comptes** sont fictives : elles ne servent pas à se connecter.

### Ce que le mode démo ne fait pas

- Créer un compte ou changer un mot de passe : il n'y a pas de vrais comptes.
- Vérifier les règles d'accès de la base (RLS) et la fonction serveur : il faut Supabase.
- Tenir le journal (**Admin > Journal**) : c'est la base qui l'écrit.
- Partager les données : elles restent dans **ce** navigateur, à **cette** adresse. Si le port change (5174 au lieu de 5173), l'application
  paraît vide.

### Tout effacer et repartir de zéro

Dans Chrome ou Edge, sur la page de l'application : `F12` > **Application** > **Storage** > **Clear site data**, puis rechargez.
Dans Firefox : `F12` > **Stockage**, puis supprimez les bases **Indexed DB** et le contenu de **Stockage local** pour cette adresse.

Cela supprime les deux bases de la démo, `controle-demo` (véhicules et contrôles) et `controle-demo-v2` (recettes, chauffeurs, incidents,
droits). Les quatre utilisateurs et deux chauffeurs sont recréés au chargement suivant.

## 3. Découvrir l'application

Ce parcours montre l'essentiel en quelques minutes. N'importe quelle image JPEG ou PNG convient : dans la caméra, utilisez **Choisir une photo**.

1. **Paul** : ajoutez un véhicule, ouvrez-le et faites un contrôle avec au moins une photo.
2. **Paul** : **Recettes > Nouvelle recette**. Choisissez Jean Mbarga, un montant et une photo, puis **Passer à la signature du chauffeur**.
   Cochez « Lu et approuvé », signez à la souris et envoyez.
3. **Marie** : ouvrez cette recette, saisissez le montant compté, ajoutez une photo et confirmez. Elle devient « Réceptionnée ».
4. **Jean Mbarga** : il voit sa recette et peut déclarer un incident.
5. **Awa** : **Admin > Rôles et droits**, pour voir ce que chaque rôle peut faire.

## 4. Travailler avec Supabase

Facultatif. C'est nécessaire pour tester la connexion, les comptes, les règles d'accès ou la fonction serveur.

**Utilisez votre propre projet de test, jamais celui de la production** : même depuis votre ordinateur, tout ce que vous saisissez est réel.
Ce dépôt ne contient aucun identifiant. Ne demandez pas ceux de la production, vous n'en avez pas besoin.

### a. Créer le projet et la base

1. Créez un compte et un projet sur [supabase.com](https://supabase.com). L'offre gratuite permet deux projets actifs, mis en pause après
   une semaine sans activité. Gardez le mot de passe de la base en lieu sûr.
2. Dans **SQL Editor > New query**, exécutez tout le contenu de `supabase/schema.sql`, puis celui de `supabase/remittances.sql`, puis les fichiers de `supabase/updates/`, dans cet ordre.
3. Dans **Authentication > Sign In / Providers**, désactivez **Allow new users to sign up**.

### b. Créer vos identifiants de connexion

Dans **Authentication > Users**, ajoutez un utilisateur avec l'e-mail et le mot de passe de votre choix, en confirmant son adresse
automatiquement (**Auto Confirm User**). Ce sont eux que demandera la page de connexion.

Le **premier** compte devient administrateur. Les suivants n'ont aucun accès tant que l'administrateur ne leur donne pas un rôle dans **Admin > Comptes**.

### c. Relier l'application

```bash
cp .env.example .env
```

Remplacez les deux valeurs de `.env` par celles de votre projet, affichées par le bouton **Connect** de Supabase. Les clés sont aussi dans **Settings > API Keys** :

| Ligne de `.env` | Valeur |
|---|---|
| `VITE_SUPABASE_URL` | `https://<reference>.supabase.co` |
| `VITE_SUPABASE_ANON_KEY` | La clé **publishable** (`sb_publishable_...`) ou l'ancienne clé **anon** (`eyJ...`) |

N'utilisez **jamais** une clé `secret` (`sb_secret_...`) ou `service_role` : elle contourne toutes les règles d'accès.

Lancez `npm run dev` : la page de connexion apparaît.

### `.env` ou `public/config.js` ?

L'application lit d'abord `public/config.js`, puis `.env`.

- **`.env`** est le bon endroit pour travailler. Git l'ignore.
- **`public/config.js`** est suivi par Git. `SUPABASE_URL` et `SUPABASE_ANON_KEY` doivent y **rester en commentaire** : sinon vos valeurs
  partent dans le dépôt, l'emportent sur `.env` et suppriment le mode démo pour tout le monde. En production, la mise en ligne remplace ce fichier.

```js
window.APP_CONFIG = {
  // SUPABASE_URL: 'https://xxxxxxxx.supabase.co',   <- laisser les deux barres
  // SUPABASE_ANON_KEY: 'eyJhbGciOi...',             <- laisser les deux barres
```

### d. Installer la fonction serveur

Sans elle, la connexion et les véhicules marchent, mais pas l'envoi ou la réception d'une recette, ni la création de compte.

```bash
npx supabase login
npx supabase functions deploy api --use-api --project-ref <reference>
```

`https://<reference>.supabase.co/functions/v1/api/health` doit répondre `"ok":true`. Relancez la deuxième commande après chaque
changement de `supabase/functions/`, de `src/modules/shared/`, ou d'un fichier `domain/`, `application/` ou `adapters/` : la fonction utilise ce code.

## 5. Revenir au mode démo

1. Dans `public/config.js`, `SUPABASE_URL` et `SUPABASE_ANON_KEY` sont en commentaire (`//` au début de la ligne).
2. Si `.env` existe, renommez-le le temps de l'essai :
   ```bash
   mv .env .env.supabase     # mode démo
   mv .env.supabase .env     # retour à Supabase
   ```
   Git ignore aussi `.env.supabase`. Vérifiez qu'aucun `.env.local` ne contient ces valeurs.
3. Rechargez la page. Si rien ne change, arrêtez `npm run dev` et relancez-le.

Pour un essai ponctuel sous macOS, Linux ou Git Bash, sans toucher à `.env` :

```bash
VITE_SUPABASE_URL= npm run dev
```

## 6. Modifier le code

L'organisation des dossiers est décrite dans le [README](README.md#organisation-du-code), et le déroulement de chaque fonctionnalité dans
[docs/FONCTIONNEMENT.md](docs/FONCTIONNEMENT.md). Pour trouver le bon fichier :

| Je veux changer... | Fichier |
|---|---|
| L'écran des véhicules ou des contrôles | `src/components/` |
| L'écran des recettes, chauffeurs, incidents, comptes, tâches | `src/modules/<module>/ui/` |
| Une règle sur les recettes (montant, délai, statut) | `src/modules/remittances/domain/` |
| Qui doit agir sur quoi (page « À faire ») | `src/modules/tasks/domain/tasks.js` |
| Un message d'erreur, le nom affiché d'un droit | `src/modules/shared/ui/messages.js` |
| Le menu et la navigation | `src/App.jsx` et `src/modules/routes.jsx` |
| Les zones à photographier | `src/lib/zones.js` |
| L'accès aux véhicules et contrôles | `src/lib/store.js` |
| L'accès au reste des données | `src/modules/backend/` |
| Une table, une colonne | Un nouveau fichier dans `supabase/updates/` ([règles](supabase/updates/LISEZMOI.md)) et `src/modules/shared/schema.js` |
| Les règles d'accès de la base | `supabase/remittances.sql` |
| Une fonction ou un trigger de la base | La liste et leur rôle : [docs/FONCTIONS-SQL.md](docs/FONCTIONS-SQL.md) |

À savoir avant de commencer :

- **Il y a deux moteurs de données**, Supabase et la démo. Une fonction ajoutée à l'un doit l'être à l'autre. Ils sont tous les deux dans
  `store.js` ; ailleurs, ce sont `supabaseBackend.js` et `demoBackend.js`.
- **Une règle de sécurité se place dans la base ou la fonction serveur.** Cacher un bouton ne protège rien.
- **Les droits sont écrits à trois endroits** : `src/modules/access/domain/permissions.js`, `supabase/remittances.sql` et `messages.js`.
  Un test compare les deux premiers ; le troisième donne le nom affiché.
- **Les noms de la base sont dans un seul fichier**, `src/modules/shared/schema.js`. Le code écrit `fullName`, la colonne s'appelle `full_name`.
  Pour ajouter ou renommer une colonne, suivez le [README](README.md#noms-des-tables-et-des-colonnes). Un nom oublié fait échouer `npm test`.
- **Les scripts SQL** : `remittances.sql` doit pouvoir être relancé sans erreur sur une base existante. Ne modifiez pas `schema.sql`.
- **Le domaine ne dépend de rien** : ni React, ni Supabase, ni écran. Un test le vérifie.
- **Un choix important a sa fiche** dans [docs/decisions/](docs/decisions/README.md). Lisez-la avant de le remettre en cause, et ajoutez-en une pour un
  nouveau choix.
- **Langue** : code et tables en anglais, textes affichés et documentation en français.

### Essayer sur un téléphone

```bash
npm run dev -- --host
```

Ouvrez l'adresse **Network** sur un téléphone relié au même Wi-Fi. La caméra en direct y est bloquée, car elle exige HTTPS :
utilisez **Choisir une photo**. Sur votre ordinateur, `localhost` n'a pas cette limite.

## 7. Vérifier et proposer son changement

```bash
git switch main && git pull
git switch -c fix/total-recettes     # une branche par sujet
# ... vos changements ...
npm test                             # quelques secondes, sans Supabase
npm run build                        # vérifie que tout se compile
git add <fichiers>
git commit -m 'fix(recettes): corrige le total du mois'
git push -u origin fix/total-recettes
```

- **Lisez [CONTRIBUTING.md](CONTRIBUTING.md) avant votre premier commit.** Le début du message (`fix:`, `feat:`, `docs:`...) est contrôlé et décide
  du numéro de version.
- Ouvrez ensuite une pull request vers `main`. GitHub relance les tests, la compilation et le contrôle des messages : tout doit être vert.
- Si `git push` est refusé, demandez un accès en écriture au propriétaire du dépôt, ou travaillez depuis un **fork**.
- Essayez aussi votre changement à la main en mode démo, avec chaque rôle concerné. S'il touche la base, la connexion ou la fonction serveur,
  essayez-le sur votre projet Supabase de test.
- Si votre changement touche la base ou le serveur, GitHub teste aussi la base. Le faire chez vous est facultatif : [Tester la base de données](#tester-la-base-de-données).

**Fusionner ne met pas en ligne tout de suite.** Une pull request de version s'ouvre ou se met à jour après un `fix:`, un `perf:`, un `feat:` ou une rupture (`!`) ;
c'est sa fusion qui publie. Les fichiers SQL s'exécutent toujours à la main, avant. Voir le [guide Cloudflare](deploy/DEPLOIEMENT-CLOUDFLARE.md).

Pour installer l'application et Supabase sur un cluster local : [guide Kubernetes](deploy/DEPLOIEMENT-KUBERNETES.md). Son fichier
`deploy/k8s/02-secrets.yaml` contient des secrets : il est absent du dépôt, demandez-le au propriétaire.

### Tester la base de données

`npm test` vérifie le code avec une base simulée. Ce test-ci installe une **vraie** base vide et y essaie les comptes, les droits, les recettes,
les photos, les incidents et les dépenses. Votre vraie base n'est jamais utilisée.

| Question | Réponse |
|---|---|
| Quand se lance-t-il ? | Sur GitHub, dans le contrôle **Base de données** de chaque pull request qui touche la base ou le serveur. Sur votre ordinateur, **seulement si vous tapez la commande** : ni `npm test`, ni `npm run build`, ni un commit ne l'appellent |
| Est-il obligatoire sur mon ordinateur ? | Non. Sans Docker, tout le reste fonctionne : envoyez votre branche, GitHub fera le test |
| Pourquoi Docker ? | Supabase est un ensemble de programmes : PostgreSQL, comptes, API, fichiers, fonction serveur. Docker les démarre ensemble, puis les efface sans rien laisser d'installé |
| Et avec Kubernetes ? | Docker n'est pas nécessaire : voir [Sans Docker](#sans-docker-sur-une-installation-de-test) |

#### Avec Docker

Démarrez Docker, puis :

```bash
npm run test:database
```

La première fois, Docker télécharge Supabase : comptez plusieurs minutes selon votre connexion. `tests/integration/local.sh` fait ensuite tout, dans cet ordre :

1. il démarre un Supabase vide, séparé de vos autres projets Supabase ;
2. il exécute `schema.sql`, `remittances.sql`, puis les fichiers de `supabase/updates/`, comme en production. Tout sauf `schema.sql` passe deux fois,
   pour vérifier que ces scripts peuvent être relancés ;
3. il crée le compte administrateur ;
4. il attend que la fonction serveur réponde ;
5. il lance les vérifications de `tests/integration/stack.mjs` ;
6. il efface tout, même si le test échoue.

`All checks passed` veut dire que tout va bien. Sinon, chaque ligne `FAIL` donne la règle qui ne marche plus.

Pour regarder la base après le test, gardez Supabase allumé, puis effacez-le **avant de relancer le test** :

```bash
KEEP=1 npm run test:database
SUPABASE_PROJECT_ID=ava-test npx supabase@3.8.0 stop --no-backup
```

| Message | Solution |
|---|---|
| `failed to connect to the docker API` | Docker n'est pas démarré |
| `port is already allocated` | Un autre Supabase tourne : arrêtez-le avec `npx supabase@3.8.0 stop` dans son dossier |
| `La version 2 est déjà installée` | Un test lancé avec `KEEP=1` est resté allumé : effacez-le avec la commande ci-dessus |

#### Sans Docker, sur une installation de test

`npm run test:stack` lance les mêmes vérifications sur une installation qui existe déjà, par exemple votre cluster Kubernetes de test
([guide Kubernetes](deploy/DEPLOIEMENT-KUBERNETES.md)). Il n'installe rien : la base et la fonction serveur doivent être à jour.

```bash
SUPABASE_URL=http://<adresse-du-nœud>:30081 ANON_KEY=... ADMIN_EMAIL=... ADMIN_PASSWORD=... npm run test:stack
```

`ANON_KEY`, `ADMIN_EMAIL` et `ADMIN_PASSWORD` sont dans `deploy/k8s/02-secrets.yaml`. Ajoutez `SERVICE_ROLE_KEY`, dans le même fichier, pour vérifier
aussi les règles qui s'appliquent à la fonction serveur.

**Jamais sur la production** : ce test crée des comptes et des recettes qu'on ne peut pas tous supprimer, et change un instant les droits des rôles.

## 8. Problèmes fréquents

| Symptôme | Cause et solution |
|---|---|
| Une page de connexion au lieu de la démo | Supabase est configuré : [partie 5](#5-revenir-au-mode-démo) |
| La démo au lieu de la page de connexion | Il manque une des deux valeurs dans `.env`, ou le fichier n'est pas à côté de `package.json` |
| « E-mail ou mot de passe incorrect » | Le compte n'existe pas dans **ce** projet Supabase : [partie 4b](#b-créer-vos-identifiants-de-connexion) |
| « Connexion impossible : le serveur ne répond pas correctement » | Adresse ou clé fausse dans `.env`, ou projet Supabase en pause |
| « Votre compte n'a pas encore de rôle » | L'administrateur doit lui en donner un dans **Admin > Comptes** |
| « La base de données n'est pas à jour » | Exécutez `supabase/remittances.sql`, puis les fichiers de `supabase/updates/` |
| « La fonction serveur "api" n'est pas déployée » | [Partie 4d](#d-installer-la-fonction-serveur) |
| « Indisponible en mode démo » | Normal : les comptes demandent Supabase |
| Mes données de démo ont disparu | Autre navigateur, navigation privée ou autre port : regardez l'adresse |
| `npm install` ou `npm run dev` échoue avec un message sur la version de Node | Installez Node.js 22 (`node -v` pour vérifier) |
| `vite: not found` | Lancez `npm install` |
| Le contrôle « Messages de commit » est rouge | Son journal dit quoi corriger : [CONTRIBUTING.md](CONTRIBUTING.md#le-contrôle-automatique) |

Pour une autre erreur, ouvrez la console du navigateur (`F12` > **Console**), puis **Admin > Erreurs** avec Awa : le fichier et la ligne y sont indiqués.

## 9. À ne jamais faire

- Mettre une clé, un mot de passe ou un fichier `.env` dans Git, une pull request ou une capture d'écran.
- Décommenter `SUPABASE_URL` et `SUPABASE_ANON_KEY` dans `public/config.js`.
- Utiliser une clé `secret` ou `service_role` dans l'application.
- Développer ou lancer `npm run test:stack` avec la base de production.
- Envoyer un commit directement sur `main`.
- Changer le numéro de version à la main.

Si une clé secrète est partie sur Git, la supprimer du fichier ne suffit pas : prévenez tout de suite le propriétaire, qui doit la remplacer dans Supabase.
