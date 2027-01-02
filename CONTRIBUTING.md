# Nommer ses commits

Le début de chaque message de commit décide du prochain numéro de version. Release Please lit les messages arrivés sur `main`,
calcule le numéro et prépare la pull request de version. Ces règles sont **obligatoires** pour tous. Le format suit [Conventional Commits](https://www.conventionalcommits.org/fr/v1.0.0/).

## Le format

```
type(domaine)!: description

Pourquoi ce changement, si ce n'est pas évident.

BREAKING CHANGE: ce qui ne marche plus et ce qu'il faut faire
```

`type`, les deux-points et `description` sont toujours obligatoires. Le `!` et `BREAKING CHANGE:` vont ensemble. Exemple : `fix(recettes): accepte un montant sans décimales`.

## L'essentiel : `fix`, `feat`, `feat!`

Posez-vous ces questions dans l'ordre et arrêtez-vous au premier « oui » :

1. Faut-il une action avant ou après la mise à jour, ou quelque chose disparaît-il ? **`feat!:`** (ou `fix!:`)
2. L'utilisateur peut-il faire quelque chose de nouveau ? **`feat:`**
3. Quelque chose qui ne marchait pas marche-t-il maintenant ? **`fix:`**
4. Sinon, prenez un des [autres types](#tous-les-types).

| Message | Version avant | Version après |
|---|---|---|
| `fix: corrige le total des recettes` | 2.0.1 | 2.0.**2** |
| `feat: ajoute un filtre par chauffeur` | 2.0.1 | 2.**1**.0 |
| `feat!: remplace les rôles par des droits` | 2.0.1 | **3**.0.0 |

### `fix:` corriger un bug

À utiliser **seulement** si une fonction existante donnait un mauvais résultat. Rien de nouveau, rien à faire pour mettre à jour.

```
fix: affiche la photo du contrôle précédent sur iPhone
fix(recettes): refuse un montant négatif
fix(incidents): garde la déclaration quand le réseau coupe
```

| Interdit | Pourquoi | Correct |
|---|---|---|
| `fix: bug` | N'explique rien | `fix(recettes): corrige le total du mois` |
| `fix: ajoute l'export PDF` | C'est une nouveauté | `feat: ajoute l'export PDF` |
| `fix: corrige une faute dans le README` | L'application ne change pas | `docs: corrige une faute dans le README` |

### `feat:` ajouter une fonction

À utiliser **seulement** si l'utilisateur voit une possibilité nouvelle, et si tout ce qui marchait avant marche encore sans rien faire.

```
feat: ajoute un filtre par chauffeur
feat(recettes): permet d'exporter le mois en PDF
feat(incidents): ajoute une photo à la déclaration
```

| Interdit | Pourquoi | Correct |
|---|---|---|
| `feat: déplace le calcul dans un module` | L'utilisateur ne voit rien | `refactor: déplace le calcul dans un module` |
| `feat: ajoute des tests sur les montants` | L'utilisateur ne voit rien | `test: ajoute des tests sur les montants` |
| `feat: remplace les rôles` avec un script SQL obligatoire | Une action est nécessaire | `feat!: remplace les rôles par des droits` |

### `feat!:` casser l'existant

À utiliser **dès que** la mise à jour demande une action ou retire quelque chose : script SQL obligatoire, réglage renommé,
fonction supprimée, ancienne version du site qui ne marche plus avec la nouvelle base.

Le `!` **et** le pied `BREAKING CHANGE:` sont tous les deux obligatoires. Le pied, en majuscules et après une ligne vide, dit quoi faire :

```
feat!: remplace les rôles par des droits

BREAKING CHANGE: exécuter supabase/remittances.sql avant la mise en ligne
```

```
feat(acces)!: supprime la connexion par téléphone

BREAKING CHANGE: chaque compte doit avoir une adresse e-mail
```

Une correction qui casse l'existant s'écrit de la même façon :

```
fix(recettes)!: enregistre les montants en francs entiers

BREAKING CHANGE: convertir les anciens montants avant la mise à jour
```

Le `!` marche avec tous les types (`refactor!:`, `perf!:`...) et donne toujours une version majeure.

### Dans le terminal

```bash
git commit -m 'fix(recettes): refuse un montant négatif'
git commit -m 'feat: ajoute un filtre par chauffeur'
git commit -m 'feat!: remplace les rôles par des droits' -m 'BREAKING CHANGE: exécuter supabase/remittances.sql avant la mise en ligne'
```

Utilisez des **guillemets simples** : entre guillemets doubles, le shell peut interpréter le `!`.
Si le message contient une apostrophe, lancez `git commit` sans `-m` et écrivez-le dans l'éditeur.

## Tous les types

Aucun autre type n'est accepté.

| Type | Quand l'utiliser | Depuis 2.0.1 |
|---|---|---|
| `fix:` | Corriger un bug | 2.0.2 |
| `perf:` | Rendre plus rapide, sans rien changer d'autre | 2.0.2 |
| `feat:` | Ajouter une fonction visible pour l'utilisateur | 2.1.0 |
| N'importe quel type avec `!` | Casser quelque chose d'existant | 3.0.0 |
| `docs:` | Documentation | Pas de version |
| `ci:` | Workflows GitHub Actions | Pas de version |
| `build:` | Compilation, dépendances | Pas de version |
| `refactor:` | Réorganiser le code sans changer son comportement | Pas de version |
| `test:` | Tests | Pas de version |
| `style:` | Mise en forme du code | Pas de version |
| `chore:` | Entretien, tout le reste | Pas de version |
| `revert:` | Annuler un commit | Pas de version |

- **Le plus grand changement l'emporte.** Trois `fix:` et un `feat:` en attente donnent une seule version : 2.1.0.
- **Un commit sans version n'est pas perdu.** Son code part en production avec la version suivante.
  Pour ne pas attendre : [deploy/WORKFLOWS.md](deploy/WORKFLOWS.md#publier-un-changement-qui-ne-crée-pas-de-version).
- Le message `Revert "..."` proposé par Git et GitHub
  ne crée pas de version : renommez-le.

`fix:`, `feat:` et `feat!:` sont expliqués [plus haut](#lessentiel--fix-feat-feat). Voici les autres.

### `perf:` rendre plus rapide

L'application fait la même chose, mais plus vite ou avec moins de données. Crée une version corrective.

```
perf(photos): réduit les images avant l'envoi
perf: charge le modèle IA une seule fois
```

Si un résultat faux est aussi corrigé, faites un `fix:` à part.

### `ci:` les workflows GitHub Actions

Tout ce qui est dans `.github/workflows/` : tests automatiques, calcul de version, mise en production. Ne change pas l'application, donc ne crée pas de version.

```
ci: lance les tests sur chaque pull request
ci(deploy): vérifie la fonction avant de publier le site
```

Un bug dans un workflow s'écrit `ci: corrige ...`, pas `fix: ...` : sinon une version est publiée pour rien.

### `build:` la compilation et les dépendances

`package.json`, `package-lock.json`, `vite.config.js`, fichiers Kubernetes de compilation.

```
build: met à jour vite
build: sépare la compilation de la fonction serveur
```

Si la mise à jour corrige une faille ou un bug à livrer tout de suite, utilisez `fix:`.

### `docs:` la documentation

README, guides de `deploy/`, `CONTRIBUTING.md`, commentaires du code.

```
docs: explique l'installation sur iPhone
docs(deploy): ajoute le réglage du jeton Cloudflare
```

Un texte affiché dans l'application n'est pas de la documentation : utilisez `fix:` ou `feat:`.

### `refactor:` réorganiser le code

Déplacer, renommer ou simplifier du code. L'utilisateur ne voit aucune différence.

```
refactor(recettes): déplace le calcul dans le domaine
refactor: supprime le code inutilisé de la caméra
```

Si le comportement change, c'est un `fix:` ou un `feat:`.

### `test:` les tests

Ajouter ou corriger des tests, sans toucher au code de l'application.

```
test(recettes): couvre les montants négatifs
test: accélère les tests HTTP
```

Les tests écrits avec une correction vont dans le commit `fix:`.

### `style:` la mise en forme du code

Espaces, indentation, ordre des imports.

```
style: aligne l'indentation des composants
```

Changer une couleur ou un bouton dans l'application n'est pas `style:` : utilisez `fix:` ou `feat:`.

### `chore:` l'entretien

Le dernier choix, quand aucun autre type ne convient. Release Please l'utilise pour ses pull requests de version.

```
chore: complète le fichier .gitignore
chore: supprime les anciennes images de test
```

### `revert:` annuler un commit

Annuler un changement qui n'a **pas encore** été publié.

```
revert: retire le filtre par chauffeur
```

Si le changement est déjà en ligne, utilisez `fix:` pour que l'annulation soit publiée, ou `feat!:` si une fonction disparaît.

## Comment la version se calcule toute seule

Un numéro se lit `majeure.mineure.corrective`, par exemple `2.0.1`. Personne ne le modifie à la main :

1. À chaque envoi sur `main`, Release Please lit tous les commits arrivés **depuis la dernière version publiée**.
2. Il garde le plus grand effet trouvé, quel que soit le nombre de commits.
3. Il écrit le nouveau numéro dans la pull request de version, et la met à jour si d'autres commits arrivent.
4. La version est publiée quand vous fusionnez cette pull request.

| Il trouve au moins un... | Il augmente | Depuis 2.4.3 |
|---|---|---|
| `!` ou `BREAKING CHANGE:` | La majeure, et remet les deux autres à zéro | 3.0.0 |
| sinon, `feat:` | La mineure, et remet la corrective à zéro | 2.5.0 |
| sinon, `fix:` ou `perf:` | La corrective | 2.4.4 |
| sinon | Rien | Pas de version |

### La version majeure

Le **calcul** est automatique, mais la **détection** ne l'est pas. Release Please ne lit pas le code : il ne peut pas deviner qu'un
changement casse quelque chose. C'est vous qui le signalez, avec `!` et `BREAKING CHANGE:`. Si vous l'oubliez, la version sort en
2.5.0 et personne n'est prévenu de l'action à faire.

Exemple, à partir de la version 2.4.3 :

| Commit qui arrive sur `main` | Numéro proposé dans la pull request de version |
|---|---|
| `fix: corrige le total des recettes` | 2.4.4 |
| `feat: ajoute un filtre par chauffeur` | 2.5.0 |
| `feat!: remplace les rôles par des droits` | 3.0.0 |
| `fix: corrige l'affichage des droits` | 3.0.0, inchangé |
| `refactor!: renomme un réglage obligatoire` | 3.0.0, inchangé : deux ruptures donnent une seule majeure |

Vous fusionnez la pull request de version : 3.0.0 est publiée et le calcul repart de là. Le prochain `fix:` donnera 3.0.1.

Avant de fusionner une version majeure, lisez les `BREAKING CHANGE` dans la pull request de version et faites les actions demandées.

## Bien écrire le message

- Type en minuscules, collé aux deux-points, puis une espace : `fix: ...`, pas `fix : ...`.
- Le domaine est facultatif : un mot en minuscules, sans espace ni accent, par exemple `recettes`, `chauffeurs`, `incidents`, `acces`. Le `!` se place après lui : `feat(recettes)!: ...`, pas `feat!(recettes): ...`.
- Description en français, au présent, sans majuscule au début (sauf un nom propre) ni point final. Première ligne : 72 caractères au maximum.
- Un commit, un sujet. Si vous avez besoin de « et », faites deux commits.
- Décrivez l'effet pour l'utilisateur dans `feat:` et `fix:` : ce texte est publié dans `CHANGELOG.md`.
- Ne mettez jamais de mot de passe, de clé ni de donnée personnelle dans un message.

Passez par une pull request : un commit envoyé directement sur `main` n'est pas contrôlé.

**Git accepte les messages suivants, mais ils ne créent pas de version.** Le contrôle des pull requests les refuse :

| Écrit | Correct |
|---|---|
| `flat: ajoute le filtre` | `feat: ajoute le filtre` |
| `feature: ajoute le filtre` | `feat: ajoute le filtre` |
| `feat : ajoute le filtre` | `feat: ajoute le filtre` |
| `feat ajoute le filtre` | `feat: ajoute le filtre` |
| `feat!(recettes): ajoute le filtre` | `feat(recettes)!: ajoute le filtre` |

## Pull requests

- **Titre** : même format qu'un commit. Son type a le même effet sur la version que le commit le plus important, avec le `!` si un commit en a un.
- **Fusion** : toujours **Squash and merge**, y compris pour la pull request de version. Avant de confirmer, relisez le titre proposé par GitHub, car c'est lui qui compte.
  S'il n'y a qu'un commit, GitHub propose le message de ce commit et non le titre de la pull request.
  Les lignes `* feat: ...` listées dessous ne sont pas lues : un `!` présent seulement dans cette liste est ignoré.
  N'utilisez ni **Rebase and merge** ni **Create a merge commit** : chaque commit compterait séparément dans le calcul de la version.
- **Branche** : `type/sujet-court`, par exemple `fix/total-recettes`. Ce nom ne change pas la version.

### Le contrôle automatique

Le contrôle **Messages de commit** lit le titre et chaque commit de la pull request. Il échoue si le format, le type, la longueur,
le point final, le couple `!` et `BREAKING CHANGE:`, ou l'effet du titre sur la version n'est pas correct. Le détail est dans son journal.
Il ne juge pas le sens : c'est à la relecture de vérifier qu'un `fix:` est bien une correction.

Pour vérifier avant d'envoyer :

```bash
git fetch origin
PR_TITLE='feat: ajoute un filtre par chauffeur' node scripts/check-commits.mjs origin/main HEAD
```

Pour corriger le dernier commit de votre branche : `git commit --amend`, puis `git push --force-with-lease`. Pour un commit plus ancien :
`git rebase -i origin/main`, puis `reword`. Ne faites jamais cela sur `main`.

#### Rendre le contrôle bloquant

Cette étape est à faire une seule fois, par l'administrateur du dépôt. Sans elle, le rouge avertit, mais n'empêche pas la fusion.

1. Ouvrez [Settings > Rules](https://github.com/michel1991/ava/settings/rules) et créez une règle de branche (**branch ruleset**) active sur `main`.
2. Cochez **Require status checks to pass** et ajoutez le contrôle `commits`.

GitHub pourra alors vous demander d'approuver le lancement des contrôles sur les pull requests de version, car un robot les ouvre.
Approuvez-le, attendez le vert, puis fusionnez.

### Corriger un message déjà fusionné

Ne réécrivez pas l'historique de `main`. Ajoutez ceci à la fin de la description de la pull request fusionnée :

```
BEGIN_COMMIT_OVERRIDE
feat: ajoute le filtre par chauffeur
END_COMMIT_OVERRIDE
```

Puis relancez le dernier workflow **Version** dans **Actions**. Cela marche tant que la version n'est pas publiée.

## Imposer un numéro

Le pied `Release-As` remplace le calcul. À réserver aux cas exceptionnels :

```bash
git commit --allow-empty -m 'chore: prépare la version 3.0.0' -m 'Release-As: 3.0.0'
```

Ne modifiez pas le numéro à la main dans `package.json` ou `src/version.js`, et ne créez pas d'étiquette `v...` vous-même.

## Ce qui se passe ensuite

1. Un `fix:`, `perf:`, `feat:` ou `!` arrive sur `main` : la pull request `chore(main): release x.y.z` s'ouvre ou se met à jour.
   L'étape `deploy` est « skipped », c'est normal.
2. Vous fusionnez cette pull request, sans changer son titre : l'étiquette est créée et `deploy` met la version en ligne.

Le détail des workflows, et que faire si `deploy` échoue : [deploy/WORKFLOWS.md](deploy/WORKFLOWS.md).
Réglages et étapes manuelles : [deploy/DEPLOIEMENT-CLOUDFLARE.md](deploy/DEPLOIEMENT-CLOUDFLARE.md).

## Nommer un script de base de données

Chaque fichier de `supabase/updates/` s'appelle `AAAAMMJJHHmmss_sujet.sql` : année, mois, jour, heure, minute et seconde de sa création, en **UTC**.
C'est le [format de Supabase](https://supabase.com/docs/guides/ai-tools/ai-prompts/database-create-migration). L'ordre des noms est l'ordre d'exécution.

```bash
touch "supabase/updates/$(date -u +%Y%m%d%H%M%S)_kilometrage.sql"
```

| Interdit | Pourquoi | Correct |
|---|---|---|
| `2027-01-15-kilometrage.sql` | Deux fichiers du même jour se classent par sujet | `20270115093000_kilometrage.sql` |
| `20270115093000-kilometrage.sql` | Un tiret au lieu de `_` | `20270115093000_kilometrage.sql` |
| `20270115093000_Kilométrage.sql` | Majuscule et accent | `20270115093000_kilometrage.sql` |

- **Sujet** : minuscules sans accent, chiffres et `_`.
- **Avant de fusionner**, si un script plus récent que le vôtre est arrivé sur `main`, redonnez au vôtre l'heure actuelle : il doit rester le dernier.
- **Après la fusion**, ne renommez plus le fichier et ne modifiez plus son contenu : ajoutez-en un autre.

`npm test` refuse un nom mal écrit et deux scripts de la même seconde. Les règles sur le contenu : [supabase/updates/LISEZMOI.md](supabase/updates/LISEZMOI.md).
