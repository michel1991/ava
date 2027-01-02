# Comment fonctionne chaque fonctionnalité

Ce guide s'adresse à toute personne qui utilise, gère ou modifie l'application. Chaque partie dit ce qui se passe, dans l'ordre, puis où regarder
dans le code. La raison des choix est dans les [décisions d'architecture](decisions/README.md).

| Fonctionnalité | Décisions liées |
|---|---|
| [Vue d'ensemble](#vue-densemble) | [0001](decisions/0001-application-web-et-supabase.md), [0003](decisions/0003-architecture-hexagonale.md) |
| [Véhicules et contrôles](#véhicules-et-contrôles) | [0002](decisions/0002-ia-dans-le-navigateur.md) |
| [Recettes](#recettes) | [0004](decisions/0004-fonction-serveur-pour-l-argent.md), [0006](decisions/0006-recette-signee-a-deux-personnes.md), [0015](decisions/0015-annuler-une-recette-receptionnee.md) |
| [Comptes, rôles et droits](#comptes-rôles-et-droits) | [0005](decisions/0005-droits-regles-par-l-administrateur.md) |
| [Chauffeurs](#chauffeurs) | |
| [Incidents](#incidents) | |
| [Page « À faire »](#page--à-faire-) | [0012](decisions/0012-a-faire-et-notifications-sans-realtime.md) |
| [Bouton « Prévenir »](#bouton--prévenir-) | |
| [Notifications](#notifications) (prévues, pas disponibles) | [0012](decisions/0012-a-faire-et-notifications-sans-realtime.md), [0013](decisions/0013-relance-des-notifications.md) |
| [Journal](#journal) | [0014](decisions/0014-journal-ecrit-par-la-base.md) |
| [Erreurs](#erreurs) | [0007](decisions/0007-journal-des-erreurs.md) |
| [Mode démo](#mode-démo) | [0001](decisions/0001-application-web-et-supabase.md) |
| [Réseau faible et installation](#réseau-faible-et-installation) | [0001](decisions/0001-application-web-et-supabase.md) |
| [Mise en ligne et retour arrière](#mise-en-ligne-et-retour-arrière) | [0008](decisions/0008-kubernetes-en-yaml.md), [0009](decisions/0009-site-sur-cloudflare-workers.md), [0010](decisions/0010-versions-automatiques.md) |

## Vue d'ensemble

```mermaid
flowchart LR
  T[Téléphone ou ordinateur<br>écrans et IA] -->|lit, et écrit le simple| B[(Base Supabase<br>vérifie les droits)]
  T -->|photos| P[Photos privées]
  T -->|argent et comptes| F[Fonction serveur api<br>applique les règles]
  F --> B
  F --> P
```

- **Le téléphone** affiche les écrans et exécute l'IA.
- **La base** vérifie les droits du compte à chaque lecture et à chaque écriture. Ses [fonctions et triggers](FONCTIONS-SQL.md) protègent aussi l'argent et les preuves.
- **La fonction serveur** traite ce qui est sensible : les recettes, la création de comptes et les mots de passe.
- **Les photos** sont privées. L'application demande pour chacune une adresse temporaire, valable une heure.
  Elle la réutilise 30 minutes : une photo déjà vue n'est pas téléchargée à nouveau.

L'organisation des dossiers est dans le [README](../README.md#organisation-du-code).

## Véhicules et contrôles

1. On choisit un véhicule, puis **on photographie six zones** : avant, côté droit, arrière, côté gauche, intérieur et compteur.
   **Commencer les photos** les enchaîne : après chaque photo, « Garder » passe à la vue suivante et « Reprendre » recommence. On peut passer une vue, ou toucher une case pour une seule photo.
2. La photo du contrôle précédent s'affiche en transparence sur la caméra, pour se placer au même endroit. Sans elle, un contour de voiture montre où se placer.
   L'écran conseille de tourner le téléphone : à l'horizontale, ou dans le sens de la photo précédente.
   Une photo floue ou trop sombre est signalée, avec « Reprendre » et « Garder quand même » : rien n'est bloqué. Le calcul se fait sur le téléphone, sans IA ni téléchargement.
   Les seuils sont dans `src/lib/quality.js` ; ils sont réglés sur des photos publiques et restent à vérifier sur de vrais contrôles. Le compteur n'est jamais « trop sombre ».
3. La photo est réduite. Si la détection est activée sur ce téléphone (un encadré le propose, avec la taille), l'IA cherche les dégâts sur les quatre zones de carrosserie. Sous 35 % de confiance, un dégât est ignoré.
4. Chaque dégât est comparé à ceux du contrôle précédent, dans la même zone. Même type et même endroit : « connu ». Sinon : « nouveau », en rouge.
5. La personne vérifie, puis enregistre. Si des photos de carrosserie n'ont pas été vérifiées par l'IA, elle doit activer la détection ou cocher
   « J'ai regardé chaque photo moi-même ». Le contrôle porte alors la marque « Non vérifié par l'IA ». La base ajoute elle-même la date et l'auteur. Après une coupure, renvoyer ne crée pas de doublon.

Mode d'emploi pour les chauffeurs et les superviseurs, avec des images : [Repérer les dégâts automatiquement](utilisation/detection-des-degats.md).

Le premier contrôle sert de référence : rien n'y est « nouveau ». Sans modèle d'IA, tout marche, et la comparaison se fait à l'œil.
**Supprimer un véhicule supprime aussi ses contrôles et leurs photos.**

Le bouton **Aide** ouvre un guide en images par-dessus le contrôle : ni les photos ni la saisie ne sont perdues, et le bouton Retour du téléphone
ferme seulement l'aide. Si un bouton ou un message de cet écran change, mettez aussi à jour `src/components/InspectionHelp.jsx`.

L'aide propose aussi une courte vidéo avec une voix (`src/assets/controler-un-vehicule.mp4`), téléchargée seulement si la personne appuie. Elle montre les photos guidées :
si le contrôle change beaucoup, remplacez-la, ou retirez `<HelpVideo />`. Pas de vraie photo ni de vraie donnée dedans : le fichier est public.
La voix est une voix de synthèse : [Kokoro](https://huggingface.co/hexgrad/Kokoro-82M) (Apache 2.0), voix `ff_siwis`, créée à partir des enregistrements
[SIWIS](https://datashare.ed.ac.uk/handle/10283/2353) (CC BY 4.0).

Code : `src/components/NewInspection.jsx`, `src/components/Camera.jsx`, `src/components/InspectionHelp.jsx`, `src/lib/detect.js`, `src/lib/quality.js`, `src/lib/zones.js`, `src/lib/store.js`

## Recettes

```mermaid
stateDiagram-v2
  state "Envoyée" as S
  state "Réceptionnée" as R
  state "Annulée" as C
  [*] --> S: le chauffeur signe
  S --> R: le trésorier compte
  S --> C: annulation avec motif
  R --> C: annulation par une autre personne
  R --> [*]
  C --> [*]
```

1. **Envoyer.** Le superviseur choisit le chauffeur et la journée, saisit le montant et photographie l'argent. Le chauffeur coche « Lu et approuvé » et
   signe sur ce même téléphone. Rien n'est enregistré avant la signature.
2. **Réceptionner.** Le trésorier compte, photographie et confirme. Si le montant est différent, un commentaire est obligatoire.
3. **Annuler.** Une personne autorisée l'annule avec un motif, même après la réception. Dans ce cas, ni l'expéditeur ni le trésorier qui a compté
   ne peuvent le faire. La réception reste visible. La liste masque les recettes annulées : le filtre **Annulée** les montre.

Les règles à connaître :

| Règle | Détail |
|---|---|
| Deux personnes | Celle qui envoie ne peut jamais réceptionner la même recette |
| Ses propres chauffeurs | Un chauffeur lié à un superviseur n'est encaissé que par lui |
| Date | 7 jours en arrière au maximum |
| Retard | Après 24 h sans réception, la recette est affichée en retard |
| Définitif | Une recette réceptionnée ne se modifie plus : on peut seulement l'annuler. Une recette annulée ne change plus |
| Journal | La base note chaque changement : qui, quand, quoi |

**Si le réseau coupe pendant l'envoi**, on peut renvoyer : la recette n'est pas enregistrée deux fois. Si le montant, la date ou le chauffeur ont été
corrigés entre-temps, l'application prévient que la première version est déjà enregistrée.

Code : `src/modules/remittances/` ; les règles sont dans `domain/remittance.js`

## Comptes, rôles et droits

- Chaque compte a **un rôle**, et chaque rôle a une liste d'actions permises. Un compte désactivé perd tous ses droits.
- L'administrateur coche ces actions dans **Admin > Rôles et droits**, et peut créer d'autres rôles.
- Cocher une action coche aussi celles dont elle a besoin. Par exemple, « réceptionner » demande « voir toutes les recettes ».
- L'administrateur crée les comptes et change les mots de passe. Cela passe par la fonction serveur.
- La base refuse de retirer le dernier administrateur.

| Rôle de départ | Ce qu'il peut faire |
|---|---|
| Administrateur | Tout, sauf envoyer et réceptionner une recette |
| Superviseur | Véhicules, contrôles, ses chauffeurs, envoi des recettes, incidents |
| Trésorier | Voir et réceptionner les recettes, suivre et résoudre tous les incidents |
| Chauffeur | Voir les véhicules et ses recettes, déclarer, suivre et résoudre ses incidents |

Ce tableau est le réglage **à l'installation**. Ensuite, seul compte ce qui est coché dans l'application.

Code : `src/modules/access/`, `supabase/remittances.sql`

## Chauffeurs

Une fiche contient le nom, le téléphone et le superviseur. Un chauffeur **n'a pas besoin de compte** pour remettre une recette. S'il en a un, un
administrateur relie ce compte à sa fiche : le chauffeur voit alors ses propres recettes et peut déclarer des incidents.

Un superviseur gère ses chauffeurs ; le droit « tous les chauffeurs » est à part. Un chauffeur qui part se désactive : ses anciennes recettes restent.

Code : `src/modules/drivers/`

## Incidents

1. Une personne déclare une panne, un accident, un dégât ou autre chose, avec 4 photos au maximum.
2. La base ajoute elle-même le nom de la personne, son superviseur et la plaque. Le téléphone ne les choisit pas.
3. Une personne autorisée appuie sur **Je m'en occupe** : l'incident est « En cours », avec son nom et l'heure. Une autre peut **prendre le relais**.
4. Chacune ajoute des **notes de suivi** : un texte obligatoire, une photo facultative (reçu, réparation) et, si elle le veut,
   un montant. Une personne qui a payé avec son argent coche « À me rembourser ».
5. L'une d'elles le résout en écrivant ce qui a été fait. Ce texte est obligatoire et ne change plus. Elle peut y joindre un montant et une photo, comme
   dans une note : un chauffeur qui paie lui-même une petite panne fait tout en une fois. L'incident ne se rouvre pas, mais on peut encore ajouter une note, par exemple pour un remboursement.

| Rôle de départ | Déclarer | Suivre et résoudre |
|---|---|---|
| Chauffeur | Oui | Ses incidents |
| Superviseur | Oui | Ceux qu'il a déclarés et ceux de ses chauffeurs |
| Trésorier | Non | Tous |
| Administrateur | Oui | Tous |

- Envoyer l'argent ne résout pas l'incident : il est résolu quand la réparation est faite.
- Une note ne se modifie pas et ne s'efface pas. Une erreur se corrige par une nouvelle note.
- La fiche affiche le total noté et la part encore à rembourser. Ce n'est pas le coût exact : l'argent envoyé, puis la dépense payée avec, comptent deux fois si les deux sont notés.
- Avec un montant, un résumé est à vérifier avant d'enregistrer. Sans montant, la note part tout de suite.
- L'argent noté est une information signée par son auteur. Personne n'en confirme la réception, contrairement à une recette.
- Une dépense « À me rembourser » attend dans « À faire » chez le trésorier et l'administrateur, même si l'incident est résolu. L'un d'eux
  appuie sur **C'est réglé**, avec un commentaire facultatif, puis vérifie un résumé (montant, personne, incident) et confirme. Un refus s'écrit dans ce commentaire. C'est définitif, et personne ne
  règle sa propre dépense. Pas de remboursement partiel.

Les incidents s'écrivent directement dans la base, sans passer par la fonction serveur.

Code : `src/modules/incidents/`, `supabase/updates/20270102124040_incident_follow_up.sql`. Raisons : fiches [0016](decisions/0016-suivre-un-incident-a-plusieurs.md) et [0017](decisions/0017-regler-une-depense.md)

## Page « À faire »

Elle montre à chacun ce qui l'attend, et le menu en affiche le nombre.

| Tâche | Pour qui |
|---|---|
| Recette à réceptionner | Qui peut réceptionner, sauf l'expéditeur |
| Recette en retard de plus de 24 h | Qui peut annuler |
| Écart de montant | Le superviseur et le chauffeur concernés |
| Recette annulée | Le superviseur, le chauffeur et le trésorier concernés, sauf la personne qui l'a annulée |
| Incident à traiter | Qui peut traiter cet incident, tant que personne ne s'en occupe. Pas le chauffeur qui l'a déclaré, s'il a un superviseur |
| Incident dont vous vous occupez | La personne qui s'en occupe |
| Incident pris en charge | La personne qui l'a déclaré |
| Dépense à rembourser | Qui suit tous les incidents, sauf la personne qui a payé |
| Incident résolu | La personne qui l'a déclaré |

- La liste se met à jour à l'ouverture, au retour sur l'application, et toutes les 5 minutes à l'écran (`TASKS_REFRESH_MINUTES`).
- Une tâche disparaît quand l'action est faite. Les simples informations partent avec « vu », ou après 7 jours. « Vu » est gardé sur l'appareil seulement.
- Si rien n'a pu être chargé, le menu affiche « ! » : l'absence de chiffre voudrait dire « rien à faire ».

Code : `src/modules/tasks/` ; qui doit faire quoi est dans `domain/tasks.js`

## Bouton « Prévenir »

L'application ne prévient personne toute seule. Après l'envoi d'un incident ou d'une recette, sa fiche affiche donc un encadré d'attention avec un bouton **Prévenir**.

- Le bouton ouvre le partage du téléphone (WhatsApp, SMS, e-mail...) avec un message déjà écrit et l'adresse de la fiche. La personne choisit le destinataire.
- L'encadré est montré à la personne qui a envoyé la recette, tant qu'elle est à traiter. Pour un incident, il est montré à la dernière personne qui a agi (déclaration, prise en charge ou note), jusqu'à la résolution.
- Ni un montant, ni le texte d'une note ne sont **jamais** dans le message. La plaque du véhicule y est, pour un incident. Ouvrir l'adresse demande un compte qui a le droit de voir la fiche.
- Sans partage dans le navigateur (certains ordinateurs, ou une adresse en `http://`), trois boutons le remplacent : **WhatsApp**, **E-mail** et **Copier le message**. Le message est aussi affiché, pour le copier à la main.
- L'application ne sait pas si le message est vraiment parti.

Code : `src/modules/shared/ui/NotifyBanner.jsx` et `notice.js`

## Notifications

**Prévues, pas disponibles.** Aujourd'hui, l'application ne prévient personne toute seule : il faut ouvrir « À faire », ou utiliser le bouton « Prévenir ».
Le projet et la raison du report sont dans la fiche [0013](decisions/0013-relance-des-notifications.md).

## Journal

**Admin > Journal** répond à « qui a supprimé ou changé cela, et quand ? ».

- Il suit les **suppressions** de véhicules, contrôles, incidents et chauffeurs, et **tous les changements** de rôles, de droits et de comptes.
- La base l'écrit elle-même. Personne ne peut le modifier depuis l'application, et chaque ligne est gardée un an.
- Il dit ce qui a été supprimé, mais ne permet pas de le restaurer.

Les recettes ont leur propre journal, visible dans le détail de chaque recette avec le droit de voir le journal.

Code : `src/modules/activity/`, `supabase/updates/20270101211639_activity_log.sql`

## Erreurs

1. Une erreur imprévue se produit, sur un téléphone ou dans la fonction serveur.
2. Elle est enregistrée avec la page, le compte, la version et le détail technique. Sans réseau, le téléphone la garde et l'envoie plus tard.
3. Elle s'affiche dans **Admin > Erreurs**, avec le fichier et la ligne d'origine. On la marque comme résolue une fois corrigée.

Un refus normal, comme un droit manquant, affiche un message mais n'est pas enregistré ici. Les erreurs de plus de 90 jours sont effacées.

Code : `src/lib/errorReporter.js`, `src/modules/monitoring/`

## Mode démo

Si l'adresse ou la clé de Supabase manque dans la configuration, l'application démarre en démo : les données restent dans le navigateur, et une liste en haut change d'utilisateur.
**Les règles des recettes sont les mêmes** qu'en production, car le même code s'exécute. Mode d'emploi :
[guide du développeur](../GUIDE-DEVELOPPEUR.md#2-lancer-le-mode-démo).

Code : `src/modules/backend/index.js` et `demoBackend.js`, `src/lib/store.js`

## Réseau faible et installation

- L'application s'installe sur l'écran d'accueil : [mode d'emploi](../README.md#installer-sur-les-téléphones).
- **Sans réseau, ou si `config.js` ne répond pas**, un message et un bouton **Réessayer** s'affichent (depuis la version 2.1.2). L'application ne démarre pas : sans sa
  configuration, elle passerait en mode démo, et une saisie serait perdue.
- Seule la page d'accueil est gardée par l'application. Les autres fichiers le sont par le cache normal du navigateur, et l'IA dans un cache à part.
- Les données ne sont jamais gardées : sans réseau, on ne peut ni les lire ni les enregistrer.
- **Si le réseau se bloque sans couper**, l'application abandonne après 30 secondes pour un écran, 3 minutes pour un envoi de photos, et affiche son message de réseau.
  La saisie reste à l'écran : il suffit de renvoyer.

Code : `public/sw.js`, `index.html`, `src/main.jsx`, `src/lib/patientFetch.js`

## Mise en ligne et retour arrière

| Sujet | Guide |
|---|---|
| D'un commit à la mise en ligne, relancer après un échec | [WORKFLOWS.md](../deploy/WORKFLOWS.md) |
| Le site en ligne | [DEPLOIEMENT-CLOUDFLARE.md](../deploy/DEPLOIEMENT-CLOUDFLARE.md) |
| Le cluster : installer, puis faire vivre | [DEPLOIEMENT-KUBERNETES.md](../deploy/DEPLOIEMENT-KUBERNETES.md), [EXPLOITATION-KUBERNETES.md](../deploy/EXPLOITATION-KUBERNETES.md) |
| Changer la base | [LISEZMOI.md](../supabase/updates/LISEZMOI.md) |

En cas de problème, du plus léger au plus lourd :

1. **Cacher les écrans de la version 2** : `FEATURES.remittances` à `false` dans `config.js`. Les contrôles de véhicules continuent.
2. **Remettre une version précédente** du site et de la fonction.
3. **Revenir aux règles de la version 1** dans la base : `supabase/remittances.rollback.sql`. Aucune donnée n'est supprimée.
