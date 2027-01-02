# Décisions d'architecture

Une fiche par choix important : le problème, ce qui a été décidé, ce qui a été écarté et pourquoi. Pour savoir comment l'application
fonctionne, lisez plutôt [FONCTIONNEMENT.md](../FONCTIONNEMENT.md).

| N° | Décision | Date | Statut |
|---|---|---|---|
| [0001](0001-application-web-et-supabase.md) | Une application web et Supabase, sans serveur à gérer | 2026-12-18 | Acceptée |
| [0002](0002-ia-dans-le-navigateur.md) | L'IA des dégâts tourne sur le téléphone | 2026-12-18 | Acceptée |
| [0003](0003-architecture-hexagonale.md) | Architecture hexagonale pour les modules qui ont de vraies règles | 2026-12-27 | Acceptée |
| [0004](0004-fonction-serveur-pour-l-argent.md) | L'argent passe par une fonction serveur | 2026-12-27 | Acceptée |
| [0005](0005-droits-regles-par-l-administrateur.md) | Droits réglés par l'administrateur, vérifiés par la base | 2026-12-27 | Acceptée |
| [0006](0006-recette-signee-a-deux-personnes.md) | Une recette signée, définitive, traitée par deux personnes | 2026-12-27 | Acceptée |
| [0007](0007-journal-des-erreurs.md) | Les erreurs arrivent dans l'application | 2026-12-27 | Acceptée |
| [0008](0008-kubernetes-en-yaml.md) | Kubernetes : tout Supabase dans le cluster, en YAML simples | 2026-12-27 | Acceptée |
| [0009](0009-site-sur-cloudflare-workers.md) | Le site en ligne sur Cloudflare Workers | 2027-01-01 | Acceptée |
| [0010](0010-versions-automatiques.md) | Versions calculées par Release Please, SQL à la main | 2026-12-31 | Acceptée |
| [0011](0011-noms-de-la-base-sans-orm.md) | Les noms de la base dans un seul fichier, sans ORM | 2027-01-01 | Acceptée |
| [0012](0012-a-faire-et-notifications-sans-realtime.md) | « À faire » toutes les 5 minutes, sans Realtime ; notifications plus tard | 2027-01-01 | Acceptée |
| [0013](0013-relance-des-notifications.md) | Notifications mises en file, avec relances limitées | 2027-01-01 | **Reportée** |
| [0014](0014-journal-ecrit-par-la-base.md) | Un journal des suppressions et des droits, écrit par la base | 2027-01-01 | Acceptée |
| [0015](0015-annuler-une-recette-receptionnee.md) | Une recette réceptionnée s'annule par une troisième personne | 2027-01-02 | Acceptée |
| [0016](0016-suivre-un-incident-a-plusieurs.md) | Un incident suivi à plusieurs, sans nouveau statut | 2027-01-02 | Acceptée |
| [0017](0017-regler-une-depense.md) | Une dépense réglée en un seul appui | 2027-01-02 | Acceptée |
| [0018](0018-ia-telechargee-sur-demande.md) | L'IA est téléchargée sur demande, avec des poids sur 16 bits | 2027-01-02 | Acceptée |
| [0019](0019-photo-prise-toute-seule.md) | L'appli ne déclenche pas la photo toute seule, pour l'instant | 2027-01-02 | **Reportée** |

Les fiches 0001 à 0011 ont été écrites après coup, le 2027-01-01, à partir des échanges du projet et du code.

## Ajouter une décision

Écrivez une fiche quand il y a au moins deux solutions possibles et que le choix serait coûteux à changer, ou surprendrait un nouveau développeur.
Un bouton, un texte ou une correction n'en demandent pas.

1. Copiez [modele.md](modele.md) sous le numéro suivant : `0015-sujet-court.md`. Une page au maximum.
2. Ajoutez la ligne dans le tableau ci-dessus.
3. Mettez la fiche dans la même pull request que le code. Elle est acceptée quand la pull request est fusionnée.

**Une décision acceptée ne se réécrit pas.** Si le choix change, créez une nouvelle fiche, et passez l'ancienne au statut « Remplacée par 00XX ».
On garde ainsi la raison des deux choix. Un choix remis à plus tard passe au statut « Reportée », avec la raison. Corriger une faute ou un lien reste permis.

## Raisons non retrouvées

Ces choix sont dans le code, mais leur raison n'est écrite nulle part. Elle n'a pas été devinée. Si vous la connaissez, complétez ce tableau.

| Choix | Où | Ce qui manque |
|---|---|---|
| Un journal d'erreurs dans l'application | [0007](0007-journal-des-erreurs.md) | Un service externe, comme Sentry, a-t-il été comparé ? |
| Un dégât est ignoré sous 35 % de confiance | `src/lib/detect.js` | Pourquoi 35 %. Aucun essai sur de vrais véhicules n'est noté |
| Une recette est en retard après 24 h | `src/modules/remittances/domain/remittance.js` | Pourquoi 24 h. Le délai a été proposé puis validé, sans explication |
| Les erreurs sont effacées après 90 jours | `supabase/remittances.sql` | Pourquoi 90 jours |
| Un incident s'écrit sans passer par la fonction serveur | `src/modules/backend/supabaseBackend.js` | La raison, et si le choix était voulu |

## D'où vient cette méthode

Ces fiches s'appellent des ADR (*Architecture Decision Records*). Pratiques suivies :
[Google Cloud](https://docs.cloud.google.com/architecture/architecture-decision-records) (les garder à côté du code),
[Microsoft](https://learn.microsoft.com/en-ca/azure/well-architected/architect-role/architecture-decision-record) (noter les solutions écartées, documenter aussi les anciens choix),
[AWS](https://docs.aws.amazon.com/prescriptive-guidance/latest/architectural-decision-records/adr-process.html) (ne pas réécrire une décision acceptée),
[Martin Fowler](https://www.martinfowler.com/bliki/ArchitectureDecisionRecord.html) (une page, des fichiers numérotés).
