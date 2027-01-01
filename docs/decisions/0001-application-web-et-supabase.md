# 0001. Une application web et Supabase, sans serveur à gérer

- **Date** : 2026-12-18
- **Statut** : Acceptée

## Problème

Contrôler des véhicules depuis Android, iPhone et ordinateur, avec plusieurs comptes qui partagent les mêmes données. Le projet devait être libre,
gratuit, simple, et facile à mettre en ligne. Aucune application libre trouvée ne couvrait tout : les projets repérés étaient partiels.

## Décision

- **Une application web** en React, Vite et Tailwind, qui s'installe sur l'écran d'accueil (PWA).
- **Supabase** pour les comptes, la base PostgreSQL et les photos. Le navigateur lui parle directement ; les règles d'accès sont dans la base.
- **Sans Supabase configuré, le mode démo démarre** : tout reste dans le navigateur.

## Solutions écartées

| Solution | Pourquoi non |
|---|---|
| Reprendre une application libre existante | TRIAGE : Android seulement, expérimental. car-damage-ai : web, mais sans comptes |
| Un serveur écrit pour le projet | À héberger et à entretenir, alors que Supabase fournit déjà comptes, base et photos |

Aucune comparaison avec un autre outil d'interface que React n'a été retrouvée.

## Conséquences

- Un seul code pour tous les appareils, sans magasin d'applications.
- L'offre gratuite de Supabase a des limites de stockage et de trafic.
- Comme le navigateur écrit dans la base, cacher un bouton ne protège rien : voir [0005](0005-droits-regles-par-l-administrateur.md).
- Il y a deux moteurs de données, Supabase et la démo : une fonction ajoutée à l'un doit l'être à l'autre.

## Où dans le code

`src/lib/supabaseClient.js` (choix du mode), `src/lib/store.js`, `src/modules/backend/`, `public/sw.js`
