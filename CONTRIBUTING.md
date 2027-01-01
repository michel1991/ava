# Nommer ses commits

Le début de chaque message de commit décide du prochain numéro de version. Release Please lit les messages arrivés sur `main`,
calcule le numéro et prépare la pull request de version. Le format suit [Conventional Commits](https://www.conventionalcommits.org/fr/v1.0.0/).

## Le format

```
type(domaine)!: description

Pourquoi ce changement, si ce n'est pas évident.

BREAKING CHANGE: ce qui ne marche plus et ce qu'il faut faire
```

Seuls `type`, les deux-points et `description` sont obligatoires. Exemple : `fix(recettes): accepte un montant sans décimales`.

## Choisir le type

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
- **Une annulation ou une dépendance à livrer tout de suite** s'écrit `fix:`. Le message `Revert "..."` proposé par Git et GitHub
  ne crée pas de version : renommez-le, par exemple `fix: annule le nouveau calcul du total`.

## Augmenter la version majeure

Utilisez `!` quand la mise à jour demande une action ou retire quelque chose : script SQL obligatoire, réglage renommé,
fonction supprimée, ancienne version du site qui ne marche plus avec la nouvelle base.

```bash
git commit -m 'feat!: remplace les rôles par des droits' -m 'BREAKING CHANGE: exécuter supabase/remittances.sql avant la mise en ligne'
```

Le `!` ou le pied `BREAKING CHANGE:` suffit. Mettre les deux permet d'expliquer quoi faire dans le journal des versions.
`BREAKING CHANGE:` s'écrit en majuscules.

Dans le terminal, entourez le message de **guillemets simples** : entre guillemets doubles, le shell peut interpréter le `!`.
Si le message contient une apostrophe, lancez `git commit` sans `-m` et écrivez-le dans l'éditeur.

## Bien écrire le message

- Type en minuscules, sans accent, collé aux deux-points, puis une espace : `fix: ...`, pas `fix : ...`.
- Le domaine est facultatif. Le `!` se place après lui : `feat(recettes)!: ...`, pas `feat!(recettes): ...`.
- Description en français, au présent, sans majuscule au début ni point final, en 72 caractères environ.
- Un commit, un sujet. Si vous avez besoin de « et », faites deux commits.
- Décrivez l'effet pour l'utilisateur dans `feat:` et `fix:` : ce texte est publié dans `CHANGELOG.md`.
- Ne mettez jamais de mot de passe, de clé ni de donnée personnelle dans un message.

**Une faute ne produit aucune erreur visible.** Ces messages sont acceptés par Git, mais ne créent pas de version :

| Écrit | Correct |
|---|---|
| `flat: ajoute le filtre` | `feat: ajoute le filtre` |
| `feature: ajoute le filtre` | `feat: ajoute le filtre` |
| `feat : ajoute le filtre` | `feat: ajoute le filtre` |
| `feat ajoute le filtre` | `feat: ajoute le filtre` |
| `feat!(recettes): ajoute le filtre` | `feat(recettes)!: ajoute le filtre` |

## Pull requests

- **Titre** : même format qu'un commit. Choisissez le type du changement le plus important de la pull request.
- **Fusion** : préférez **Squash and merge**. Avant de confirmer, relisez le titre proposé par GitHub, car c'est lui qui compte.
  S'il n'y a qu'un commit, GitHub propose le message de ce commit et non le titre de la pull request.
  Les lignes `* feat: ...` listées dessous ne sont pas lues : un `!` présent seulement dans cette liste est ignoré.
  Avec les autres modes de fusion, chaque commit compte séparément.
- **Branche** : `type/sujet-court`, par exemple `fix/total-recettes`. Ce nom ne change pas la version.

### Corriger un message déjà fusionné

Ne réécrivez pas l'historique de `main`. Si la pull request a été fusionnée avec **Squash and merge**, ajoutez ceci à la fin de sa description :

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

Réglages et étapes manuelles : [deploy/DEPLOIEMENT-CLOUDFLARE.md](deploy/DEPLOIEMENT-CLOUDFLARE.md).
