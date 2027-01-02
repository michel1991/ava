# 0015. Une recette réceptionnée s'annule par une troisième personne

- **Date** : 2027-01-02
- **Statut** : Acceptée

## Problème

Le trésorier peut réceptionner la mauvaise recette. Jusqu'ici, « réceptionnée » était définitif ([0006](0006-recette-signee-a-deux-personnes.md)) :
l'erreur restait dans la liste pour toujours. Il faut pouvoir la corriger sans que quelqu'un puisse encaisser l'argent, puis effacer la trace.

## Décision

- Une recette réceptionnée s'annule avec un motif obligatoire, par une personne qui a le droit d'annuler et qui **n'est ni l'expéditeur, ni le trésorier**
  qui l'a réceptionnée. Aucun réglage ne change cette règle : c'est la [séparation des tâches](https://csrc.nist.gov/glossary/term/separation_of_duty).
- Le montant compté, le trésorier, la photo et le commentaire restent visibles, et l'annulation s'ajoute au journal de la recette.
- L'annulation d'une recette seulement « envoyée » ne change pas.
- Les recettes annulées sont masquées dans la liste. Le filtre « Annulée » les montre.
- Si la recette est réceptionnée pendant que l'écran d'annulation est ouvert, l'annulation est refusée : il faut d'abord voir la réception.
- La règle est dans le domaine, utilisé par l'écran et la fonction serveur, et dans la base (`guard_remittance`), en dernier rempart.

## Solutions écartées

| Solution | Pourquoi non |
|---|---|
| Un droit de suppression | On pourrait encaisser, puis effacer. Dans le registre de [Stripe](https://stripe.dev/blog/ledger-stripe-system-for-tracking-and-validating-money-movement), une opération enregistrée ne se modifie pas et ne se supprime pas |
| Remettre la recette à « envoyée » | Le chauffeur n'aurait pas à signer de nouveau, mais il faudrait effacer la réception ou en garder plusieurs par recette : plus de code, et une trace moins claire |
| Laisser le trésorier annuler sa propre réception | Il aurait l'argent et le moyen de faire disparaître la recette |

## Conséquences

- **Il faut au moins deux personnes.** Si la seule personne qui peut annuler a envoyé ou réceptionné la recette, personne ne peut l'annuler :
  l'écran le dit, et l'administrateur donne le droit à une autre personne. Au réglage de départ, l'administrateur annule et ne réceptionne pas.
- Après l'annulation, il faut refaire la saisie, la signature et la réception. Ce n'est plus possible au-delà de 7 jours après la journée de travail.
- L'application ne sait pas où est l'argent déjà compté : le superviseur et le trésorier le règlent entre eux. Les deux voient l'annulation dans « À faire ».
- Le script SQL s'exécute **avant** la mise en ligne. Sans lui, la base refuse ces annulations ; le reste marche.

## Où dans le code

`src/modules/remittances/domain/remittance.js`, `supabase/updates/20270102114500_cancel_received.sql`
