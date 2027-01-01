# 0007. Les erreurs arrivent dans l'application

- **Date** : 2026-12-27
- **Statut** : Acceptée

## Problème

Une erreur sur le téléphone d'un utilisateur est invisible pour le développeur. Le propriétaire du projet a demandé que les erreurs remontent vite et
permettent de déboguer.

## Décision

- Toute erreur **imprévue**, du téléphone ou de la fonction serveur, est écrite dans la table `error_logs` et s'affiche dans **Admin > Erreurs**.
- Un refus normal (montant manquant, droit absent) n'est pas une erreur : il n'est pas envoyé.
- Sans réseau, le téléphone garde jusqu'à 30 erreurs et les envoie plus tard. Une même erreur est envoyée au plus une fois par minute.

## Solutions écartées

Aucune comparaison avec un service externe, comme Sentry, n'a été retrouvée. Voir les [raisons non retrouvées](README.md#raisons-non-retrouvées).

## Conséquences

- Pas de compte ni de service de plus, et les erreurs restent dans votre base.
- **Personne n'est prévenu** d'une nouvelle erreur : il faut ouvrir l'écran.
- Si la base est en panne, les erreurs attendent sur les téléphones.
- Les erreurs de plus de 90 jours sont effacées.

## Où dans le code

`src/lib/errorReporter.js`, `src/modules/monitoring/`, `src/modules/shared/http.js`, `error_logs` dans `supabase/remittances.sql`
