# 0003. Architecture hexagonale pour les modules qui ont de vraies règles

- **Date** : 2026-12-27
- **Statut** : Acceptée

## Problème

Le module des recettes apporte des règles sur l'argent. Elles doivent être faciles à tester, et ne pas dépendre de Supabase ni de React.

## Décision

Chaque module qui a de vraies règles est découpé ainsi. Les dépendances vont toujours vers le domaine :

| Dossier | Contient | Peut utiliser |
|---|---|---|
| `domain/` | Les règles | Le domaine et les erreurs communes |
| `application/` | Les actions : envoyer, réceptionner, annuler | Le domaine, et des « ports » reçus en paramètre |
| `adapters/` | Supabase | Tout |
| `ui/` | Les écrans | Tout |

**Seulement là où c'est utile.** Les chauffeurs sont une simple liste, sans ces couches. Les véhicules et les contrôles, écrits avant, gardent leur structure.

## Solutions écartées

| Solution | Pourquoi non |
|---|---|
| Les règles dans les écrans ou dans la fonction serveur | Mélangées aux appels à Supabase, elles en dépendraient |
| Les mêmes couches partout | Trop de fichiers pour de simples listes |

## Conséquences

- Les mêmes règles tournent sur le serveur et en mode démo. Elles se testent sans base de données.
- Remplacer Supabase demanderait surtout de nouveaux adaptateurs.
- Il y a plus de fichiers, et deux styles de code : avant et après la version 2.

## Où dans le code

`src/modules/remittances/`, `src/modules/access/`. Le test `tests/architecture.test.js` échoue si une couche utilise ce qu'elle ne doit pas.
