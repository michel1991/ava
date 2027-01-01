# 0002. L'IA des dégâts tourne sur le téléphone

- **Date** : 2026-12-18
- **Statut** : Acceptée

## Problème

Repérer automatiquement les dégâts et dire lesquels sont nouveaux, sans payer de serveur d'IA.

## Décision

- Un modèle libre (YOLO11 nano, licence Apache-2.0) tourne **dans le navigateur** avec ONNX Runtime Web.
- La photo du contrôle précédent s'affiche en transparence sur la caméra. Les deux photos sont donc prises du même point, et leurs dégâts se comparent.
- **La décision reste humaine** : les photos avant et après sont toujours montrées.

## Solutions écartées

| Solution | Pourquoi non |
|---|---|
| Un serveur d'IA, ou un service payant à la photo | Un coût, et un serveur de plus |
| Rendre l'IA obligatoire | Sans modèle, l'application fonctionne encore : on compare à l'œil |

## Conséquences

- Aucun coût par photo.
- La première ouverture est lourde, et la vitesse dépend du téléphone.
- Le modèle fourni reconnaît 14 types de dégâts, **mais pas les rayures**. Sa précision reste à vérifier sur vos véhicules.
- L'intérieur et le compteur ne sont pas analysés : les modèles libres sont entraînés sur la carrosserie.

## Où dans le code

`src/lib/detect.js`, `src/lib/zones.js`, `src/components/Camera.jsx`, [public/models/LISEZMOI.md](../../public/models/LISEZMOI.md)
