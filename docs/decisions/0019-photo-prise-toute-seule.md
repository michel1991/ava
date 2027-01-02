# 0019. L'appli ne déclenche pas la photo toute seule, pour l'instant

- **Date** : 2027-01-02
- **Statut** : Reportée

## Problème

Pendant un contrôle, l'appli pourrait reconnaître la vue demandée (« côté droit, voiture entière ») et prendre la photo elle-même.
Elle sert au Cameroun, souvent en 3G, sur des téléphones modestes, et aussi le soir ou dans un parking serré.

## Décision

La personne appuie elle-même. L'appli l'aide à se placer : vues à la suite, contour de voiture, photo précédente en transparence.
Le déclenchement automatique est remis à plus tard, pour quatre raisons :

- **Il faut une deuxième IA.** Le modèle actuel ne connaît que 14 types de dégâts (`public/models/damage.json`). Sur une voiture sans dégât, il ne dit ni où elle est, ni de quel côté.
- **Pas de modèle prêt trouvé.** Le seul modèle libre examiné, [car_orientation_classification](https://huggingface.co/ArrayDice/car_orientation_classification), pèse 343 Mo et se trompe environ 3 fois sur 10 sur ses propres tests.
- **Un téléchargement de plus**, après les 9 Mo de l'IA des dégâts ([0018](0018-ia-telechargee-sur-demande.md)).
- **Un calcul en continu.** Une analyse avec le modèle actuel prend 0,4 s sur un ordinateur et 1,9 s avec un processeur ralenti 4 fois. Un modèle plus petit irait plus vite, mais devrait tourner tant que la caméra est ouverte. L'effet sur la batterie n'a pas été mesuré.

Le gain est petit : un appui de moins par photo.

## Solutions écartées

| Solution | Pourquoi non |
|---|---|
| Déclencher avec le modèle de dégâts actuel | Il ne reconnaît ni la voiture ni le côté |
| Envoyer l'image de la caméra à un serveur | Trop de données en 3G, et contraire à [0002](0002-ia-dans-le-navigateur.md) |
| Déclencher quand le téléphone ne bouge plus | Ne dit pas si la bonne vue est cadrée : mauvaises photos possibles |

## Conséquences

- Rien de plus à télécharger, et la personne garde la main.
- Une photo mal cadrée reste possible.

**Rouvrir le sujet si** les photos restent souvent mal cadrées après quelques semaines d'usage du contour. Il faudra alors :

1. de vraies photos de contrôles, avec la vue notée, pour choisir et tester un modèle ;
2. un modèle de quelques Mo, essayé sur un téléphone modeste, de jour et de nuit ;
3. garder le bouton : l'automatique resterait une aide, jamais le seul moyen de prendre la photo.

## Où dans le code

`src/components/Camera.jsx`, `src/components/NewInspection.jsx`, `src/lib/detect.js`
