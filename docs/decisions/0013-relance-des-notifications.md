# 0013. Notifications mises en file, avec relances limitées

- **Date** : 2027-01-01
- **Statut** : **Reportée** le 2027-01-01. Rien de ce qui suit n'est dans l'application ; le code est gardé dans la [PR 12](https://github.com/michel1991/ava/pull/12)

## Problème

Un envoi peut échouer. Le propriétaire du projet a demandé de capturer les erreurs et de relancer, avec un code simple. Une notification ratée ne doit
jamais empêcher d'enregistrer une recette.

## Pourquoi c'est reporté

Le propriétaire du projet a jugé qu'il y a beaucoup de code, et que c'est complexe. Pour le besoin actuel, la page « À faire »
([0012](0012-a-faire-et-notifications-sans-realtime.md)) suffit. **À reprendre si** des recettes ou des pannes attendent parce que personne n'ouvre l'application.

## Décision prévue

- La base ajoute une ligne par appareil dans une file (`push_deliveries`), **dans la même opération** que la recette ou l'incident. Si cet ajout
  échoue, la recette est quand même enregistrée.
- La fonction serveur vide la file, avec le standard **Web Push**.
- Une panne passagère est relancée après 1, 5, 30 puis 120 minutes environ. Après 5 essais, l'échec apparaît dans **Admin > Erreurs**.
- Un appareil qui n'existe plus est oublié, sans relance.
- Le texte ne contient ni montant, ni nom, ni plaque, car il s'affiche sur un écran verrouillé.

## Solutions écartées

| Solution | Pourquoi non |
|---|---|
| Envoyer avant d'enregistrer, ou faire attendre l'utilisateur | Une panne de notification bloquerait l'argent |
| Relancer sans limite | Inutile si la panne dure ; l'action reste de toute façon dans « À faire » |

## Conséquences, si elle est reprise

- La base a besoin de deux extensions, `pg_cron` et `pg_net`, pour
  [appeler la fonction à intervalle régulier](https://supabase.com/docs/guides/functions/schedule-functions).
- « Envoyé » veut dire accepté par Google ou Apple, sans garantie d'affichage.
- Sur iPhone, il faut [iOS 16.4 et l'application sur l'écran d'accueil](https://webkit.org/blog/13878/web-push-for-web-apps-on-ios-and-ipados/).
- Sur Kubernetes, il faut un certificat reconnu par les téléphones.
- Rien n'est envoyé tant que les clés ne sont pas installées.

## Où dans le code

Dans la PR 12 seulement : `src/modules/notifications/`, `supabase/updates/2027-01-02-notifications.sql`, `supabase/push-schedule.sql`. Guide : `deploy/NOTIFICATIONS.md`
