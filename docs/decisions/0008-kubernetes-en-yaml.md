# 0008. Kubernetes : tout Supabase dans le cluster, en YAML simples

- **Date** : 2026-12-27, mémoire réduite le 2026-12-28
- **Statut** : Acceptée

## Problème

Installer l'application sur un petit cluster kubeadm, avec peu de mémoire, et des fichiers que l'on peut lire et appliquer un par un.

## Décision

- Les services de Supabase nécessaires tournent **dans le cluster**, avec leurs images officielles.
- **Aucune image à fabriquer** : des images publiques, des réglages dans des ConfigMaps, et les fichiers compilés dans un volume.
- Les données sont dans des dossiers d'un seul nœud (`hostPath`).
- Nginx est la seule entrée : le site et Supabase ont la même adresse.
- Chaque service demande le minimum de mémoire.

## Solutions écartées

| Solution | Pourquoi non |
|---|---|
| Une image Docker de l'application | À refaire et à publier à chaque version. Monter les fichiers est plus simple |
| `configMapGenerator` de Kustomize | Pas de YAML visible pour ces réglages, et des noms qui changent |
| MinIO pour les photos | Il ne parle pas le même langage que l'application, et ne connaît pas ses droits d'accès |

## Conséquences

- Le code est le même en ligne et dans le cluster ; seule la configuration change.
- **Si le nœud des données est perdu, les données le sont aussi.** Copiez les sauvegardes sur une autre machine.
- Les mises à jour se font à la main, dans un ordre précis.

## Où dans le code

`deploy/k8s/`. Guides : [installation](../../deploy/DEPLOIEMENT-KUBERNETES.md), [exploitation](../../deploy/EXPLOITATION-KUBERNETES.md)
