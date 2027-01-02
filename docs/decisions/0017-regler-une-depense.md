# 0017. Une dépense réglée en un seul appui

- **Date** : 2027-01-02
- **Statut** : Acceptée

## Problème

Un chauffeur peut noter « À me rembourser » sur un incident ([0016](0016-suivre-un-incident-a-plusieurs.md)), mais personne n'était prévenu
et rien ne disait si l'argent avait été rendu. Le propriétaire du projet veut une gestion simple.

## Décision

- Chaque dépense à rembourser attend dans « À faire », même si l'incident est résolu.
- **Un seul bouton, « C'est réglé »**, avec un commentaire facultatif. Un refus s'écrit dans ce commentaire.
- **Un résumé à vérifier avant d'enregistrer** (montant, personne, incident, commentaire), car le règlement est définitif. C'est le même que pour une recette.
- **Personne ne règle sa propre dépense.** Une dépense se règle une seule fois. La base impose les deux et écrit le nom et l'heure.
- **Pas de nouveau droit** : il faut suivre les incidents (`incident.handle`) et les voir tous (`incident.read.all`), comme le trésorier et
  l'administrateur au départ. L'administrateur peut ainsi régler une dépense du trésorier.
- Le règlement est écrit sur la ligne de la note. Le reste de la note ne change pas : le droit de modifier ne porte que sur `settled_comment`.

## Solutions écartées

| Solution | Pourquoi non |
|---|---|
| Deux boutons, « Rembourser » et « Ne pas rembourser » | Plus lourd, pour la même information |
| Le remboursement partiel | Il faudrait suivre un reste à payer |
| Une table des règlements | Chercher les dépenses sans règlement demanderait une vue ou deux lectures à croiser |
| Réserver le règlement au droit de réceptionner les recettes | La dépense du seul trésorier ne pourrait jamais être réglée |

## Conséquences

- Un règlement confirmé par erreur ne s'annule pas : on l'explique dans une nouvelle note.
- La personne qui a payé voit le règlement sur la fiche de l'incident, mais « À faire » ne le lui annonce pas.

## Où dans le code

`supabase/updates/20270102131036_settle_expense.sql`, `settlesExpenses` et `maySettle` dans `src/modules/tasks/domain/tasks.js`, `src/modules/incidents/ui/Incidents.jsx`
