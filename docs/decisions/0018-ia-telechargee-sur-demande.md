# 0018. L'IA est téléchargée sur demande, avec des poids sur 16 bits

- **Date** : 2027-01-02
- **Statut** : Acceptée. Complète [0002](0002-ia-dans-le-navigateur.md) : l'IA tourne toujours sur le téléphone

## Problème

L'application sert au Cameroun, en 3G ou en LTE faible. Ouvrir « Nouveau contrôle » téléchargeait 14 Mo sans prévenir : près de 5 minutes à
400 kbit/s, pendant que la personne devait aussi charger ses données et envoyer ses photos.

## Décision

- **Rien de lourd sans accord.** Un bouton annonce la taille. Le contrôle marche sans l'IA.
- **Une seule fois par téléphone.** Les fichiers vont dans un cache à part (`ia`). Après une coupure, un fichier déjà complet n'est pas repris.
- **Les photos prises en attendant sont analysées** quand l'IA arrive.
- **Les poids du modèle sont sur 16 bits** : 5,4 Mo au lieu de 10,6 Mo. Le téléphone les remet sur 32 bits et calcule comme avant.

## Solutions écartées

| Solution | Pourquoi non |
|---|---|
| Télécharger seul en Wi-Fi | Safari et Firefox [ne disent pas au site](https://developer.mozilla.org/en-US/docs/Web/API/NetworkInformation) quel réseau est utilisé |
| Poids sur 8 bits | 2,8 à 3,3 Mo, mais le résultat change sur 8 à 11 photos sur 167. À revoir après un essai sur de vrais véhicules |
| Compiler un moteur ONNX réduit | Environ 2 Mo de moins, contre un fichier à [recompiler](https://onnxruntime.ai/docs/build/custom.html) à chaque mise à jour |

Comparaison faite sur 167 photos de [car-parts-and-damage-dataset](https://huggingface.co/datasets/DrBimmer/car-parts-and-damage-dataset) (licence MIT), au seuil de 35 %.
En 16 bits, les 186 dégâts trouvés par le modèle d'origine le sont tous, sans un de plus.

## Conséquences

- Environ 9 Mo au lieu de 14, et seulement pour ceux qui le veulent.
- Un contrôle peut être enregistré sans analyse. L'écran dit alors « Photos non analysées par l'IA », et non « Aucun nouveau dégât détecté ».
- Quand le modèle ou le moteur change, l'application le voit seule et redemande l'accord. L'ancien est effacé une fois le nouveau prêt ; d'ici là, le contrôle se fait sans IA.
- Un navigateur à court de place peut effacer le cache : le bouton réapparaît.

## Où dans le code

`src/lib/detect.js`, `src/lib/download.js`, `src/components/NewInspection.jsx`, `scripts/export_model.py`
