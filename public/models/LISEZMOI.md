# Modèle IA de détection des dégâts

L'appli cherche ici deux fichiers :

- `damage.onnx` : le modèle (YOLOv8 ou YOLO11 exporté en ONNX) ;
- `damage.json` : `{ "names": ["dent", "scratch", ...], "imgsz": 640, "bytes": ..., "version": "..." }`.
  `bytes` est la taille de `damage.onnx`, et `version` change avec lui : le script les écrit.

Sans ces fichiers, l'appli fonctionne quand même : vous comparez les photos à l'œil.

Pour les créer à partir d'un modèle `.pt` : `python scripts/export_model.py best.pt` (voir le README).

## Modèle fourni

`damage.onnx` est la conversion du modèle [vineetsarpal/yolov11n-car-damage](https://huggingface.co/vineetsarpal/yolov11n-car-damage)
(licence Apache-2.0), avec des poids rangés sur 16 bits pour diviser sa taille par deux, entraîné sur environ 6 900 photos du jeu de données « Automobile Damage Detection » (Roboflow Universe).
Il reconnaît 14 types de dégâts : pare-brise, lunette arrière, phares, feux arrière, rétroviseurs, bas de caisse, et bosses
sur le capot, le coffre, les portières, les ailes, les pare-chocs et le toit. Il ne repère pas les simples rayures.
Précision annoncée : mAP@0.5 = 79,7 %. Vérifiez-la sur vos propres véhicules.
