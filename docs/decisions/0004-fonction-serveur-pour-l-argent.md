# 0004. L'argent passe par une fonction serveur

- **Date** : 2026-12-27
- **Statut** : Acceptée

## Problème

Le navigateur écrit directement dans la base. Un contrôle fait seulement dans le navigateur peut être contourné, ce qui ne convient pas à de l'argent.

## Décision

- Envoyer, réceptionner ou annuler une recette passe par la fonction Supabase `api`. Créer un compte et changer un mot de passe aussi.
- Elle exécute les règles du domaine ([0003](0003-architecture-hexagonale.md)). Aucun compte ne peut écrire directement dans la table des recettes.
- **La base garde un second verrou** : elle refuse elle-même une modification interdite, même si la fonction se trompe.
- Les lectures vont directement à la base, filtrées par les droits.

## Solutions écartées

| Solution | Pourquoi non |
|---|---|
| Toutes les règles en SQL | Sûr, et rien d'autre à déployer, mais les règles seraient écrites deux fois, en SQL et en JavaScript, et pourraient diverger |
| Des règles seulement dans le navigateur | Contournables |

## Conséquences

- Les règles sont écrites une fois ; seuls les verrous essentiels sont répétés dans la base.
- La fonction doit être déployée avec le site. La mise en production le fait, et s'arrête si la fonction ne répond pas dans la bonne version.
- L'offre gratuite de Supabase comprend [500 000 appels par mois](https://supabase.com/docs/guides/platform/manage-your-usage/edge-function-invocations).
  Une recette complète en utilise deux.
- Envoyer ou réceptionner une recette demande du réseau.

## Où dans le code

`supabase/functions/api/index.js`, `src/modules/remittances/application/`, `src/modules/shared/http.js`, `guard_remittance` dans `supabase/remittances.sql`
