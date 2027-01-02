# Les fonctions et les triggers de la base

Une **fonction** contient une règle. Un **trigger** la lance automatiquement quand une ligne est ajoutée, modifiée ou supprimée.

Le navigateur lit la base directement, et y écrit les incidents, les véhicules, les chauffeurs et les droits. Cacher un bouton ne protège donc rien : la base doit
pouvoir refuser elle-même. Elle le fait avec ces fonctions et avec les règles d'accès (`create policy`).

Cette page décrit l'état final, une fois tous les scripts passés. Un script récent peut remplacer une fonction plus ancienne : la colonne « Fichier »
indique celui qui contient la version en vigueur.

| Fichier | Chemin |
|---|---|
| principal | [`supabase/remittances.sql`](../supabase/remittances.sql) |
| intégrité | [`20270101200731_record_integrity.sql`](../supabase/updates/20270101200731_record_integrity.sql) |
| journal | [`20270101211639_activity_log.sql`](../supabase/updates/20270101211639_activity_log.sql) |
| annulation | [`20270102114500_cancel_received.sql`](../supabase/updates/20270102114500_cancel_received.sql) |
| suivi | [`20270102124040_incident_follow_up.sql`](../supabase/updates/20270102124040_incident_follow_up.sql) |
| règlement | [`20270102131036_settle_expense.sql`](../supabase/updates/20270102131036_settle_expense.sql) |

## Critiques : l'argent et les accès

| Fonction | Quand | Ce qu'elle fait | Sans elle | Fichier |
|---|---|---|---|---|
| `has_permission` | Appelée par presque toutes les règles d'accès. Ce n'est pas un trigger | Vérifie que le compte est actif et que son rôle a le droit demandé | Les règles d'accès ne fonctionnent plus | principal |
| `guard_last_admin` | Un compte ou un droit est modifié ou retiré | Refuse s'il ne reste aucun compte actif capable de gérer les accès | Tout le monde pourrait être bloqué dehors | principal |
| `guard_driver_account` | Un chauffeur est ajouté ou modifié | Seul un administrateur peut relier un chauffeur à un compte | Un superviseur pourrait ouvrir des recettes à la mauvaise personne | principal |
| `guard_remittance` | Une recette est ajoutée, modifiée ou supprimée | Interdit de l'effacer, de changer ce qui a été signé ou de sauter une étape. Une recette reçue n'est annulée que par une troisième personne | Une erreur de la fonction serveur pourrait changer un montant ou effacer une recette | annulation |
| `log_remittance_event` | Une recette est envoyée, reçue ou annulée | Écrit qui l'a fait et quand, en même temps que le changement | Une recette pourrait changer sans trace | principal |
| `guard_event` | On modifie ou supprime une ligne de l'historique des recettes ou du journal | Refuse. Seule exception : supprimer du journal une ligne de plus d'un an | Les preuves pourraient être réécrites | principal et journal |
| `settle_expense` | Quelqu'un appuie sur « C'est réglé » | Refuse un second règlement, ou celui de sa propre dépense, puis écrit qui et quand | Une dépense pourrait être remboursée deux fois | règlement |

## Importantes : qui a fait quoi

| Fonction | Quand | Ce qu'elle fait | Fichier |
|---|---|---|---|
| `handle_new_user` | Un compte est créé | Crée sa fiche, sans aucun droit. Le tout premier compte devient administrateur | principal |
| `stamp_incident` | Un incident est déclaré ou modifié | Remplit qui l'a déclaré, pris en charge ou résolu, et quand. On ne peut pas désigner quelqu'un d'autre | suivi |
| `guard_resolved_incident` | Un incident résolu est modifié | Empêche de réécrire l'explication ou de le rouvrir | intégrité |
| `stamp_incident_event` | Une note est ajoutée | Écrit son auteur et sa date | suivi |
| `stamp_inspection` | Un contrôle est enregistré | Écrit son auteur et sa date : le téléphone ne peut pas les falsifier | intégrité |
| `log_activity` | Une fiche suivie est supprimée, ou un rôle, un droit ou un compte change | L'écrit dans le [journal](FONCTIONNEMENT.md#journal) | journal |

## Secondaires

| Fonction | Ce qu'elle fait | Fichier |
|---|---|---|
| `log_incident_taken` | Ajoute « S'en occupe » au suivi de l'incident | suivi |
| `current_driver_id` | Retrouve le chauffeur lié au compte connecté. Ce n'est pas un trigger | principal |
| `trim_error_logs` | Supprime les erreurs de plus de 90 jours | principal |
| `trim_activity_log` | Supprime les lignes du journal de plus d'un an | journal |

## Les règles écrites en SQL et en JavaScript

Changer l'une oblige à changer l'autre. En cas de différence, c'est la base qui décide.

| Règle | En JavaScript | En SQL |
|---|---|---|
| Étapes d'une recette et annulation par un tiers | `src/modules/remittances/domain/remittance.js` | `guard_remittance` |
| Deux personnes différentes, commentaire en cas d'écart | `src/modules/remittances/domain/remittance.js` | Contraintes `two_people` et `discrepancy_is_explained` de la table `remittances` |
| Qui peut régler une dépense | `src/modules/tasks/domain/tasks.js` | Règle d'accès `settle` et `settle_expense` |
| Liste des droits | `src/modules/access/domain/permissions.js` | Table `permissions`. Un test compare les deux listes |

Le mode démo n'a pas de base : `src/modules/backend/demoBackend.js` refait en JavaScript une partie des règles des incidents.

## Où écrire une nouvelle règle

- **En SQL** : qui peut lire ou modifier, ce qui ne doit jamais s'effacer, ce que deux personnes ne doivent pas faire en même temps.
- **En JavaScript, dans la fonction serveur** : les calculs, les étapes et les règles qui changent souvent, comme pour les
  [recettes](decisions/0004-fonction-serveur-pour-l-argent.md).

Un script qui ajoute ou remplace une fonction met aussi cette page à jour.
