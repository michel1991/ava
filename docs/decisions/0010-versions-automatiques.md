# 0010. Versions calculées par Release Please, SQL à la main

- **Date** : 2026-12-31
- **Statut** : Acceptée

## Problème

Savoir quel code est en ligne, pouvoir revenir en arrière, et ne pas oublier une étape de la mise en ligne.

## Décision

- Le début du message de commit (`fix:`, `feat:`, `feat!:`) décide du numéro. Release Please prépare une pull request de version.
- **La mise en ligne démarre quand on fusionne cette pull request** : tests, fonction serveur, contrôle, puis site.
- **Les scripts SQL restent manuels** sur Supabase en ligne, car une erreur peut toucher les données.
- Sur Kubernetes, la mise à jour reste manuelle.

## Solutions écartées

| Solution | Pourquoi non |
|---|---|
| Un script `npm version` lancé à la main | Remplacé : Release Please met le numéro à jour partout et écrit la liste des changements |
| Argo CD ou Flux pour Kubernetes | Utile seulement si l'on livre souvent sur le cluster |

## Conséquences

- Chaque version en ligne correspond à une étiquette Git, que l'on peut remettre en ligne.
- Un message mal écrit ne crée pas de version : un contrôle le signale sur chaque pull request.
- Il faut penser à exécuter un nouveau script SQL **avant** la mise en ligne. L'étape suivante serait les migrations Supabase.

## Où dans le code

`.github/workflows/`, `release-please-config.json`. Guides : [CONTRIBUTING.md](../../CONTRIBUTING.md), [deploy/WORKFLOWS.md](../../deploy/WORKFLOWS.md)
