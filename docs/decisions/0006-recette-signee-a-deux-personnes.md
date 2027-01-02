# 0006. Une recette signée, définitive, traitée par deux personnes

- **Date** : 2026-12-27, limite de 7 jours ajoutée le 2026-12-28
- **Statut** : Acceptée, sauf « réceptionnée est définitif », remplacé par [0015](0015-annuler-une-recette-receptionnee.md)

## Problème

L'argent passe du chauffeur au superviseur, puis au trésorier. Il faut pouvoir retrouver qui a remis quoi,
et éviter qu'une seule personne contrôle toute la chaîne.

## Décision

| Question | Choix | Raison |
|---|---|---|
| Où signe le chauffeur ? | Au doigt, sur le téléphone du superviseur | Un seul appareil, et pas de compte obligatoire pour le chauffeur |
| Le trésorier compte un autre montant ? | Il saisit le montant reçu, avec un commentaire obligatoire | L'écart n'est jamais caché |
| Le trésorier n'a rien reçu ? | La recette reste « envoyée », et en retard après 24 h | Pas de statut de plus pour un simple retard |
| Le superviseur s'est trompé ? | Une personne autorisée annule avec un motif, puis on refait la saisie | Une recette signée ne se modifie jamais |
| L'administrateur réceptionne ? | Non par défaut | Sinon une seule personne pourrait contrôler toute la chaîne |
| Quelle monnaie ? | Le franc CFA, en nombres entiers | Pas d'erreur d'arrondi |
| Jusqu'à quelle date ? | 7 jours en arrière au maximum | Une recette datée de 2001 était acceptée |

« Réceptionnée » et « annulée » sont définitifs. La base écrit chaque changement dans un journal, dans la même opération.

## Solutions écartées

| Solution | Pourquoi non |
|---|---|
| Faire signer le chauffeur sur son propre compte | Un deuxième appareil au moment de la remise, et un compte à gérer par chauffeur |
| Modifier une recette envoyée | La signature ne correspondrait plus au contenu |

## Conséquences

- Le serveur garde une empreinte (SHA-256) du contenu, de la photo et de la signature : une modification ultérieure est détectable.
- **La signature ne prouve pas qui tenait le téléphone.** Un code par SMS pourrait s'ajouter, avec un coût par message.
- Un chauffeur sans superviseur peut être encaissé par tout compte qui a le droit d'envoyer. C'est voulu.
- Après une coupure, un nouvel envoi de la même recette ne crée pas de doublon. Si seule la photo a changé entre-temps, la première est gardée sans le dire.

## Où dans le code

`src/modules/remittances/domain/remittance.js`, `src/modules/remittances/application/`, `remittances` et `remittance_events` dans `supabase/remittances.sql`
