# 0016. Un incident suivi à plusieurs, sans nouveau statut

- **Date** : 2027-01-02
- **Statut** : Acceptée

## Problème

Un incident passait de « À traiter » à « Résolu », sans rien entre les deux. Or le chauffeur, le superviseur et le trésorier peuvent tous le faire
avancer, le trésorier par exemple en envoyant l'argent. Il faut savoir qui s'en occupe et garder les étapes, sans rendre la saisie lourde.

## Décision

- **« En cours » n'est pas un statut** : c'est un incident ouvert dont quelqu'un s'occupe (`handler_id`).
- **Un historique** (`incident_events`) garde les prises en charge et les notes. Aucune ligne ne se modifie ni ne s'efface.
- **Une note** a un texte obligatoire et une photo facultative. Une case ajoute un montant, et une autre demande
  son remboursement (`to_refund`). Le texte dit à quoi l'argent a servi.
- **Un incident résolu accepte encore des notes**, car un remboursement peut venir après. Il ne se rouvre pas.
- **Envoyer l'argent ne résout pas l'incident** : le véhicule peut être encore en panne.
- **Pas de nouveau droit** : `incident.handle` permet déjà d'agir sur ses incidents et ceux de ses chauffeurs, et sur tous avec `incident.read.all`.
  Le script les donne au chauffeur et au trésorier **une seule fois**, à son premier lancement. Ensuite, seul compte ce qui est coché dans Admin.
- La base écrit le nom et l'heure, et vérifie les droits. Si deux personnes appuient en même temps, une seule prend l'incident.

## Solutions écartées

| Solution | Pourquoi non |
|---|---|
| Un statut `IN_PROGRESS` | L'ancienne version du site, ou un téléphone pas encore à jour, l'afficherait comme « Résolu » |
| Un module d'argent, comme les recettes (signature, réception) | Trop lourd pour l'achat d'un pneu. Le propriétaire du projet préfère une note avec des preuves facultatives |
| Un montant obligatoire dans chaque note | Il bloquerait « garage appelé » |
| Choisir entre « argent envoyé » et « payé avec mon argent » | Un choix de plus à chaque montant. Seul le remboursement change la suite |
| Résoudre dès que l'argent est envoyé | L'incident disparaîtrait avant la réparation |

## Conséquences

- L'argent noté est **déclaratif** : personne n'en confirme la réception, et il n'entre dans aucun total. S'il faut un jour le contrôler, les montants sont déjà enregistrés à part du texte.
- Quand quelqu'un prend un incident, il quitte « À faire » chez les autres. Si cette personne l'oublie, rien ne les relance : il reste
  visible dans **Incidents**, et un autre peut prendre le relais.

## Où dans le code

`supabase/updates/20270102124040_incident_follow_up.sql`, `src/modules/incidents/ui/Incidents.jsx`, `src/modules/tasks/domain/tasks.js`
