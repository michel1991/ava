# 0005. Droits réglés par l'administrateur, vérifiés par la base

- **Date** : 2026-12-27
- **Statut** : Acceptée

## Problème

En version 1, tout compte connecté pouvait voir et supprimer les véhicules et les contrôles. Il fallait des droits, et le propriétaire du projet
voulait que l'administrateur les règle lui-même.

## Décision

- **La liste des actions est dans le code**, car chaque action est vérifiée quelque part. **Qui a quelle action est dans la base**, et se coche dans
  **Admin > Rôles et droits**. L'administrateur peut aussi créer des rôles.
- Un compte a un seul rôle.
- **C'est la base qui vérifie** (sécurité par ligne de PostgreSQL, ou RLS), et la fonction serveur pour l'argent. L'écran cache seulement les boutons inutiles.
- Deux règles ne se règlent pas : la personne qui envoie une recette ne peut pas la réceptionner, et il reste toujours au moins un administrateur.

## Solutions écartées

| Solution | Pourquoi non |
|---|---|
| Des rôles figés dans le code | C'était la première proposition. Le propriétaire du projet a demandé des droits réglables |
| Vérifier les droits seulement à l'écran | Contournable |

## Conséquences

- Changer un droit ne demande ni développeur ni mise en ligne.
- Ajouter une action demande du code à trois endroits : `permissions.js`, `remittances.sql` et `messages.js`. Un test compare les deux premiers.
- À l'installation de la version 2, les comptes existants sont devenus administrateurs, pour ne bloquer personne.

## Où dans le code

`src/modules/access/domain/permissions.js`, `has_permission` et les règles `create policy` de `supabase/remittances.sql`
